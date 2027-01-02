-- PROFIT BY MENU ITEM, mended: what the donut kitchen's August prices add. Additive, except the words of one open question that came from here.
-- The first version took the rise on flavors sold in July and put it on every flavor of today. A third of December's Munchkins are holiday kinds that were never sold in July,
-- and July's own specials did not go up in August, so that made $48,000 a month read as $73,000. Now a flavor counts only when it was bought in both; new ones are shown on their own.
create or replace function public.menu_kitchen(p_month date) returns table (area text, kind text, same_units numeric, same_was numeric, same_bill numeric, new_units numeric, new_bill numeric, gone_units numeric, gone_bill numeric)
language sql stable security definer set search_path to 'public' set jit to 'off' as $$
  with l as materialized (select case when g.state = 'IL' then 'IL' else 'IN' end area, k.kind, o.vendor_item v, o.invoice_date >= date_trunc('month', p_month) now_, sum(o.qty_billed * o.pack_units) u, sum(o.amount) t
      from ct_order_lines o join ct_locations g on g.code = o.location_code join donut_kinds k on k.vendor_item = o.vendor_item
      where o.vendor_code = 'SUP' and k.kind <> 'other' and o.amount is not null and o.pack_units > 0
        and (o.invoice_date between date '2026-07-05' and date '2026-07-31' or (o.invoice_date >= date_trunc('month', p_month) and o.invoice_date < date_trunc('month', p_month) + interval '1 month')) group by 1, 2, 3, 4),
  f as (select l.area, l.kind, l.v, coalesce(sum(u) filter (where not now_), 0) u0, coalesce(sum(t) filter (where not now_), 0) t0, coalesce(sum(u) filter (where now_), 0) u1, coalesce(sum(t) filter (where now_), 0) t1 from l group by 1, 2, 3)
  select f.area, f.kind, coalesce(sum(u1) filter (where u0 > 0 and u1 > 0), 0), coalesce(sum(u1 * t0 / nullif(u0, 0)) filter (where u0 > 0 and u1 > 0), 0), coalesce(sum(t1) filter (where u0 > 0 and u1 > 0), 0),
    coalesce(sum(u1) filter (where u0 <= 0 and u1 > 0), 0), coalesce(sum(t1) filter (where u0 <= 0 and u1 > 0), 0), coalesce(sum(u0) filter (where u1 <= 0 and u0 > 0), 0), coalesce(sum(t0) filter (where u1 <= 0 and u0 > 0), 0) from f group by 1, 2
$$;
comment on function public.menu_kitchen(date) is 'The donut kitchen''s bills for a month against July 5 to 31, 2026. same_: flavors bought in both, at July''s price (was) and as billed. new_: not bought in July. gone_: bought in July and not in the month. Service only.';
revoke all on function public.menu_kitchen(date) from public, anon, authenticated; grant execute on function public.menu_kitchen(date) to service_role;

do $do$
declare f text; g text; a integer; b integer;
begin
  -- an item's July cost: flavors new since July stay at today's price
  f := pg_get_functiondef('public.menu_costs_make()'::regprocedure); a := strpos(f, '  -- donuts: this month''s flavors at July''s prices'); b := strpos(f, '  f as (select pr.area, pr.p, nm.name');
  if a = 0 or b = 0 or b < a then raise exception 'menu_costs_make is not the one this was written for'; end if;
  g := substr(f, 1, a - 1) || '  -- donuts: this month''s flavors at July''s prices, and a flavor that wasn''t sold in July at its own' || chr(10)
    || '  dx as (select area, case kind when ''donut'' then ''P13000'' when ''fancy'' then ''P13002'' else ''P13003'' end p, (same_bill + new_bill) / nullif(same_was + new_bill, 0) x from menu_kitchen(v_now)),' || chr(10) || substr(f, b);
  execute g;
  -- the page: kitchen lines come from menu_kitchen
  f := pg_get_functiondef('public.menu_answer(date, date, text)'::regprocedure);
  g := replace(f, 'q.product not in (''P13002'', ''P13004'')', 'q.product <> ''P13004'' and coalesce(q.name, '''') !~ ''^(Donut|Munchkin|Fancy), ''');
  if g = f then raise exception 'menu_answer: products'; end if; f := g;
  g := replace(f, '''month'', (select max(at) from menu_price_now))', '''kitchen'', (select coalesce(jsonb_agg(jsonb_build_array(area, kind, round(same_units), round(same_was, 2), round(same_bill, 2), round(new_units), round(new_bill, 2), round(gone_units), round(gone_bill, 2)) order by area, kind), ''[]''::jsonb) from menu_kitchen((select (date_trunc(''month'', max(invoice_date) + 2) - interval ''1 month'')::date from ct_order_lines where vendor_code = ''NDCP'' and invoice_date > current_date - 40))),' || chr(10) || '    ''month'', (select max(at) from menu_price_now))');
  if g = f then raise exception 'menu_answer: kitchen'; end if;
  execute g;
end $do$;

update public.store_questions set why = 'A plain Munchkin went from 7.5 to 11 cents, a glazed donut from 33.3 to 37.5 (35.4 since August 22), a fancy from 69 to 89. Illinois didn''t go up. On kinds bought both in July and since: about $48,000 in December, $269,000 since August. New holiday kinds are apart. Illinois pays weekly fees on top of its prices; if Indiana and Michigan do, those invoices aren''t on file.', updated_at = now()
where seed = 'kitchen-august' and state = 'open' and answer is null;

-- Set the way menu_calc and menu_answer are: with nested loops on, the planner looked up each store and day one at a time and took 43 seconds
alter function public.menu_kitchen(date) set enable_nestloop to 'off';
alter function public.menu_costs_make() set enable_nestloop to 'off';
