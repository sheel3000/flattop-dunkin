-- order_guide_store again: a day more than two days back with no sales on file is a day the store was shut (Christmas), so it counts as no visits. Before, one such day left the store without its visits, and a shelf count couldn't be used there.
create or replace function public.order_guide_store(p_store text, p_today date, p_moves jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $fn$
declare v_days date[]; v_last date; v_dows int[]; v_gap int; v_next date; v_after date; d date; v jsonb; n int;
begin
  select array_agg(x.day order by x.day) into v_days from (select l.invoice_date as day from ct_order_lines l where l.location_code = p_store and l.vendor_code = 'NDCP' and l.invoice_date between p_today - 140 and p_today group by 1 having sum(l.qty_billed * l.price_billed) >= 800) x;
  n := coalesce(cardinality(v_days), 0);
  if n < 8 then return jsonb_build_object('code', p_store, 'trucks', n, 'why', 'few'); end if;
  v_last := v_days[n];
  if v_last < p_today - 21 then return jsonb_build_object('code', p_store, 'trucks', n, 'last', v_last, 'why', 'quiet'); end if;
  select array_agg(q.w) into v_dows from (select extract(dow from u)::int w from unnest(v_days) u where u > v_last - 42 group by 1 having count(*) >= 4) q;
  if v_dows is null then return jsonb_build_object('code', p_store, 'trucks', n, 'last', v_last, 'why', 'no day'); end if;
  v_gap := round(7.0 / cardinality(v_dows));
  d := v_last;
  loop d := d + 1; exit when d > v_last + 28 or v_after is not null;
    if extract(dow from d)::int = any (v_dows) and d >= coalesce(v_next, v_last) + (v_gap + 1) / 2 then
      if v_next is null then if d > p_today then v_next := d; end if; else v_after := d; end if;
    end if;
  end loop;
  with t as materialized (select u.day, u.i from unnest(v_days) with ordinality u(day, i) where u.i > n - 16),
  l as materialized (select o.product_number p, t.i - (n - 8) as k, t.day, sum(o.qty_billed * coalesce(o.pack_units, 1)) units, max(o.pack_units) pu, (array_agg(o.package order by o.line desc))[1] pk, (array_agg(o.price_billed order by o.line desc) filter (where o.price_billed > 0))[1] pr
      from t join ct_order_lines o on o.location_code = p_store and o.invoice_date = t.day where o.vendor_code = 'NDCP' and o.qty_billed <> 0 group by 1, 2, 3),
  e as (select distinct on (p) p, coalesce(pu, 1) pu, pk, pr from l where pr is not null order by p, k desc),
  g as materialized (select l.p, sum(l.units / nullif(e.pu, 0)) filter (where l.k > 0) s8, count(*) filter (where l.k > 0) n8, count(*) filter (where l.k <= 0) n0, count(*) filter (where l.k > 4) n4, min(l.day) a, max(l.day) z,
        jsonb_build_array(coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 1), 2), 0), coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 2), 2), 0), coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 3), 2), 0), coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 4), 2), 0), coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 5), 2), 0), coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 6), 2), 0), coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 7), 2), 0), coalesce(round(sum(l.units / nullif(e.pu, 0)) filter (where l.k = 8), 2), 0)) q, max(e.pk) pk, max(e.pr) pr
      from l join e on e.p = l.p group by l.p, e.pu),
  sn as materialized (select distinct on (c.product_number) c.product_number p, c.product, c.category from ct_stock c where c.product_number in (select g.p from g) order by c.product_number, (c.location_code = p_store) desc),
  nm as (select g.*, coalesce(up.name, s.product) name, s.category cat, p_moves->>g.p mv, up.grp from g left join use_products up on up.product = g.p
      left join sn s on s.p = g.p where coalesce(s.category, '') <> 'Service'),
  vis as (select sum(c) filter (where day < v_next) c_all, sum(c) filter (where day >= p_today and day < v_next) c_to, sum(c) filter (where day >= v_next) c_after, count(*) filter (where c is null) c_gone from
      (select x.day, coalesce(case when x.day < p_today then s.checks end, f.checks, case when x.day < p_today - 2 then 0 end) c from (select v_days[n - 7] + i as day from generate_series(0, v_after - 1 - v_days[n - 7]) i) x
        left join ct_sales_day s on s.location_code = p_store and s.day = x.day left join forecast_days(p_today - 2, v_after - 1, p_store) f on f.day = x.day) y)
  select jsonb_build_object('code', p_store, 'trucks', n, 'last', v_last, 'next', v_next, 'after', v_after, 'days', to_jsonb(v_days[n - 7:n]), 'dows', to_jsonb(v_dows),
      'v', (select case when c_gone = 0 then jsonb_build_array(round(c_all::numeric), round(c_to::numeric), round(c_after::numeric)) end from vis),
      'holiday', (select jsonb_build_array(h.day, h.name) from (select (v_last + i) as day, (select x.name from holiday_on(v_last + i) x) as name from generate_series(1, v_after - v_last) i) h where h.name is not null order by h.day limit 1),
      'items', (select coalesce(jsonb_agg(jsonb_build_array(p, name, cat, pk, q, round(s8 / 8, 2), floor(s8 / 8 + 0.5), pr, case when cat in ('DD Food COGS', 'DD Paper COGS') then 1 else 0 end, grp) order by s8 / 8 * pr desc), '[]'::jsonb) from nm where name is not null and mv is null and n8 >= 4 and n4 > 0 and not (n0 = 0 and n8 <= 4 and a >= v_days[n - 3])),
      -- left out: why, name, last day, trucks of the last 8 it came on, cases on the last truck
      'out', (select coalesce(jsonb_agg(jsonb_build_array(case when mv is not null then mv when n4 = 0 and n8 + n0 >= 5 then 'stopped' when n0 = 0 and a >= v_days[n - 3] then 'new here' else 'now and then' end, coalesce(name, p), z, n8, q->-1) order by z desc, name), '[]'::jsonb)
         from nm where mv is not null or name is null or n8 < 4 or n4 = 0 or (n0 = 0 and n8 <= 4 and a >= v_days[n - 3]))) into v from (select 1) one;
  return v;
end $fn$;
revoke all on function public.order_guide_store(text, date, jsonb) from public, anon, authenticated;
grant execute on function public.order_guide_store(text, date, jsonb) to service_role;
