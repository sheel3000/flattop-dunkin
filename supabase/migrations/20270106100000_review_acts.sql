-- What to fix at each store, from its Google reviews. Counting only: no language model, no calls outside, and no words of a review, no guest's name and no employee's name leave these functions. See docs/products/reviewactions.md.
-- A complaint is a review of 1 or 2 stars that one of the topic rules (gr_topics) caught. One review can count in two topics. The day is the day on the review, Central time, as on the other review pages.
--   c    complaints about it in the last 30 days       c7  in the last 7       m  in the 30 days before those 30       p  in the 90 days before those 30
--   clear  two or more in 30 days, or one in 30 days and three or more in the 120 days together. One complaint alone is not a pattern: it is handed over as not clear
--   st   new: none in the 90 days before. worse: one and a half more than its own usual month (p / 3) and half as many again. better: the same the other way round. Else same. Only said of a clear one
--   less   stores with fewer of these complaints in the same 30 days. mid: the middle store's number
--   talk   complaints about people pile up: three or more in 30 days, or five or more in 90 with one of them in the last 30, and above the middle store. Spread evenly over the stores, about one store would reach the first by luck, and under one the second.
--          rows: when each was written, in the store's own time (Indiana and Michigan are an hour ahead of Illinois), and says: 'name' when the guest names somebody, 'job' when the guest says what job it was. Never who.
--   week, month   the first clear thing to fix as of 7 and 30 days ago, and what came after. From the record the page kept that morning (review_acts_kept); before there was one, worked out from the dates on the reviews by the same rules
-- Additive: one table, six functions, no change to anything that exists.

create table if not exists public.review_acts_kept (
  day date not null, code text not null, topic text, n smallint not null default 0, low smallint not null default 0, reviews smallint not null default 0, made_at timestamptz not null default now(), primary key (day, code));
comment on table public.review_acts_kept is 'The first thing to fix at each store, as the page said it each morning. topic is null where nothing was clear. n of reviews in 30 days, low with 1 or 2 stars. Counts only.';
alter table public.review_acts_kept enable row level security; revoke all on public.review_acts_kept from public, anon, authenticated;

-- Does a guest point at one person? Only a true or false word comes back, never the text
create or replace function public.gr_says(p_body text) returns text language sql immutable set search_path to '' as $$
  select case when p_body ~ '\m([Nn]amed|[Nn]ame is|[Nn]ame was|[Nn]ame''s|[Nn]ame ?tag|[Cc]alled) [A-Z][a-z]+' or p_body ~* '\m(her|his|employee|manager|worker|cashier)(''s)? name\M'
      or p_body ~ '\m([Mm]anager|[Cc]ashier|[Ee]mployee|[Ww]orker|[Ll]ady|[Gg]uy|[Gg]irl|[Ww]oman|[Mm]an|[Bb]arista|[Ss]upervisor),? (?!Dunkin|Google|The|She|He|They|And|But|I|We|Was|Is|At|In|On|Who|That|This|When|Then|So|My|Very|Not|No|Never|Said|Told|Asked)[A-Z][a-z]{2,}' then 'name'
    when p_body ~* '\m(managers?|supervisor|shift lead(er)?|cashiers?|barista)\M' or p_body ~* '\m(at|in|on|behind|by|working) the (drive[ -]?(thru|through) )?(window|register|counter|speaker|headset)\M' then 'job' end $$;
revoke all on function public.gr_says(text) from public, anon, authenticated; grant execute on function public.gr_says(text) to service_role;

-- Every store's topics as of a day. rk 1 is the first thing to fix: clear ones first, then most complaints in 30 days, then most in the 120
create or replace function public.review_acts_at(p_day date) returns table (code text, topic text, c7 int, c int, m int, p int, clear boolean, st text, rk int) language sql stable security definer set search_path to 'public' as $$
  with t as (select r.code, u.t, count(*) filter (where d.ago < 7)::int c7, count(*) filter (where d.ago < 30)::int c, count(*) filter (where d.ago between 30 and 59)::int m, count(*) filter (where d.ago >= 30)::int p
      from gr_reviews r join gr_places g on g.code = r.code and g.place_id is not null and not g.closed and g.last_read_at is not null cross join lateral (select p_day - (r.reviewed_at at time zone 'America/Chicago')::date as ago) d cross join lateral unnest(r.topics) u(t)
      where r.stars <= 2 and r.gone_at is null and r.reviewed_at > p_day - 122 and d.ago between 0 and 119 group by 1, 2),
  k as (select t.*, t.c >= 2 or (t.c = 1 and t.c + t.p >= 3) ok from t where t.c > 0)
  select k.code, k.t, k.c7, k.c, k.m, k.p, k.ok, case when k.p = 0 then 'new' when k.c - k.p / 3.0 >= 1.5 and k.c >= k.p / 2.0 then 'worse' when k.p / 3.0 - k.c >= 1.5 and k.c <= k.p / 4.5 then 'better' else 'same' end,
    (row_number() over (partition by k.code order by k.ok desc, k.c desc, k.p desc, array_position(array['people', 'order', 'wait', 'food', 'drink', 'out', 'money', 'app', 'clean', 'hours'], k.t)))::int from k $$;
revoke all on function public.review_acts_at(date) from public, anon, authenticated; grant execute on function public.review_acts_at(date) to service_role;

create or replace function public.review_acts_make(p_day date) returns jsonb language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  with pl as materialized (select g.code, (g.last_read_at at time zone 'America/Chicago')::date read, case when l.state in ('IN', 'MI') then 'America/New_York' else 'America/Chicago' end tz from gr_places g left join ct_locations l on l.code = g.code where g.place_id is not null and not g.closed and g.last_read_at is not null),
    r as materialized (select r.review_id, r.code, r.stars, r.topics, r.body is not null w, r.reviewed_at at time zone pl.tz loc, p_day - (r.reviewed_at at time zone 'America/Chicago')::date ago,
        case when r.stars <= 2 and 'people' = any (r.topics) and r.reviewed_at > p_day - 32 then gr_says(coalesce(r.body_en, r.body)) end says from gr_reviews r join pl on pl.code = r.code where r.gone_at is null and r.reviewed_at > p_day - 122),
    n as materialized (select pl.code, pl.read, count(r.*) filter (where ago < 7) n7, count(r.*) filter (where ago < 7 and stars <= 2) l7, count(r.*) filter (where ago < 30) n30, count(r.*) filter (where ago < 30 and stars <= 2) l30, count(r.*) filter (where ago < 30 and stars <= 2 and w) w30, count(r.*) filter (where ago < 90 and stars >= 4) g90,
        count(r.*) filter (where ago < 30 and stars <= 2 and 'people' = any (topics)) p30, count(r.*) filter (where ago < 90 and stars <= 2 and 'people' = any (topics)) p90 from pl left join r on r.code = pl.code and r.ago >= 0 group by 1, 2),
    a as materialized (select * from review_acts_at(p_day)),
    ks as (select unnest(array['people', 'order', 'wait', 'food', 'drink', 'out', 'money', 'app', 'clean', 'hours']) k),
    mid as (select ks.k, percentile_cont(0.5) within group (order by coalesce(a.c, 0)) v from ks cross join pl left join a on a.code = pl.code and a.topic = ks.k group by 1),
    pmid as (select percentile_cont(0.5) within group (order by p30) v30, percentile_cont(0.5) within group (order by p90) v90 from n),
    act as (select a.code, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', a.topic, 'c7', a.c7, 'c', a.c, 'm', a.m, 'p', a.p, 'clear', case when a.clear then true end, 'st', case when a.clear then a.st end, 'less', (select count(*) from pl) - (select count(*) from a b where b.topic = a.topic and b.c >= a.c))) order by a.rk) j from a group by 1),
    pr as (select distinct on (q.code) q.code, q.k, q.n from (select r.code, u.k, count(*) n from r cross join lateral unnest(r.topics) u(k) where r.stars >= 4 and r.ago between 0 and 89 group by 1, 2) q order by q.code, q.n desc, q.k),
    sa as (select r.code, jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', r.review_id, 'at', to_char(r.loc, 'YYYY-MM-DD"T"HH24:MI'), 'says', r.says)) order by r.loc desc) j, bool_or(r.says is not null) said from r where r.stars <= 2 and 'people' = any (r.topics) and r.ago between 0 and 29 group by 1),
    -- a week ago and a month ago: the record if there is one, else the same rules on the reviews up to that day
    was as (select q.d, q.code, q.topic, q.n, q.reviews, q.kept from (
        select p_day - k.day d, k.code, k.topic, k.n::int n, k.reviews::int reviews, true kept from review_acts_kept k where k.day in (p_day - 7, p_day - 30)
        union all select v.d, x.code, x.topic, x.c, (select count(*)::int from r where r.code = x.code and r.ago between v.d and v.d + 29), false from (values (7), (30)) v(d) cross join lateral review_acts_at(p_day - v.d) x where x.rk = 1 and x.clear and not exists (select 1 from review_acts_kept k where k.day = p_day - v.d)) q where q.topic is not null),
    wa as (select was.*, coalesce(a.c7, 0) c7, coalesce(a.c, 0) c from was left join a on a.code = was.code and a.topic = was.topic)
  select jsonb_build_object('allowed', true, 'day', p_day, 'mid', (select jsonb_object_agg(k, v) from mid), 'mid_people', (select jsonb_build_array(v30, v90) from pmid), 'kept_from', (select min(day) from review_acts_kept),
    'left_out', (select coalesce(jsonb_agg(g.code order by g.code), '[]') from gr_places g where g.place_id is null or g.closed or g.last_read_at is null),
    'stores', (select coalesce(jsonb_object_agg(n.code, jsonb_strip_nulls(jsonb_build_object('read', n.read, 'n7', n.n7, 'l7', n.l7, 'n30', n.n30, 'l30', n.l30, 'w30', n.w30, 'g90', n.g90, 'acts', coalesce(act.j, '[]'), 'praise', case when pr.n >= 2 then jsonb_build_array(pr.k, pr.n) end,
        'talk', case when (n.p30 >= 3 or (n.p90 >= 5 and n.p30 >= 1)) and (n.p30 > pmid.v30 or n.p90 > pmid.v90) then jsonb_build_object('n', n.p30, 'n90', n.p90, 'rows', sa.j) end,
        'said', case when sa.said and not ((n.p30 >= 3 or (n.p90 >= 5 and n.p30 >= 1)) and (n.p30 > pmid.v30 or n.p90 > pmid.v90)) then sa.j end,
        'week', (select jsonb_build_object('k', w.topic, 'n', w.n, 'of', w.reviews, 'since', w.c7, 'kept', w.kept) from wa w where w.code = n.code and w.d = 7),
        'month', (select jsonb_build_object('k', w.topic, 'n', w.n, 'of', w.reviews, 'now', w.c, 'st', case when w.n - w.c >= 2 then 'better' when w.c - w.n >= 2 then 'worse' else 'same' end, 'kept', w.kept) from wa w where w.code = n.code and w.d = 30)))), '{}')
      from n cross join pmid left join act on act.code = n.code left join pr on pr.code = n.code left join sa on sa.code = n.code)) $$;
revoke all on function public.review_acts_make(date) from public, anon, authenticated; grant execute on function public.review_acts_make(date) to service_role;

-- Each morning: today's answer, and one row a store for the record. A day already on record is left as it was
create or replace function public.keep_review_acts() returns void language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); d date := (now() at time zone 'America/Chicago')::date; j jsonb;
begin
  insert into review_acts_kept (day, code, topic, n, low, reviews)
    select d, g.code, a.topic, coalesce(a.c, 0), x.low, x.n from gr_places g left join review_acts_at(d) a on a.code = g.code and a.rk = 1 and a.clear
      cross join lateral (select count(*) n, count(*) filter (where r.stars <= 2) low from gr_reviews r where r.code = g.code and r.gone_at is null and r.reviewed_at > d - 32 and d - (r.reviewed_at at time zone 'America/Chicago')::date between 0 and 29) x
      where g.place_id is not null and not g.closed and g.last_read_at is not null on conflict (day, code) do nothing;
  j := review_acts_make(d);
  insert into kept_answers (k, answer, took_ms, made_at) values ('review_acts', j, (extract(epoch from clock_timestamp() - t) * 1000)::int, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
end $$;
revoke all on function public.keep_review_acts() from public, anon, authenticated; grant execute on function public.keep_review_acts() to service_role;

-- What the pages read, members only. A store: its own part and what every card shares. None: every store. sched: the Sundays of this store's saved schedules that hold one of those reviews
create or replace function public.dunkin_review_acts(p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare j jsonb; v_at timestamptz; w jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer, made_at into j, v_at from kept_answers where k = 'review_acts';
  if j is null then return '{"allowed":true,"none":true}'::jsonb; end if;
  if p_store is not null then
    select coalesce(jsonb_agg(s.week_start order by s.week_start desc), '[]') into w from schedules s where s.location_code = p_store and s.week_start > (j->>'day')::date - 37 and jsonb_array_length(s.rows) > 0
      and exists (select 1 from jsonb_array_elements(coalesce(j->'stores'->p_store->'talk'->'rows', '[]')) e where left(e->>'at', 10)::date between s.week_start and s.week_start + 6);
    j := (j - 'stores' - 'left_out') || jsonb_build_object('stores', case when j->'stores' ? p_store then jsonb_build_object(p_store, j->'stores'->p_store) else '{}'::jsonb end, 'sched', w);
  end if;
  return j || jsonb_build_object('made_at', v_at);
end $$;
revoke all on function public.dunkin_review_acts(text) from public, anon; grant execute on function public.dunkin_review_acts(text) to authenticated, service_role;
