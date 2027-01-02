-- Sales and visits for the days ahead, part 3: what the pages read, and the morning timer. Needs 20270102141000_forecast_kept.sql.
--
-- dunkin_forecast(what, store or stores, day) for the app, members only. Numbers are whole dollars and checks; a range is [low, high] and holds about 8 in 10.
--   'ahead'  the stores asked for (all when left out) as of the latest morning kept:
--            {made, stores, days: [{day, net, range, checks, checks_range, ly (the same stores' sales on the same weekday a year before, when it is over), ly_net (this forecast at those same stores), ly_checks, name, was (the holiday a year before), why}, ... 14],
--             weeks: {"7": {net, range, ly, ly_net, checks, checks_range}, "14": the same}, month: {start, end, got (sales on file so far), got_days, net (got and the forecast), range, ly (the same dates a year before, same stores), ly_net}}
--   'stores' every store: [[store, next 7 days, low, high, the same stores' year before, this forecast on those days, a usual week of its last four, days of it with a forecast], ...]
--   'came'   what was expected that morning against what came: {days: [[day, expected, low, high, came, checks expected, low, high, came], ... 28 days], out: the stores outside twice the range on the day asked for (the latest when left out): [[store, expected, low, high, came, checks expected, came], ...], outside: stores outside the range, n: stores}
--   'good'   {test: forecast_score() over the last four months of 2026, live: the same for the mornings since}
create or replace function public.dunkin_forecast(p_what text default 'ahead', p_codes text[] default null, p_day date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_made date; v jsonb; g forecast_kept; v_all boolean := p_codes is null; v_last date; v_ms date; v_me date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_what = 'good' then
    return jsonb_build_object('allowed', true, 'test', (select answer from kept_answers where k = 'forecast_test'), 'live', (select answer from kept_answers where k = 'forecast_live'));
  end if;
  select max(made) into v_made from forecast_kept where code = 'all' and how = 'live' and (p_day is null or p_what = 'came' or made <= p_day);
  if v_made is null then return jsonb_build_object('allowed', true, 'none', true); end if;
  select * into g from forecast_kept where made = v_made and code = 'all';

  if p_what = 'came' then
    select least(coalesce(p_day, max(s.day)), max(s.day)) into v_last from ct_sales_day s where s.net >= 100;
    with f as materialized (select f.* from forecast_days(v_last - 27, v_last) f where f.ahead = 1 and (v_all or f.code = any (p_codes))),
    x as materialized (select f.*, s.net::float8 as an, s.checks::float8 as ac from f join ct_sales_day s on s.location_code = f.code and s.day = f.day where s.net >= 100 or f.net = 0),
    al as materialized (select k.made as day, k.net_w[1]::float8 as nw, k.checks_w[1]::float8 as cw from forecast_kept k where k.code = 'all' and k.made between v_last - 27 and v_last),
    d as (select x.day, sum(x.net)::float8 n, sum(x.an) an, sum(x.checks)::float8 c, sum(x.ac) ac, sqrt(power(max(al.nw), 2) + sum(power(x.net * sqrt(greatest(power(ln(nullif(x.net_hi, 0) / nullif(x.net, 0)), 2) - power(al.nw, 2), 0)), 2)) / nullif(power(sum(x.net), 2), 0) * (not v_all)::integer) nw,
        sqrt(power(max(al.cw), 2) + sum(power(x.checks * sqrt(greatest(power(ln(nullif(x.checks_hi, 0) / nullif(x.checks, 0)), 2) - power(al.cw, 2), 0)), 2)) / nullif(power(sum(x.checks), 2), 0) * (not v_all)::integer) cw from x join al using (day) group by 1)
    select jsonb_build_object('allowed', true, 'day', v_last,
      'days', (select coalesce(jsonb_agg(jsonb_build_array(d.day, round(d.n), round(d.n * exp(-d.nw)), round(d.n * exp(d.nw)), round(d.an), round(d.c), round(d.c * exp(-d.cw)), round(d.c * exp(d.cw)), round(d.ac)) order by d.day), '[]'::jsonb) from d),
      'n', (select count(*) from x where x.day = v_last), 'outside', (select count(*) from x where x.day = v_last and (x.an < x.net_lo or x.an > x.net_hi)),
      'out', (select coalesce(jsonb_agg(jsonb_build_array(x.code, round(x.net), round(x.net_lo), round(x.net_hi), round(x.an), round(x.checks), round(x.ac)) order by abs(x.an - x.net) desc), '[]'::jsonb) from x where x.day = v_last and x.net > 0 and x.an > 0 and abs(ln(x.an / x.net)) > 2 * ln(x.net_hi / x.net))) into v;
    return v;
  end if;

  if p_what = 'stores' then
    with f as materialized (select f.code, f.day, f.net::float8 as n, ln(nullif(f.net_hi, 0) / nullif(f.net, 0))::float8 as w from forecast_days(v_made, v_made + 6, null, v_made) f where v_all or f.code = any (p_codes)),
    od as materialized (select v_made - b.b as day from generate_series(1, 63) b(b) where not forecast_event(v_made - b.b)),
    u as (select q.code, q.day, avg(q.net)::float8 as u from (select f.code, f.day, s.net, row_number() over (partition by f.code, f.day order by s.day desc) as rn from f join od on (f.day - od.day) % 7 = 0 join ct_sales_day s on s.location_code = f.code and s.day = od.day and s.net >= 100) q where q.rn <= 4 group by 1, 2)
    select jsonb_build_object('allowed', true, 'made', v_made, 'from', v_made, 'to', v_made + 6, 'stores', coalesce(jsonb_agg(jsonb_build_array(q.code, round(q.n), round(q.n * exp(-q.w)), round(q.n * exp(q.w)), round(q.ly), round(q.ln), round(q.u), q.days) order by q.n desc), '[]'::jsonb)) into v
    from (select f.code, sum(f.n) as n, 0.55 * avg(f.w) as w, case when count(y.net) >= 5 then sum(y.net) end as ly, sum(f.n) filter (where y.net is not null) as ln, case when count(u.u) = 7 then sum(u.u) end as u, count(*) as days
      from f left join ct_sales_day y on y.location_code = f.code and y.day = f.day - 364 and y.net >= 100 left join u on u.code = f.code and u.day = f.day group by 1) q;
    return v;
  end if;

  v_ms := date_trunc('month', v_made)::date; v_me := (v_ms + interval '1 month')::date - 1;
  with k as materialized (select k.* from forecast_kept k where k.made = v_made and k.code <> 'all' and (v_all or k.code = any (p_codes))),
  f as materialized (select k.code, i, v_made + i - 1 as day, k.net[i]::float8 as n, k.checks[i]::float8 as c, k.net_w[least(i, 14)]::float8 as nw, k.checks_w[least(i, 14)]::float8 as cw from k cross join generate_series(1, cardinality(k.net)) i where k.net[i] is not null),
  y as materialized (select s.location_code as code, s.day, s.net::float8 as n, s.checks::float8 as c from ct_sales_day s where s.day between v_made - 364 and v_made - 351 and s.net >= 100 and s.checks > 0),
  -- for some of the stores: what all stores share, and each store's own part on top
  d as (select f.i, f.day, sum(f.n) n, sum(f.c) c, sqrt(power(max(g.net_w[f.i]), 2) + (not v_all)::integer * sum(power(f.n, 2) * greatest(power(f.nw, 2) - power(g.net_w[f.i], 2), 0)) / nullif(power(sum(f.n), 2), 0)) nw,
      sqrt(power(max(g.checks_w[f.i]), 2) + (not v_all)::integer * sum(power(f.c, 2) * greatest(power(f.cw, 2) - power(g.checks_w[f.i], 2), 0)) / nullif(power(sum(f.c), 2), 0)) cw, sum(y.n) ly, sum(f.n) filter (where y.n is not null) lyn, sum(y.c) lyc from f left join y on y.code = f.code and y.day = f.day - 364 where f.i <= 14 group by 1, 2),
  ownw as materialized (select f.code, avg(f.nw) nw, avg(f.cw) cw from f where f.i <= 14 group by 1),
  span as (select * from (values ('7', 7, 0.55), ('14', 14, 0.46)) v(k, n, part) union all select 'm', v_me - v_made + 1, 0.42 where v_me - v_made + 1 between 1 and 31),
  sm as (select span.k, sum(q.n) n, sum(q.c) c, sqrt(power(max((g.more->'net_sum'->>(span.n - 1))::float8), 2) + (not v_all)::integer * sum(power(q.n * o.nw * span.part, 2)) / nullif(power(sum(q.n), 2), 0)) nw, sqrt(power(max((g.more->'checks_sum'->>(span.n - 1))::float8), 2) + (not v_all)::integer * sum(power(q.c * o.cw * span.part, 2)) / nullif(power(sum(q.c), 2), 0)) cw
      from span join (select span.k, f.code, sum(f.n) n, sum(f.c) c from span join f on f.i <= span.n group by 1, 2) q on q.k = span.k join ownw o on o.code = q.code group by 1),
  m0 as materialized (select s.location_code as code, sum(s.net)::float8 n, count(distinct s.day) from ct_sales_day s where s.day between v_ms and v_made - 1 and s.net >= 100 and s.location_code <> '000000' and (v_all or s.location_code = any (p_codes)) group by 1),
  my as materialized (select s.location_code as code, sum(s.net)::float8 n from ct_sales_day s where s.day between (v_ms - interval '1 year')::date and (v_me - interval '1 year')::date and s.net >= 100 and s.location_code <> '000000' and (v_all or s.location_code = any (p_codes)) group by 1 having count(*) >= 0.9 * (v_me - v_ms + 1)),
  mf as (select f.code, sum(f.n) n from f where f.day <= v_me group by 1),
  mt as (select sum(coalesce(m0.n, 0)) got, sum(coalesce(mf.n, 0)) rest, sum(my.n) ly, sum(coalesce(m0.n, 0) + coalesce(mf.n, 0)) filter (where my.n is not null) lyn from mf full join m0 using (code) left join my using (code))
  select jsonb_build_object('allowed', true, 'made', v_made, 'stores', (select count(*) from k),
    'days', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('day', d.day, 'net', round(d.n), 'range', case when d.nw is not null then jsonb_build_array(round(d.n * exp(-d.nw)), round(d.n * exp(d.nw))) end, 'checks', round(d.c), 'checks_range', case when d.cw is not null then jsonb_build_array(round(d.c * exp(-d.cw)), round(d.c * exp(d.cw))) end,
        'ly', round(d.ly), 'ly_net', round(d.lyn), 'ly_checks', round(d.lyc), 'name', (select h.name from holiday_on(d.day) h), 'was', (select h.name from holiday_on(d.day - 364) h), 'why', (select w - 'i' from jsonb_array_elements(g.more->'why') w where (w->>'i')::integer = d.i))) order by d.day) from d),
    'weeks', (select jsonb_object_agg(sm.k, jsonb_build_object('net', round(sm.n), 'range', case when sm.nw is not null then jsonb_build_array(round(sm.n * exp(-sm.nw)), round(sm.n * exp(sm.nw))) end, 'checks', round(sm.c), 'checks_range', case when sm.cw is not null then jsonb_build_array(round(sm.c * exp(-sm.cw)), round(sm.c * exp(sm.cw))) end,
        'ly', (select round(sum(d.ly)) from d where d.i <= sm.k::integer), 'ly_net', (select round(sum(d.lyn)) from d where d.i <= sm.k::integer))) from sm where sm.k <> 'm'),
    'month', (select jsonb_build_object('start', v_ms, 'end', v_me, 'got', round(mt.got), 'got_days', v_made - v_ms, 'net', round(mt.got + mt.rest), 'range', case when sm.nw is not null then jsonb_build_array(round(mt.got + mt.rest * exp(-sm.nw)), round(mt.got + mt.rest * exp(sm.nw))) end, 'ly', round(mt.ly), 'ly_net', round(mt.lyn)) from mt join sm on sm.k = 'm')) into v;
  return v;
end $fn$;
revoke all on function public.dunkin_forecast(text, text[], date) from public, anon;
grant execute on function public.dunkin_forecast(text, text[], date) to authenticated, service_role;

-- The timer's own: this morning's numbers, once yesterday's sales are in (at 9:48 with whatever is in), then the score of the mornings so far.
create or replace function public.forecast_morning(p_force boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare v_now timestamp := now() at time zone 'America/Chicago'; v_day date := v_now::date; v_in integer; v_usual integer; r jsonb; t timestamptz := clock_timestamp();
begin
  if not p_force and extract(hour from v_now) not in (7, 8, 9) then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'it is not that hour in Chicago'); end if;
  if exists (select 1 from forecast_kept where made = v_day) then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'this morning is kept'); end if;
  select count(*) filter (where day = v_day - 1), count(*) filter (where day = v_day - 8) into v_in, v_usual from ct_sales_day where day in (v_day - 1, v_day - 8) and net >= 100;
  if v_in < 0.9 * v_usual and extract(hour from v_now) < 9 and not p_force then return jsonb_build_object('ok', true, 'did', 'nothing', 'why', 'yesterday is not in yet'); end if;
  r := forecast_keep(v_day, 'live');
  insert into kept_answers (k, answer, took_ms, made_at) select 'forecast_live', forecast_score(greatest((select min(made) from forecast_kept where how = 'live'), v_day - 120), v_day - 1, 'live'), round(extract(epoch from clock_timestamp() - t) * 1000), now()
    on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return r || jsonb_build_object('stores_in', v_in);
end $fn$;
revoke all on function public.forecast_morning(boolean) from public, anon, authenticated;
grant execute on function public.forecast_morning(boolean) to service_role;
