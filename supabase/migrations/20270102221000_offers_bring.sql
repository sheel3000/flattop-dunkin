-- SALES > OFFERS > WHAT THEY BRING (branch addons). New functions only, nothing is replaced. One kept answer, 'offers_bring', worked out each morning.
-- The facts behind "did more people come when this offer started or stopped?", for the 365 days up to the last one with offers on file. What can be said of them is worked
-- out in the app (app/src/dunkin/offersbring.ts), where it is tested.
--   Expected visits: the forecast made that very morning (forecast_kept), so it can't know what the offer went on to do. It knows the store's last weeks, the weekday, the
--   season, last year's holiday and the weather that came. Stores with a forecast and sales on that day only, the same ones on both sides. Crunchtime's checks on both sides.
--   Ups and downs: the same gap for every other morning of the year, over as many days. The middle 95 of 100 is what happens with nothing new.
--   Uses a hundred visits: Oracle's uses over Oracle's checks. Oracle and Crunchtime checks are never in one number.
-- Oracle writes some offers twice, once cut off after 24 letters: the cut name is joined to the whole one when only one fits.
create or replace function public.offers_bring_make() returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
declare z date; y date; r jsonb; t timestamptz := clock_timestamp();
begin
  select max(day) into z from orc_offer_day; if z is null then return jsonb_build_object('none', true); end if; y := z - 364;
  with raw as materialized (select o.day, btrim(o.offer, E' \u00a0') as offer, o.uses::float8 u, o.amount::float8 a from orc_offer_day o where o.day >= y),
  nm as materialized (select distinct offer from raw),
  nm2 as materialized (select n.offer, case when length(n.offer) between 18 and 24 and count(l.offer) = 1 then min(l.offer) else n.offer end as name from nm n left join nm l on l.offer <> n.offer and length(l.offer) > length(n.offer) and left(l.offer, length(n.offer)) = n.offer group by 1),
  d as materialized (select nm2.name, raw.day, sum(raw.u) u, sum(raw.a) a from raw join nm2 using (offer) group by 1, 2),
  oc as materialized (select day, sum(checks)::float8 c, sum(net)::float8 net from orc_store_day where day >= y and day <= z group by 1),
  tot as materialized (select d.name, sum(d.u) u, sum(d.a) a, count(*) filter (where d.u > 0) n, percentile_disc(0.9) within group (order by d.u) big, min(d.day) d0, max(d.day) d1, sum(oc.c) c from d left join oc using (day) group by 1),
  ond as materialized (select d.name, d.day, d.u, d.a, oc.c, d.day - lag(d.day) over (partition by d.name order by d.day) as since from d join tot using (name) left join oc on oc.day = d.day where d.u >= greatest(20, 0.15 * tot.big)),
  rn as materialized (select name, run, min(day) a, max(day) b, count(*) n, sum(u) u, sum(a) amt, sum(c) c from (select ond.*, sum(case when since is null or since > 3 then 1 else 0 end) over (partition by name order by day) run from ond) q group by 1, 2),
  x as materialized (select k.made, i, sum(k.checks[i])::float8 e, sum(s.checks)::float8 c, sum(k.net[i])::float8 en, sum(s.net)::float8 cn from forecast_kept k cross join generate_series(1, 14) i join ct_sales_day s on s.location_code = k.code and s.day = k.made + i - 1 and s.net >= 100 and s.checks > 0
      where k.code <> 'all' and k.made >= y and k.made <= z and k.checks[i] > 0 group by 1, 2),
  g as materialized (select made, i as k, sum(e) over w e, sum(c) over w c, sum(en) over w en, sum(cn) over w cn, count(*) over w full_ from x window w as (partition by made order by i)),
  bd as materialized (select k, count(*) n, percentile_cont(0.025) within group (order by c / e - 1) lo, percentile_cont(0.975) within group (order by c / e - 1) hi, percentile_cont(0.5) within group (order by c / e - 1) mid, percentile_cont(0.025) within group (order by cn / en - 1) nlo, percentile_cont(0.975) within group (order by cn / en - 1) nhi from g where full_ = k group by 1),
  why as materialized (select k.made, (w->>'i')::integer i, w->>'name' as hol, (w->>'visits')::integer as hv, (w->>'move')::integer as hn, greatest((w->>'snow')::integer, (w->>'after')::integer, 0) as snow from forecast_kept k cross join lateral jsonb_array_elements(k.more->'why') w where k.code = 'all' and k.made >= y and k.made <= z and (w->>'i')::integer <= 14),
  ev as materialized (select rn.*, least(rn.b - rn.a + 1, 14) k, lag(rn.b) over (partition by rn.name order by rn.a) pb, lead(rn.a) over (partition by rn.name order by rn.a) na, tot.big from rn join tot using (name) where tot.a >= 1000),
  ev2 as (select ev.name, ev.a, jsonb_strip_nulls(jsonb_build_object('a', ev.a, 'b', ev.b, 'n', ev.n, 'uses', round(ev.u), 'usd', round(ev.amt), 'per', round((100 * ev.u / nullif(ev.c, 0))::numeric, 2),
      'on0', ev.a <= y + 2, 'open', ev.b >= z - 2, 'quiet', case when ev.pb is not null then ev.a - ev.pb - 1 end,
      'k', case when g.full_ = ev.k then ev.k end, 'e', round(g.e), 'c', round(g.c), 'en', round(g.en), 'cn', round(g.cn),
      'hol', (select w.hol from why w where w.made = ev.a and w.i <= least(ev.k, 3) and w.hol is not null order by w.i limit 1), 'holv', (select w.hv from why w where w.made = ev.a and w.i <= least(ev.k, 3) and w.hol is not null order by w.i limit 1),
      'holn', (select w.hn from why w where w.made = ev.a and w.i <= least(ev.k, 3) and w.hol is not null order by w.i limit 1),
      -- stores with an inch of snow, or the day after three, on one of its first days
      'snow', (select max(w.snow) from why w where w.made = ev.a and w.i <= least(ev.k, 3) and w.snow >= 10),
      -- other offers used on 2 or more of 100 visits, or a new menu, that came or went within a day of it
      'also', (select jsonb_agg(distinct q.t) from (select o.name || case when o.a between ev.a - 1 and ev.a + least(ev.k, 3) - 1 then '|started' else '|ended' end t from ev o where o.name <> ev.name and o.big >= 0.02 * (select avg(c) from oc) and (o.a between ev.a - 1 and ev.a + least(ev.k, 3) - 1 and o.a > y + 2 or o.b between ev.a - 1 and ev.a + least(ev.k, 3) - 2 and o.b > o.a) and not (o.a = o.b and o.name ~ 'Meal Deal')
          union all select bds.name || '|menu' from brand_days bds where bds.name ~* 'menu' and bds.day between ev.a - 1 and ev.a + least(ev.k, 3) - 1) q),
      'after', case when h.full_ = 7 and (ev.na is null or ev.na > ev.b + 7) then jsonb_build_array(round(h.e), round(h.c)) end)) j
    from ev left join g on g.made = ev.a and g.k = ev.k left join g h on h.made = ev.b + 1 and h.k = 7)
  select jsonb_build_object('from', y, 'to', z, 'first_expected', (select min(made) from x), 'total', (select jsonb_build_object('usd', round(sum(a)), 'uses', round(sum(u)), 'offers', count(*)) from tot), 'net', (select round(sum(net)) from oc), 'checks', (select round(sum(c)) from oc),
      'ct', (select jsonb_build_object('net', round(sum(net)), 'checks', sum(checks)) from ct_sales_day where day between y and z and net >= 100), 'bands', (select jsonb_object_agg(k, jsonb_build_array(round(lo::numeric, 4), round(hi::numeric, 4), n, round(mid::numeric, 4), round(nlo::numeric, 4), round(nhi::numeric, 4))) from bd),
      'offers', (select jsonb_agg(jsonb_build_object('name', tot.name, 'usd', round(tot.a), 'uses', round(tot.u), 'days', tot.n, 'big', round(tot.big), 'per', round((100 * tot.u / nullif(tot.c, 0))::numeric, 2), 'first', tot.d0, 'last', tot.d1, 'runs', coalesce((select jsonb_agg(ev2.j order by ev2.a) from ev2 where ev2.name = tot.name), '[]'::jsonb)) order by tot.a desc) from tot where tot.a >= 1000),
      'small', (select jsonb_build_object('offers', count(*), 'usd', round(sum(a))) from tot where a < 1000)) into r;
  return r || jsonb_build_object('made', now(), 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $fn$;
revoke all on function public.offers_bring_make() from public, anon, authenticated;
grant execute on function public.offers_bring_make() to service_role;

create or replace function public.keep_offers_bring() returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare t timestamptz := clock_timestamp(); v jsonb := offers_bring_make(); ms integer := round(extract(epoch from clock_timestamp() - t) * 1000);
begin
  insert into kept_answers as k (k, answer, took_ms, made_at) values ('offers_bring', v, ms, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return ms;
end $fn$;
revoke all on function public.keep_offers_bring() from public, anon, authenticated;
grant execute on function public.keep_offers_bring() to service_role;

-- For the app. Members only
create or replace function public.dunkin_offers_bring() returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true) || coalesce((select answer from kept_answers where k = 'offers_bring'), jsonb_build_object('none', true));
end $fn$;
revoke all on function public.dunkin_offers_bring() from public, anon;
grant execute on function public.dunkin_offers_bring() to authenticated, service_role;
