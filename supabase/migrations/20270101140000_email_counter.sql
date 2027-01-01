-- Applied Jan 1, 2027 (as email_counter), through the approval card, as written below from the second line on. The function body in
-- the database has the same md5 as the body in this file. Checked after applying: anon and signed-in members are refused
-- (42501, permission denied); the service role reads it.
-- Adds one function and changes nothing that exists. No table, no write.
--
-- email_counter_data(p_day): "Yesterday at the counter" for the daily email. Oracle's CLOSING read for ONE finished business
-- day, all stores together: net sales and checks, labor share, how orders came in, discounts given, and the top sellers.
-- It reads only the rows dunkin_orc_on already shows members (orc_rows, that day, closed), on the same definitions:
--   net        Oracle's own "Net Sales" line for the day
--   checks     the day parts added up (each check once)
--   discounts  Oracle's "Total Discounts", as a positive number of dollars given away
--   labor      Oracle's labor line: hours, overtime hours, pay, and pay as a percent of net sales. Oracle keeps labor a little
--              differently from Crunchtime, so the email says so and never blends the two
--   types      net sales and checks by Oracle order type
--   top        the eight items with the most net sales
-- A day whose closing read is not on file answers {day, closed: false}: the email then leaves the block out and is as before.
-- For the email function only (service role). Anyone else is refused, like email_daily_data.
create or replace function public.email_counter_data(p_day date) returns jsonb
language sql stable security definer set search_path to 'public' as $fn$
select case when p_day is null or not exists (select 1 from orc_rows where day = p_day and closed)
  then jsonb_build_object('day', p_day, 'closed', false)
  else jsonb_build_object('day', p_day, 'closed', true,
    'read_at', (select max(read_at) from orc_rows where day = p_day and closed),
    'net', (select round(n1, 2) from orc_rows where kind = 'sales' and day = p_day and closed and l1 = 'Net Sales' limit 1),
    'checks', (select round(sum(n2)) from orc_rows where kind = 'daypart' and day = p_day and closed),
    'discounts', (select round(abs(n1), 2) from orc_rows where kind = 'sales' and day = p_day and closed and l1 = 'Total Discounts' limit 1),
    'labor', (select jsonb_build_object('hours', round(n3, 1), 'overtime', round(n2, 1), 'pay', round(n4), 'share', round(100 * n5, 1))
                from orc_rows where kind = 'labor' and day = p_day and closed limit 1),
    'types', (select coalesce(jsonb_agg(jsonb_build_object('name', l1, 'net', round(n1, 2), 'checks', round(n2)) order by n1 desc nulls last), '[]'::jsonb)
                from orc_rows where kind = 'type' and day = p_day and closed and coalesce(n1, 0) <> 0),
    'top', (select coalesce(jsonb_agg(q.x order by (q.x->>'net')::numeric desc), '[]'::jsonb)
              from (select jsonb_build_object('name', l3, 'family', l2, 'net', round(n3, 2), 'qty', round(n4)) x
                      from orc_rows where kind = 'mix' and day = p_day and closed and coalesce(n4, 0) <> 0
                     order by n3 desc nulls last limit 8) q))
  end
$fn$;
revoke all on function public.email_counter_data(date) from public, anon, authenticated;
grant execute on function public.email_counter_data(date) to service_role;
