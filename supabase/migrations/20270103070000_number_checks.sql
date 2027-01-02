-- The morning check: a dozen or so questions asked of the numbers after the morning reads and before people look, kept by day.
-- number_checks_make() asks and changes nothing, so any past morning can be asked again. number_checks_keep() keeps the answers. Settings > Data shows them as plain lines.
-- ok = green. note = small, shown in gray, nothing to do. wait = not in yet. off = red: the pages in "pages" show a small "Being checked".
-- Additive: two new tables, three functions, one timer. Nothing that exists is changed.
create table if not exists public.number_checks (
  morning date not null, k text not null, ord smallint not null, state text not null check (state in ('ok', 'note', 'wait', 'off')), says text not null, since date,
  value numeric, stores text[], pages text[] not null default '{}', made_at timestamptz not null default now(), primary key (morning, k));
-- What each of the last 35 days said, each morning. This is how a day that changes after the fact is caught
create table if not exists public.number_seen (seen date not null, day date not null, net numeric, visits numeric, labor numeric, bills numeric, primary key (seen, day));
alter table public.number_checks enable row level security; alter table public.number_seen enable row level security;
revoke all on public.number_checks, public.number_seen from public, anon, authenticated;

create or replace function public.number_checks_make(p_today date) returns table (k text, ord smallint, state text, says text, value numeric, stores text[], pages text[])
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
declare d constant date := p_today - 1; dl constant text := to_char(p_today - 1, 'FMMon FMDD'); m0 constant date := date_trunc('month', p_today - 1)::date; shut boolean := sched_holiday(p_today - 1) is not null;
  a numeric; b numeric; c numeric; n int; n2 int; n3 int; s text[]; s2 text[]; t text; z date;
  nm constant int := 3;
begin
  -- 1 Crunchtime's sales against Oracle's, store by store and together
  select count(*) filter (where o.net is not null), count(*), 100 * abs(sum(x.net) filter (where o.net is not null) / nullif(sum(o.net), 0) - 1), array_agg(x.location_code order by abs(x.net - o.net) desc) filter (where abs(x.net - o.net) > greatest(25, 0.02 * abs(x.net)))
    into n, n2, a, s from ct_sales_day x left join orc_store_day o on o.location_code = x.location_code and o.day = x.day where x.day = d;
  k := 'oracle'; ord := 1; value := round(a, 3); stores := s; pages := '{home,today,stores,store}';
  if n2 = 0 then state := 'off'; says := 'No sales are in for ' || dl; elsif n < 0.9 * n2 then state := 'wait'; says := 'Oracle''s sales for ' || dl || ' are in at ' || n || ' of ' || n2 || ' stores';
  elsif a > 0.5 or coalesce(cardinality(s), 0) >= nm then state := 'off'; says := 'Sales for ' || dl || ' are ' || round(a, 1) || '% off Oracle''s, and ' || coalesce(cardinality(s), 0) || ' stores differ by more than 2%';
  elsif s is not null then state := 'note'; says := 'Sales match Oracle within ' || case when a <= 0.1 then '0.1' else round(a, 1)::text end || '%, except at ' || (select string_agg(insight_name(q), ' and ') from unnest(s) q);
  else state := 'ok'; says := 'Sales match Oracle within ' || case when a <= 0.1 then '0.1' else round(a, 1)::text end || '%, at every store'; end if; return next;

  -- 2 stores that sold every day last week and have nothing yesterday
  select array_agg(q.c order by q.c), count(*) filter (where q.c is not null) into s, n from (select w.location_code c from ct_sales_day w where w.day between d - 7 and d - 1 and w.net >= 100 group by 1 having count(*) >= 6) q where not exists (select 1 from ct_sales_day y where y.location_code = q.c and y.day = d and y.net >= 100);
  select count(*) into n2 from ct_sales_day y where y.day = d and y.net >= 100;
  k := 'missing'; ord := 2; value := n; stores := s; pages := '{home,today,stores}';
  if n = 0 then state := 'ok'; says := 'Every store that was open last week has sales for ' || dl || ': ' || n2;
  elsif shut then state := 'note'; says := n || ' stores have no sales for ' || dl || ', a holiday';
  elsif n < nm then state := 'note'; says := 'No sales for ' || dl || ' at ' || (select string_agg(insight_name(q), ' and ') from unnest(s) q) || '. Closed, or not read';
  else state := 'off'; says := n || ' stores have no sales for ' || dl; end if; return next;

  -- 3 the two counts of checks. Giveaways only push Crunchtime's share down, so the best days of the last ten are held against the best of the six weeks before. Found Feb 22, 2026 seven days later; one false alarm in the rest of 2026
  with r as (select x.day, sum(x.checks)::numeric / nullif(sum(o.checks), 0) v from ct_sales_day x join orc_store_day o on o.location_code = x.location_code and o.day = x.day where x.day between d - 51 and d and o.checks > 0 and abs(o.net - x.net) <= greatest(5, 0.02 * x.net) group by 1)
    select (percentile_cont(0.9) within group (order by v) filter (where day > d - 10))::numeric, (percentile_cont(0.9) within group (order by v) filter (where day <= d - 10))::numeric, count(*) filter (where day <= d - 10), count(*) filter (where day > d - 10) into a, b, n, n2 from r;
  k := 'visits'; ord := 3; value := round(100 * (a - b), 2); stores := null; pages := '{home,today,stores,store,money}';
  if n < 28 or n2 < 5 then state := 'wait'; says := 'Too few days from both systems to compare how they count visits';
  elsif abs(a - b) > 0.012 then state := 'off'; says := 'Crunchtime or Oracle has changed how it counts visits: Crunchtime holds ' || round(100 * a, 1) || ' for each 100 in Oracle, and it was ' || round(100 * b, 1);
  else state := 'ok'; says := 'Both systems count visits the way they did last month: ' || round(100 * a) || ' in Crunchtime for each 100 in Oracle'; end if; return next;

  -- 4 labor: in at every store, a share that can be true, and nobody clocked in for days
  select 100 * sum(l.cost) / nullif(sum(x.net), 0), count(l.cost), array_agg(x.location_code order by x.location_code) filter (where coalesce(l.reg_hours + l.ot_hours, 0) = 0), array_agg(x.location_code order by x.location_code) filter (where l.reg_hours + l.ot_hours > 16 * greatest(l.people, 1))
    into a, n, s, s2 from ct_sales_day x left join ct_labor_day l on l.location_code = x.location_code and l.day = x.day where x.day = d and x.net >= 100;
  n2 := coalesce(cardinality(s), 0); n3 := coalesce(cardinality(s2), 0);
  k := 'labor'; ord := 4; value := round(a, 1); stores := coalesce(s, '{}') || coalesce(s2, '{}'); pages := '{home,labor,stores,store,schedule}';
  if n = 0 then state := 'off'; says := 'No labor is in for ' || dl; elsif a not between 12 and 24 then state := 'off'; says := 'Labor for ' || dl || ' comes to ' || round(a, 1) || '% of sales, which can''t be right';
  elsif n2 >= nm then state := 'off'; says := n2 || ' stores have sales and no hours for ' || dl; elsif n3 >= 5 then state := 'off'; says := n3 || ' stores have shifts of more than 16 hours for ' || dl || ': clock-outs are missing';
  elsif n2 + n3 > 0 then state := 'note'; says := 'Labor is in, ' || round(a, 1) || '% of sales. To look at: ' || (select string_agg(insight_name(q), ', ') from unnest(coalesce(s, '{}') || coalesce(s2, '{}')) q);
  else state := 'ok'; says := 'Labor and hours are in at every store: ' || round(a, 1) || '% of sales'; end if; return next;

  -- 5 sales by hour against the day's sales
  select count(*), count(h.v), array_agg(x.location_code) filter (where abs(h.v - x.net) > greatest(5, 0.01 * x.net)) into n, n2, s from ct_sales_day x left join (select location_code, sum(amount) v from ct_hours_day where day = d group by 1) h on h.location_code = x.location_code where x.day = d and x.net >= 100;
  k := 'hours'; ord := 5; value := coalesce(cardinality(s), 0); stores := s; pages := '{labor/hours,money/hour,schedule}';
  if n2 < 0.95 * n then state := 'wait'; says := 'Sales by hour for ' || dl || ' are in at ' || n2 || ' of ' || n || ' stores'; elsif coalesce(cardinality(s), 0) >= nm then state := 'off'; says := 'Sales by hour don''t add up to the day at ' || cardinality(s) || ' stores';
  elsif s is not null then state := 'note'; says := 'Sales by hour add up, except at ' || (select string_agg(insight_name(q), ' and ') from unnest(s) q); else state := 'ok'; says := 'Sales by hour add up to the day at every store'; end if; return next;

  -- 6 items sold against the day's sales
  select count(*), count(h.v), array_agg(x.location_code) filter (where abs(h.v - x.net) > greatest(5, 0.01 * x.net)) into n, n2, s from ct_sales_day x left join (select location_code, sum(amount) v from ct_items_day where day = d and not part group by 1) h on h.location_code = x.location_code where x.day = d and x.net >= 100;
  k := 'items'; ord := 6; value := coalesce(cardinality(s), 0); stores := s; pages := '{items,donuts}';
  if n2 < 0.95 * n then state := 'wait'; says := 'Items sold for ' || dl || ' are in at ' || n2 || ' of ' || n || ' stores'; elsif coalesce(cardinality(s), 0) >= nm then state := 'off'; says := 'Items sold don''t add up to sales at ' || cardinality(s) || ' stores';
  elsif s is not null then state := 'note'; says := 'Items sold add up to sales, except at ' || (select string_agg(insight_name(q), ' and ') from unnest(s) q); else state := 'ok'; says := 'Items sold add up to sales at every store'; end if; return next;

  -- 7 this month's bills: what the food pages hold against the bills themselves, and the parts against the whole
  select coalesce(sum(o.total), 0) into a from ct_orders o join ct_locations l on l.code = o.location_code where o.invoice_date >= m0 and o.invoice_date < (m0 + interval '1 month')::date;
  select coalesce(sum(f.purchases), 0), coalesce(sum(abs(f.purchases - f.distributor - f.kitchen - f.others)), 0) into b, c from ct_food_month f where f.month = m0;
  k := 'bills'; ord := 7; value := round(b - a); stores := null; pages := '{orders,home/food,use}';
  if abs(a - b) > greatest(500, 0.005 * a) or c > 100 then state := 'off'; says := 'The food pages hold ' || insight_usd(b) || ' of bills for ' || to_char(m0, 'FMMonth') || ', and the bills come to ' || insight_usd(a);
  else state := 'ok'; says := to_char(m0, 'FMMonth') || '''s vendor bills add up: ' || insight_usd(a); end if; return next;

  -- 8 the donut kitchen bills every store every day it is open. Aug 19 to 21, 2026 had none at 52 stores and nobody saw
  select count(distinct location_code) filter (where invoice_date = d), max(q.u) into n, n2 from ct_orders left join lateral (select max(c0) u from (select invoice_date, count(distinct location_code) c0 from ct_orders where vendor_code = 'SUP' and invoice_date between d - 10 and d - 1 group by 1) w) q on true where vendor_code = 'SUP' and invoice_date between d - 10 and d;
  k := 'kitchen'; ord := 8; value := n; stores := null; pages := '{home/food,orders,donuts}';
  if coalesce(n2, 0) = 0 then state := 'wait'; says := 'No donut kitchen bills are in'; elsif n >= 0.9 * n2 then state := 'ok'; says := 'The donut kitchen''s bills for ' || dl || ' are in at ' || n || ' stores';
  elsif shut then state := 'note'; says := 'The donut kitchen billed ' || n || ' stores for ' || dl || ', a holiday'; else state := 'off'; says := 'The donut kitchen''s bills for ' || dl || ' are in at ' || n || ' stores, and ' || n2 || ' is usual. Food cost reads too low'; end if; return next;

  -- 9 the kitchen's own orders in Supplyit against what Crunchtime was billed, last 14 days
  with x as (select location_code c, day, sum(invoiced * unit_price) v from sup_order_lines where day between d - 14 and d - 1 group by 1, 2), y as (select location_code c, invoice_date as day, sum(total) v from ct_orders where vendor_code = 'SUP' and invoice_date between d - 14 and d - 1 group by 1, 2)
    select 100 * abs(sum(x.v) / nullif(sum(y.v), 0) - 1), count(*) into a, n from x join y using (c, day);
  k := 'supplyit'; ord := 9; value := round(a, 2); stores := null; pages := '{donuts}';
  if coalesce(n, 0) < 100 then state := 'wait'; says := 'Too few donut orders are in to hold against the bills'; elsif a > 2 then state := 'off'; says := 'Donut orders and donut bills are ' || round(a, 1) || '% apart over two weeks';
  else state := 'ok'; says := 'Donut orders match the bills within ' || greatest(0.1, round(a, 1)) || '% over two weeks'; end if; return next;

  -- 10 National DCP's own invoices against Crunchtime's bills, the 28 days up to its last one
  select max(invoice_date) into z from dcp_invoices where invoice_date <= d;
  with x as (select location_code c, sum(amount) v from dcp_invoices where kind = 'Invoice' and invoice_date between z - 34 and z - 7 group by 1), y as (select location_code c, sum(total) v from ct_orders where vendor_code = 'NDCP' and invoice_date between z - 34 and z - 7 group by 1)
    select 100 * (sum(y.v) / nullif(sum(x.v), 0) - 1), count(*) into a, n from x join y using (c);
  k := 'dcp'; ord := 10; value := round(a, 1); stores := null; pages := '{dcp,home/food}';
  if z is null or z < d - 10 then state := 'wait'; says := 'National DCP was last read to ' || coalesce(to_char(z, 'FMMon FMDD'), 'never') || '. It is read by hand'; elsif abs(a) > 6 then state := 'off'; says := 'National DCP''s invoices and Crunchtime''s bills are ' || round(abs(a), 1) || '% apart over four weeks at ' || n || ' stores';
  else state := 'ok'; says := 'National DCP''s invoices match Crunchtime''s bills within ' || greatest(1, ceil(abs(a))) || '% over four weeks, at ' || n || ' stores'; end if; return next;

  -- 11 this morning's forecast
  select count(distinct f.code) into n from forecast_kept f where f.made = p_today and f.how = 'live'; select count(*) into n2 from ct_sales_day y where y.day = d and y.net >= 100;
  k := 'forecast'; ord := 11; value := n; stores := null; pages := '{home/ahead,schedule}';
  if n >= 0.95 * n2 and n > 0 then state := 'ok'; says := 'This morning''s forecast is made, for ' || n || ' stores'; else state := 'off'; says := case when n = 0 then 'This morning''s forecast wasn''t made' else 'This morning''s forecast is made for ' || n || ' of ' || n2 || ' stores' end; end if; return next;

  -- 12 twice, below zero, or too big to be true
  select count(*) into n from (select 1 from ct_orders where invoice_date between d - 30 and d and total > 200 group by location_code, vendor_code, invoice_date, total having count(*) > 1) q;
  select array_agg(distinct x.location_code) into s from ct_sales_day x left join ct_labor_day l on l.location_code = x.location_code and l.day = x.day
    where x.day = d and (x.net < 0 or l.cost < 0 or l.reg_hours < 0 or x.net > 3 * (select nullif(avg(w.net), 0) from ct_sales_day w where w.location_code = x.location_code and w.day between d - 28 and d - 1)
      or x.net >= 500 and exists (select 1 from ct_sales_day w where w.location_code = x.location_code and w.day = d - 1 and w.net = x.net));
  k := 'odd'; ord := 12; value := n + coalesce(cardinality(s), 0); stores := s; pages := '{home,today,stores,orders}';
  if n = 0 and s is null then state := 'ok'; says := 'Nothing is counted twice, below zero or too big to be true'; elsif n >= nm or cardinality(s) >= nm then state := 'off'; says := case when n > 0 then n || ' bills look entered twice. ' else '' end || case when s is not null then cardinality(s) || ' stores have a number for ' || dl || ' that can''t be right' else '' end;
  else state := 'note'; says := case when n > 0 then n || case when n = 1 then ' bill looks' else ' bills look' end || ' entered twice. ' else '' end || case when s is not null then 'An odd number for ' || dl || ' at ' || (select string_agg(insight_name(q), ' and ') from unnest(s) q) else '' end; end if; says := btrim(says); return next;

  -- 13 days already on file that changed since the morning before
  select max(seen) into z from number_seen where seen < p_today;
  with w as (select o.day, x.net - o.net dn, l.v - o.labor dl, f.v - o.bills db, o.net from number_seen o left join lateral (select sum(net) net from ct_sales_day where day = o.day) x on true left join lateral (select sum(cost) v from ct_labor_used where day = o.day) l on true left join lateral (select sum(purchases) v from ct_food_day where day = o.day) f on true where o.seen = z),
    q as (select day, case when abs(w.dn) > greatest(50, 0.0005 * w.net) then 'sales ' || case when w.dn > 0 then 'up ' else 'down ' end || insight_usd(abs(w.dn)) end a, case when abs(w.dl) > 200 then 'labor ' || case when w.dl > 0 then 'up ' else 'down ' end || insight_usd(abs(w.dl)) end b, case when abs(w.db) > 500 then 'bills ' || case when w.db > 0 then 'up ' else 'down ' end || insight_usd(abs(w.db)) end c, abs(w.dn) > 0.005 * w.net and w.day < d - 4 big from w)
    select count(*) filter (where q.a is not null or q.b is not null or q.c is not null), count(*) filter (where q.big), (select string_agg(y.x, '. ') from (select to_char(q2.day, 'FMMon FMDD') || ': ' || concat_ws(', ', q2.a, q2.b, q2.c) x from q q2 where q2.a is not null or q2.b is not null or q2.c is not null order by q2.big desc nulls last, q2.day desc limit 3) y) into n, n2, t from q;
  k := 'past'; ord := 13; value := n; stores := null; pages := '{home,today,stores}';
  if z is null then state := 'wait'; says := 'From tomorrow: whether a day already on file has changed'; elsif n = 0 then state := 'ok'; says := 'No day already on file has changed since ' || to_char(z, 'FMMon FMDD');
  else state := case when n2 > 0 then 'off' else 'note' end; says := n || case when n = 1 then ' day' else ' days' end || ' on file changed since ' || to_char(z, 'FMMon FMDD') || ', late bills and corrections. ' || t || case when n > 3 then '. And ' || n - 3 || ' more' else '' end; end if; return next;

  -- 14 the answers that are worked out each morning
  select array_agg(q.l order by q.l) into s from (values ('sellthrough2', 'Delivered and rung up'), ('donuts_overview', 'Donuts'), ('moneyback', 'Money back'), ('comp_streaks', 'Streaks'), ('offers_bring', 'What offers bring'), ('addons', 'Add-ons'), ('drivers_check', 'What drives sales')) q(i, l)
    left join kept_answers w on w.k = q.i where w.made_at is null or (w.made_at at time zone 'America/Chicago')::date < p_today;
  select array_agg('Find money, ' || w.what) into s2 from insight_answers w where (w.refreshed_at at time zone 'America/Chicago')::date < p_today; if s2 is not null then s := coalesce(s, '{}') || case when cardinality(s2) > 2 then array['Find money'] else s2 end; end if;
  k := 'kept'; ord := 14; value := coalesce(cardinality(s), 0); stores := null; pages := '{}';
  if s is null then state := 'ok'; says := 'Every page that is worked out in the morning is fresh'; else state := 'note'; says := 'Still showing an earlier morning: ' || array_to_string(s, ', '); end if; return next;
end $fn$;

/** Keeps this morning's answers and what the last 35 days say. A morning asked again is written over; since is the first morning in a row it has been off */
create or replace function public.number_checks_keep(p_force boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' set statement_timeout to '60s' as $fn$
declare v_now timestamp := now() at time zone 'America/Chicago'; v_today date := (now() at time zone 'America/Chicago')::date; t timestamptz := clock_timestamp(); n int; v_off int;
begin
  -- once at 8:27, then again each hour to 11:27 only while something is off or not in yet
  if not p_force and (extract(hour from v_now) not between 8 and 11 or extract(hour from v_now) > 8 and exists (select 1 from number_checks where morning = v_today) and not exists (select 1 from number_checks where morning = v_today and (state = 'off' or state = 'wait' and k not in ('past', 'dcp')))) then return jsonb_build_object('ran', false); end if;
  insert into number_checks as q (morning, k, ord, state, says, since, value, stores, pages, made_at)
    select v_today, c.k, c.ord, c.state, c.says, case when c.state = 'off' then coalesce((select p.since from number_checks p where p.k = c.k and p.morning = (select max(morning) from number_checks where morning < v_today) and p.state = 'off'), v_today) end, c.value, nullif(c.stores, '{}'), c.pages, now() from number_checks_make(v_today) c
    on conflict (morning, k) do update set ord = excluded.ord, state = excluded.state, says = excluded.says, since = case when excluded.state = 'off' then coalesce(q.since, excluded.since) end, value = excluded.value, stores = excluded.stores, pages = excluded.pages, made_at = excluded.made_at;
  get diagnostics n = row_count;
  insert into number_seen (seen, day, net, visits, labor, bills)
    select v_today, g::date, (select sum(net) from ct_sales_day where day = g::date), (select sum(checks) from orc_store_day where day = g::date), (select sum(cost) from ct_labor_used where day = g::date), (select sum(purchases) from ct_food_day where day = g::date) from generate_series((v_today - 35)::timestamp, (v_today - 1)::timestamp, interval '1 day') g
    on conflict (seen, day) do nothing;
  select count(*) into v_off from number_checks where morning = v_today and state = 'off';
  return jsonb_build_object('ran', true, 'checks', n, 'off', v_off, 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $fn$;

/** The latest morning's lines, and the last 30 mornings in short, for members */
create or replace function public.dunkin_number_checks() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with l as (select max(morning) m from number_checks) select jsonb_build_object('allowed', true, 'morning', l.m, 'made_at', (select max(made_at) from number_checks where morning = l.m),
      'late', (now() at time zone 'America/Chicago')::time > time '08:45' and coalesce(l.m, '-infinity') < (now() at time zone 'America/Chicago')::date,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'state', state, 'says', says, 'since', since, 'pages', pages) order by ord), '[]') from number_checks where morning = l.m),
      'mornings', (select coalesce(jsonb_agg(jsonb_build_object('day', morning, 'of', n, 'off', o) order by morning desc), '[]') from (select morning, count(*) n, coalesce(jsonb_agg(jsonb_build_array(k, says)) filter (where state = 'off'), '[]') o from number_checks where morning > l.m - 30 group by 1) q)) from l) end $fn$;

revoke all on function public.number_checks_make(date), public.number_checks_keep(boolean), public.dunkin_number_checks() from public, anon, authenticated;
grant execute on function public.dunkin_number_checks() to authenticated;
