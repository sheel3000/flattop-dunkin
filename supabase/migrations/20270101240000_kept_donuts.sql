-- The Donuts overview (4.3 s) and its price list (3.8 s) read every kitchen order line on file each time they opened; the limit for a signed-in person is 8 s.
-- Both answers are now kept and read back. The working-out is the same function bodies, word for word, under new names only the service can call.
do $do$
declare f text; g text; gate text := $a$if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;$a$;
begin
  if to_regprocedure('public.donuts_make(text, text, date)') is null then
    f := pg_get_functiondef('public.dunkin_donuts(text, text, date)'::regprocedure);
    g := replace(replace(f, 'FUNCTION public.dunkin_donuts(', 'FUNCTION public.donuts_make('), gate, '');
    if g ~ 'auth\.uid' or g !~ 'donuts_make' then raise exception 'dunkin_donuts is not the one this file was written for'; end if;
    execute g;
  end if;
  if to_regprocedure('public.donut_prices_make()') is null then
    f := pg_get_functiondef('public.dunkin_donut_prices()'::regprocedure);
    g := replace(replace(f, 'FUNCTION public.dunkin_donut_prices(', 'FUNCTION public.donut_prices_make('), gate, '');
    if g ~ 'auth\.uid' or g !~ 'donut_prices_make' then raise exception 'dunkin_donut_prices is not the one this file was written for'; end if;
    execute g;
  end if;
end $do$;
revoke all on function public.donuts_make(text, text, date), public.donut_prices_make() from public, anon, authenticated;
grant execute on function public.donuts_make(text, text, date), public.donut_prices_make() to service_role;

create or replace function public.keep_donuts() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz; a jsonb; r jsonb := '{}';
begin
  t := clock_timestamp(); a := public.donuts_make('overview', null, null);
  insert into kept_answers (k, answer, took_ms, made_at) values ('donuts_overview', a, extract(epoch from clock_timestamp() - t) * 1000, now())
    on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  r := r || jsonb_build_object('overview', round(extract(epoch from clock_timestamp() - t) * 1000));
  t := clock_timestamp(); a := public.donut_prices_make();
  insert into kept_answers (k, answer, took_ms, made_at) values ('donut_prices', a, extract(epoch from clock_timestamp() - t) * 1000, now())
    on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return r || jsonb_build_object('prices', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;
revoke all on function public.keep_donuts() from public, anon, authenticated;
grant execute on function public.keep_donuts() to service_role;
select public.keep_donuts();

create or replace function public.dunkin_donuts(p_what text, p_store text default null, p_day date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_what = 'overview' then select answer into r from kept_answers where k = 'donuts_overview'; end if;
  return coalesce(r, public.donuts_make(p_what, p_store, p_day));
end $$;
create or replace function public.dunkin_donut_prices() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer into r from kept_answers where k = 'donut_prices';
  return coalesce(r, public.donut_prices_make());
end $$;

select cron.schedule('kept-donuts', '45 12,13 * * *', $$select public.keep_donuts();$$);
