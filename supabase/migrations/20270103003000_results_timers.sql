-- Results and goals, each morning at 8:20 and 8:21 Central, after the findings (7:40, 7:45) and the forecast (7:48). Two UTC hours are listed so that it holds in summer and winter
select cron.schedule('kept-results', '20 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_results() end $$);
select cron.schedule('kept-goals', '21 13,14 * * *', $$ select case when extract(hour from now() at time zone 'America/Chicago') = 8 then public.keep_goals() end $$);
