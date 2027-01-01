-- The donut kitchen's fees by month, from every fee line on its weekly bills. Members only, read-only, no tables.
-- Kinds, by the words on the bill: temp (the "Temp" surcharge), fuel, delivery, software, other (boxes, clean-ups, one-off credits and charges).
-- A store set-up fee is its own kind. A credit counts against the kind it names.
-- kinds: for each, the first and the last bill it is on, the stores on the latest bills, the usual amount a store on them, and year = the latest
-- week's dollars times 52. steps: each time a store's usual amount changed. months: dollars, by the month of the bill, and bills that month.
create or replace function public.dunkin_kitchen_fees() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_last date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(invoice_date) into v_last from sup_invoices;
  with f as materialized (select location_code c, invoice_date d, value v, case when description ~* '^temp\M' then 'temp' when description ~* 'fuel' then 'fuel' when description ~* 'set.?up' then 'setup' when description ~* '^delivery' then 'delivery' when description ~* 'software' then 'software' else 'other' end k
        from sup_invoice_items where item_type = 'Adjustment' and value is not null and value <> 0),
  wk as (select k, d, sum(v) v, count(distinct c) n, percentile_disc(0.5) within group (order by v) usual from f group by 1, 2),
  sx as (select k, d, usual, lag(usual) over (partition by k order by d) was from wk where k in ('temp', 'fuel', 'software')),
  lw as (select k, v, n, usual from wk where d = v_last)
  select jsonb_build_object('allowed', true, 'first', (select min(invoice_date) from sup_invoices), 'last', v_last, 'bills', (select count(*) from sup_invoices), 'stores', (select count(distinct location_code) from sup_invoices where invoice_date = v_last),
    'kinds', (select jsonb_agg(jsonb_build_object('kind', q.k, 'first', q.a, 'last', q.z, 'weeks', q.w, 'total', round(q.v, 2), 'stores', coalesce(lw.n, 0), 'each', lw.usual, 'week', coalesce(lw.v, 0), 'year', round(coalesce(lw.v, 0) * 52)) order by q.v desc)
              from (select k, min(d) a, max(d) z, count(distinct d) w, sum(v) v from f group by k) q left join lw on lw.k = q.k),
    'steps', (select coalesce(jsonb_agg(jsonb_build_object('kind', k, 'day', d, 'was', was, 'now', usual) order by d), '[]'::jsonb) from sx where was is distinct from usual),
    'months', (select jsonb_agg(jsonb_build_object('month', m, 'bill_weeks', w, 'fees', j) order by m) from (select m, max(w) w, jsonb_object_agg(k, v) j from (
        select to_char(d, 'YYYY-MM') m, k, round(sum(v), 2) v, max(q.w) w from f join (select to_char(invoice_date, 'YYYY-MM') mm, count(distinct invoice_date) w from sup_invoices group by 1) q on q.mm = to_char(d, 'YYYY-MM') group by 1, 2) z group by m) y))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.dunkin_kitchen_fees() from public, anon;
grant execute on function public.dunkin_kitchen_fees() to authenticated, service_role;
