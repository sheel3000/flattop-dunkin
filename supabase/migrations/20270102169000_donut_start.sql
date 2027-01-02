-- Donuts > Orders > Suggested: the stores to start with. Those that brought most of the result of exams 1 and 2 (docs/donut_test_plan.md), most first.
-- The list is kept as one answer (kept_answers, 'donut_start'), filled by hand from the exams' line files and not from here. It holds store numbers and no dollars. It decides nothing:
-- no order rule reads it, and the live test doesn't either.
create or replace function public.dunkin_donut_start() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return jsonb_build_object('allowed', true) || coalesce((select k.answer from kept_answers k where k.k = 'donut_start'), jsonb_build_object('stores', '[]'::jsonb));
end $$;
revoke all on function public.dunkin_donut_start() from public, anon, authenticated;
grant execute on function public.dunkin_donut_start() to authenticated, service_role;
comment on function public.dunkin_donut_start() is 'Members only: the stores that brought most of the two exams'' result on Munchkins, most first. Store numbers only.';
