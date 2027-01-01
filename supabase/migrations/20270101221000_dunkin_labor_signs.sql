-- What the data itself says about the stores over on labor, before anyone asks: does it look like people who belong to other stores, a clock-in nobody ends, or more crew?
-- Store totals only: nothing here reads a person's hours or name. Signs, never facts: the page says "looks like" and shows what it rests on.
-- Same days and same line as the labor finding (insight_labor): Illinois against Illinois, the other states together, over the same 92 days.
--   hours, usual_hours    hours a day, and what stores with the same visits use (peer_usual)
--   by_day                the extra hours on each weekday, Monday first, each weekday held against that same weekday at the other stores. Even all week, slow days too, is a fixed block
--   people, usual_people  people on the clock a day
--   pay, pay_mid          dollars an hour before the overtime half is added (cost over hours + half the overtime hours), and the middle store's
--   ot, ot_mid            overtime as a share of hours
--   open, open_mid        hours of the day with sales, last 28 days. A store that rings all night needs a night crew
--   shut                  days of the last year with under $100 of sales and 20 or more hours on the clock
--   full                  of the 92 days, how many have overtime of exactly one whole day, 24 hours. A clock-in nobody ends looks like this
--   near, near_over       sister stores within 8 straight-line miles, and their labor dollars a day over (or under) usual, added up. People clocked here and working there would leave those under
-- looks: clock, night, pay, mixed, block, crew. The cut-offs are in "r" below and come back with the answer.
create or replace function public.dunkin_labor_signs() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare r constant jsonb := '{"pay_high":1,"pay_some":0.5,"few_hours":0.1,"even":0.75,"full_days":5,"shut_days":2,"all_night":20,"near":8}'; v_a date; v_z date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select (a.answer->>'from')::date, (a.answer->>'to')::date into v_a, v_z from insight_answers a where a.what = 'labor';
  if v_z is null then return jsonb_build_object('allowed', true, 'stores', '[]'::jsonb); end if;
  with q as materialized (select b.location_code c, case when l.state = 'IL' then 'IL' else 'Other' end g, extract(isodow from b.day)::int w, (b.reg_hours + b.ot_hours)::float8 h, b.ot_hours::float8 o, b.cost::float8 cost, b.people::float8 p, s.checks::float8 v
      from ct_labor_day b join ct_sales_day s on s.location_code = b.location_code and s.day = b.day join ct_locations l on l.code = b.location_code
      where b.day between v_a and v_z and s.net >= 100 and b.cost > 0 and l.active and l.code <> '000000'),
  t as materialized (select c, g, count(*) n, avg(h) h, avg(p) p, avg(v) v, sum(cost) / nullif(sum(h) + 0.5 * sum(o), 0) pay, 100 * sum(o) / nullif(sum(h), 0) ot, count(*) filter (where o between 23.9 and 24.02) fl from q group by 1, 2 having count(*) >= 30),
  u as (select z.* from (select array_agg(c order by c) c, peer_usual(array_agg(v order by c), array_agg(h order by c), array_agg(g order by c)) h, peer_usual(array_agg(v order by c), array_agg(p order by c), array_agg(g order by c)) p from t) a, unnest(a.c, a.h, a.p) z(c, uh, up)),
  d as materialized (select c, g || w k, w, avg(h) h, avg(v) v from q where c in (select c from t) group by 1, 2, 3 having count(*) >= 6),
  x as (select z.c, jsonb_agg(round((z.h - z.uh)::numeric, 1) order by z.w) by_day, min(z.h - z.uh) lo, avg(z.h - z.uh) av from (select array_agg(c order by c, w) c, array_agg(w order by c, w) w, array_agg(h order by c, w) h, peer_usual(array_agg(v order by c, w), array_agg(h order by c, w), array_agg(k order by c, w)) uh from d) a, unnest(a.c, a.w, a.h, a.uh) z(c, w, h, uh) group by z.c),
  op as (select e.c, avg(e.n) n from (select location_code c, day, count(*) filter (where amount > 0) n from ct_hours_day where day > v_z - 28 and day <= v_z and sched_holiday(day) is null group by 1, 2) e where e.n > 0 group by 1),
  mid as (select t.g, percentile_cont(0.5) within group (order by t.pay) pay, percentile_cont(0.5) within group (order by t.ot) ot, percentile_cont(0.5) within group (order by op.n) op from t left join op using (c) group by 1),
  li as (select i.code c from insight_rows i where i.kind = 'labor' and i.code <> ''),
  sh as (select b.location_code c, count(*) n, max(b.day) last from ct_labor_day b left join ct_sales_day s on s.location_code = b.location_code and s.day = b.day where b.day between v_z - 364 and v_z and b.location_code in (select c from li) and coalesce(s.net, 0) < 100 and b.reg_hours + b.ot_hours >= 20 group by 1),
  ne as (select e->>'code' c, count(*) n, sum((o->>'over')::numeric) v from insight_answers a, jsonb_array_elements(a.answer->'stores') e, jsonb_array_elements(e->'near') f, insight_answers b, jsonb_array_elements(b.answer->'stores') o
      where a.what = 'places' and b.what = 'labor' and (f->>1)::numeric <= (r->>'near')::numeric and o->>'code' = f->>0 and e->>'code' in (select c from li) group by 1),
  f as (select t.*, u.uh, u.up, x.by_day, x.lo, x.av, op.n op, mid.pay mpay, mid.ot mot, mid.op mop, coalesce(sh.n, 0) shut, sh.last, ne.n near, ne.v near_over from li join t using (c) join u using (c) left join x using (c) left join op using (c) join mid on mid.g = t.g left join sh using (c) left join ne using (c))
  select jsonb_build_object('allowed', true, 'from', v_a, 'to', v_z, 'rules', r, 'stores', coalesce(jsonb_agg(jsonb_build_object('code', c, 'group', g, 'days', n, 'hours', round(h::numeric, 1), 'usual_hours', round(uh::numeric, 1), 'by_day', by_day, 'people', round(p::numeric, 1), 'usual_people', round(up::numeric, 1),
      'pay', round(pay::numeric, 2), 'pay_mid', round(mpay::numeric, 2), 'ot', round(ot::numeric, 1), 'ot_mid', round(mot::numeric, 1), 'open', round(op, 1), 'open_mid', round(mop::numeric, 1), 'shut', shut, 'shut_last', last, 'full', fl, 'near', coalesce(near, 0), 'near_over', round(near_over),
      'looks', case when shut >= (r->>'shut_days')::int or fl >= (r->>'full_days')::int then 'clock' when op >= (r->>'all_night')::int and mop < (r->>'all_night')::int then 'night'
                    when h - uh < (r->>'few_hours')::float8 * uh and pay - mpay >= (r->>'pay_high')::float8 then 'pay' when pay - mpay >= (r->>'pay_high')::float8 then 'mixed'
                    when pay - mpay >= (r->>'pay_some')::float8 and lo >= (r->>'even')::float8 * av then 'block' else 'crew' end) order by h - uh desc), '[]'::jsonb)) into v_out from f;
  return v_out;
end $fn$;
revoke all on function public.dunkin_labor_signs() from public, anon;
grant execute on function public.dunkin_labor_signs() to authenticated, service_role;
