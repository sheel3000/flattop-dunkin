-- The gate of the nightly read (Jan 1, 2027). Additive: one vault secret and one function. Nothing uses them until an edge
-- function is changed to ask night_gate_ok() instead of comparing with a word in its own source.
--
-- The word is made here, inside the database, and goes straight into the vault. It is never selected out, printed or returned:
-- no person and no agent has seen it. Whoever calls an edge function shows the word in the header "x-night-gate"; the function
-- asks the database whether it is the right one:
--     POST <SUPABASE_URL>/rest/v1/rpc/night_gate_ok   with the service key   body {"p_word":"<the header value>"}   ->   true | false
-- The nightly timer never handles the word either: night_call() (with the nightly read) reads it inside the database and sends it.
do $do$
begin
  if not exists (select 1 from vault.secrets where name = 'night_gate') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'night_gate',
      'The word the nightly read shows to the edge functions. Made inside the database; no person and no agent has seen it.');
  end if;
end
$do$;

create or replace function public.night_gate_ok(p_word text)
returns boolean
language sql
stable security definer
set search_path to ''
as $function$
  select coalesce((select p_word is not null and length(p_word) between 40 and 200 and s.decrypted_secret = p_word
                   from vault.decrypted_secrets s where s.name = 'night_gate' limit 1), false)
$function$;
revoke all on function public.night_gate_ok(text) from public, anon, authenticated;
grant execute on function public.night_gate_ok(text) to service_role;
comment on function public.night_gate_ok(text) is 'True when the word is the one in the vault (night_gate). Service only. Asked by the edge functions for the header x-night-gate.';
