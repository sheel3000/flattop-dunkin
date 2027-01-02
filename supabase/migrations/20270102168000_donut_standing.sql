-- Donuts > Orders > Suggested: what to change on each store's standing order. It reads the frozen rule (donut_trim) and changes nothing in it. NOTHING HERE PLACES, CHANGES OR SENDS AN ORDER.
-- Munchkins: packs off by weekday and kind, and what those packs cost at the kitchen. That is money not spent, not a saving: what it does to sales is being tested.
-- Donuts: no general cut. The few stores that never rang up 70% of an order, the days that ring up nearly all of it, and the stores furthest over, for asking.
-- donut_standing_make() takes about 10 seconds, so the answer is kept each morning at 7:57 Central (timer kept-standing). Members read it with dunkin_donut_standing(), under 0.1 second.
create or replace function public.donut_standing_make() returns jsonb language sql stable security definer set search_path to 'public' set jit to off as $fn$
  with t0 as (select (now() at time zone 'America/Chicago')::date t), x as materialized (select d.* from t0 cross join lateral donut_trim(t0.t - 1) d),
  s as materialized (select g.location_code c, g.grp, count(*) n, sum(g.delivered) came, sum(v.x) rang from t0 cross join donut_group_days g join donut_register_days r on r.location_code = g.location_code and r.day = g.day cross join lateral (select case g.grp when 'Donuts' then r.donuts else r.munchkins end x) v
    where g.day >= t0.t - 28 and g.day < t0.t and g.delivered > 0 and v.x > 0 and donut_special(g.day) is null group by 1, 2)
  select jsonb_build_object('made_at', now(), 'from', (select t + 1 from t0), 'register_to', (select max(day) from (select day from donut_register_days group by 1 having count(*) >= 20) q), 'orders_to', (select max(day) from donut_group_days where delivered > 0),
    'rows', (select jsonb_agg(jsonb_build_array(x.c, x.w, x.grp, x.same, round(x.mid), x.base, x.less, x.full_, x.more, x.why, x.weeks, (select jsonb_agg(jsonb_build_array(k->>'product', (k->>'pack')::numeric, (k->>'now')::numeric, coalesce((k->>'less')::numeric, 0), coalesce((k->>'full')::numeric, 0), (k->>'price')::numeric)) from jsonb_array_elements(x.kinds) k where x.grp = 'Munchkins' or k ? 'less')) order by x.c, x.grp, x.w) from x),
    'stores', (select jsonb_agg(jsonb_build_array(s.c, s.grp, s.n, round(s.came), round(s.rang), (select max(x.most) from x where x.c = s.c and x.grp = s.grp), (select sum(x.raised) from x where x.c = s.c and x.grp = s.grp)) order by s.c, s.grp) from s),
    'named', (select jsonb_agg(jsonb_build_array(d::date, donut_special(d::date)) order by d) from t0 cross join lateral generate_series(t0.t + 1, t0.t + 21, interval '1 day') d where donut_special(d::date) is not null)) $fn$;
create or replace function public.keep_donut_standing() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); j jsonb := donut_standing_make(); ms numeric := round(extract(epoch from clock_timestamp() - t) * 1000);
begin
  insert into kept_answers (k, answer, took_ms, made_at) values ('donut_standing', j, ms, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return jsonb_build_object('ms', ms, 'rows', jsonb_array_length(j->'rows'));
end $$;
create or replace function public.dunkin_donut_standing() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true, 'today', (now() at time zone 'America/Chicago')::date, 'names', (select jsonb_object_agg(s.code, coalesce(l.name, s.name)) from sup_stores s left join ct_locations l on l.code = s.code),
    'question', (select jsonb_build_object('id', q.id, 'state', q.state, 'answer', q.answer) from store_questions q where q.seed = 'order-short')) || coalesce((select k.answer from kept_answers k where k.k = 'donut_standing'), jsonb_build_object('rows', '[]'::jsonb));
end $$;
revoke all on function public.donut_standing_make(), public.keep_donut_standing(), public.dunkin_donut_standing() from public, anon, authenticated;
grant execute on function public.donut_standing_make(), public.keep_donut_standing() to service_role;
grant execute on function public.dunkin_donut_standing() to authenticated, service_role;
select cron.schedule('kept-standing', '57 12,13 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 7 then public.keep_donut_standing() end $$);
