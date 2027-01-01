-- Google reviews, part 1: what is kept, and the one way it gets in. Additive: six new tables and four new functions.
--   gr_places    each store's Google listing: how it was matched and how sure. A store with no sure match has no listing here, and says why.
--   gr_reviews   every review read, kept even after it disappears from Google (gone_at)
--   gr_ratings   Google's own rating and review count, one row a store for each day it was read
--   gr_runs      one row for each reading
--   gr_work      what we do about a review: its state, a note and a reply draft. Ours, never Google's
--   gr_work_log  who changed what, and when
-- Row security is on with no policies: members read through the functions in part 2, the reading writes through gr_ingest().
create table if not exists public.gr_places (
  code text primary key, place_id text unique, data_id text, address text, lat numeric, lng numeric,
  how text not null check (how in ('store number', 'address', 'none')), proof text not null,
  closed boolean not null default false, covered_from timestamptz, whole boolean,
  last_read_at timestamptz, last_try_at timestamptz, last_error text, added_at timestamptz not null default now(),
  check ((how = 'none') = (place_id is null)));
comment on column public.gr_places.covered_from is 'The date of the oldest review in the first reading. From here on every review is on file; before it only some are.';
comment on column public.gr_places.whole is 'True when the first reading held every review Google has for the store.';
create table if not exists public.gr_reviews (
  review_id text primary key, code text not null references public.gr_places(code), stars smallint not null check (stars between 1 and 5),
  body text, body_en text, reviewed_at timestamptz not null, edited_at timestamptz, reviewer text, link text, photos integer,
  food smallint, service smallint, atmosphere smallint, reply text, reply_at timestamptz, reply_when text, reply_seen_at timestamptz,
  topics text[] not null default '{}', first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), gone_at timestamptz);
comment on column public.gr_reviews.gone_at is 'When a reading first came back without it. The review is kept. Cleared if Google shows it again.';
comment on column public.gr_reviews.reply_at is 'The reply''s own date, only when Google''s answer carries one. reply_when is Google''s words for it ("2 years ago").';
comment on column public.gr_reviews.reply_seen_at is 'When a reading first showed a reply to a review that had none before. Empty when the reply was already there at the first reading.';
create index if not exists gr_reviews_code_at on public.gr_reviews (code, reviewed_at desc);
create index if not exists gr_reviews_at on public.gr_reviews (reviewed_at desc);
create table if not exists public.gr_ratings (code text not null references public.gr_places(code), day date not null, rating numeric, reviews integer, read_at timestamptz not null, primary key (code, day));
create table if not exists public.gr_runs (
  id bigint generated always as identity primary key, started_at timestamptz not null default now(), finished_at timestamptz,
  status text not null check (status in ('running', 'ok', 'partly', 'failed', 'no key')), asked integer not null default 0, got integer not null default 0,
  new_reviews integer not null default 0, new_replies integer not null default 0, gone integer not null default 0, usd numeric, note text);
create table if not exists public.gr_work (
  review_id text primary key references public.gr_reviews(review_id), state text not null check (state in ('new', 'drafted', 'answered', 'no reply')),
  note text, draft text, updated_at timestamptz not null default now(), updated_by uuid);
create table if not exists public.gr_work_log (
  id bigint generated always as identity primary key, review_id text not null references public.gr_reviews(review_id), at timestamptz not null default now(),
  by_user uuid, was text, state text not null, changed text[] not null);
create index if not exists gr_work_log_review on public.gr_work_log (review_id, at desc);
alter table public.gr_places enable row level security; alter table public.gr_reviews enable row level security; alter table public.gr_ratings enable row level security;
alter table public.gr_runs enable row level security; alter table public.gr_work enable row level security; alter table public.gr_work_log enable row level security;
revoke all on public.gr_places, public.gr_reviews, public.gr_ratings, public.gr_runs, public.gr_work, public.gr_work_log from public, anon, authenticated;

-- The topics of a review by plain word rules. Made from app/src/dunkin/reviews/topics.ts by tools/reviews_topics_sql.ts: change it there.
create or replace function public.gr_topics(p_body text, p_stars integer)
returns text[]
language sql
immutable
set search_path to ''
as $function$
  with x as (select regexp_replace(translate(lower(p_body), U&'\2018\2019\00B4`', ''''''''''), '\s+', ' ', 'g') as t)
  select case when p_body is null or p_stars is null then '{}'::text[]
  when p_stars <= 3 then (select coalesce(array_agg(v.k order by v.n), '{}') from x, lateral (values
      (0, 'people', t ~ '\y(rude|rudely|rudest|rudeness|attitudes?|disrespect\w*|unprofessional|unfriendly|condescending|impatient|yell(ed|ing|s)?|ignor(e|ed|es|ing)|argu(e|ed|ing)|cuss(ed|ing)?|cursing|cursed|swearing|snapped)\y'
        or t ~ '\yroll(ed|ing)? (her|his|their) eyes\y'
        or t ~ '\y(bad|poor|terrible|horrible|awful|worst|zero|no|lousy|horrendous|lack of) (customer )?service\y'
        or t ~ '\yservice (here )?(is|was) (so |very |really |absolutely |always |just |the |pretty )*(bad|poor|terrible|horrible|awful|worst|trash|garbage|lacking|horrendous|atrocious)\y'),
      (1, 'order', t ~ '\ywrong (order|orders|item|items|drink|drinks|coffee|food|donuts?|sandwich|sandwiches|size|bagel|thing|things|one)\y'
        or t ~ '\yorders? (was |is |were |are |always |came out |came |completely |totally |been |being |got )*(wrong|incorrect|messed up|not right|not correct)\y'
        or t ~ '\y(mess|messed|messes|messing|screw|screwed|screws|screwing) (it |them |this |my |our |the |every |up |entire |whole |simple )*(up|orders?)\y'
        or t ~ '\y(got|get|gets|getting|gave|gives?|giving|made|makes?|making|handed) (me |us |my |our |the |it |a |an |everyone''s |people''s |your |orders? |drinks? |coffee |food |something |completely )*(wrong|incorrect|incorrectly)\y'
        or t ~ '\y(missing|forgot|forgets?|forgotten|left out|incorrect)\y'
        or t ~ '\y(never|not|isn''t|wasn''t|rarely|can''t|cant|cannot|couldn''t|didn''t|don''t|ever) (ever |even |seem to |once |been |be )*(get|gets|got|getting|gotten|have|had|make|made)? ?(my |the |our |an |a |your |one |simple )*(orders? |drinks? |coffee |it |anything )?(right|correct|correctly)\y'
        or t ~ '\ynot what (i|we) (ordered|asked)\y'),
      (2, 'wait', t ~ '\y(slow|slower|slowest|slowly|waits?|waited|waiting)\y'
        or t ~ '\y(\d+|five|ten|fifteen|twenty|thirty|forty|forty five) ?\+? ?(plus )?(min|mins|minute|minutes)\y'
        or t ~ '\ylong (line|lines|wait)\y'
        or t ~ '\y(took|takes|taking|take) (so |too |way |way too |a |very )*(long|forever)\y'
        or t ~ '\yforever\y'),
      (3, 'food', t ~ '\y(stale|burnt|burned|burn|raw|undercooked|uncooked|overcooked|soggy|moldy|mold|inedible|rubbery|greasy)\y'
        or t ~ '\y(not|weren''t|wasn''t|aren''t|isn''t|never|nothing) (even |very |that |so |is |was )*fresh\y'
        or t ~ '\y(was|were|is|are|came|came out|ice|stone|always|and|or|still|so) cold\y(?! (brew|foam|drinks?|coffee|weather|outside))'
        or t ~ '\ycold (food|sandwich|sandwiches|bagels?|hash ?browns?|donuts?|eggs?|croissants?|wraps?|breakfast)\y'
        or t ~ '\y(rock hard|hard as|(were|was|are|is|so) (rock |very |really |so )*hard(?! (to|work|working|workers|for|time|on))\y)'
        or t ~ '\y(old|dry|hard|nasty|gross|disgusting) (donuts?|bagels?|munchkins?|muffins?|food|croissants?|sandwich|sandwiches)\y'
        or t ~ '\ydays? old\y'
        or t ~ '\y(donuts?|bagels?|food|muffins?|munchkins?|croissants?|sandwich|sandwiches|hash ?browns?|eggs?|bacon) (was|were|is|are|tasted|tastes|looked) (so |very |really |always |all |like |absolutely |just |pretty )*(old|dry|hard|bad|gross|terrible|horrible|awful|disgusting|nasty)\y'),
      (4, 'drink', t ~ '\y(watered down|watery|like water|just water|too sweet|too bitter|too much (ice|sugar|cream|milk|creamer|syrup)|all ice|mostly ice|full of ice|nothing but ice|half ice|all milk|bitter)\y'
        or t ~ '\y(coffees?|lattes?|drinks?|refreshers?|matcha|macchiato|frozen|hot chocolate|tea) (is|was|are|were|tasted|tastes|taste) (so |very |really |always |just |like |absolutely |pretty )*(bad|terrible|horrible|awful|disgusting|gross|nasty|cold|sour|weak|watery|bitter|burnt|old|water|milk)\y'
        or t ~ '\ytast(ed|es|e) (so |very |like |just |absolutely )*(water|burnt|awful|horrible|terrible|nasty|gross|disgusting|milk|dirt|nothing|chemicals?|soap)\y'
        or t ~ '\y(no|without|forgot the|missing the|barely any|hardly any) (sugar|flavor|cream|creamer|espresso|swirl|syrup|caramel|whipped cream|shot)\y'
        or t ~ '\y(half|not even|quarter|three quarters) (full|empty|a cup|filled)\y'),
      (5, 'out', t ~ '\y(ran|run|runs|running|sold|always|all|were|was|are|is|completely|be|been|they''re|constantly|being) out of(?! (control|the way|line|business|order|it|touch|hand|character|patience|time|gas|money|here))\y'
        or t ~ '\y(ran out|sold out|out of stock|out of (everything|donuts?|bagels?|munchkins?|ice|cups|milk|bacon|eggs?|croissants?|hash ?browns?|coffee|espresso|sausage|decaf))\y'
        or t ~ '\y(no|not any|zero) (donuts?|bagels?|munchkins?|croissants?|hash ?browns?|bacon|sausage|decaf|oat milk|almond milk)\y'
        or t ~ '\y(did|do|does)(n''t|nt| not) (even )?have (any|what|anything|donuts?|bagels?|enough)\y'
        or t ~ '\y(never|rarely|hardly ever) (ha(ve|s|d)) (any|what|anything|donuts?|bagels?|enough)\y'
        or t ~ '\y(barely|hardly|hardly had|barely had) any (donuts?|bagels?|selection|left)\y'
        or t ~ '\yempty (shelves|shelf|racks?|case|trays?)\y'
        or t ~ '\y(no|limited|poor|small|terrible) (donut )?selection\y'),
      (6, 'money', t ~ '\y(overcharg\w*|overpriced|expensive|prices?|pricey|pricing|rip ?offs?|ripped off|refund\w*|receipts?|scam\w*|waste of money|wasted? my money)\y'
        or t ~ '\ycharg(e|ed|es|ing) (me |us |you |my card |extra )*(twice|extra|double|for|more|full|\$?\d+)\y'
        or t ~ '\ydouble charged\y'),
      (7, 'app', t ~ '\y(app|apps|coupons?|rewards?|points|perks|gift ?cards?|promo|promos|promotions?|door ?dash|uber ?eats|grub ?hub)\y'
        or t ~ '\ymobile\y'
        or t ~ '\y(order(ed|s|ing)? ahead|online orders?|ordered online|order online|ordering online)\y'),
      (8, 'clean', t ~ '\y(dirty|dirtiest|filthy|unclean|sticky|messy|unsanitary|unhygienic|hygiene|sanitary|smell(s|ed|y)?|stinks?|stunk|roach(es)?|cockroach(es)?|flies|gnats?|gloves?|overflowing|bathrooms?|restrooms?|toilets?)\y'
        or t ~ '\yhealth (department|code|codes|inspector|inspection|hazard)\y'
        or t ~ '\ywash(ed|ing)? (their |her |his |your )?hands\y'
        or t ~ '\yhairs? in\y'
        or t ~ '\y(needs?|needed|never|not|isn''t|wasn''t|wipe|nobody) (to be |very |a good |been |being |be )*(clean|cleaned|cleaning|wiped)\y'
        or t ~ '\ytrash (cans?|everywhere|all over|on the|bags?)\y'),
      (9, 'hours', t ~ '\yclos(ed|es|e|ing) (early|earlier|before|an hour|half an hour|\d+|at \d+|down early)\y'
        or t ~ '\y(was|were|are|is|they''re|lobby|doors?|dining room|inside|drive[ -]?th(ru|rough)) (is |was |are |still |already |always |just |been )*(closed|locked)\y'
        or t ~ '\y(says?|said|saying|supposed to be|should be|google says) (that )?(they''re |they are |it''s |it is |they were |you''re |you are )?open\y'
        or t ~ '\y(refus(ed|e|es|ing) (to )?(serve|service|open|let)|turned (us|me|people|customers) away|locked (the )?doors?|wouldn''t (serve|let (us|me) in|open)|not open|wasn''t open|weren''t open|aren''t open)\y')
    ) v(n, k, hit) where v.hit)
  else (select coalesce(array_agg(v.k order by v.n), '{}') from x, lateral (values
      (0, 'people', t ~ '\y(friendly|friendliest|polite|helpful|welcoming|courteous|respectful|pleasant|smil(e|es|ing)|nice|nicest|kindness|professional)\y'
        or t ~ '\ykind(?! of)\y'
        or t ~ '\y(great|excellent|good|amazing|best|awesome|wonderful|fantastic|outstanding) (customer )?service\y'
        or t ~ '\yservice (here )?(is|was) (so |very |really |always |just |the |pretty )*(good|great|amazing|excellent|awesome|best|fantastic|outstanding)\y'
        or t ~ '\y(great|amazing|wonderful|awesome|best|excellent) (staff|team|crew|employees|workers|people)\y'),
      (1, 'order', t ~ '\y(orders?|drinks?|coffee|food|it|everything) (is |was |are |were |has been |comes out |came out |comes )?(always |made |perfectly )*(right|correct|correctly|accurate)\y'
        or t ~ '\y(get|gets|got|getting|make|makes|made) (it|my order|my orders|my drink|my coffee|our order|the order|everything|orders|them) (right|correct|correctly|perfect|perfectly)\y'
        or t ~ '\y(accurate|accuracy)\y'),
      (2, 'wait', t ~ '\yfast(?! food)\y'
        or t ~ '\y(faster|fastest|quick|quicker|quickly|quickest|speedy|prompt|promptly|efficient|efficiently|in and out|no wait|never a wait|no line)\y'),
      (3, 'food', t ~ '\y(fresh|freshest|freshly|delicious|tasty|yummy|yum)\y'
        or t ~ '\y(food|donuts?|bagels?|munchkins?|muffins?|sandwich|sandwiches|breakfast|everything|hash ?browns?) (is|are|was|were|tastes?) (always |so |very |really |pretty )*(good|great|amazing|excellent|hot|perfect|awesome|the best|on point)\y'
        or t ~ '\y(good|great|best|amazing|excellent|favorite|awesome) (food|donuts?|bagels?|munchkins?|sandwich|sandwiches|breakfast)\y'),
      (4, 'drink', t ~ '\y(good|great|best|amazing|excellent|perfect|delicious|favorite|awesome) (iced |hot |cup of |cold )*(coffees?|drinks?|lattes?|matcha|refreshers?|tea|cappuccino)\y'
        or t ~ '\y(coffees?|drinks?|lattes?|refreshers?) (is|are|was|were|tastes?|comes? out) (always |so |very |really |pretty |made )*(good|great|amazing|excellent|perfect|perfectly|delicious|on point|the best|hot|fresh|awesome)\y'
        or t ~ '\ylove (the|their|my|this) (iced )?(coffees?|drinks?|lattes?)\y'),
      (5, 'out', t ~ '\y(well stocked|fully stocked|always stocked|(great|good|nice|wide|huge|best|large|big) (donut )?(selection|variety|assortment))\y'),
      (6, 'money', t ~ '\y(affordable|reasonabl[ey]|inexpensive|cheap|good value|great value)\y'
        or t ~ '\y(good|great|fair|decent|low|best) (price|prices|deals?)\y'),
      (7, 'app', t ~ '\y(app|apps|coupons?|rewards?|points|perks|gift ?cards?|mobile orders?|mobile ordering|order ahead|ordered ahead|order online)\y'),
      (8, 'clean', t ~ '\y(clean|cleanest|cleanliness|spotless|tidy|immaculate|well kept|well maintained)\y')
    ) v(n, k, hit) where v.hit)
  end
$function$;

revoke all on function public.gr_topics(text, integer) from public, anon, authenticated;
grant execute on function public.gr_topics(text, integer) to service_role;

-- One store's reading goes in here: the newest reviews as Google gave them, and Google's rating and count.
-- A review already on file is brought up to date; one that should be in this reading and isn't is marked gone, never removed.
create or replace function public.gr_ingest(p_code text, p_reviews jsonb, p_rating numeric, p_count integer, p_at timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  n integer := case when jsonb_typeof(p_reviews) = 'array' then jsonb_array_length(p_reviews) else 0 end;
  p public.gr_places; v_first boolean; v_old timestamptz; v_new integer; v_rep integer; v_back integer; v_miss text[]; v_gone integer := 0; v_note text; v_in jsonb;
begin
  select * into p from public.gr_places x where x.code = p_code and x.place_id is not null;
  if p.code is null then return jsonb_build_object('ok', false, 'why', 'no listing for that store'); end if;
  -- an empty answer for a store that has reviews is a bad answer, not a store that lost them all
  if n = 0 and (coalesce(p_count, 0) > 0 or exists (select 1 from public.gr_reviews r where r.code = p_code)) then
    update public.gr_places set last_try_at = p_at, last_error = 'the answer held no reviews' where code = p_code;
    return jsonb_build_object('ok', false, 'why', 'the answer held no reviews');
  end if;
  v_first := p.last_read_at is null;
  -- the answer, tidied, held in one value: no scratch table, so nothing is left behind and nothing has to be cleared, however often this runs in one go
  select coalesce(jsonb_agg(to_jsonb(q)), '[]') into v_in from (
    select distinct on (e->>'id') e->>'id' as id, (e->>'stars')::numeric::smallint as stars, nullif(btrim(e->>'body'), '') as body, nullif(btrim(e->>'body_en'), '') as body_en, (e->>'at')::timestamptz as at, (e->>'edited')::timestamptz as edited,
      nullif(e->>'who', '') as who, case when e->>'link' like 'https://www.google.com/%' then e->>'link' end as link, (e->>'photos')::integer as photos,
      (e->>'food')::numeric::smallint as food, (e->>'service')::numeric::smallint as service, (e->>'atmosphere')::numeric::smallint as atmosphere, nullif(btrim(e->>'reply'), '') as reply, (e->>'reply_at')::timestamptz as reply_at, nullif(e->>'reply_when', '') as reply_when
    from jsonb_array_elements(p_reviews) e where coalesce(e->>'id', '') <> '' and e->>'at' is not null and (e->>'stars')::numeric between 1 and 5) q;
  select min(i.at) into v_old from jsonb_to_recordset(v_in) as i(at timestamptz);
  select count(*) filter (where r.review_id is null), count(*) filter (where i.reply is not null and r.review_id is not null and r.reply is null), count(*) filter (where r.gone_at is not null)
    into v_new, v_rep, v_back from jsonb_to_recordset(v_in) as i(id text, reply text) left join public.gr_reviews r on r.review_id = i.id;
  insert into public.gr_reviews as r (review_id, code, stars, body, body_en, reviewed_at, edited_at, reviewer, link, photos, food, service, atmosphere, reply, reply_at, reply_when, reply_seen_at, topics, first_seen, last_seen)
  select i.id, p_code, i.stars, i.body, i.body_en, i.at, i.edited, i.who, i.link, i.photos, i.food, i.service, i.atmosphere, i.reply, i.reply_at, i.reply_when,
    case when i.reply is not null and not v_first then p_at end, public.gr_topics(coalesce(i.body_en, i.body), i.stars), p_at, p_at
  from jsonb_to_recordset(v_in) as i(id text, stars smallint, body text, body_en text, at timestamptz, edited timestamptz, who text, link text, photos integer, food smallint, service smallint, atmosphere smallint, reply text, reply_at timestamptz, reply_when text)
  on conflict (review_id) do update set stars = excluded.stars, body = excluded.body, body_en = excluded.body_en, reviewed_at = excluded.reviewed_at, edited_at = excluded.edited_at, reviewer = excluded.reviewer,
    link = coalesce(excluded.link, r.link), photos = excluded.photos, food = excluded.food, service = excluded.service, atmosphere = excluded.atmosphere, reply = excluded.reply,
    reply_at = coalesce(excluded.reply_at, case when excluded.reply is not null then r.reply_at end), reply_when = excluded.reply_when,
    reply_seen_at = case when excluded.reply is null then null when r.reply is null then p_at else r.reply_seen_at end, topics = excluded.topics, last_seen = p_at, gone_at = null
  where r.code = excluded.code;
  -- a reading holds the newest 100. Anything on file newer than its oldest should be in it; under 100, everything should
  select array_agg(r.review_id) into v_miss from public.gr_reviews r where r.code = p_code and r.gone_at is null and (n < 100 or r.reviewed_at > v_old) and not exists (select 1 from jsonb_to_recordset(v_in) as i(id text) where i.id = r.review_id);
  v_gone := coalesce(cardinality(v_miss), 0);
  if v_gone > greatest(3, n / 5) then v_note := v_gone || ' reviews were missing at once, which looks like a bad answer: none marked as gone'; v_gone := 0;
  elsif v_gone > 0 then update public.gr_reviews set gone_at = p_at where review_id = any (v_miss); end if;
  if p_rating between 1 and 5 then
    insert into public.gr_ratings as g (code, day, rating, reviews, read_at) values (p_code, (p_at at time zone 'America/Chicago')::date, p_rating, p_count, p_at)
      on conflict (code, day) do update set rating = excluded.rating, reviews = excluded.reviews, read_at = excluded.read_at where g.read_at <= excluded.read_at;
  end if;
  update public.gr_places set last_read_at = greatest(last_read_at, p_at), last_try_at = p_at, last_error = v_note,
    covered_from = case when v_first then v_old else covered_from end, whole = case when v_first then n < 100 else whole end where code = p_code;
  return jsonb_build_object('ok', true, 'store', p_code, 'read', n, 'new', v_new, 'new_replies', v_rep, 'gone', v_gone, 'back', v_back, 'note', v_note);
end
$function$;
revoke all on function public.gr_ingest(text, jsonb, numeric, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.gr_ingest(text, jsonb, numeric, integer, timestamptz) to service_role;

-- Whose turn it is: a third of the open listings a day, the longest unread first, and none that was read in the last two and a half days.
create or replace function public.gr_due(p_all boolean default false)
returns table (code text, place_id text)
language sql
stable security definer
set search_path to ''
as $function$
  select p.code, p.place_id from public.gr_places p
  where p.place_id is not null and not p.closed and (p_all or p.last_read_at is null or p.last_read_at < now() - interval '60 hours')
  order by p.last_read_at nulls first, p.last_try_at nulls first, p.code
  limit (select case when p_all then count(*) else ceil(count(*) / 3.0) end from public.gr_places q where q.place_id is not null and not q.closed)
$function$;
revoke all on function public.gr_due(boolean) from public, anon, authenticated;
grant execute on function public.gr_due(boolean) to service_role;
