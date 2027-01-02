-- To do, each morning at 8:25 Central, after the findings (7:40), the standing orders (7:57) and Results (8:20, 8:21). Two UTC hours are listed so that it holds in summer and winter.
-- It makes and ends to-dos in this database and nothing else: no email, no text, nothing in a vendor's system. Off: select cron.alter_job((select jobid from cron.job where jobname = 'todo-morning'), active := false);
select cron.schedule('todo-morning', '25 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.todo_morning() end $$);
