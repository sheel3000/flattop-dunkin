-- The morning timer for the days ahead, and the score of the four months it was tested on. Needs 20270102142000_forecast_pages.sql and the past mornings filled.
-- 7:48 AM Central all year: after the sales (6:00 and 7:00) and before the suggested donut orders (7:52), which read it. Again at 8:48 and 9:48 only when the morning isn't kept yet.
insert into public.kept_answers (k, answer, took_ms, made_at) select 'forecast_test', public.forecast_score('2026-09-01', '2026-12-31', 'test'), 0, now()
  on conflict (k) do update set answer = excluded.answer, made_at = excluded.made_at;
select cron.schedule('forecast-morning', '48 12-15 * * *', $$select public.forecast_morning()$$);
