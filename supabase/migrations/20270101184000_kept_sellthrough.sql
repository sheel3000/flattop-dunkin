-- "Delivered and rung up" read every item day on file each time it opened (5 seconds, and the limit for a signed-in person is 8).
-- Its answer is now kept and read back. The working-out is the same function body, word for word, under a new name only the service can call.
create table if not exists public.kept_answers (
  k text primary key,
  answer jsonb not null,
  took_ms integer,
  made_at timestamptz not null default now()
);
alter table public.kept_answers enable row level security;
revoke all on public.kept_answers from public, anon, authenticated;

do $do$
declare f text := pg_get_functiondef('public.dunkin_sellthrough2()'::regprocedure); g text;
begin
  if to_regprocedure('public.sellthrough2_make()') is not null then return; end if;
  g := replace(f, 'FUNCTION public.dunkin_sellthrough2()', 'FUNCTION public.sellthrough2_make()');
  g := replace(g, $a$if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;$a$, '');
  if g ~ 'auth\.uid' or g !~ 'sellthrough2_make' then raise exception 'the function is not the one this file was written for'; end if;
  execute g;
end $do$;
revoke all on function public.sellthrough2_make() from public, anon, authenticated;
grant execute on function public.sellthrough2_make() to service_role;

create or replace function public.keep_sellthrough() returns integer language plpgsql security definer set search_path to 'public' as $$
declare t timestamptz := clock_timestamp(); a jsonb; ms integer;
begin
  a := public.sellthrough2_make(); ms := extract(epoch from clock_timestamp() - t) * 1000;
  insert into kept_answers (k, answer, took_ms, made_at) values ('sellthrough2', a, ms, now())
    on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return ms;
end $$;
revoke all on function public.keep_sellthrough() from public, anon, authenticated;
grant execute on function public.keep_sellthrough() to service_role;

select public.keep_sellthrough();

create or replace function public.dunkin_sellthrough2() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select answer || jsonb_build_object('made_at', made_at) into r from kept_answers where k = 'sellthrough2';
  return coalesce(r, public.sellthrough2_make());
end $$;

-- After the 6 and 7 AM reads: work out Find money and this answer again. 12:40 and 13:40 UTC, so it is 7:40 AM Central summer and winter; running twice changes nothing.
select cron.schedule('kept-answers', '40 12,13 * * *', $$select public.insights_refresh(); select public.keep_sellthrough();$$);
