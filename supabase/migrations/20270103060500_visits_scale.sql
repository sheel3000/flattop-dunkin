-- The forecast stays on Crunchtime's daily count: staffing and the donut orders (a live test until February 5, 2027) are built on it. That holds while both of its ends, the last weeks
-- and the same weeks a year before, lie on one side of February 22, 2026. From late February to late May 2027 they don't. visits_scale is how the two counts stand to each other at each store:
--   now_k      Oracle's checks for each of Crunchtime's today: the middle day of the last 56 on file. Turns a forecast into visits, and stands in on a morning Oracle hasn't been read for
--   before_k   the same, middle day of January 1 to February 21, 2026     after_k   middle day of February 22 to April 30, 2026
-- sales_day.checks_ct_now is Crunchtime's count as it would read if it had always counted the way it does now: its own number since February 22, 2026, and before it times before_k / after_k.
-- One figure a store, so a stretch that lies wholly before the change moves by that alone and nothing held against itself changes.
create table if not exists public.visits_scale (location_code text primary key, now_k numeric not null, before_k numeric, after_k numeric, days integer not null default 0, made_at timestamptz not null default now());
alter table public.visits_scale enable row level security;
revoke all on public.visits_scale from public, anon, authenticated;
comment on table public.visits_scale is 'Oracle''s checks for each one in Crunchtime''s daily count, by store: lately, and either side of February 22, 2026';

create or replace function public.visits_scale_make() returns integer language sql security definer set search_path to 'public' set jit to 'off' as $fn$
  with r as materialized (select s.location_code c, s.day, o.checks / s.checks k from ct_sales_day s join orc_store_day o on o.location_code = s.location_code and o.day = s.day and o.checks > 0 and abs(o.net - s.net) <= greatest(5, 0.02 * s.net)
      where s.net >= 100 and s.checks > 0 and s.day >= date '2026-01-01' and o.checks / s.checks between 0.9 and 2),
  z as (select max(day) d from r),
  q as (select r.c, percentile_cont(0.5) within group (order by k) filter (where day > z.d - 56)::numeric n, count(*) filter (where day > z.d - 56)::int days,
      percentile_cont(0.5) within group (order by k) filter (where day < date '2026-02-22')::numeric b, percentile_cont(0.5) within group (order by k) filter (where day between date '2026-02-22' and date '2026-04-30')::numeric a from r cross join z group by 1),
  put as (insert into visits_scale (location_code, now_k, before_k, after_k, days, made_at) select c, round(n, 6), round(b, 6), round(a, 6), days, now() from q where n is not null
      on conflict (location_code) do update set now_k = excluded.now_k, before_k = excluded.before_k, after_k = excluded.after_k, days = excluded.days, made_at = excluded.made_at returning 1)
  select count(*)::int from put $fn$;
revoke all on function public.visits_scale_make() from public, anon, authenticated;
grant execute on function public.visits_scale_make() to service_role;

create or replace view public.sales_day with (security_invoker = true) as
  select s.location_code, s.day, s.net, s.gross, s.tax, s.voids, s.void_count, s.comps, s.paid_outs, s.deposits, s.over_short, s.registers, s.loaded_at,
    case when o.checks is not null then round(o.checks)::integer when s.checks > 0 then round(s.checks * case when f.how in ('days', 'month') then f.k else coalesce(case when s.day >= date '2026-02-22' then c.now_k end, f.k) end)::integer else s.checks end as checks,
    case when o.checks is not null then 'counted' when s.checks > 0 and (f.k is not null or c.now_k is not null) then 'worked out' end as checks_how, s.checks as checks_ct,
    case when s.day >= date '2026-02-22' then s.checks::float8 else s.checks * coalesce(c.before_k / c.after_k, 1)::float8 end as checks_ct_now
  from public.ct_sales_day s
  left join public.orc_store_day o on o.location_code = s.location_code and o.day = s.day and o.checks > 0 and abs(o.net - s.net) <= greatest(5, 0.02 * s.net)
  left join public.visits_factor f on f.location_code = s.location_code and f.period = to_char(s.day::timestamp, 'YYYY-MM')
  left join public.visits_scale c on c.location_code = s.location_code;
revoke all on public.sales_day from public, anon, authenticated;
