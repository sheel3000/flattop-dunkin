-- One store's months took 3.5 seconds while every store's took 0.2: with one store the planner went row by row through the labor view. The same switch as in dunkin_period and dunkin_food.
alter function public.dunkin_profit_months(text) set enable_nestloop = off;
alter function public.dunkin_profit(date, date, date, date, date, date, text[]) set enable_nestloop = off;
