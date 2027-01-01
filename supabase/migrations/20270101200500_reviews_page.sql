-- Google reviews, part 2: what the pages read and the one thing they write. Additive: five new functions.
-- Members only, in the usual way: security definer, a fixed search_path, {"allowed": false} for anyone else, nothing for public or anon.
-- A store closed on Google, or one with no sure listing, is in no number here; dunkin_reviews('overview') names them with the reason.

-- p_what: 'overview' (every store: ratings, stars by month and week, topics, replies, readings, all by store so the page can add up any group)
--         'store'    (one store in a few numbers, for its page)
create or replace function public.dunkin_reviews(p_what text, p_store text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
declare d date := (now() at time zone 'America/Chicago')::date; v_from date; v_mon date := date_trunc('week', now() at time zone 'America/Chicago')::date;
begin
  if auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_what = 'overview' then
    -- the first whole month in which every store read has all of its reviews on file. A store whose whole history is on file holds nothing back
    select coalesce(max((date_trunc('month', p.covered_from at time zone 'America/Chicago') + interval '1 month')::date), date_trunc('month', d)::date) into v_from
      from public.gr_places p where p.last_read_at is not null and not p.closed and not p.whole;
    return (with pl as (select * from public.gr_places p where p.place_id is not null and not p.closed),
      r as (select x.code, x.stars, x.topics, x.reply, x.reply_at, x.reply_seen_at, x.reviewed_at, x.gone_at, (x.reviewed_at at time zone 'America/Chicago')::date as day from public.gr_reviews x join pl on pl.code = x.code),
      live as (select * from r where r.gone_at is null),
      lr as (select distinct on (g.code) g.code, g.rating, g.reviews, g.day from public.gr_ratings g join pl on pl.code = g.code order by g.code, g.day desc)
      select jsonb_build_object('allowed', true, 'today', d, 'from', v_from,
        'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', pl.code, 'rating', lr.rating, 'count', lr.reviews, 'read', pl.last_read_at, 'whole', pl.whole, 'since', (pl.covered_from at time zone 'America/Chicago')::date, 'place', pl.place_id) order by pl.code), '[]') from pl left join lr on lr.code = pl.code),
        'left_out', (select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'why', case when p.closed then 'Google says this store is permanently closed.' else p.proof end, 'closed', p.closed) order by p.code), '[]') from public.gr_places p where p.place_id is null or p.closed),
        -- [store, month, one star .. five stars]
        'months', (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.m, q.a, q.b, q.c, q.d, q.e) order by q.m, q.code), '[]') from (select l.code, to_char(l.day, 'YYYY-MM') m, count(*) filter (where l.stars = 1) a, count(*) filter (where l.stars = 2) b, count(*) filter (where l.stars = 3) c, count(*) filter (where l.stars = 4) d, count(*) filter (where l.stars = 5) e from live l where l.day >= v_from group by 1, 2) q),
        -- [store, the Monday, one star .. five stars], this week and the 25 before it
        'weeks', (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.w, q.a, q.b, q.c, q.d, q.e) order by q.w, q.code), '[]') from (select l.code, date_trunc('week', l.day)::date w, count(*) filter (where l.stars = 1) a, count(*) filter (where l.stars = 2) b, count(*) filter (where l.stars = 3) c, count(*) filter (where l.stars = 4) d, count(*) filter (where l.stars = 5) e from live l where l.day >= greatest(v_mon - 175, v_from) group by 1, 2) q),
        -- [store, reviews in the last 30 days, one and two stars in them, the same for 90 days, the last 182 days: reviews, stars added up, one and two stars; the 182 days before: the same three]
        'spans', (select coalesce(jsonb_agg(jsonb_build_array(q.code, n30, low30, n90, low90, n182, s182, low182, n364, s364, low364) order by q.code), '[]') from (select l.code,
            count(*) filter (where l.day > d - 30) n30, count(*) filter (where l.day > d - 30 and l.stars <= 2) low30, count(*) filter (where l.day > d - 90) n90, count(*) filter (where l.day > d - 90 and l.stars <= 2) low90,
            count(*) filter (where l.day > d - 182) n182, coalesce(sum(l.stars) filter (where l.day > d - 182), 0) s182, count(*) filter (where l.day > d - 182 and l.stars <= 2) low182,
            count(*) filter (where l.day <= d - 182) n364, coalesce(sum(l.stars) filter (where l.day <= d - 182), 0) s364, count(*) filter (where l.day <= d - 182 and l.stars <= 2) low364
          from live l where l.day > d - 364 and l.day >= v_from group by 1) q),
        -- [store, topic, in 1 to 3 star reviews: 90 days, the 90 before, 364 days; in 4 and 5 star reviews: the same three]. 'other' is a low review with words that no rule caught
        'topics', (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.t, q.l90, q.lw, q.l364, q.h90, q.hw, q.h364) order by q.code, q.t), '[]') from (select l.code, t.t,
            count(*) filter (where l.stars <= 3 and l.day > d - 90) l90, count(*) filter (where l.stars <= 3 and l.day > d - 180 and l.day <= d - 90) lw, count(*) filter (where l.stars <= 3) l364,
            count(*) filter (where l.stars > 3 and l.day > d - 90) h90, count(*) filter (where l.stars > 3 and l.day > d - 180 and l.day <= d - 90) hw, count(*) filter (where l.stars > 3) h364
          from live l cross join lateral unnest(l.topics) t(t) where l.day > d - 364 and l.day >= v_from group by 1, 2) q),
        -- [store, replies on file, reviews in the last 364 days, replies to those, one to three star reviews in the last 90 days, replies to those]
        'replies', (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.a, q.n, q.b, q.ln, q.lb) order by q.code), '[]') from (select l.code, count(*) filter (where l.reply is not null) a, count(*) filter (where l.day > d - 364) n, count(*) filter (where l.day > d - 364 and l.reply is not null) b,
            count(*) filter (where l.day > d - 90 and l.stars <= 3) ln, count(*) filter (where l.day > d - 90 and l.stars <= 3 and l.reply is not null) lb from live l group by 1) q),
        -- how long a reply took, where that is known: the reply's own date, or the reading that first showed it
        'reply_days', (select jsonb_build_object('n', count(*), 'median', percentile_cont(0.5) within group (order by extract(epoch from (coalesce(l.reply_at, l.reply_seen_at) - l.reviewed_at)) / 86400)) from live l where l.reply is not null and coalesce(l.reply_at, l.reply_seen_at) >= l.reviewed_at),
        -- [store, month, Google's rating and count at the last reading in it]
        'kept', (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.m, q.rating, q.reviews) order by q.m, q.code), '[]') from (select distinct on (g.code, to_char(g.day, 'YYYY-MM')) g.code, to_char(g.day, 'YYYY-MM') m, g.rating, g.reviews from public.gr_ratings g join pl on pl.code = g.code where g.day > d - 730 order by g.code, to_char(g.day, 'YYYY-MM'), g.day desc) q),
        'kept_from', (select min(g.day) from public.gr_ratings g),
        'on_file', (select jsonb_build_object('reviews', count(*), 'words', count(*) filter (where x.body is not null), 'first', min(x.reviewed_at), 'last', max(x.reviewed_at), 'gone', count(*) filter (where x.gone_at is not null)) from public.gr_reviews x),
        'runs', (select coalesce(jsonb_agg(jsonb_build_object('at', q.started_at, 'done', q.finished_at, 'status', q.status, 'asked', q.asked, 'got', q.got, 'new', q.new_reviews, 'note', q.note) order by q.started_at desc), '[]') from (select * from public.gr_runs order by started_at desc limit 12) q),
        'timer', (select coalesce(bool_or(j.active), false) from cron.job j where j.jobname = 'reviews-read'),
        'behind', (select count(*) from pl where pl.last_read_at is null or pl.last_read_at < now() - interval '5 days')));
  elsif p_what = 'store' then
    if p_store is null then return jsonb_build_object('allowed', true, 'store', null); end if;
    return (with p as (select * from public.gr_places x where x.code = p_store), r as (select x.*, (x.reviewed_at at time zone 'America/Chicago')::date as day from public.gr_reviews x where x.code = p_store and x.gone_at is null)
      select jsonb_build_object('allowed', true, 'store', p_store, 'listed', exists (select 1 from p where p.place_id is not null), 'closed', (select p.closed from p), 'why', (select p.proof from p where p.place_id is null), 'read', (select p.last_read_at from p),
        'rating', (select g.rating from public.gr_ratings g where g.code = p_store order by g.day desc limit 1), 'count', (select g.reviews from public.gr_ratings g where g.code = p_store order by g.day desc limit 1),
        -- one to five stars in the last 182 days
        'stars', (select jsonb_agg((select count(*) from r where r.stars = s and r.day > d - 182) order by s) from generate_series(1, 5) s),
        'low30', (select count(*) from r where r.stars <= 2 and r.day > d - 30), 'n30', (select count(*) from r where r.day > d - 30),
        'topics', (select coalesce(jsonb_agg(jsonb_build_array(q.t, q.n) order by q.n desc, q.t), '[]') from (select t.t, count(*) n from r cross join lateral unnest(r.topics) t(t) where r.stars <= 3 and r.day > d - 182 group by 1 order by 2 desc limit 4) q),
        'waiting', (select count(*) from r left join public.gr_work w on w.review_id = r.review_id where r.stars <= 3 and r.day > d - 90 and r.reply is null and coalesce(w.state, 'new') in ('new', 'drafted'))));
  elsif p_what = 'links' then
    -- what else we hold for each store over the same 364 days, to lay next to its low stars: [store, days with sales, checks, hours worked, middle day's seconds on the kitchen screen in the last 92 days]
    return (with pl as (select p.code from public.gr_places p where p.place_id is not null and not p.closed),
      s as (select x.location_code c, count(*) days, sum(x.checks) checks from public.ct_sales_day x where x.day > d - 364 and x.net > 0 group by 1),
      l as (select x.location_code c, sum(x.reg_hours + x.ot_hours) hours from public.ct_labor_day x where x.day > d - 364 group by 1),
      k as (select x.location_code c, percentile_cont(0.5) within group (order by x.speed_hours) * 3600 secs, count(*) n from public.orc_store_day x where x.day > d - 92 and x.speed_hours > 0 group by 1)
      select jsonb_build_object('allowed', true, 'rows', coalesce(jsonb_agg(jsonb_build_array(pl.code, s.days, s.checks, round(l.hours), case when k.n >= 28 then round(k.secs::numeric) end) order by pl.code), '[]')) from pl left join s on s.c = pl.code left join l on l.c = pl.code left join k on k.c = pl.code);
  end if;
  return jsonb_build_object('allowed', true, 'error', 'unknown question');
end
$function$;

-- The reviews themselves, newest first, with what we have done about each. state: 'waiting' (new or drafted), 'new', 'drafted', 'answered', 'no reply', 'gone', 'all'.
-- A review Google shows a reply to is answered, whatever we wrote down. counts holds how many there are in each state under the other filters.
create or replace function public.dunkin_review_list(p_codes text[] default null, p_stars integer[] default null, p_topic text default null, p_state text default 'all', p_days integer default null, p_words boolean default false, p_limit integer default 20, p_offset integer default 0, p_id text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
declare d date := (now() at time zone 'America/Chicago')::date;
begin
  if auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return (with r as (
      select x.*, w.note as w_note, w.draft as w_draft, w.updated_at as w_at, w.updated_by as w_by, case when x.reply is not null then 'answered' else coalesce(w.state, 'new') end as st
      from public.gr_reviews x join public.gr_places p on p.code = x.code and not p.closed left join public.gr_work w on w.review_id = x.review_id
      where (p_id is null or x.review_id = p_id) and (p_codes is null or x.code = any (p_codes)) and (p_stars is null or x.stars = any (p_stars))
        and (p_topic is null or p_topic = any (x.topics) or (p_topic = 'other' and x.body is not null and cardinality(x.topics) = 0))
        and (p_days is null or (x.reviewed_at at time zone 'America/Chicago')::date > d - p_days) and (not coalesce(p_words, false) or x.body is not null)),
    f as (select * from r where case p_state when 'all' then r.gone_at is null when 'gone' then r.gone_at is not null when 'waiting' then r.gone_at is null and r.st in ('new', 'drafted') else r.gone_at is null and r.st = p_state end),
    pg as (select * from f order by f.reviewed_at desc, f.review_id limit least(greatest(coalesce(p_limit, 20), 1), 100) offset greatest(coalesce(p_offset, 0), 0))
    select jsonb_build_object('allowed', true, 'total', (select count(*) from f),
      'counts', (select jsonb_build_object('all', count(*) filter (where r.gone_at is null), 'new', count(*) filter (where r.gone_at is null and r.st = 'new'), 'drafted', count(*) filter (where r.gone_at is null and r.st = 'drafted'), 'answered', count(*) filter (where r.gone_at is null and r.st = 'answered'), 'no reply', count(*) filter (where r.gone_at is null and r.st = 'no reply'), 'gone', count(*) filter (where r.gone_at is not null)) from r),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.review_id, 'code', pg.code, 'stars', pg.stars, 'body', coalesce(pg.body_en, pg.body), 'translated', pg.body_en is not null, 'at', pg.reviewed_at, 'who', pg.reviewer, 'link', pg.link, 'photos', pg.photos,
          'topics', to_jsonb(pg.topics), 'reply', pg.reply, 'reply_at', coalesce(pg.reply_at, pg.reply_seen_at), 'reply_when', pg.reply_when, 'gone', pg.gone_at, 'state', pg.st, 'by_google', pg.reply is not null, 'note', pg.w_note, 'draft', pg.w_draft, 'changed', pg.w_at,
          'by', case when pg.w_by is null then null when pg.w_by = auth.uid() then 'you' else coalesce((select split_part(u.email, '@', 1) from auth.users u where u.id = pg.w_by), 'another member') end) order by pg.reviewed_at desc, pg.review_id), '[]') from pg)));
end
$function$;

-- The only thing the pages write: our own state, note and draft for one review. Nothing is ever sent to Google from here.
-- p_seen is when the page last saw this row change; if somebody else changed it since, nothing is written and the newer row is handed back.
create or replace function public.dunkin_review_save(p_id text, p_state text, p_note text default null, p_draft text default null, p_seen timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare w public.gr_work; v_reply text; v_note text := nullif(btrim(p_note), ''); v_draft text := nullif(btrim(p_draft), ''); v_what text[]; v_found boolean;
begin
  if auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select true, r.reply into v_found, v_reply from public.gr_reviews r where r.review_id = p_id;
  if v_found is null then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'review'); end if;
  if p_state is null or p_state not in ('new', 'drafted', 'answered', 'no reply') then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'state'); end if;
  if length(coalesce(v_note, '')) > 1000 or length(coalesce(v_draft, '')) > 4000 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'too long'); end if;
  if p_state = 'drafted' and v_draft is null then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'no draft'); end if;
  if v_reply is not null and p_state <> 'answered' then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'google has a reply'); end if;
  select * into w from public.gr_work x where x.review_id = p_id for update;
  if w.review_id is not null and w.updated_at is distinct from p_seen then
    return jsonb_build_object('allowed', true, 'saved', false, 'why', 'changed', 'state', w.state, 'note', w.note, 'draft', w.draft, 'changed', w.updated_at);
  end if;
  v_what := array_remove(array[case when coalesce(w.state, 'new') <> p_state then 'state' end, case when w.note is distinct from v_note then 'note' end, case when w.draft is distinct from v_draft then 'draft' end], null);
  if cardinality(v_what) = 0 then return jsonb_build_object('allowed', true, 'saved', true, 'same', true, 'state', coalesce(w.state, 'new'), 'note', w.note, 'draft', w.draft, 'changed', w.updated_at, 'by', 'you'); end if;
  insert into public.gr_work as g (review_id, state, note, draft, updated_at, updated_by) values (p_id, p_state, v_note, v_draft, clock_timestamp(), auth.uid())
    on conflict (review_id) do update set state = excluded.state, note = excluded.note, draft = excluded.draft, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    where g.updated_at is not distinct from p_seen
    returning * into w;
  if not found then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'changed'); end if;
  insert into public.gr_work_log (review_id, by_user, was, state, changed) select p_id, auth.uid(), (select l.state from public.gr_work_log l where l.review_id = p_id order by l.id desc limit 1), p_state, v_what;
  return jsonb_build_object('allowed', true, 'saved', true, 'state', w.state, 'note', w.note, 'draft', w.draft, 'changed', w.updated_at, 'by', 'you');
end
$function$;

-- One review's history: who changed it and when
create or replace function public.dunkin_review_history(p_id text)
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
  select case when auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else jsonb_build_object('allowed', true, 'rows', (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'was', coalesce(l.was, 'new'), 'state', l.state, 'changed', to_jsonb(l.changed), 'by', case when l.by_user = auth.uid() then 'you' else coalesce((select split_part(u.email, '@', 1) from auth.users u where u.id = l.by_user), 'another member') end) order by l.id desc), '[]') from (select * from public.gr_work_log x where x.review_id = p_id order by x.id desc limit 50) l)) end
$function$;

revoke all on function public.dunkin_reviews(text, text), public.dunkin_review_list(text[], integer[], text, text, integer, boolean, integer, integer, text), public.dunkin_review_save(text, text, text, text, timestamptz), public.dunkin_review_history(text) from public, anon;
grant execute on function public.dunkin_reviews(text, text), public.dunkin_review_list(text[], integer[], text, text, integer, boolean, integer, integer, text), public.dunkin_review_save(text, text, text, text, timestamptz), public.dunkin_review_history(text) to authenticated;
