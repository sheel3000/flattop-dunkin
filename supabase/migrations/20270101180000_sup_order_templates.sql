-- The stores' standing donut orders (Supplyit "Export Order Templates"), tidied from the reading kept in raw_pulls as
-- what = 'sup_templates_202612' (47 stores, read from 11:42 PM Dec 31, 2026 to 12:05 AM Jan 1, 2027, Central). Additive: one new table, one new function.
--
-- sup_order_templates: one row a store and product.
--   sun .. sat     pieces the standing order asks for on that weekday; null = the box was left blank in Supplyit (not a zero typed in)
--   start_day, end_day   first and last day the line counts; end_day null = no end date
--   calculator     '' = the typed quantities are the order. 'SettingsForecast' or 'LegacyForecast' = Supplyit works the order out from
--                  its own forecast, so the typed quantities are only its base and the real order is often different
-- It is the standing order as it stood when it was read, not its history: a day in the past shows today's template on that day's dates.
create table if not exists public.sup_order_templates (
  location_code text not null, product_code text not null, product text not null, category text, template_id text,
  sun numeric, mon numeric, tue numeric, wed numeric, thu numeric, fri numeric, sat numeric,
  start_day date not null, end_day date, calculator text not null default '', read_at timestamptz not null,
  primary key (location_code, product_code));
alter table public.sup_order_templates enable row level security;
revoke all on table public.sup_order_templates from public, anon, authenticated;

insert into public.sup_order_templates (location_code, product_code, product, category, template_id, sun, mon, tue, wed, thu, fri, sat, start_day, end_day, calculator, read_at)
select distinct on (loc, pcode) loc, pcode, csv_col(hd, r, 'ProductName'), csv_col(hd, r, 'CategoryName'), csv_col(hd, r, 'OrderTemplateID'),
  orc_num(csv_col(hd, r, 'SundayQuantity')), orc_num(csv_col(hd, r, 'MondayQuantity')), orc_num(csv_col(hd, r, 'TuesdayQuantity')), orc_num(csv_col(hd, r, 'WednesdayQuantity')),
  orc_num(csv_col(hd, r, 'ThursdayQuantity')), orc_num(csv_col(hd, r, 'FridayQuantity')), orc_num(csv_col(hd, r, 'SaturdayQuantity')),
  csv_col(hd, r, 'StartDate')::date, nullif(csv_col(hd, r, 'EndDate'), '')::date, coalesce(csv_col(hd, r, 'CalculatorStrategy'), ''), at
from (select p.id, p.pulled_at at, regexp_replace(s->>'option', '\D', '', 'g') loc, h.hd, r, csv_col(h.hd, r, 'ProductCode') pcode
      from raw_pulls p, jsonb_array_elements(p.body->'sets') s, jsonb_array_elements(s->'posted'->'tables') x,
        lateral (select array(select jsonb_array_elements_text(x->'head')) hd) h, jsonb_array_elements(x->'rows') r
      where p.site = 'supplyit' and p.what = 'sup_templates_202612' and s->>'url' like '%ExportOrderTemplates%') q
where csv_col(hd, r, 'LocationCode') = loc and csv_col(hd, r, 'OrderViewType') = 'PurchaseOrder' and pcode <> ''
order by loc, pcode, id desc
on conflict (location_code, product_code) do nothing;

-- dunkin_standing_order(p_day, p_store): the standing order in force on a day (today in Chicago when none is given). Read-only. Members only.
-- { allowed, day, weekday, read_at,
--   stores: [{ code, name, lines, pieces, donuts, fancies, munchkins, bakery, forecast_lines }]   lines in force with a quantity that weekday,
--   lines: null without a store; with one, every line of its template:
--     [{ product, product_code, category, week: [sun .. sat], pieces, start, end, in_force, forecast }]   pieces = that weekday, 0 when not in force }
create or replace function public.dunkin_standing_order(p_day date default null, p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb; v_day date := coalesce(p_day, (now() at time zone 'America/Chicago')::date);
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  with t as (
    select q.*, case when in_force then coalesce(week[extract(dow from v_day)::int + 1], 0) else 0 end pieces
    from (select o.*, array[sun, mon, tue, wed, thu, fri, sat] week, v_day >= start_day and (end_day is null or v_day <= end_day) in_force
          from sup_order_templates o where p_store is null or location_code = p_store) q)
  select jsonb_build_object('allowed', true, 'day', v_day, 'weekday', trim(to_char(v_day, 'Day')), 'read_at', (select max(read_at) from t),
    'stores', (select coalesce(jsonb_agg(x order by x->>'code'), '[]') from (
        select jsonb_build_object('code', t.location_code, 'name', max(s.name), 'lines', count(*) filter (where pieces > 0), 'pieces', sum(pieces),
          'donuts', coalesce(sum(pieces) filter (where category in ('Donuts', 'Donuts: Custom')), 0), 'fancies', coalesce(sum(pieces) filter (where category = 'Fancies'), 0),
          'munchkins', coalesce(sum(pieces) filter (where category = 'Munchkins'), 0), 'bakery', coalesce(sum(pieces) filter (where category like 'Bakery%'), 0),
          'forecast_lines', count(*) filter (where pieces > 0 and calculator <> '')) x
        from t left join sup_stores s on s.code = t.location_code group by t.location_code) q),
    'lines', case when p_store is not null then (select coalesce(jsonb_agg(jsonb_build_object('product', product, 'product_code', product_code, 'category', category, 'week', to_jsonb(week),
        'pieces', pieces, 'start', start_day, 'end', end_day, 'in_force', in_force, 'forecast', calculator <> '') order by in_force desc, category, product), '[]') from t) end) into r;
  return r;
end $$;
revoke all on function public.dunkin_standing_order(date, text) from public, anon;
grant execute on function public.dunkin_standing_order(date, text) to authenticated;
