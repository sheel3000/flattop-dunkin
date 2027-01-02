-- SALES > DELIVERY > IS IT ON (and the store list). Additive: one table, three functions, one timer, one field more in dunkin_history.
-- 1. A store that has never rung up a sale is marked, so the app can leave it out of the store menu until it does.
-- 2. app_watch: is each store on DoorDash and Uber Eats, and is it switched on? Read only from our own registers (ct_addons_hour, ways 21 and 20). No app's site is read.
--      not_on  no order on an app in every day on file of the last 28 (14 days or more), at a store that has been open two weeks.
--      dark    a stretch of opening hours with no order where about 12 or more would have come. Orders come by chance, so the gap between two of them has a tail:
--              with 1,000 orders a day, gaps worth 8 happen by luck about 120 times a year across all stores, gaps worth 12 about twice. Checked on October 25 to December 31, 2026: one.
--      late    orders before 7 AM far under what stores of its state get for the same number of orders, in both halves of the days, at stores open by 5.
--      early   the same after 2 PM: star_apps(), the list Slow hours and the store plans already use.
do $do$
declare d text := pg_get_functiondef('public.dunkin_history()'::regprocedure); a text := $a$jsonb_build_object('code', code, 'name', name, 'city', city, 'state', state) order by name)$a$; b text := $b$jsonb_build_object('code', code, 'name', name, 'city', city, 'state', state, 'sold', exists (select 1 from ct_sales_day q where q.location_code = ct_locations.code and q.net >= 100)) order by name)$b$;
begin
  if position(b in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'the store list was not found once'; end if;
  execute replace(d, a, b);
end $do$;

create table if not exists public.app_watch_kept (day date primary key, made_at timestamptz not null default now(), took_ms integer, answer jsonb not null);
comment on table public.app_watch_kept is 'Sales > Delivery > Is it on: one answer a morning, by the last day on file. Service only, read through dunkin_app_watch().';
alter table public.app_watch_kept enable row level security; revoke all on public.app_watch_kept from public, anon, authenticated;

create or replace function public.app_watch_make(p_to date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '48MB' as $fn$
#variable_conflict use_column
declare z date; a date; r jsonb; t timestamptz := clock_timestamp();
begin
  select max(h.day) into z from ct_addons_hour h where p_to is null or h.day <= p_to; if z is null then return jsonb_build_object('none', true); end if; a := z - 41;
  with b as materialized (select h.location_code c, case when l.state = 'IL' then 'IL' else 'Other' end g, h.day, h.hour h, coalesce(sum(h.checks) filter (where h.way = '21'), 0) dd, coalesce(sum(h.checks) filter (where h.way = '20'), 0) ue, coalesce(sum(h.checks) filter (where h.way in ('19', '20', '21')), 0) ap,
        coalesce(sum(h.amount) filter (where h.way = '21'), 0) ddu, coalesce(sum(h.amount) filter (where h.way = '20'), 0) ueu
      from ct_addons_hour h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day between a and z group by 1, 2, 3, 4),
  u as (select c, g, day, h, '21' way, dd n, ddu usd from b union all select c, g, day, h, '20', ue, ueu from b),
  sd as materialized (select way, c, g, count(distinct day) days, sum(n) n, min(day) d1, max(day) d2 from u group by 1, 2, 3),
  f1 as (select location_code c, min(day) d from ct_sales_day where net >= 100 group by 1),
  m28 as (select way, c, g, count(distinct day) days, sum(n) n from u where day > z - 28 group by 1, 2, 3),
  mid as (select way, g, percentile_cont(0.5) within group (order by n::numeric / days) v from m28 group by 1, 2), av as (select way, sum(usd) / nullif(sum(n), 0) v from u group by 1),
  -- a day's own pull: what every store on file took that day over what those stores take on a usual day
  dt as (select u.way, u.day, least(2, sum(u.n)::numeric / nullif(sum(s.v), 0)) k from (select way, c, day, sum(n) n from u group by 1, 2, 3) u join (select way, c, n::numeric / days v from sd) s on s.way = u.way and s.c = u.c group by 1, 2),
  hr as (select u.way, u.c, u.h, sum(u.n)::numeric / max(sd.days) v from u join sd on sd.way = u.way and sd.c = u.c group by 1, 2, 3),
  q as (select u.way, u.c, u.day, u.h, u.n, hr.v * coalesce(dt.k, 0) e from u join hr on hr.way = u.way and hr.c = u.c and hr.h = u.h left join dt on dt.way = u.way and dt.day = u.day),
  n as (select *, coalesce(sum(n) over (partition by way, c order by day, h rows between unbounded preceding and 1 preceding), 0) k from q),
  gap as (select way, c, k, (array_agg(day order by day, h))[1] d1, (array_agg(h order by day, h))[1] h1, (array_agg(day order by day desc, h desc))[1] d2, (array_agg(h order by day desc, h desc))[1] h2, sum(e) e from n where n = 0 group by 1, 2, 3 having sum(e) >= 12),
  lst as (select distinct on (c) c, day, h from b order by c, day desc, h desc),
  op as (select code c, percentile_disc(0.5) within group (order by opens) o from store_hours group by 1),
  hf as (select a + (z - a) / 2 d),
  es as (select b.c, b.g, sum(ap) t, sum(ap) filter (where h < 7) n, sum(ap) filter (where day <= hf.d) t1, coalesce(sum(ap) filter (where h < 7 and day <= hf.d), 0) n1, count(distinct day) days from b cross join hf where exists (select 1 from op where op.c = b.c and op.o <= 5) group by 1, 2),
  ep as (select g, sum(n) / nullif(sum(t), 0) s from es group by 1)
  select jsonb_build_object('from', a, 'to', z, 'line', 12,
    'avg', (select jsonb_object_agg(way, round(v, 2)) from av), 'mid', (select jsonb_object_agg(way || g, round(v::numeric, 2)) from mid),
    'stores', (select jsonb_agg(jsonb_build_array(d.c, d.days, d.n, e.n) order by d.c) from m28 d join m28 e on e.c = d.c and e.way = '20' where d.way = '21'),
    'not_on', (select coalesce(jsonb_agg(jsonb_build_object('code', m.c, 'app', m.way, 'days', m.days, 'usual', round(mid.v::numeric, 1), 'usd', round(mid.v::numeric * av.v * 365, -2), 'ever', s.n > 0) order by mid.v * av.v desc, m.c), '[]') from m28 m join mid on mid.way = m.way and mid.g = m.g join av on av.way = m.way join sd s on s.way = m.way and s.c = m.c join f1 on f1.c = m.c where m.n = 0 and m.days >= 14 and f1.d <= z - 14),
    'dark', (select coalesce(jsonb_agg(jsonb_build_object('code', x.c, 'app', x.way, 'from', x.d1, 'h', x.h1, 'to', x.d2, 'th', x.h2, 'missed', round(x.e, 1), 'usd', round(x.e * av.v), 'still', (l.day, l.h) = (x.d2, x.h2) and l.day = z) order by x.d2 desc, x.e desc), '[]') from gap x join av on av.way = x.way join lst l on l.c = x.c join m28 m on m.c = x.c and m.way = x.way where m.n > 0 or x.d2 > z - 28),
    'late', (select coalesce(jsonb_agg(jsonb_build_object('code', es.c, 'n', round(es.n::numeric / days, 2), 'usual', round(es.t * ep.s / days, 2)) order by (es.n - es.t * ep.s) / sqrt(es.t * ep.s)), '[]') from es join ep using (g) where es.t * ep.s >= 8 and (es.n - es.t * ep.s) / sqrt(es.t * ep.s) <= -3 and es.n < 0.5 * es.t * ep.s and es.n1 < es.t1 * ep.s and es.n - es.n1 < (es.t - es.t1) * ep.s),
    'early', (select coalesce(jsonb_agg(jsonb_build_object('code', x.c, 'n', x.a->'now', 'usual', x.a->'usual') order by (x.a->>'usual')::numeric - (x.a->>'now')::numeric desc), '[]') from star_apps() x)) into r;
  return r || jsonb_build_object('ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $fn$;
revoke all on function public.app_watch_make(date) from public, anon, authenticated; grant execute on function public.app_watch_make(date) to service_role;

create or replace function public.keep_app_watch() returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare t timestamptz := clock_timestamp(); v jsonb := app_watch_make(); ms integer := round(extract(epoch from clock_timestamp() - t) * 1000);
begin
  if v ? 'none' then return v; end if;
  insert into app_watch_kept as k (day, made_at, took_ms, answer) values ((v->>'to')::date, now(), ms, v) on conflict (day) do update set made_at = excluded.made_at, took_ms = excluded.took_ms, answer = excluded.answer;
  return jsonb_build_object('day', v->'to', 'ms', ms, 'not_on', jsonb_array_length(v->'not_on'), 'dark', jsonb_array_length(v->'dark'), 'late', jsonb_array_length(v->'late'), 'early', jsonb_array_length(v->'early'));
end $fn$;
revoke all on function public.keep_app_watch() from public, anon, authenticated; grant execute on function public.keep_app_watch() to service_role;

create or replace function public.dunkin_app_watch() returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true) || coalesce((select k.answer || jsonb_build_object('made_at', k.made_at) from app_watch_kept k order by k.day desc limit 1), jsonb_build_object('none', true));
end $fn$;
revoke all on function public.dunkin_app_watch() from public, anon; grant execute on function public.dunkin_app_watch() to authenticated, service_role;
-- 8:29 AM Central, after the add-on totals and the store read. Twice, for the clock change
select cron.schedule('kept-app-watch', '29 13,14 * * *', 'select public.keep_app_watch()');
