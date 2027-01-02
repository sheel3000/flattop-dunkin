-- GUESTS > REVIEWS > GOOGLE PAGE. Additive: three tables, five functions, one timer, one name more in night_call's list.
-- Once a week the google-page function reads each store's own listing and the coffee places Google shows within 3 miles of it.
-- Kept: the listing's facts (open or closed, hours, phone, website, order link, kinds, stars, number of reviews, last post) and the names, stars, review counts and miles of at most twelve coffee places near by.
-- No rank: the same search gave one store #10 and then no place in the first 20, minutes apart. gp_ranks holds the first try (January 2, 2027) and is not read or added to.
-- Never kept: a review, a guest's name, a picture. About $0.03 a week (two questions a store at $0.00015). Nothing is ever posted to Google.
create table if not exists public.gp_pages (code text not null, day date not null, read_at timestamptz not null default now(), facts jsonb not null, primary key (code, day));
create table if not exists public.gp_ranks (code text not null, q text not null, day date not null, pos smallint, shown smallint not null, ahead jsonb not null default '[]', top jsonb not null default '[]', primary key (code, q, day));
create table if not exists public.gp_runs (id bigint generated always as identity primary key, at timestamptz not null default now(), asked integer, got integer, usd numeric, note text);
comment on table public.gp_pages is 'Each store''s own Google listing, one row a reading. Facts only, never a review.';
comment on table public.gp_ranks is 'Where a store comes up in Google Maps from its own door for a word. pos is empty when it was not among those shown.';
alter table public.gp_pages enable row level security; alter table public.gp_ranks enable row level security; alter table public.gp_runs enable row level security;
revoke all on public.gp_pages, public.gp_ranks, public.gp_runs from public, anon, authenticated; grant select, insert, update on public.gp_pages, public.gp_ranks, public.gp_runs to service_role;

create or replace function public.gp_due(p_n integer default 40) returns table (code text, place_id text, lat numeric, lng numeric) language sql stable security definer set search_path to 'public' as $fn$
  select g.code, g.place_id, g.lat, g.lng from gr_places g join ct_locations l on l.code = g.code left join lateral (select p.day d from gp_pages p where p.code = g.code and p.facts ? 'near' order by p.day desc limit 1) p on true
  where l.active and l.code <> '000000' and g.place_id is not null and g.lat is not null and g.lng is not null and (p.d is null or p.d <= (now() at time zone 'America/Chicago')::date - 6)
    and exists (select 1 from ct_sales_day s where s.location_code = g.code and s.net >= 100) order by p.d nulls first, g.code limit least(60, greatest(1, p_n)) $fn$;
create or replace function public.gp_save(p_page jsonb, p_ranks jsonb) returns void language plpgsql security definer set search_path to 'public' as $fn$
declare c text := p_page->>'code'; d date := (now() at time zone 'America/Chicago')::date;
begin
  if not exists (select 1 from gr_places g where g.code = c) then raise exception 'no such store'; end if;
  insert into gp_pages as t (code, day, facts) values (c, d, p_page - 'code') on conflict (code, day) do update set facts = excluded.facts, read_at = now();
  insert into gp_ranks as t (code, q, day, pos, shown, ahead, top) select c, r->>'q', d, (r->>'pos')::smallint, (r->>'of')::smallint, coalesce(r->'ahead', '[]'), coalesce(r->'top', '[]') from jsonb_array_elements(p_ranks) r where r->>'q' in ('coffee', 'breakfast')
    on conflict (code, q, day) do update set pos = excluded.pos, shown = excluded.shown, ahead = excluded.ahead, top = excluded.top;
end $fn$;
revoke all on function public.gp_due(integer), public.gp_save(jsonb, jsonb) from public, anon, authenticated; grant execute on function public.gp_due(integer), public.gp_save(jsonb, jsonb) to service_role;

do $do$
declare d text := pg_get_functiondef('public.night_call(text,jsonb,integer)'::regprocedure); a text := $a$'oracle-night', 'reviews-pull')$a$; b text := $b$'oracle-night', 'reviews-pull', 'google-page')$b$;
begin
  if position('google-page' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'the list was not found once'; end if;
  execute replace(d, a, b);
end $do$;
create or replace function public.gp_weekly() returns text language plpgsql security definer set search_path to 'public' as $fn$
begin
  if not exists (select 1 from gp_due(1)) then return 'nothing due'; end if;
  perform night_call('google-page', '{"n": 36}'::jsonb, 150000); return 'asked';
end $fn$;
revoke all on function public.gp_weekly() from public, anon, authenticated; grant execute on function public.gp_weekly() to service_role;

create or replace function public.google_page_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
#variable_conflict use_column
declare z date;
begin
  select max(day) into z from ct_hours_day;
  return (with p as materialized (select distinct on (code) code, day, read_at, facts from gp_pages order by code, day desc),
    -- what the registers rang up in each hour of each weekday, the last eight weeks without holidays
    d as materialized (select h.location_code c, h.day, extract(dow from h.day)::int w, h.hour h, sum(h.checks) n, sum(h.amount) s from ct_hours_day h where h.day > z - 56 and sched_holiday(h.day) is null group by 1, 2, 4),
    k as (select c, w, count(distinct day) days from d group by 1, 2), v as (select d.c, d.w, d.h, sum(n) / max(k.days) n, sum(s) / max(k.days) s, count(*) filter (where n > 0)::numeric / max(k.days) share from d join k on k.c = d.c and k.w = d.w where k.days >= 4 group by 1, 2, 3),
    g as (select p.code c, w, (p.facts->'hours'->(case when w = 0 then 7 else w end)::text) j from p cross join generate_series(0, 6) w), t as (select c, w, (j->>0)::numeric a, (j->>1)::numeric b from g where jsonb_typeof(j) = 'array' and jsonb_array_length(j) = 2),
    -- open and selling in an hour Google calls closed: 3 visits or more on an average day. And an hour Google calls open when the registers hardly ever ring
    sh as (select t.c, t.w, v.h, v.n, v.s from t join v on v.c = t.c and v.w = t.w where not (t.a = 0 and t.b = 24) and v.n >= 3 and (v.h + 1 <= t.a and v.h >= t.b - 24 or v.h >= t.b)),
    em as (select t.c, t.w, i.h from t join k on k.c = t.c and k.w = t.w and k.days >= 4 cross join generate_series(0, 23) i(h) left join v on v.c = t.c and v.w = t.w and v.h = i.h where i.h >= t.a and i.h + 1 <= t.b and coalesce(v.share, 0) <= 0.1)
    select jsonb_build_object('read_at', (select max(read_at) from p), 'from', z - 55, 'to', z, 'low', (select jsonb_build_array(count(*), count(reply_at)) from gr_reviews where stars <= 3 and gone_at is null and reviewed_at > now() - interval '90 days'),
      'pages', (select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'day', p.day) || p.facts order by p.code), '[]') from p),
      'shut', (select coalesce(jsonb_agg(jsonb_build_array(c, h, n, round(v, 1), round(s, 2)) order by c, h), '[]') from (select c, h, count(*) n, avg(n) v, avg(s) s from sh group by 1, 2 having count(*) >= 3) x),
      'empty', (select coalesce(jsonb_agg(jsonb_build_array(c, h, n) order by c, h), '[]') from (select c, h, count(*) n from em group by 1, 2 having count(*) >= 3) x),
      'unread', (select coalesce(jsonb_agg(l.code order by l.code), '[]') from ct_locations l where l.active and l.code <> '000000' and not exists (select 1 from p where p.code = l.code) and exists (select 1 from ct_sales_day s where s.location_code = l.code and s.net >= 100))));
end $fn$;
revoke all on function public.google_page_make() from public, anon, authenticated; grant execute on function public.google_page_make() to service_role;
create or replace function public.keep_google_page() returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare t timestamptz := clock_timestamp(); v jsonb := google_page_make(); ms integer := round(extract(epoch from clock_timestamp() - t) * 1000);
begin
  insert into kept_answers (k, answer, took_ms, made_at) values ('google_page', v, ms, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return jsonb_build_object('pages', jsonb_array_length(v->'pages'), 'shut', jsonb_array_length(v->'shut'), 'ms', ms);
end $fn$;
revoke all on function public.keep_google_page() from public, anon, authenticated; grant execute on function public.keep_google_page() to service_role;
create or replace function public.dunkin_google_page() returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true) || coalesce((select k.answer || jsonb_build_object('made_at', k.made_at) from kept_answers k where k.k = 'google_page'), jsonb_build_object('none', true));
end $fn$;
revoke all on function public.dunkin_google_page() from public, anon; grant execute on function public.dunkin_google_page() to authenticated, service_role;
-- 8:31 AM Central each day: the hours are held against the newest register days, and Sunday's reading is picked up
select cron.schedule('kept-google-page', '31 13,14 * * *', 'select public.keep_google_page()');
-- Sundays, 5:20 to 5:40 AM Central in winter: six short runs of about 30 stores, and a run with nothing due asks nothing
select cron.schedule('google-page', '20,24,28,32,36,40 11 * * 0', 'select public.gp_weekly()');
