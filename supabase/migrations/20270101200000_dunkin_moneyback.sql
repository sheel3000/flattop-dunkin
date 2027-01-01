-- Donuts > Money back: what is left at each store by weekday, and a hand-kept record of bags sold through an app such as Too Good To Go.
--
--   moneyback_make()      the numbers, worked out from tables on file. Service role only.
--   keep_moneyback()      works them out and keeps the answer (kept_answers, k = 'moneyback'). Service role only.
--   dunkin_moneyback()    members only: the kept answer.
--   dunkin_moneyback_log(from, to)                         members only: what was typed in.
--   dunkin_moneyback_save(store, day, listed, sold, money) members only: one store and day, typed in by the person signed in.
--
-- What is left = pieces the donut kitchen delivered minus pieces rung up under any button (register_pieces reads the button names). It is the most that
-- could be left, not a count: some of it is thrown out earlier, given away or never rung up. Nobody counts leftovers today.
-- The latest 28 days that have both the delivery and the register's items on file, and only stores with both.
-- "Usual" for a weekday is the middle day, the lower of the two when there is an even number of days; holidays (sched_holiday) are left out of it.
-- After the smallest packs: what would still be left had each store taken only as many of the kitchen's smallest packs (read from the lines) as its kinds
--   and its sales needed. So the two ideas, ordering less and selling what is left, are never counted twice.
-- Last hour: the last hour of the day with two checks or more, the middle of the last 28 days on file. A store that rings at 2 AM on most days is open all night.
--
-- Additive only: two new tables (the record, and every save behind it) and five functions. Nothing that exists is changed. The refresh timer is its own file.

create table if not exists public.moneyback_days (
  location_code text not null,
  day date not null,
  bags_listed integer not null check (bags_listed between 0 and 200),
  bags_sold integer not null check (bags_sold between 0 and 200),
  money numeric(9, 2) not null check (money between 0 and 5000),
  typed_by uuid not null,
  typed_at timestamptz not null default now(),
  primary key (location_code, day),
  constraint moneyback_sold_was_listed check (bags_sold <= bags_listed)
);
alter table public.moneyback_days enable row level security;
revoke all on table public.moneyback_days from public, anon, authenticated;
-- every save is kept, so a changed number can be traced to who typed what before it
create table if not exists public.moneyback_typed (
  id bigint generated always as identity primary key,
  location_code text not null, day date not null, bags_listed integer not null, bags_sold integer not null, money numeric(9, 2) not null,
  typed_by uuid not null, typed_at timestamptz not null default now()
);
alter table public.moneyback_typed enable row level security;
revoke all on table public.moneyback_typed from public, anon, authenticated;

create or replace function public.moneyback_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare r jsonb;
begin
  with sl as materialized (
    select location_code c, day, category, product, invoiced, unit_price from sup_order_lines
    where category in ('Donuts', 'Donuts: Custom', 'Fancies', 'Munchkins') and day >= (select max(day) - 200 from sup_order_lines)),
  sd as materialized (
    select c, day, coalesce(sum(invoiced) filter (where category <> 'Munchkins'), 0) dd, coalesce(sum(invoiced * unit_price) filter (where category <> 'Munchkins'), 0) dc,
      coalesce(sum(invoiced) filter (where category = 'Munchkins'), 0) md, coalesce(sum(invoiced * unit_price) filter (where category = 'Munchkins'), 0) mc from sl group by 1, 2),
  raw as materialized (
    select i.location_code c, i.day, i.item, sign(i.amount) sg, i.qty from ct_items_day i
    where i.location_code in (select code from sup_stores) and i.day >= (select min(day) from sd) and i.day <= (select max(day) from sd)),
  nm as materialized (select q.item, q.sg, p.grp, p.pieces from (select distinct item, sg from raw where item ~* 'donut|munchkin' or item ~* '^"?x?[DF][- ]') q cross join lateral register_pieces(q.item, q.sg) p),
  reg as materialized (select distinct c, day from raw),
  rung as materialized (select raw.c, raw.day, coalesce(sum(raw.qty * nm.pieces) filter (where nm.grp = 'Donuts'), 0) dr, coalesce(sum(raw.qty * nm.pieces) filter (where nm.grp = 'Munchkins'), 0) mr
    from raw join nm on nm.item = raw.item and nm.sg = raw.sg group by 1, 2),
  both_ as materialized (select sd.* from sd join reg on reg.c = sd.c and reg.day = sd.day where sd.dd + sd.md > 0),
  days as materialized (select day from (select distinct day from both_) q order by day desc limit 28),
  pk as (select case when category = 'Munchkins' then 'm' when category = 'Fancies' then 'f' else 'd' end g, min(invoiced) pack from sl where invoiced > 0 and day in (select day from days) and (c, day) in (select c, day from both_) group by 1),
  fl as (select sl.c, sl.day, coalesce(sum(pk.pack) filter (where pk.g <> 'm'), 0) dfl, coalesce(sum(pk.pack) filter (where pk.g = 'm'), 0) mfl
    from sl join pk on pk.g = case when sl.category = 'Munchkins' then 'm' when sl.category = 'Fancies' then 'f' else 'd' end where sl.invoiced > 0 and sl.day in (select day from days) group by 1, 2),
  j as materialized (
    select b.c, b.day, extract(isodow from b.day)::int dow, sched_holiday(b.day) is not null hol, b.dd, b.md, b.dc, b.mc, coalesce(r.dr, 0) dr, coalesce(r.mr, 0) mr,
      least(b.dd, greatest(coalesce(r.dr, 0), coalesce(fl.dfl, 0))) dn, least(b.md, greatest(coalesce(r.mr, 0), coalesce(fl.mfl, 0))) mn
    from both_ b join days on days.day = b.day left join rung r on r.c = b.c and r.day = b.day left join fl on fl.c = b.c and fl.day = b.day),
  -- one row a store and weekday: the middle day, never below zero
  w as (
    select c, dow, count(*) filter (where not hol) n,
      percentile_disc(0.5) within group (order by greatest(dd - dr, 0)) filter (where not hol) d, percentile_disc(0.5) within group (order by greatest(md - mr, 0)) filter (where not hol) m,
      percentile_disc(0.5) within group (order by greatest(dn - dr, 0)) filter (where not hol) d2, percentile_disc(0.5) within group (order by greatest(mn - mr, 0)) filter (where not hol) m2
    from j group by 1, 2),
  hs as materialized (select h.location_code c, h.day, h.hour, h.checks, h.amount from ct_hours_day h where h.location_code in (select c from j) and h.day > (select max(day) - 28 from ct_hours_day) and sched_holiday(h.day) is null),
  hd as (select c, day, max(hour) filter (where checks >= 2) lh, bool_or(hour = 2 and checks > 0) night, coalesce(sum(checks) filter (where hour >= 17), 0) ev, coalesce(sum(amount) filter (where hour >= 17), 0) evd from hs group by 1, 2),
  hw as (select c, extract(isodow from day)::int dow, percentile_disc(0.5) within group (order by lh) lh from hd where lh is not null group by 1, 2),
  hc as (select c, count(*) filter (where night) * 2 > count(*) night, round(avg(ev)) ev, round(sum(evd) / nullif(sum(ev), 0), 2) evc from hd group by 1),
  st as (select c, count(*) n, sum(dd) dd, sum(dr) dr, sum(md) md, sum(mr) mr, sum(dd - dr) dl, sum(md - mr) ml, sum(dn - least(dr, dn)) dl2, sum(mn - least(mr, mn)) ml2,
      sum((dd - dn) * dc / nullif(dd, 0)) da, sum((md - mn) * mc / nullif(md, 0)) ma from j group by 1)
  select jsonb_build_object(
    'from', (select min(day) from j), 'to', (select max(day) from j), 'days', (select jsonb_agg(day order by day) from days),
    'hours_from', (select min(day) from hs), 'hours_to', (select max(day) from hs),
    'packs', (select jsonb_object_agg(g, pack) from pk),
    -- what the register got for a box, discounts aside: the value of a bag comes from here
    'price', (select jsonb_object_agg(item, p) from (select i.item, round(sum(i.amount) / nullif(sum(i.qty), 0), 2) p from ct_items_day i where i.item in ('6 Donuts', '12 Donuts', '10 Munchkins', '25 Munchkins', '50 Munchkins') and i.location_code in (select c from j) and i.day in (select day from days) group by 1) q),
    'total', (select jsonb_build_object('stores', count(*), 'store_days', sum(n), 'donuts_delivered', round(sum(dd)), 'donuts_rung', round(sum(dr)), 'donuts_left', round(sum(dl)), 'munchkins_delivered', round(sum(md)), 'munchkins_rung', round(sum(mr)), 'munchkins_left', round(sum(ml)),
        'donuts_left_packs', round(sum(dl2)), 'munchkins_left_packs', round(sum(ml2)), 'over_cost', round(sum(coalesce(da, 0) + coalesce(ma, 0)))) from st),
    'evening_check', (select round(sum(evd) / nullif(sum(ev), 0), 2) from hd),
    'stores', (select jsonb_agg(jsonb_build_object('code', st.c, 'n', st.n, 'dl', round(st.dl), 'ml', round(st.ml), 'over_cost', round(coalesce(st.da, 0) + coalesce(st.ma, 0)), 'night', coalesce(hc.night, false), 'ev', hc.ev, 'evc', hc.evc,
        -- by weekday, Monday first: donuts left, Munchkins left, the same two after the smallest packs, days behind it, last hour with checks
        'w', (select jsonb_agg(jsonb_build_array(round(w.d), round(w.m), round(w.d2), round(w.m2), coalesce(w.n, 0), hw.lh) order by g.dow) from generate_series(1, 7) g(dow) left join w on w.c = st.c and w.dow = g.dow left join hw on hw.c = st.c and hw.dow = g.dow)) order by st.c)
      from st left join hc on hc.c = st.c)) into r;
  return r;
end $$;
revoke all on function public.moneyback_make() from public, anon, authenticated;
grant execute on function public.moneyback_make() to service_role;

create or replace function public.keep_moneyback() returns integer language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); a jsonb; ms integer;
begin
  a := public.moneyback_make(); ms := extract(epoch from clock_timestamp() - t) * 1000;
  insert into kept_answers (k, answer, took_ms, made_at) values ('moneyback', a, ms, now())
    on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return ms;
end $$;
revoke all on function public.keep_moneyback() from public, anon, authenticated;
grant execute on function public.keep_moneyback() to service_role;

create or replace function public.dunkin_moneyback() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer || jsonb_build_object('allowed', true, 'made_at', made_at) into r from kept_answers where k = 'moneyback';
  return coalesce(r, jsonb_build_object('allowed', true, 'stores', null));
end $$;
revoke all on function public.dunkin_moneyback() from public, anon;
grant execute on function public.dunkin_moneyback() to authenticated;

create or replace function public.dunkin_moneyback_log(p_from date default null, p_to date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true,
    'first', (select min(day) from moneyback_days), 'last', (select max(day) from moneyback_days),
    'total', (select jsonb_build_object('rows', count(*), 'stores', count(distinct location_code), 'listed', coalesce(sum(bags_listed), 0), 'sold', coalesce(sum(bags_sold), 0), 'money', coalesce(sum(money), 0)) from moneyback_days
      where (p_from is null or day >= p_from) and (p_to is null or day <= p_to)),
    -- "me" says whether the person looking typed it; nobody else is named
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('store', location_code, 'day', day, 'listed', bags_listed, 'sold', bags_sold, 'money', money, 'at', typed_at, 'me', typed_by = auth.uid()) order by day desc, location_code), '[]'::jsonb)
      from (select * from moneyback_days where (p_from is null or day >= p_from) and (p_to is null or day <= p_to) order by day desc, location_code limit 2000) q));
end $$;
revoke all on function public.dunkin_moneyback_log(date, date) from public, anon;
grant execute on function public.dunkin_moneyback_log(date, date) to authenticated;

create or replace function public.dunkin_moneyback_save(p_store text, p_day date, p_listed integer, p_sold integer, p_money numeric) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz; today date := (now() at time zone 'America/Chicago')::date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_store is null or not exists (select 1 from ct_locations l where l.code = p_store and l.active) then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'store'); end if;
  if p_day is null or p_day > today or p_day < today - 120 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'day'); end if;
  if p_listed is null or p_sold is null or p_listed not between 0 and 200 or p_sold not between 0 and 200 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'bags'); end if;
  if p_sold > p_listed then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'sold'); end if;
  if p_money is null or p_money = 'NaN'::numeric or p_money not between 0 and 5000 then return jsonb_build_object('allowed', true, 'saved', false, 'why', 'money'); end if;
  insert into moneyback_typed (location_code, day, bags_listed, bags_sold, money, typed_by) values (p_store, p_day, p_listed, p_sold, p_money, auth.uid());
  insert into moneyback_days as d (location_code, day, bags_listed, bags_sold, money, typed_by, typed_at) values (p_store, p_day, p_listed, p_sold, p_money, auth.uid(), now())
    on conflict (location_code, day) do update set bags_listed = excluded.bags_listed, bags_sold = excluded.bags_sold, money = excluded.money, typed_by = excluded.typed_by, typed_at = excluded.typed_at
    returning d.typed_at into t;
  return jsonb_build_object('allowed', true, 'saved', true, 'store', p_store, 'day', p_day, 'at', t);
end $$;
revoke all on function public.dunkin_moneyback_save(text, date, integer, integer, numeric) from public, anon;
grant execute on function public.dunkin_moneyback_save(text, date, integer, integer, numeric) to authenticated;

-- work the first answer out, so the tab has something to show
select public.keep_moneyback();
