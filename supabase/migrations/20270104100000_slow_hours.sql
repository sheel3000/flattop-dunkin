-- FIND MONEY > SLOW HOURS (branch slow-hours). Three new tables, three new functions, one timer. Nothing that exists is touched, and no row is ever changed or taken out:
-- each reading is a new row in slow_hours_kept, and the page shows the newest.
-- What it holds: the facts only. What may be said of them (break-even, which stores stand out, did an offer bring orders) is worked out in the app (app/src/dunkin/slowhours.ts), where it is tested.
--   Window: the last 21 days with 95 stores or more on file in ct_addons_hour, less the days in slow_hours_skip. An average day is a store's day.
--   Apps: ways 19, 20, 21 (Grubhub, Uber Eats, DoorDash). Counter: every other way (counter, drive-thru, order ahead, kiosk).
--   Crew: Oracle's labor cost by quarter hour, over the store's own pay an hour in Crunchtime. An estimate, and how many days it rests on comes with it.
--   Latte afternoons: November 10 and December 14, 2026, when a latte was free with a purchase from 2 to 6 PM at every store. Held against the same weekday at the same stores.
-- No promotion is made, changed or sent anywhere by any of this.
create table if not exists public.slow_hours_kept (made_at timestamptz primary key default now(), answer jsonb not null, took_ms integer not null);
comment on table public.slow_hours_kept is 'Find money > Slow hours: one reading a row, newest shown, old ones stay. Service only, read through dunkin_slow_hours().';
create table if not exists public.slow_hours_skip (day date primary key, why text not null);
comment on table public.slow_hours_skip is 'Days that are no ordinary afternoon: holidays and the free-latte afternoons. Left out of the averages in Slow hours.';
create table if not exists public.slow_hours_pairs (made_on date not null, k text not null check (k in ('counter', 'apps')), pair smallint not null, code text not null, twin text not null, primary key (made_on, k, pair));
comment on table public.slow_hours_pairs is 'The stores of the suggested test: code gets the offer, twin is left alone. Which of the two was drawn by lot. A suggestion only, nothing runs. Filled in apart from this file.';
alter table public.slow_hours_kept enable row level security; alter table public.slow_hours_skip enable row level security; alter table public.slow_hours_pairs enable row level security;
revoke all on public.slow_hours_kept, public.slow_hours_skip, public.slow_hours_pairs from public, anon, authenticated;
insert into public.slow_hours_skip (day, why) values ('2025-11-27', 'Thanksgiving'), ('2025-11-28', 'The day after Thanksgiving'), ('2025-12-24', 'Christmas Eve'), ('2025-12-25', 'Christmas'), ('2025-12-26', 'The day after Christmas'),
  ('2026-11-10', 'Free latte, 2 to 6 PM'), ('2026-11-26', 'Thanksgiving'), ('2026-11-27', 'The day after Thanksgiving'), ('2026-12-14', 'Free latte, 2 to 6 PM'), ('2026-12-24', 'Christmas Eve'), ('2026-12-25', 'Christmas'), ('2026-12-26', 'The day after Christmas'),
  ('2026-12-31', 'New Year''s Eve'), ('2027-01-01', 'New Year''s Day') on conflict do nothing;

create or replace function public.slow_hours_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' set work_mem to '32MB' as $fn$
#variable_conflict use_column
declare w date[]; a date; z date; half date; r jsonb; fm date := (date_trunc('month', (now() at time zone 'America/Chicago')::date) - interval '1 month')::date; ld date[]; t timestamptz := clock_timestamp();
begin
  select array_agg(day order by day) into w from (select h.day from ct_addons_hour h where h.day not in (select s.day from slow_hours_skip s) group by h.day having count(distinct h.location_code) >= 95 order by h.day desc limit 21) q;
  if coalesce(cardinality(w), 0) < 14 then return jsonb_build_object('none', true); end if;
  a := w[1]; z := w[cardinality(w)]; half := w[cardinality(w) / 2];
  select array_agg(day order by day) into ld from (select distinct day from orc_store_quarter order by day desc limit 28) q;
  with x as materialized (select h.location_code c, h.day, h.hour h, h.way in ('19', '20', '21') app, sum(h.checks) ck, sum(h.amount) am, sum(h.drink) dr, sum(h.drink - h.drink_any) dn, sum(h.drink_donut) dd
      from ct_addons_hour h join ct_locations l on l.code = h.location_code where l.active and l.code <> '000000' and h.day between a and z and h.day = any (w) group by 1, 2, 3, 4),
  sd as (select count(*) n, count(distinct c) s from (select distinct c, day from x) q),
  hr as (select h, sum(ck) ck, sum(am) am, coalesce(sum(ck) filter (where app), 0) ack, coalesce(sum(am) filter (where app), 0) aam from x group by 1),
  st as (select c, count(distinct day) n, coalesce(sum(ck) filter (where app), 0) ap, coalesce(sum(ck) filter (where app and h between 14 and 17), 0) app, coalesce(sum(ck) filter (where app and day <= half), 0) ap1, coalesce(sum(ck) filter (where app and h between 14 and 17 and day <= half), 0) app1,
      coalesce(sum(ck) filter (where not app and h between 5 and 10), 0) am, coalesce(sum(ck) filter (where not app and h between 14 and 17), 0) pm from x group by 1),
  yr as (select location_code c, sum(checks) filter (where hour between 5 and 10) am, sum(checks) filter (where hour between 14 and 17) pm from ct_hours_day where day between a - 364 and z - 364 and day not in (select s.day from slow_hours_skip s) group by 1),
  sh as (select code c, min(closes) cl, bool_or(all_day) ad from store_hours group by 1),
  f1 as (select location_code c, min(day) d from ct_sales_day where net >= 100 group by 1),
  rate as (select location_code c, sum(cost) / nullif(sum(reg_hours + ot_hours), 0) r from ct_labor_used where day between ld[1] - 27 and ld[cardinality(ld)] group by 1 having sum(reg_hours + ot_hours) > 0),
  lb as (select q.minute / 60 h, count(distinct q.location_code) s, sum(q.net) net, sum(q.checks) ck, sum(q.labor_cost) lab, sum(q.labor_cost / rate.r) ppl from orc_store_quarter q join ct_locations l on l.code = q.location_code join rate on rate.c = q.location_code where l.active and l.code <> '000000' and q.day = any (ld) and rate.r > 0 group by 1),
  ev (e, b, offer, lat) as (values (date '2026-11-10', array[date '2026-10-27', date '2026-11-03', date '2026-11-17'], '%Cookie Butter Cloud Latte w/Purch', '^Iced Latte Medium Cookie Butter Cloud Regular$'),
      (date '2026-12-14', array[date '2026-11-30', date '2026-12-07', date '2026-12-21'], 'Free Peppermint Mocha or %', '^(Hot|Iced) Medium Original (Peppermint Mocha|Toasted White Chocolate) Signature Latte$')),
  eh as materialized (select ev.e, h.location_code c, h.day, sum(h.checks) filter (where h.hour between 14 and 17) pm, sum(h.checks) filter (where h.hour between 5 and 13) am, sum(h.amount) filter (where h.hour between 14 and 17) pma, sum(h.amount) al from ev join ct_hours_day h on h.day = ev.e or h.day = any (ev.b) group by 1, 2, 3),
  es as (select e, c, max(pm) filter (where day = e) pm, max(am) filter (where day = e) am, max(pma) filter (where day = e) pma, max(al) filter (where day = e) al, avg(pm) filter (where day <> e) bpm, avg(am) filter (where day <> e) bam, avg(pma) filter (where day <> e) bpma, avg(al) filter (where day <> e) bal from eh group by 1, 2 having count(*) = 4 and max(pm) filter (where day = e) > 0),
  el as (select e, sum(h) filter (where day = e) h, sum(c) filter (where day = e) c, avg(h) filter (where day <> e) bh, avg(c) filter (where day <> e) bc from (select ev.e, u.day, sum(u.reg_hours + u.ot_hours) h, sum(u.cost) c from ev join ct_labor_used u on u.day = ev.e or u.day = any (ev.b) where exists (select 1 from es where es.e = ev.e and es.c = u.location_code) group by 1, 2) q group by 1),
  eo as (select ev.e, sum(o.uses) u, sum(o.amount) a from ev join orc_offer_day o on o.day = ev.e and o.offer like ev.offer group by 1),
  ec as (select ev.e, avg((select sum(v) from unnest(m.now_) v)) c from ev join menu_costs m on m.item ~ ev.lat and cardinality(m.missing) = 0 group by 1),
  -- did the next two weeks keep any of it: afternoon visits for each 1,000 morning ones, weekdays, two weeks before and two weeks after
  ew as (select ev.e, 1000.0 * sum(h.checks) filter (where h.day < ev.e and h.hour >= 14) / nullif(sum(h.checks) filter (where h.day < ev.e and h.hour <= 10), 0) b, 1000.0 * sum(h.checks) filter (where h.day > ev.e and h.hour >= 14) / nullif(sum(h.checks) filter (where h.day > ev.e and h.hour <= 10), 0) n
      from ev join ct_hours_day h on h.day between ev.e - 14 and ev.e + 14 and h.day <> ev.e and (h.hour between 5 and 10 or h.hour between 14 and 17) where extract(isodow from h.day) <= 5 and h.day not in (select s.day from slow_hours_skip s) group by 1),
  gm as (select m.* from orc_group_month m where m.kind = 'order_type' and m.period >= '2025-07' and m.read_at = (select max(y.read_at) from orc_group_month y where y.kind = m.kind and y.period = m.period)),
  mo as (select period, sum(n2) filter (where name = 'Delivery:DoorDash') dd, sum(n2) filter (where name = 'Delivery:Uber Eats') ue from gm group by 1),
  mu as (select to_char(day, 'YYYY-MM') period, sum(uses) u from orc_offer_day where delivery_app(offer) = 'DoorDash' group by 1),
  ms as (select to_char(day, 'YYYY-MM') period, count(*) n from ct_sales_day where location_code <> '000000' and net >= 100 and day >= '2025-07-01' group by 1),
  -- DoorDash by day at the stores on file since October 25, which is every day of it
  s46 as materialized (select distinct location_code c from ct_addons_hour where day = '2026-11-10'),
  dy as (select h.day, sum(h.checks) filter (where h.way = '21' and s46.c is not null) dd, sum(h.checks) filter (where h.way = '21') dda, sum(h.amount) filter (where h.way = '21') usd, count(distinct h.location_code) s from ct_addons_hour h left join s46 on s46.c = h.location_code where h.day between '2026-10-25' and '2026-12-31' group by 1),
  du as (select day, sum(uses) u, sum(uses) filter (where offer like 'DN7457%') six from orc_offer_day where day between '2026-10-25' and '2026-12-31' and delivery_app(offer) = 'DoorDash' group by 1),
  sg as (select sum(amount) / sum(qty) p from item_days_kept where day between a and z and not part and qty > 0 and item ~ '^(Hot|Iced) Medium Original .+ Signature Latte$'),
  sc as (select avg((select sum(v) from unnest(m.now_) v)) c from menu_costs m where m.item ~ '^(Hot|Iced) Medium Original .+ Signature Latte$' and cardinality(m.missing) = 0),
  dn as (select sum(d1a) / nullif(sum(d1q), 0) p, sum(dc) / nullif(sum(dd), 0) c from donut_money_days where day between a and z and ok and dd > 0),
  ch as (select min(day) a, max(day) z, count(distinct day) n, sum(uses) u from orc_offer_day where offer like 'DL7496%')
  select jsonb_build_object('from', a, 'to', z, 'days', cardinality(w), 'half', half, 'stores_n', (select s from sd), 'store_days', (select n from sd), 'skipped', (select coalesce(jsonb_agg(jsonb_build_array(s.day, s.why) order by s.day), '[]') from slow_hours_skip s where s.day between a and z),
      'hours', (select jsonb_agg(jsonb_build_array(h, ck, round(am), ack, round(aam)) order by h) from hr),
      'pm', (select jsonb_build_object('drink', sum(dr) filter (where h between 14 and 17), 'drink_only', sum(dn) filter (where h between 14 and 17), 'drink_donut', sum(dd) filter (where h between 14 and 17), 'checks', sum(ck) filter (where h between 14 and 17),
         'am_checks', sum(ck) filter (where h between 5 and 10), 'am_drink_only', sum(dn) filter (where h between 5 and 10)) from x where not app),
      'labor', jsonb_build_object('days', cardinality(ld), 'from', ld[1], 'to', ld[cardinality(ld)], 'hours', (select jsonb_agg(jsonb_build_array(h, s, round(net), ck, round(lab), round(ppl / s / cardinality(ld), 2)) order by h) from lb)),
      'food', (select jsonb_build_object('month', to_char(fm, 'YYYY-MM'), 'share', round(f.v / nullif(s.v, 0), 4)) from (select sum(food + paper) v from ct_food_day where day >= fm and day < fm + interval '1 month') f, (select sum(net) v from ct_sales_day where day >= fm and day < fm + interval '1 month' and location_code <> '000000') s),
      'keep', (insight_assume()->>'keep')::numeric, 'latte', jsonb_build_object('price', (select round(p, 2) from sg), 'cost', (select round(c, 2) from sc)), 'donut', (select jsonb_build_object('price', round(p, 2), 'cost', round(c, 3)) from dn),
      'events', (select jsonb_agg(jsonb_build_object('day', ev.e, 'base', to_jsonb(ev.b), 'stores', q.n, 'pm', q.pm, 'pm0', q.bpm, 'am', q.am, 'am0', q.bam, 'usd', q.pma, 'usd0', q.bpma, 'all', q.al, 'all0', q.bal, 'up', q.up, 'uses', eo.u, 'given', round(eo.a), 'cost', round(ec.c, 3), 'hours', round(el.h), 'hours0', round(el.bh), 'pay', round(el.c), 'pay0', round(el.bc), 'before', round(ew.b, 1), 'after', round(ew.n, 1)) order by ev.e)
         from ev join (select e, count(*) n, sum(pm) pm, round(sum(bpm)) bpm, sum(am) am, round(sum(bam)) bam, round(sum(pma)) pma, round(sum(bpma)) bpma, round(sum(al)) al, round(sum(bal)) bal, count(*) filter (where pm > bpm) up from es group by 1) q on q.e = ev.e left join el on el.e = ev.e left join eo on eo.e = ev.e left join ec on ec.e = ev.e left join ew on ew.e = ev.e),
      'dd_months', (select jsonb_agg(jsonb_build_array(mo.period, mo.dd, mo.ue, ms.n, mu.u) order by mo.period) from mo join ms using (period) left join mu using (period)),
      'dd_days', (select jsonb_agg(jsonb_build_array(dy.day, dy.dd, dy.dda, round(dy.usd), dy.s, du.u, coalesce(du.six, 0)) order by dy.day) from dy left join du using (day)),
      'chill', (select jsonb_build_object('from', a, 'to', z, 'days', n, 'uses', u) from ch),
      'stores', (select jsonb_agg(jsonb_build_array(st.c, l.state, st.n, st.ap, st.app, st.ap1, st.app1, st.am, st.pm, yr.am, yr.pm, sh.cl, coalesce(sh.ad, false), f1.d) order by st.c) from st join ct_locations l on l.code = st.c left join yr on yr.c = st.c left join sh on sh.c = st.c left join f1 on f1.c = st.c)) into r;
  return r || jsonb_build_object('ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $fn$;
revoke all on function public.slow_hours_make() from public, anon, authenticated; grant execute on function public.slow_hours_make() to service_role;

create or replace function public.slow_hours_keep() returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare t timestamptz := clock_timestamp(); v jsonb := slow_hours_make(); ms integer := round(extract(epoch from clock_timestamp() - t) * 1000);
begin
  if v ? 'none' then return -1; end if;
  insert into slow_hours_kept (made_at, answer, took_ms) values (now(), v, ms);
  return ms;
end $fn$;
revoke all on function public.slow_hours_keep() from public, anon, authenticated; grant execute on function public.slow_hours_keep() to service_role;

-- For the app. Members only
create or replace function public.dunkin_slow_hours() returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare d date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(made_on) into d from slow_hours_pairs;
  return jsonb_build_object('allowed', true, 'pairs', (select coalesce(jsonb_agg(jsonb_build_array(p.k, p.pair, p.code, p.twin) order by p.k, p.pair), '[]') from slow_hours_pairs p where p.made_on = d), 'pairs_on', d)
    || coalesce((select k.answer || jsonb_build_object('made', k.made_at) from slow_hours_kept k order by k.made_at desc limit 1), jsonb_build_object('none', true));
end $fn$;
revoke all on function public.dunkin_slow_hours() from public, anon; grant execute on function public.dunkin_slow_hours() to authenticated, service_role;
