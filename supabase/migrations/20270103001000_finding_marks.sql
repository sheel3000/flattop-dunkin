-- Results, part 2: who said what about a finding, and whether its number moved. Additive.
--   finding_marks         one row each time somebody says "We're on it" or "Fixed" about one finding at one store ('' = the whole group, for the two findings that are about a bill or a product)
--   finding_mark_changes  every change to a mark. Nothing is taken away: taking a mark back sets undone_at
--   finding_reads         the latest reading of each mark, worked out again each morning and when a mark is saved
create table if not exists public.finding_marks (
  id bigint generated always as identity primary key, kind text not null, code text not null, state text not null check (state in ('on', 'fixed')), since date not null, fixed_on date, note text,
  base jsonb not null, added_at timestamptz not null default now(), added_by uuid, added_name text, updated_at timestamptz not null default now(), undone_at timestamptz, undone_by uuid, undone_name text, check (fixed_on is null or fixed_on >= since));
create unique index if not exists finding_marks_one on public.finding_marks (kind, code) where undone_at is null;
create table if not exists public.finding_mark_changes (id bigint generated always as identity primary key, mark_id bigint not null references public.finding_marks (id), at timestamptz not null default now(), by uuid, by_name text, what text not null, was jsonb, became jsonb);
create index if not exists finding_mark_changes_mark on public.finding_mark_changes (mark_id);
create table if not exists public.finding_reads (mark_id bigint primary key references public.finding_marks (id), answer jsonb not null, made_at timestamptz not null default now());
alter table public.finding_marks enable row level security; alter table public.finding_mark_changes enable row level security; alter table public.finding_reads enable row level security;
revoke all on public.finding_marks, public.finding_mark_changes, public.finding_reads from public, anon, authenticated;

-- How a kind is followed. how: 'abs' = the plain difference, 'log' = the percent change, 'snap' = the finding's own number from finding_days, 'bill' and 'weeks' = a line on a bill, weeks of a product: nothing to hold them against.
-- good: which way is better (-1 down, 1 up). unit: what y is in
create or replace function public.finding_how(p_kind text) returns jsonb language sql immutable set search_path to 'public' as $$
  select case p_kind when 'labor' then '{"how":"abs","good":-1,"unit":"labor","money":"cost"}' when 'hour' then '{"how":"abs","good":-1,"unit":"hour","money":"cost"}' when 'orders' then '{"how":"abs","good":-1,"unit":"donuts","money":"cost"}'
    when 'cash' then '{"how":"abs","good":1,"unit":"share","money":null}' when 'visits' then '{"how":"log","good":1,"unit":"visits","money":"sales"}' when 'opened' then '{"how":"log","good":1,"unit":"sales","money":"sales"}' when 'broke' then '{"how":"log","good":1,"unit":"sales","money":"sales"}'
    when 'prices' then '{"how":"snap","good":1,"unit":"points","money":"sales","wait":14}' when 'bacon' then '{"how":"snap","good":-1,"unit":"percent","money":"cost","wait":84}' when 'use' then '{"how":"snap","good":-1,"unit":"usd","money":"cost","wait":84}'
    when 'fees' then '{"how":"bill","good":-1,"unit":"usd","money":"cost","wait":7}' when 'munchkins' then '{"how":"weeks","good":-1,"unit":"weeks","money":null,"wait":84}' else '{"how":"snap","good":-1,"unit":"usd","money":"cost","wait":28}' end::jsonb $$;

-- The day by day number a finding was built on, for every store that could be held against this one. Holidays are out. y0 is the same weekday a year before (364 days back), for the kinds that follow sales or visits
create or replace function public.finding_series(p_kind text, x jsonb, p_from date, p_to date) returns table (code text, day date, y float8, s float8, y0 float8, s0 float8) language plpgsql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' as $$
begin
  if p_kind = 'labor' then return query select b.location_code, b.day, b.cost::float8 - coalesce((x->'per_visit'->>(case when l.state = 'IL' then 'IL' else 'Other' end))::float8, 0) * a.checks, b.cost::float8, null::float8, null::float8
      from ct_labor_used b join ct_sales_day a on a.location_code = b.location_code and a.day = b.day join ct_locations l on l.code = b.location_code
      where b.day between p_from and p_to and b.cost > 0 and a.net >= 100 and a.checks > 0 and l.active and l.code <> '000000' and sched_holiday(b.day) is null;
  elsif p_kind = 'hour' then return query select a.location_code, a.day, case when h.checks > 0 then (x->>'staff')::float8 - (x->>'keep')::float8 * h.amount else 0 end::float8, coalesce(h.amount, 0)::float8, null::float8, null::float8
      from ct_sales_day a join ct_locations l on l.code = a.location_code left join ct_hours_day h on h.location_code = a.location_code and h.day = a.day and h.hour = (x->>'hour')::int
      where a.day between p_from and p_to and a.net >= 100 and l.active and l.code <> '000000' and sched_holiday(a.day) is null and exists (select 1 from ct_hours_day z where z.location_code = a.location_code and z.day = a.day);
  elsif p_kind = 'visits' then return query with q as materialized (select h.location_code c, h.day d, sum(h.checks)::float8 v, sum(h.amount)::float8 a from ct_hours_day h where (h.day between p_from and p_to or h.day between p_from - 364 and p_to - 364)
        and h.hour >= (x->>'lo')::int and h.hour < (x->>'hi')::int and (extract(isodow from h.day) >= 6) = (x->>'weekend')::boolean group by 1, 2)
      select q.c, q.d, q.v, q.a, w.v, w.a from q join ct_locations l on l.code = q.c left join q w on w.c = q.c and w.d = q.d - 364 and sched_holiday(w.d) is null where q.d between p_from and p_to and q.v > 0 and l.active and l.code <> '000000' and sched_holiday(q.d) is null;
  elsif p_kind in ('opened', 'broke') then return query select a.location_code, a.day, a.net::float8, a.net::float8, w.net::float8, w.net::float8 from ct_sales_day a join ct_locations l on l.code = a.location_code
      left join ct_sales_day w on w.location_code = a.location_code and w.day = a.day - 364 and w.net >= 100 and sched_holiday(w.day) is null where a.day between p_from and p_to and a.net >= 100 and l.active and l.code <> '000000' and sched_holiday(a.day) is null;
  elsif p_kind = 'orders' then return query select d.location_code, d.day, (d.dd - d.ds)::float8, (d.dc / nullif(d.dd, 0))::float8, null::float8, null::float8 from donut_sell_days d where d.day between p_from and p_to and d.dd > 0 and d.ds is not null and sched_holiday(d.day) is null;
  elsif p_kind = 'cash' then return query select a.location_code, a.day, (coalesce(a.deposits, 0) <> 0)::int::float8, null::float8, null::float8, null::float8 from ct_sales_day a join ct_locations l on l.code = a.location_code where a.day between p_from and p_to and a.net >= 100 and l.active and l.code <> '000000';
  end if;
end $$;

-- The last day the records behind a kind reach
create or replace function public.finding_last(p_kind text) returns date language sql stable security definer set search_path to 'public' as $$
  select case p_kind when 'labor' then (select max(b.day) from ct_labor_used b where b.cost > 0) when 'hour' then (select max(h.day) from ct_hours_day h) when 'visits' then (select max(h.day) from ct_hours_day h) when 'orders' then (select max(d.day) from donut_sell_days d) when 'opened' then (select max(a.day) from ct_sales_day a where a.net >= 100)
    when 'broke' then (select max(a.day) from ct_sales_day a where a.net >= 100) when 'cash' then (select max(a.day) from ct_sales_day a where a.net >= 100) else (select max(f.upto) from finding_days f where f.kind = p_kind and f.how = 'live') end $$;

-- The kinds whose marks would bend each other's comparison
create or replace function public.finding_kin(p_kind text) returns text[] language sql immutable set search_path to 'public' as $$ select case when p_kind in ('labor', 'hour') then '{labor,hour}'::text[] when p_kind in ('visits', 'opened', 'broke', 'prices') then '{visits,opened,broke,prices}'::text[] when p_kind in ('bacon', 'use') then '{bacon,use}'::text[] else array[p_kind] end $$;

-- One mark, read. Before = the 13 weeks before the day it was marked. After = whole blocks of 4 weeks from that day (from the day it was fixed, when that is known), so it is judged every 28 days and not every morning, 24 weeks at most.
-- The store's change less the middle change at up to 20 stores: same state group, nearest in visits, nobody working on the same thing. The range is how far those stores moved around their own middle (80%).
--   moved   the whole range is on the good side, and it is at least a seventh of the finding
--   not     even the top of the range is under half of the finding, or the whole range is on the wrong side
--   unsure  anything between: small, noisy, or too few stores to hold it against
create or replace function public.finding_read(m public.finding_marks, p_last date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set enable_nestloop to 'off' as $$
declare h jsonb := finding_how(m.kind); how text := h->>'how'; good float8 := (h->>'good')::float8; v_start date := coalesce(m.fixed_on, m.since); v_last date := finding_last(m.kind); v_to date; k int; x jsonb := coalesce(m.base->'x', '{}'); o jsonb; r record; f0 finding_days; f1 finding_days;
  v_usd_day float8 := (m.base->>'usd')::float8 / coalesce((x->>'year_days')::float8, 365); gap float8; e float8; half float8; u float8; v_days int; v_g text := (select case when l.state = 'IL' then 'IL' else 'Other' end from ct_locations l where l.code = m.code); v_st text := (select l.state from ct_locations l where l.code = m.code); v_busy text[]; v_b float8; v_a float8; v_v boolean;
begin
  if p_last is not null then v_last := least(v_last, p_last); end if;
  o := jsonb_build_object('how', how, 'unit', h->>'unit', 'money', h->'money', 'good', good, 'start', v_start, 'last', v_last);
  select coalesce(array_agg(q.code), '{}') into v_busy from finding_marks q where q.undone_at is null and q.kind = any (finding_kin(m.kind)) and q.code <> m.code;

  if how = 'bill' then -- a line on a bill: the newest bill against the last one before it
    select * into f0 from finding_days f where f.kind = m.kind and f.how = 'live' and f.upto < v_start + 7 order by f.day desc limit 1;
    select * into f1 from finding_days f where f.kind = m.kind and f.how = 'live' and f.upto <= coalesce(p_last, f.upto) order by f.day desc limit 1;
    if f1.upto is null or f1.upto < v_start + 7 then return o || jsonb_build_object('state', 'early', 'when', v_start + 14); end if;
    if f0.day is null then return o || jsonb_build_object('state', 'unsure', 'why', 'no_before'); end if;
    v_b := (f0.rows->''->>1)::float8; v_a := coalesce((f1.rows->''->>1)::float8, 0);
    return o || jsonb_build_object('state', case when v_a <= 0.95 * v_b then 'moved' else 'not' end, 'to', f1.upto, 'was', round(v_b::numeric), 'now', round(v_a::numeric), 'usd_day', round(((v_b - v_a) / 365)::numeric, 2), 'usd', round(((v_b - v_a) / 365 * (f1.upto - v_start + 1))::numeric), 'plain', true);
  elsif how = 'weeks' then -- weeks with two limited-time Munchkins since
    select count(*) n, count(*) filter (where (w->>4)::int >= 2) two into r from insight_answers a, jsonb_array_elements(a.answer->'weeks') w where a.what = m.kind and (w->>0)::date >= v_start and (w->>0)::date + 6 <= v_last;
    return o || jsonb_build_object('state', case when r.two > 0 then 'not' when r.n >= 12 then 'moved' else 'early' end, 'when', v_start + 84, 'weeks', r.n, 'two', r.two, 'to', v_last, 'plain', true);
  elsif how = 'snap' then -- the finding's own number, kept each morning: the last one up to the mark, and the newest one whose newest stretch starts after it
    select * into f0 from finding_days f where f.kind = m.kind and f.how = 'live' and f.upto < m.since + 7 and f.day <= m.since + 7 order by f.day desc limit 1;
    select * into f1 from finding_days f where f.kind = m.kind and f.how = 'live' and f.day >= v_start + 14 and coalesce(f.win, f.upto - 27) >= v_start and f.day <= coalesce(p_last, f.day) order by f.day desc limit 1;
    if f0.day is null then return o || jsonb_build_object('state', 'unsure', 'why', 'no_before'); end if;
    if f1.day is null then return o || jsonb_build_object('state', 'early', 'when', v_start + (h->>'wait')::int, 'book', m.kind in ('bacon', 'use'), 'last', f0.upto); end if;
    v_v := exists (select 1 from jsonb_each(f1.rows) z where z.value->>1 is not null);
    o := o || jsonb_build_object('to', f1.upto, 'from', f1.win);
    if v_v and not f1.rows ? m.code then return o || jsonb_build_object('state', 'unsure', 'why', 'not_judged'); end if;
    with a as (select coalesce(p.key, q.key) c, coalesce((p.value->>1)::float8, (p.value->>0)::float8, 0) b, coalesce((q.value->>1)::float8, (q.value->>0)::float8, 0) a from jsonb_each(f0.rows) p full join jsonb_each(f1.rows) q on q.key = p.key where (p.key is not null and q.key is not null or not v_v)),
    me as (select * from a where c = m.code), pr as (select a.a - a.b d from a where a.c not in ('', m.code) and not a.c = any (v_busy)),
    md as (select percentile_cont(0.5) within group (order by d) d, count(*) n from pr), sp as (select 1.4826 * percentile_cont(0.5) within group (order by abs(pr.d - md.d)) sd from pr, md)
    select me.b, me.a, me.a - me.b d, md.d pd, md.n, sp.sd into r from me, md, sp;
    if r.b is null or r.n < 8 then return o || jsonb_build_object('state', 'unsure', 'why', 'no_peers'); end if;
    gap := nullif(abs(coalesce((m.base->>'v')::float8, (m.base->>'usd')::float8)), 0); e := good * (r.d - r.pd); half := 1.2816 * coalesce(r.sd, 0) * sqrt(1 + 1.57 / r.n); u := v_usd_day / gap; v_days := f1.upto - v_start + 1;
    o := o || jsonb_build_object('was', round(r.b::numeric, 1), 'now', round(r.a::numeric, 1), 'peers', r.n, 'peer_change', round(r.pd::numeric, 1));
  else
    k := least(6, (v_last - v_start + 1) / 28);
    if k < 1 then return o || jsonb_build_object('state', 'early', 'when', v_start + 28, 'days', greatest(0, v_last - v_start + 1)); end if;
    v_to := v_start + 28 * k - 1; o := o || jsonb_build_object('to', v_to, 'from', m.since - 91, 'next', case when k < 6 then v_start + 28 * (k + 1) end);
    with s as materialized (select q.*, case when q.day < m.since then 0 when q.day >= v_start then 1 end t from finding_series(m.kind, x, m.since - 91, v_to) q),
    p as materialized (select s.code c, count(*) filter (where t = 0) n0, count(*) filter (where t = 1) n1, avg(y) filter (where t = 0) b, avg(y) filter (where t = 1) a, avg(s.s) filter (where t = 0) sb, avg(s.s) filter (where t = 1) sa,
        count(y0) filter (where t = 0) p0, count(y0) filter (where t = 1) p1, sum(y) filter (where t = 0 and y0 > 0) yb, sum(y0) filter (where t = 0 and y0 > 0) yb0, sum(y) filter (where t = 1 and y0 > 0) ya, sum(y0) filter (where t = 1 and y0 > 0) ya0 from s group by 1),
    mx as (select max(n0) n0, max(n1) n1 from p), me as (select p.*, how = 'log' and p.p0 >= greatest(20, 0.7 * p.n0) and p.p1 >= 0.7 * p.n1 yr from p where p.c = m.code),
    ok as (select p.*, case when how = 'abs' then p.a - p.b when me.yr then ln(p.ya / nullif(p.ya0, 0)) - ln(p.yb / nullif(p.yb0, 0)) else ln(nullif(p.a, 0) / nullif(p.b, 0)) end d from p, me, mx where p.n0 >= greatest(14, 0.7 * mx.n0) and p.n1 >= greatest(12, 0.7 * mx.n1) and (not me.yr or p.p0 >= 0.7 * p.n0 and p.p1 >= 0.7 * p.n1)),
    sz as (select a.location_code c, avg(a.checks)::float8 v from ct_sales_day a where a.day between m.since - 91 and m.since - 1 and a.net >= 100 group by 1),
    pr as materialized (select ok.c, ok.d, ok.b, ok.yb, ok.yb0 from ok join ct_locations l on l.code = ok.c join sz on sz.c = ok.c, (select v from sz where c = m.code) me2 where ok.c <> m.code and ok.d is not null and not ok.c = any (v_busy)
        and (case when m.kind = 'visits' then l.state = v_st when m.kind = 'orders' then true else (case when l.state = 'IL' then 'IL' else 'Other' end) = v_g end) order by abs(sz.v - me2.v) limit 20),
    md as (select percentile_cont(0.5) within group (order by d) d, count(*) n from pr), sp as (select 1.4826 * percentile_cont(0.5) within group (order by abs(pr.d - md.d)) sd from pr, md),
    wk as (select (s.day - m.since + 9100) / 7 - 1300 w, s.code c, avg(s.y) y, sum(s.y) filter (where s.y0 > 0) ys, sum(s.y0) filter (where s.y0 > 0) y0 from s where s.code = m.code or s.code in (select c from pr) group by 1, 2 having count(*) >= 3),
    wd as (select wk.w, wk.c, case when how = 'abs' then wk.y - p.b when me.yr then 100 * (ln(nullif(wk.ys, 0) / nullif(wk.y0, 0)) - ln(p.yb / nullif(p.yb0, 0))) else 100 * ln(nullif(wk.y, 0) / nullif(p.b, 0)) end z from wk join p using (c), me),
    ws as (select jsonb_agg(jsonb_build_array(g.w, round(g.me::numeric, 2), round(g.pe::numeric, 2)) order by g.w) j from (select w, max(z) filter (where c = m.code) me, percentile_cont(0.5) within group (order by z) filter (where c <> m.code) pe from wd group by w) g)
    select me.*, ok.d, md.d pd, md.n, sp.sd, ws.j weeks into r from me left join ok on ok.c = me.c, md, sp, ws;
    if r.c is null or r.d is null then return o || jsonb_build_object('state', 'unsure', 'why', 'few_days'); end if;
    o := o || jsonb_build_object('was', round((case when how = 'abs' then r.b - coalesce((x->'line'->>v_g)::float8, 0) when r.yr then 100 * (r.yb / r.yb0 - 1) else r.b end)::numeric, 2), 'now', round((case when how = 'abs' then r.a - coalesce((x->'line'->>v_g)::float8, 0) when r.yr then 100 * (r.ya / r.ya0 - 1) else r.a end)::numeric, 2), 'year', r.yr,
      'peers', r.n, 'peer_change', round((case when how = 'abs' then r.pd else 100 * (exp(r.pd) - 1) end)::numeric, 2), 'weeks', r.weeks, 'days', r.n1);
    if r.n < 8 then return o || jsonb_build_object('state', 'unsure', 'why', 'no_peers'); end if;
    e := good * (r.d - r.pd); half := 1.2816 * coalesce(r.sd, 0) * sqrt(1 + 1.57 / r.n); v_days := r.n1;
    u := case m.kind when 'orders' then coalesce(r.sa, r.sb) when 'cash' then null else case when how = 'log' then r.sa else 1 end end;
    gap := case m.kind when 'labor' then (x->>'least')::float8 when 'cash' then 1 - r.b when 'orders' then v_usd_day / nullif(r.sb, 0) else case when how = 'log' then v_usd_day / nullif(r.sb, 0) else v_usd_day end end;
  end if;
  o := o || jsonb_build_object('change', round((case when how = 'log' then 100 * (exp(e) - 1) else e end)::numeric, 3), 'lo', round((case when how = 'log' then 100 * (exp(e - half) - 1) else e - half end)::numeric, 3), 'hi', round((case when how = 'log' then 100 * (exp(e + half) - 1) else e + half end)::numeric, 3), 'size', round((case when how = 'log' then 100 * gap else gap end)::numeric, 3),
    'state', case when e + half < 0 then 'not' when e - half > 0 and e >= gap / 7 then 'moved' when e + half < gap / 2 then 'not' else 'unsure' end, 'worse', e + half < 0);
  if u is not null and h->>'money' is not null then
    o := o || (select jsonb_build_object('usd_day', round(z.a::numeric, 2), 'usd', round((z.a * v_days)::numeric), 'usd_lo', round((z.b * v_days)::numeric), 'usd_hi', round((z.c * v_days)::numeric)) from (select case when how = 'log' then u * (1 - exp(-e)) else u * e end a, case when how = 'log' then u * (1 - exp(-(e - half))) else u * (e - half) end b, case when how = 'log' then u * (1 - exp(-(e + half))) else u * (e + half) end c) z);
  end if;
  return o;
end $$;
revoke all on function public.finding_how(text), public.finding_series(text, jsonb, date, date), public.finding_last(text), public.finding_kin(text), public.finding_read(public.finding_marks, date) from public, anon, authenticated;
