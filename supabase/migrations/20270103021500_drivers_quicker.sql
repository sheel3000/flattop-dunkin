-- The same answers in about 9 seconds in place of 44: the planner took stores one at a time. Settings on these three functions only
alter function public.drivers_check_make() set enable_nestloop to 'off';
alter function public.drivers_speed_make() set enable_nestloop to 'off';
alter function public.drivers_night_make() set enable_nestloop to 'off';
alter function public.drivers_check_make() set work_mem to '32MB';
alter function public.drivers_speed_make() set work_mem to '32MB';
alter function public.drivers_night_make() set work_mem to '32MB';
