-- The morning timer (pg_cron 'kept-donuts', 7:45 AM Central) already runs keep_donuts(). It now also refreshes Donuts > Orders, after the two answers it kept before.
-- The body is the same as in 20270101240000_kept_donuts.sql, with the last step added. If that step fails, the first two are still kept and the answer says why.
-- After a load of Supplyit orders or of register items by hand: select public.keep_donuts();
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
  r := r || jsonb_build_object('prices', round(extract(epoch from clock_timestamp() - t) * 1000));
  begin
    r := r || jsonb_build_object('orders', public.keep_donut_orders());
  exception when others then r := r || jsonb_build_object('orders_failed', sqlerrm);
  end;
  return r;
end $$;
revoke all on function public.keep_donuts() from public, anon, authenticated;
grant execute on function public.keep_donuts() to service_role;
select public.keep_donut_orders();
