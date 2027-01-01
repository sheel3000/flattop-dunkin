-- The proof that recipes, units and book agree, redone: store by store, without a store's product whose book stood at nothing (the book hides what went below zero), and over the longest stretch the item days
-- cover, so it grows by itself as older item days land. The answer gains how many stores each product was checked at.
-- The stretch: it ends on the latest Saturday of the book with item days behind it, and starts on the earliest one from which nine days in ten have items on file at 20 stores or more.
-- When no stretch is covered that well, the shortest one of two to six weeks with eight or more item days, as before. Each store's own item days are carried to the whole stretch by its own visits.
create or replace function public.use_check() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare a date; e date; v_days date[]; v jsonb;
begin
  with d as materialized (select day from ct_counts where storage <> 'UNASGN' group by 1 having count(distinct location_code) >= 60), g as materialized (select day from ct_items_day group by 1 having count(distinct location_code) >= 20),
  s as (select x.day d0, y.day d1, (select array_agg(g.day order by g.day) from g where g.day > x.day and g.day <= y.day) dd from d x join d y on y.day - x.day >= 14),
  c as (select s.*, cardinality(s.dd) >= 0.9 * (s.d1 - s.d0) whole from s where cardinality(s.dd) >= 8)
  select c.d0, c.d1, c.dd into a, e, v_days from c where c.whole or c.d1 - c.d0 <= 42 order by c.d1 desc, c.whole desc, case when c.whole then c.d1 - c.d0 else c.d0 - c.d1 end desc limit 1;
  if a is null then return null; end if;
  with k as materialized (select c.location_code c, c.product_number p, sum(c.qty) filter (where c.day = a) q0, sum(c.qty) filter (where c.day = e) q1 from ct_counts c join use_products u on u.product = c.product_number and u.per is not null where c.storage <> 'UNASGN' and c.day in (a, e) group by 1, 2 having count(distinct c.day) = 2),
  f as materialized (select s.location_code c, sum(s.checks)::numeric / nullif(sum(s.checks) filter (where i.day is not null), 0) f from ct_sales_day s left join (select distinct location_code, day from ct_items_day where day = any (v_days)) i on i.location_code = s.location_code and i.day = s.day
        where s.day > a and s.day <= e group by 1 having count(i.day) >= 0.8 * cardinality(v_days)),
  b as (select o.location_code c, o.product_number p, sum(o.qty_billed * o.pack_units) b from ct_order_lines o join use_products u on u.product = o.product_number and u.per is not null join f on f.c = o.location_code where o.invoice_date > a and o.invoice_date <= e group by 1, 2),
  ok as materialized (select k.c, k.p, k.q0 + coalesce(b.b, 0) - k.q1 used from k join f on f.c = k.c left join b on b.c = k.c and b.p = k.p where k.q0 > 0.001 and k.q1 > 0.001),
  it as materialized (select i.location_code c, btrim(i.item) item, sum(i.qty) q from ct_items_day i join f on f.c = i.location_code where i.day = any (v_days) and not i.part group by 1, 2),
  rg as materialized (select it.c, r.product p, sum(it.q * r.qty / u.per) used from it join recipe_uses r on r.item = it.item join use_products u on u.product = r.product and u.unit = r.unit where r.made_at = (select max(made_at) from recipe_uses) group by 1, 2)
  select jsonb_build_object('from', a, 'to', e, 'days', cardinality(v_days), 'stores', (select count(distinct c) from ok), 'products', (select jsonb_agg(jsonb_build_array(q.name, q.r, q.b, q.n) order by q.sort) from (
    select u.name, u.sort, round(sum(coalesce(rg.used, 0) * f.f) / nullif(sum(ok.used), 0), 3) r, round(sum(ok.used)) b, count(*) n from ok left join rg using (c, p) join f using (c) join use_products u on u.product = ok.p group by 1, 2 having sum(ok.used) > 0 and count(*) >= 10) q)) into v;
  return v;
end $fn$;
revoke all on function public.use_check() from public, anon, authenticated;
