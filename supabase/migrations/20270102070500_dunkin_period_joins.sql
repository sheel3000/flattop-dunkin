-- The two new functions of dunkin_period only: no row-by-row joins. On some stretches the planner guessed the same-day match at one row and took 85 seconds instead of 0.3.
-- (The file before this one already carries the setting for a database built from scratch; this is the step as it was applied.)
alter function public.dunkin_period(date, date, date, date, date, date, text[]) set enable_nestloop to 'off';
alter function public.dunkin_period_grid(date, date, text, text, text[]) set enable_nestloop to 'off';
