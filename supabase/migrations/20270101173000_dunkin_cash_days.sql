-- Cash deposits as they were keyed in Crunchtime: on how many days, and how much against the cash expected. Members only, read-only, no tables.
-- It shows what was typed in, and says nothing about why or about any person. Bank statements are not on file.
-- expected = deposits keyed less over or short, which is how Crunchtime works out over or short. Only days with a deposit keyed are compared, and a
-- single day more than $500 apart is left out of the comparison (typing or timing). Quarters of the year, the last eight, the latest may be part of one.
-- days and keyed: every open day ($100 or more of sales), and those with a deposit keyed. unkeyed: cash expected on the open days with none.
create or replace function public.dunkin_cash_days() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare v_to date; v_from date; v_out jsonb;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(day) into v_to from ct_sales_day where net >= 100;
  v_from := (date_trunc('quarter', v_to::timestamp) - interval '21 months')::date;
  with q as (select s.location_code c, date_trunc('quarter', s.day::timestamp)::date q, count(*) n, count(*) filter (where s.deposits <> 0) k,
               count(*) filter (where s.deposits <> 0 and abs(s.over_short) <= 500) kn, sum(s.deposits) filter (where s.deposits <> 0 and abs(s.over_short) <= 500) dep,
               sum(s.deposits - s.over_short) filter (where s.deposits <> 0 and abs(s.over_short) <= 500) ex, sum(-s.over_short) filter (where coalesce(s.deposits, 0) = 0) un
        from ct_sales_day s join ct_locations l on l.code = s.location_code where l.active and l.code <> '000000' and s.net >= 100 and s.day between v_from and v_to group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', v_from, 'to', v_to, 'quarter', date_trunc('quarter', v_to::timestamp)::date,
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', c, 'quarters', j) order by c), '[]'::jsonb) from
      (select c, jsonb_agg(jsonb_build_array(q, n, k, kn, round(dep), round(ex), round(un)) order by q) j from q group by c) z))
  into v_out;
  return v_out;
end $fn$;
revoke all on function public.dunkin_cash_days() from public, anon;
grant execute on function public.dunkin_cash_days() to authenticated, service_role;
