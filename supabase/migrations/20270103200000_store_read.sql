-- What we'd do at each store: up to a handful of plain moves, most dollars first. Rules only: no language model, nobody's name, store totals only. See docs/products/storeread.md.
-- It puts answers the app already keeps into moves. It finds nothing new: a store and an ingredient are here only if Find money lists them.
--   order   each food and drink line of a store on the use finding, and bacon at the stores on the bacon finding. now = cases billed in the recent half of use_store. target = what the register and the recipes used
--           in that half, times what the middle store buys for each one it uses (bacon: the middle store of its own state group). Never below what it used. Left out when it isn't a whole case less in 13 weeks.
--           usd = the finding's own yearly dollars, or what the cut comes to if that is less. The finding takes the smaller of two stretches.
--           Bacon stores with no stock count on file have no row in use_store: those say dollars a week, from the bacon finding.
--   ask     add-ons, step for step as app/src/dunkin/addons.ts (lines, alike, askOf; 0.28 is its FOOD_COST): the three hours in a row with the most to gain, and what to ask for.
--           usd = kept a year after the food if those three hours came up to the 12 stores nearest in visits; usd_high = if the whole day did, which is what the Add-ons page shows. check when it sells under half of what they do: that is more than asking
--   trim    lever_room, hours_cut: hours a week over stores like it two quarters running, and what would be kept after lost sales, low to middle. Never the whole gap
--   spread  labor dollars at or under stores with the same visits and sales (the two together), and steady overtime: 10 hours or more in at least 8 of the last 13 weeks or so, and over 5% of hours. Total hours stay the same.
--           usd = 0.3% of the labor bill, usd_high = 2.1%: what it did where overtime was cut and total hours stayed level (docs/levers.md, 7 changes), never past the whole extra half
--   why     what we say about people. Adding hours is never a move: over 122 changes it lost money on average (docs/levers.md). clock = payroll has not said what the manager clock is (labor_clock_state): no labor move
-- A store has one labor move at the most, so labor dollars are never counted twice. Bacon and the use finding are different products.
-- The order is by the middle of each range. Totals add the low ends.
--   mix     under a third of what it bought is rung up under its own name. Then the register is the likelier fault (another button, or given away), so no target: find out first
-- sure: measured (what was bought and rung up is on file, in two stretches), estimated (an assumption is in it), check (worth checking first: chance alone would put a third or more of that product's dollars on the list, or the middle store itself buys 40% more than it rings up, or mix, or bacon bought read normal in half the quarters, or no stock count).
create or replace function public.store_read_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare v_up date := (select max(upto) from use_store); v_last date := (select max(day) from ct_labor_used where cost > 0); v_sales date := (select max(day) from ct_sales_day where net >= 100); v_room date := (select max(made_on) from lever_room where k = 'hours_cut');
  ad jsonb := (select answer from kept_answers where k = 'addons'); us jsonb := (select answer from insight_answers where what = 'use'); ba jsonb := (select answer from insight_answers where what = 'bacon'); la jsonb := (select answer from insight_answers where what = 'labor');
  v_shaky jsonb := coalesce((select answer->'shaky' from kept_answers where k = 'use_why'), '[]'); v_out jsonb; pf float8; pd float8; kf float8; kd float8;
begin
  pf := (ad->'price'->>'food')::float8; pd := (ad->'price'->>'donut')::float8; kf := pf * (1 - 0.28); kd := pd - (ad->'price'->>'donut_cost')::float8;
  with st as materialized (select l.code c, case when l.state = 'IL' then 'IL' else 'Other' end g, exists (select 1 from labor_clock_state k where k.code = l.code and k.paid is null) clk, exists (select 1 from insight_rows i where i.kind = 'broke' and i.code = l.code) broke,
        coalesce((select bool_or(h.all_day) from store_hours h where h.code = l.code), false) a24, coalesce(sf.from_day > v_last, false) yng
      from ct_locations l left join same_store_from() sf on sf.code = l.code where l.active and l.code <> '000000' and exists (select 1 from ct_sales_day s where s.location_code = l.code and s.day > v_sales - 7 and s.net >= 100)),
  -- order less
  u as materialized (select s.location_code c, s.product p, s.bought2::float8 b, s.used2::float8 u, s.usd2::float8 usd, s.pack::float8 pack, (s.upto - s.mid)::float8 d from use_store s where s.upto = v_up and s.bought2 > 0),
  mid as (select p, 1 / nullif(1 - greatest(percentile_cont(0.5) within group (order by 1 - u / b), 0), 0) m, count(*) n from u group by 1),
  bs as materialized (select e->>'code' c, e->>'group' g, e->>'by' way, (e->>'bought')::float8 bought, (e->>'usual')::float8 usual, (e->>'usd_year')::float8 yr from jsonb_array_elements(ba->'stores') e),
  bmid as (select bs.g, percentile_cont(0.5) within group (order by u.b / u.u) m, count(*) n from bs join u on u.c = bs.c and u.p = 'P10775' and u.u > 0 where bs.way = 'book' group by 1),
  luck as (select e->>'product' p, coalesce((us->'luck'->>(e->>'product'))::float8, 0) / nullif((e->>'listed')::float8, 0) s from jsonb_array_elements(us->'products') e),
  pair as (select i.code c, l->>4 p, l->>0 name, (l->>1)::float8 yr, coalesce(luck.s, 1) >= 1 / 3.0 or mid.m >= 1.4 shaky, mid.m, mid.n from insight_rows i join jsonb_array_elements(us->'stores') e on e->>'code' = i.code cross join jsonb_array_elements(e->'lines') l join mid on mid.p = l->>4 left join luck on luck.p = l->>4 where i.kind = 'use' and i.code <> ''
      union all select i.code, 'P10775', 'Bacon', bs.yr, v_shaky ? i.code, bmid.m, bmid.n from insight_rows i join bs on bs.c = i.code and bs.way = 'book' join bmid on bmid.g = bs.g where i.kind = 'bacon'),
  cut as (select pair.*, u.u < u.b / 3 mix, case when u.pack = 1 then up.many end unit, u.b / u.pack / u.d * 7 now, greatest(u.u, u.u * pair.m) / u.pack / u.d * 7 tgt, u.u / u.pack / u.d * 7 used, (u.b - greatest(u.u, u.u * pair.m)) / u.b * u.usd * 365 / u.d usd2, round(u.b / u.pack * 91 / u.d) q_now, greatest(round(greatest(u.u, u.u * pair.m) / u.pack * 91 / u.d), ceil(u.u / u.pack * 91 / u.d - 0.0001)) q_tgt, u.pack from pair join u using (c, p) left join use_products up on up.product = pair.p),
  ord as (select c, case when mix then yr else least(yr, usd2) end usd, null::float8 hi, jsonb_build_object('kind', 'order', 'p', p, 'name', name, 'sure', case when mix or shaky then 'check' else 'measured' end, 'mix', case when mix then true end, 'unit', unit, 'now', round(now::numeric, 3), 'target', case when not mix then round(tgt::numeric, 3) end, 'used', round(used::numeric, 3), 'mid', round(100 * (m - 1)::numeric, 1), 'alike', n) j from cut where case when mix then yr else least(yr, usd2) end > 0 and (mix or q_tgt < q_now)
      union all select bs.c, bs.yr, null, jsonb_build_object('kind', 'order', 'p', 'P10775', 'name', 'Bacon', 'sure', 'check', 'now_usd', round((bs.bought / 13)::numeric), 'target_usd', round((bs.usual / 13)::numeric)) from insight_rows i join bs on bs.c = i.code and bs.way <> 'book' where i.kind = 'bacon' and bs.bought > bs.usual),
  -- ask for more: the same steps as app/src/dunkin/addons.ts
  s as materialized (select e->>'code' c, (e->>'dt')::boolean dt, (e->>'days')::float8 d, (e->>'visits')::float8 v, (e->'asked'->>0)::float8 dr, (e->'asked'->>1)::float8 a, 100 * ((e->'asked'->>1)::float8 - (e->'asked'->>2)::float8) / nullif((e->'asked'->>0)::float8, 0) g1, 100 * ((e->'asked'->>3)::float8 - (e->'asked'->>4)::float8) / nullif((e->'asked'->>0)::float8, 0) gf, 100 * ((e->'asked'->>5)::float8 - (e->'asked'->>6)::float8) / nullif((e->'asked'->>0)::float8, 0) gd,
        (e->'asked'->>4)::float8 ef, (e->'asked'->>6)::float8 ed from jsonb_array_elements(coalesce(ad->'stores', '[]')) e),
  near as (select s.c, x.* from s cross join lateral (select count(*) n, percentile_cont(0.5) within group (order by q.g1) m1, percentile_cont(0.5) within group (order by q.gf) mf, percentile_cont(0.5) within group (order by q.gd) md from (select o.g1, o.gf, o.gd from s o where o.dt = s.dt and o.c <> s.c and o.v > 0 and s.v > 0 order by abs(ln(o.v / s.v)), o.c limit 12) q) x),
  gap as materialized (select s.*, near.mf, near.md, near.n, s.g1 - near.m1 gap, greatest(0, near.m1 - s.g1) / 100 * s.dr / s.d more, coalesce(s.ef / nullif(s.ef + s.ed, 0), 0.5) wf from s join near using (c) where near.n >= 8),
  h as materialized (select r->>0 c, (r->>1)::int h, (r->>2)::float8 dr, (r->>3)::float8 a, (r->>5)::float8 f, (r->>6)::float8 ef, (r->>7)::float8 dn, (r->>8)::float8 ed from jsonb_array_elements(coalesce(ad->'by_hour', '[]')) r),
  h2 as (select h.c, h.h, w.w, h.dr, h.a, case when w.w = 1 then h.f else h.dn end has, case when w.w = 1 then h.ef + gap.mf / 100 * h.dr - h.f else h.ed + gap.md / 100 * h.dr - h.dn end sh from h join gap using (c) cross join (values (1), (2)) w(w) where gap.gap <= -1),
  h3 as (select c, h, w, count(*) over z n, sum(dr) over z dr, sum(a) over z a, sum(has) over z has, sum(sh) over z sh, sum(sh) over z * case when w = 1 then kf else kd end val from h2 window z as (partition by c, w order by h range between current row and 2 following)),
  best as (select distinct on (c) * from h3 where n = 3 and val > 0 order by c, val desc, w, h),
  ask as (select gap.c, least(b.val / gap.d * 365, gap.more * 365 * (gap.wf * kf + (1 - gap.wf) * kd)) usd, gap.more * 365 * (gap.wf * kf + (1 - gap.wf) * kd) hi, jsonb_build_object('kind', 'ask', 'sure', case when b.has < 0.5 * (b.has + b.sh) then 'check' else 'estimated' end, 'from', b.h, 'to', b.h + 3, 'what', case b.w when 1 then 'food' else 'donut' end, 'rate', round((100 * b.has / b.dr)::numeric, 1), 'like', round((100 * (b.has + b.sh) / b.dr)::numeric, 1), 'day_rate', round((100 * gap.a / gap.dr)::numeric, 1), 'day_like', round((100 * gap.a / gap.dr - gap.gap)::numeric, 1), 'more', round((b.sh / gap.d)::numeric, 1), 'days', gap.d) j from gap join best b using (c) where gap.more > 0),
  -- people
  wk as (select location_code c, day - extract(dow from day)::int w, sum(ot_hours)::float8 o, sum(reg_hours + ot_hours)::float8 t, sum(cost)::float8 y, count(*) n from ct_labor_used where day > v_last - 91 and day <= v_last and cost > 0 group by 1, 2),
  ot as materialized (select c, 7 * sum(o) / sum(n) ot, 7 * sum(t) / sum(n) hours, 365 * sum(y) / sum(n) bill, sum(y) / nullif(sum(t) + 0.5 * sum(o), 0) rate, count(*) filter (where o >= 10) steady from wk group by 1 having sum(n) >= 60),
  lb as materialized (select e->>'code' c, (e->>'over')::float8 o, (e->>'by_sales')::float8 s from jsonb_array_elements(la->'stores') e),
  pe as materialized (select st.*, ot.ot, ot.hours, ot.bill, ot.rate, ot.steady, lb.o, lb.s, r.hours_week, r.low_usd::float8 low, r.mid_usd::float8 mid, coalesce(ot.steady >= 8 and ot.ot > 0.05 * ot.hours, false) heavy from st left join ot using (c) left join lb using (c) left join lever_room r on r.code = st.c and r.k = 'hours_cut' and r.made_on = v_room),
  pk as materialized (select pe.*, case when clk then 'clock' when broke then 'broke' when a24 then 'all24' when yng then 'new' when hours_week > 0 and low > 0 then 'trim' when o is null then 'none' when heavy and (o + s) / 2 <= 0 then 'spread' when heavy then 'overtime' when (o + s) / 2 > 40 then 'over' else 'fine' end why from pe),
  lab as (select c, low usd, mid hi, jsonb_build_object('kind', 'trim', 'sure', 'estimated', 'hours_week', hours_week, 'hours', round(hours::numeric), 'ot', case when heavy then round(ot::numeric) end) j from pk where why = 'trim'
      union all select c, least(0.003 * bill, 26 * rate * ot), least(0.021 * bill, 26 * rate * ot), jsonb_build_object('kind', 'spread', 'sure', 'estimated', 'hours', round(hours::numeric), 'ot', round(ot::numeric), 'weeks', steady, 'half', round((rate / 2)::numeric, 2)) from pk where why = 'spread'),
  a as (select * from ord union all select * from ask union all select * from lab),
  act as (select c, jsonb_agg(jsonb_strip_nulls(j || jsonb_build_object('usd', round(usd::numeric), 'usd_high', case when hi > usd then round(hi::numeric) end)) order by (usd + coalesce(hi, usd)) / 2 desc, j->>'kind', j->>'name') j, sum(usd) usd, sum(usd) filter (where j->>'kind' = 'order') o, sum(usd) filter (where j->>'kind' = 'ask') k, sum(usd) filter (where j->>'kind' in ('trim', 'spread')) l from a join st using (c) group by 1)
  select jsonb_build_object('allowed', true, 'food', jsonb_build_object('from', (select min(mid) + 1 from use_store where upto = v_up), 'to', v_up), 'labor', jsonb_build_object('from', v_last - 90, 'to', v_last), 'asks', jsonb_build_object('from', ad->'from', 'to', ad->'to', 'days', ad->'days'), 'room', v_room,
      'past', (select jsonb_object_agg(r.k, jsonb_build_object('usd', r.effect, 'lo', r.lo, 'hi', r.hi, 'n', r.changes, 'stores', r.stores)) from lever_results r where r.made_on = (select max(made_on) from lever_results) and r.k in ('hours_cut', 'hours_added', 'short_and_overtime', 'overtime_cut')),
      'stores', (select jsonb_object_agg(pk.c, jsonb_strip_nulls(jsonb_build_object('acts', coalesce(act.j, '[]'), 'usd', round(act.usd::numeric), 'order', round(act.o::numeric), 'ask', round(act.k::numeric), 'people', round(act.l::numeric), 'why', pk.why, 'ot', case when pk.heavy and not pk.clk then round(pk.ot::numeric) end, 'counted', case when exists (select 1 from use_store z where z.upto = v_up and z.location_code = pk.c) then true end, 'rated', case when exists (select 1 from gap where gap.c = pk.c) then true end))) from pk left join act using (c))) into v_out;
  return v_out;
end $$;
revoke all on function public.store_read_make() from public, anon, authenticated; grant execute on function public.store_read_make() to service_role;

create or replace function public.keep_store_read() returns void language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); j jsonb := store_read_make();
begin
  insert into kept_answers (k, answer, took_ms, made_at) values ('store_read', j, (extract(epoch from clock_timestamp() - t) * 1000)::int, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
end $$;
revoke all on function public.keep_store_read() from public, anon, authenticated; grant execute on function public.keep_store_read() to service_role;

-- What the pages read, members only. A store: its own part and what every card shares. None: every store
create or replace function public.dunkin_store_read(p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare j jsonb; v_at timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer, made_at into j, v_at from kept_answers where k = 'store_read';
  if j is null then return '{"allowed":true,"none":true}'::jsonb; end if;
  if p_store is not null then j := (j - 'stores') || jsonb_build_object('stores', case when j->'stores' ? p_store then jsonb_build_object(p_store, j->'stores'->p_store) else '{}'::jsonb end); end if;
  return j || jsonb_build_object('made_at', v_at);
end $$;
revoke all on function public.dunkin_store_read(text) from public, anon; grant execute on function public.dunkin_store_read(text) to authenticated, service_role;
