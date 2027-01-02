-- Supplyit morning read, after the first request by hand: 76 seconds for four stores.
--   sup_send()       by day another system's request waiting in the queue no longer holds Supplyit up; a Supplyit request waiting or under way still does.
--                    From 3:50 to 8:00 AM Central the queue must be empty, as before, so nothing is sent that could still wait when Crunchtime starts.
--   sup_daily_tick() a request still waiting in the queue is waited for, however long, and keeps the reader's row
--   five stores a request instead of four, ten standing orders a morning instead of eight
create or replace function public.sup_send(p_body jsonb, p_by text) returns bigint language plpgsql security definer set search_path to 'public' as $$
declare ok boolean; t time := (now() at time zone 'America/Chicago')::time;
begin
  if p_body->>'site' is distinct from 'supplyit' then raise exception 'sup_send is for supplyit only'; end if;
  if exists (select 1 from orc_night_state s where s.busy_until > now()) then return null; end if;
  if exists (select 1 from net.http_request_queue q where t between time '03:50' and time '08:00' or q.url like '%/site-look') then return null; end if;
  update sup_reader set busy_until = now() + interval '6 minutes', busy_by = left(p_by, 60), updated_at = now() where one and (busy_until is null or busy_until < now()) returning true into ok;
  if ok is not true then return null; end if;
  return night_call('site-look', p_body, 170000);
end $$;
do $do$
declare v text := pg_get_functiondef('public.sup_daily_tick()'::regprocedure); w text := pg_get_functiondef('public.sup_daily_start(text, date, date, text[])'::regprocedure);
  a1 constant text := 'if c.sent_at > now() - interval ''6 minutes'' then return'; b1 constant text := 'if exists (select 1 from net.http_request_queue q where q.id = c.request_id) then update sup_reader set busy_until = now() + interval ''6 minutes'', updated_at = now() where one; return jsonb_build_object(''say'', ''waiting in the queue'', ''step'', c.id); end if;' || chr(10) || '      if c.sent_at > now() - interval ''6 minutes'' then return';
  a2 constant text := 'for i in 0..(cardinality(s) - 1) / 4 loop'; b2 constant text := 'for i in 0..(cardinality(s) - 1) / 5 loop'; a3 constant text := 's[i * 4 + 1:i * 4 + 4]'; b3 constant text := 's[i * 5 + 1:i * 5 + 5]';
begin
  if position('waiting in the queue' in v) > 0 then return; end if;
  if position(a1 in v) = 0 or position(a2 in v) = 0 or position(a3 in v) = 0 or position(a2 in w) = 0 or position(a3 in w) = 0 or position('limit 8)' in v) = 0 or position('+ 3) / 4)' in w) = 0 then raise exception 'not as this expects'; end if;
  execute replace(replace(replace(replace(v, a1, b1), a2, b2), a3, b3), 'limit 8)', 'limit 10)');
  execute replace(replace(replace(w, a2, b2), a3, b3), '+ 3) / 4)', '+ 4) / 5)');
end $do$;
