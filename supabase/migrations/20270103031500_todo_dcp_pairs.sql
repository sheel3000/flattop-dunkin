-- To do: a National DCP bill and a credit for the same amount at the same store settle each other, so neither is worth a call
create or replace function public.todo_dcp_open() returns setof public.dcp_invoices language sql stable security definer set search_path to 'public' as $$
  select x.* from dcp_invoices x where not x.paid and not exists (select 1 from dcp_invoices y where not y.paid and y.location_code = x.location_code and y.amount = x.amount and (y.kind = 'Credit Memo') <> (x.kind = 'Credit Memo')) $$;
revoke all on function public.todo_dcp_open() from public, anon, authenticated;
do $do$
declare r text; d text;
begin
  foreach r in array array['public.todo_found(text, date)', 'public.todo_over(public.todo_tasks, date)'] loop
    d := pg_get_functiondef(r::regprocedure);
    execute replace(replace(replace(d, 'from dcp_invoices x where not x.paid', 'from todo_dcp_open() x where not x.paid'), 'from dcp_invoices y where not y.paid', 'from todo_dcp_open() y where not y.paid'), ' shows as never used.', ' is still open.');
  end loop;
end $do$;
