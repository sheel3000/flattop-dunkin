-- Adds only; deletes nothing.
-- dunkin_orc_group_months: (1) a month is read from its LATEST reading only, so a month read again replaces what was shown and never
-- adds to it; (2) a payments (tender) answer that does not agree with the month's sales (payment count above 1.2 times the checks, or
-- amount above 1.4 times net sales; a good month is about 0.93 and 1.07 to 1.16) is left out and named in "left_out".
-- Why: the one kept payments answer for August 2025 came back from Oracle itself about 1.8 times too high (its own total line says so).
-- It was asked again while Oracle was still working on the same question from a look that had just timed out.

create or replace function public.dunkin_orc_group_months(p_kind text default 'order_type') returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then jsonb_build_object('allowed', false)
  else (with latest as (select m.* from orc_group_month m where m.read_at = (select max(x.read_at) from orc_group_month x where x.kind = m.kind and x.period = m.period)),
             ot as (select period, sum(n1) net, sum(n2) checks from latest where kind = 'order_type' group by 1),
             bad as (select t.period from (select period, sum(n1) amt, sum(n2) cnt from latest where kind = 'tender' group by 1) t join ot using (period) where t.cnt > 1.2 * ot.checks or t.amt > 1.4 * ot.net),
             d as (select * from latest where kind = p_kind and not (p_kind = 'tender' and period in (select period from bad))),
             tot as (select period, sum(n1) t1, sum(n2) t2 from d group by 1),
             g as (select d.period, orc_type_group(d.name) grp, sum(d.n1) net, sum(d.n2) checks from d group by 1, 2)
        select jsonb_build_object('allowed', true, 'source', 'Oracle MICROS, Daily Operations report, all stores together, one month at a time', 'kind', p_kind, 'read_at', (select max(read_at) from d),
          'periods', (select coalesce(jsonb_agg(period order by period), '[]') from tot),
          'left_out', case when p_kind = 'tender' then (select coalesce(jsonb_agg(jsonb_build_array(period, 'the payments answer for this month does not agree with its sales, so it is not shown') order by period), '[]') from bad) else '[]'::jsonb end,
          'totals', (select coalesce(jsonb_agg(jsonb_build_array(period, round(t1, 2), t2) order by period), '[]') from tot),
          'columns', case p_kind when 'order_type' then '["period","order_type","group","net","checks","avg_check","share_net","share_checks"]'::jsonb when 'tender' then '["period","tender","amount","count","share"]'::jsonb
                       when 'job' then '["period","job","regular_hours","overtime_hours","total_hours","regular_pay","overtime_pay","total_pay"]'::jsonb when 'adjust' then '["period","name","count","amount"]'::jsonb else '["period","name","amount"]'::jsonb end,
          'rows', case p_kind
            when 'order_type' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, orc_type_group(d.name), round(d.n1, 2), d.n2, round(d.n1 / nullif(d.n2, 0), 2), round(d.n1 / nullif(t.t1, 0), 4), round(d.n2 / nullif(t.t2, 0), 4)) order by d.period, d.n1 desc nulls last), '[]') from d join tot t using (period))
            when 'tender' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, round(d.n1, 2), d.n2, round(d.n1 / nullif(t.t1, 0), 4)) order by d.period, d.n1 desc nulls last), '[]') from d join tot t using (period))
            when 'job' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, round(d.n1, 2), round(d.n2, 2), round(d.n3, 2), round(d.n4, 2), round(d.n5, 2), round(d.n6, 2)) order by d.period, d.n3 desc nulls last), '[]') from d)
            when 'adjust' then (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, d.n1, round(d.n2, 2)) order by d.period, d.name), '[]') from d)
            else (select coalesce(jsonb_agg(jsonb_build_array(d.period, d.name, round(d.n1, 2)) order by d.period, d.name), '[]') from d) end,
          'group_columns', case when p_kind = 'order_type' then '["period","group","net","checks","avg_check","share_net","share_checks"]'::jsonb end,
          'groups', case when p_kind = 'order_type' then (select coalesce(jsonb_agg(jsonb_build_array(g.period, g.grp, round(g.net, 2), g.checks, round(g.net / nullif(g.checks, 0), 2), round(g.net / nullif(t.t1, 0), 4), round(g.checks / nullif(t.t2, 0), 4)) order by g.period, g.net desc nulls last), '[]') from g join tot t using (period)) end)) end $$;
revoke all on function public.dunkin_orc_group_months(text) from public, anon;
grant execute on function public.dunkin_orc_group_months(text) to authenticated;

