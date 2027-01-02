-- By way of ordering (What drives sales): Mobile Guest checks aren't orders, so they no longer pull down the app orders' average check. See 20270103062000_visits_no_guest.sql
do $do$
declare d text := pg_get_functiondef('public.drivers_check_make()'::regprocedure); a constant text := 'from orc_group_month g where g.kind = ''order_type'' and';
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'drivers_check_make is not the version this file changes'; end if;
  execute replace(d, a, a || ' g.name <> ''Mobile Guest'' and');
end $do$;
insert into store_questions (seed, kind, stores, question, why) values ('mobile-guest', 'data', '{}', 'What is a "Mobile Guest" check in Oracle, and why do some stores have many and others none?', 'They ring about 13 cents each on average. In December 2026 8 stores had none and one had 22% of its checks. They are left out of visits here. If they turn out to be guests, visits would go back up at the stores that have them.') on conflict do nothing;
