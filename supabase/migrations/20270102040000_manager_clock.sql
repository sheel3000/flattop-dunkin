-- A manager's clock that never stops, at the stores where Crunchtime takes it for hours worked.
-- Oracle has manager and franchisee jobs that are never clocked out. At nearly every store those hours never reach Crunchtime. At the stores named in labor_clock_stores one of
-- them does: a whole 23.98-hour day and then the rest of a day (about 18 or 19 hours) by turns, week after week, 40 hours of it regular and the rest overtime with a cost.
-- So labor at those stores is overstated on paper. This works out the clock's part of each day and takes it out of the labor the pages read, as OUR READING, until payroll says.
--   ct_labor_day          never touched: what Crunchtime sent
--   labor_clock_stores    the stores this is done for, each with the job Oracle shows. Rows are put in by hand: nothing here adds a store by itself
--   labor_clock_days      the clock's hours, overtime and cost on each day, and how sure. Worked out by clock_refresh(), which the labor finding calls first
--   store_questions.paid  the answer of the question seeded "payroll-24", store by store: "paid" puts the cost back, "not_paid" keeps it out and confirms it
--   ct_labor_used         ct_labor_day less the clock where it isn't "paid". The pages' functions read this one. A new function that reads labor should too
--   insight_labor_file()  the labor finding on what is on file, kept so the page can say what the list was before

create table if not exists public.labor_clock_stores (code text primary key, job text not null, note text, added_at timestamptz not null default now());
create table if not exists public.labor_clock_days (location_code text not null, day date not null, hours numeric not null, reg numeric not null, ot numeric not null, cost numeric not null, sure text not null check (sure in ('alone', 'seen', 'fits', 'likely', 'none')), rate numeric, made_at timestamptz not null default now(), primary key (location_code, day));
alter table public.labor_clock_stores enable row level security;
alter table public.labor_clock_days enable row level security;
revoke all on public.labor_clock_stores, public.labor_clock_days from public, anon, authenticated;
alter table public.store_questions add column if not exists paid jsonb check (paid is null or jsonb_typeof(paid) = 'object');

-- The clock, day by day, for one store. Pay weeks run Sunday to Saturday, overtime after 40 hours.
--   seen    a Tuesday to Friday whose overtime is exactly the block and nothing else
--   alone   the store was shut and one clock ran the whole day. The cost is that day's own
--   fits    the block expected from the nearest seen day (they take turns), with at least that much overtime on file; or a Sunday and Monday that together make 40 hours and Monday's overtime
--   likely  the same with no seen day within four days
--   none    the week shows no such block, or its overtime is too little to hold one: nothing is taken out. When in doubt this is the answer
-- Its rate: what a shut day carries when it is all overtime, or else the line through the days it is seen on (cost on regular hours and overtime hours).
create or replace function public.clock_find(p_code text) returns table (day date, hours numeric, reg numeric, ot numeric, cost numeric, sure text, rate numeric)
language sql stable set search_path = public as $fn$
  with b as materialized (select x.day d, extract(dow from x.day)::int w, x.day - extract(dow from x.day)::int wk, x.reg_hours r, x.ot_hours o, x.cost y, x.people p, coalesce(s.net, 0) net
      from ct_labor_day x left join ct_sales_day s on s.location_code = x.location_code and s.day = x.day where x.location_code = p_code and x.reg_hours + x.ot_hours > 0),
  sh as (select percentile_cont(0.5) within group (order by o)::numeric m from b where w in (2, 3) and o between 17 and 20),
  m as materialized (select b.*, p = 1 and net < 100 and r + o between 23.9 and 24.02 alone, case when w between 2 and 5 and o between 23.9 and 24.02 then 1 when w between 2 and 5 and abs(o - sh.m) <= 0.6 then 0 end a, sh.m from b, sh),
  rt as (select coalesce((select percentile_cont(0.5) within group (order by y / (r + 1.5 * o)) from m where alone and o > r),
      (select (sum(o * y) * sum(r * r) - sum(r * y) * sum(r * o)) / nullif(sum(r * r) * sum(o * o) - sum(r * o) ^ 2, 0) / 1.5 from m where w in (2, 3) and a is not null))::numeric rate),
  n as materialized (select m.*, (select case when (abs(m.d - q.d) % 2 = 0) = (q.a = 1) then 23.98 else m.m end from m q where q.a is not null and q.d between m.d - 4 and m.d + 4 order by abs(q.d - m.d), q.d limit 1) ex,
      mo.o mo, (select bool_or(q.a is not null) from m q where q.wk = m.wk) wa, mo.d is null nomon from m left join m mo on mo.wk = m.wk and mo.w = 1),
  e as materialized (select n.*, coalesce(ex, (23.98 + m) / 2) x, coalesce(mo between 1.2 and 4.2 or mo between 7.5 and 8.7, false) mok from n),
  k as materialized (select e.*, w between 2 and 6 and o < x - 1.5 and a is null and not alone broke from e),
  f as (select k.*, case when alone then r + o when a = 1 then o when a = 0 then o
      when w = 0 and mok then case when mo > 7 then 23.98 when 40 + mo - (case when x > 21 then m else 23.98 end) between 17 and 24.1 then 40 + mo - (case when x > 21 then m else 23.98 end) else x end
      when w = 1 and mok then case when mo > 7 then 23.98 else case when x > 21 then 23.98 else m end end
      when w = 0 and nomon and exists (select 1 from k q where q.d = k.d - 2 and not q.broke and q.o > q.x - 1.5) then x
      when w >= 2 and (wa or mok) and not broke and not exists (select 1 from k q where q.wk = k.wk and q.broke and q.d < k.d and not exists (select 1 from k z where z.wk = k.wk and z.a is not null and z.d > q.d and z.d <= k.d)) then least(x, o)
      else 0 end h from k),
  g as (select f.*, case when alone then r when w = 0 then least(h, r) when w = 1 then least(greatest(h - o, 0), r) else 0 end gr, case when alone then o when w = 0 then 0 when w = 1 and h > 0 then least(o, h) when w > 1 then h else 0 end go from f)
  select g.d, round(gr + go, 2), round(gr, 2), round(go, 2), round(case when alone then y else least(y, (gr + 1.5 * go) * rt.rate) end, 2),
    case when gr + go <= 0 then 'none' when alone then 'alone' when a is not null then 'seen' when ex is not null and (w > 1 or mok) then 'fits' else 'likely' end, round(rt.rate, 2) from g, rt order by g.d
$fn$;
revoke all on function public.clock_find(text) from public, anon, authenticated;

create or replace function public.clock_refresh() returns int language plpgsql volatile security definer set search_path = public as $fn$
declare n int;
begin
  insert into labor_clock_days as d (location_code, day, hours, reg, ot, cost, sure, rate) select s.code, f.day, f.hours, f.reg, f.ot, f.cost, f.sure, f.rate from labor_clock_stores s, clock_find(s.code) f
    on conflict (location_code, day) do update set hours = excluded.hours, reg = excluded.reg, ot = excluded.ot, cost = excluded.cost, sure = excluded.sure, rate = excluded.rate, made_at = now()
    where (d.hours, d.reg, d.ot, d.cost, d.sure, d.rate) is distinct from (excluded.hours, excluded.reg, excluded.ot, excluded.cost, excluded.sure, excluded.rate);
  get diagnostics n = row_count; return n;
end $fn$;
revoke all on function public.clock_refresh() from public, anon, authenticated;

-- What payroll said for each store: paid, not_paid, or nothing yet
create or replace view public.labor_clock_state with (security_invoker = true) as
  select s.code, s.job, s.note, (select q.id from store_questions q where q.seed = 'payroll-24') question, (select q.paid->>s.code from store_questions q where q.seed = 'payroll-24' and q.state = 'answered' and not q.away) paid from labor_clock_stores s;
create or replace view public.ct_labor_used with (security_invoker = true) as
  select b.location_code, b.day, case when c.day is null then b.reg_hours else greatest(b.reg_hours - c.reg, 0) end reg_hours, case when c.day is null then b.ot_hours else greatest(b.ot_hours - c.ot, 0) end ot_hours,
    case when c.day is null then b.cost else greatest(b.cost - c.cost, 0) end cost, case when c.day is null then b.people else greatest(b.people - 1, 0) end people, case when c.day is null then b.punches else greatest(b.punches - 1, 0) end punches, b.open_punches
  from ct_labor_day b left join (select d.location_code, d.day, d.reg, d.ot, d.cost from labor_clock_days d join labor_clock_state s on s.code = d.location_code where d.hours > 0 and s.paid is distinct from 'paid') c on c.location_code = b.location_code and c.day = b.day;
revoke all on public.labor_clock_state, public.ct_labor_used from public, anon, authenticated;

-- The sentence beside the question
create or replace function public.clock_number() returns text language sql stable set search_path = public as $fn$
  select string_agg(insight_usd(x.usd) || ' a day at ' || regexp_replace(insight_name(x.c), '^(\d+)([A-Z][a-z]{2,})', '\1 \2'), ', ' order by x.usd desc) || ', last 92 days' from (
    select d.location_code c, sum(d.cost) / 92 usd from labor_clock_days d where d.day > (select max(z.day) from labor_clock_days z) - 92 group by 1) x $fn$;
revoke all on function public.clock_number() from public, anon, authenticated;

-- Beside the labor finding: each of these stores on file and with the clock out, in all four tests, and what the list came to before. j: the finding as shown, f: the same on what is on file
create or replace function public.clock_beside(j jsonb, f jsonb) returns jsonb language sql stable set search_path = public as $fn$
  with g as (select (insight_assume()->>'labor_gap')::numeric v), a as (select e from jsonb_array_elements(j->'stores') e), b as (select e from jsonb_array_elements(f->'stores') e),
  c as (select d.location_code c, sum(d.cost) / nullif(count(*), 0) usd, sum(d.hours) / nullif(count(*), 0) h, count(*) filter (where d.hours > 0) on_days, count(*) n from labor_clock_days d join ct_sales_day s on s.location_code = d.location_code and s.day = d.day and s.net >= 100
        where d.day between (f->>'from')::date and (f->>'to')::date group by 1)
  select jsonb_build_object('file_n', (select count(*) from b, g where (e->>'least')::numeric >= g.v), 'file_usd', (select round(coalesce(sum((e->>'least')::numeric), 0) * 365) from b, g where (e->>'least')::numeric >= g.v),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'paid', s.paid, 'usd', round(c.usd, 2), 'hours', round(c.h, 1), 'on_days', c.on_days, 'days', c.n, 'file', b.e, 'now', a.e, 'was', (b.e->>'least')::numeric >= g.v, 'still', (a.e->>'least')::numeric >= g.v) order by c.usd desc), '[]'::jsonb)
      from labor_clock_state s cross join g join c on c.c = s.code join b on b.e->>'code' = s.code left join a on a.e->>'code' = s.code)) $fn$;
revoke all on function public.clock_beside(jsonb, jsonb) from public, anon, authenticated;
