-- Donuts > Orders > Suggested: visits come from the sales and visits forecast (forecast_days) where it has a number made by that morning; our own sum stays for the rest. One setting turns it off.
-- It has last year's season and the holidays in it, so neither is put on top again. On a named day the store's own extra order last year still counts for half, as before.
-- On a day when people come about as usual and stores ordered more last year (Dec 23 and 24: donuts to take along), that extra counts in full. Set after looking at those two days in 2026: 453 sold on Christmas Eve, 311 expected.
insert into public.donut_suggest_set (k, v, says) values ('visits_forecast', 1, '1: a store''s checks come from the sales and visits forecast, where it has them. 0: our own sum') on conflict (k) do nothing;
do $do$
declare f text := pg_get_functiondef('public.donut_expect(date,date,integer)'::regprocedure); a text; b text;
begin
  if position('forecast_days' in f) > 0 then return; end if;
  a := $a$  se as materialized (select tg.d,$a$; b := $b$  fv as materialized (select x.code c, tg.d, x.checks::float8 n from tg cross join lateral forecast_days(tg.d, tg.d, null, tg.k + 1) x where donut_set('visits_forecast') = 1 and x.checks > 0),
$b$ || a;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (1)'; end if; f := replace(f, a, b);
  a := $a$left join lo on lo.c = a.c and lo.t = a.t and lo.g = a.g$a$; b := a || $b$ left join fv on fv.c = a.c and fv.d = a.t$b$;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (2)'; end if; f := replace(f, a, b);
  a := $a$cross join lateral (select u.n * (1 + 0.5 * (coalesce(tr.t, 1) - 1)) * (1 + coalesce(cx.mv, 0) / 100) * power(coalesce(se.r, 1)::numeric, z.se) n, case when lo.up is not null then sqrt(lo.up / (1 + coalesce(cx.mv, 0) / 100)) else 1 end up,$a$;
  b := $b$cross join lateral (select coalesce(fv.n, u.n * (1 + 0.5 * (coalesce(tr.t, 1) - 1)) * (1 + coalesce(cx.mv, 0) / 100) * power(coalesce(se.r, 1)::numeric, z.se)) n, case when lo.up is null then 1 when lo.up > 1.1 and greatest(0.1, coalesce(fv.n / u.n, 1 + coalesce(cx.mv, 0) / 100)) > 0.85 then lo.up / greatest(0.1, coalesce(fv.n / u.n, 1 + coalesce(cx.mv, 0) / 100)) else sqrt(lo.up / greatest(0.1, coalesce(fv.n / u.n, 1 + coalesce(cx.mv, 0) / 100))) end up,$b$;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (3)'; end if; f := replace(f, a, b);
  a := $a$round((100 * ((1 + coalesce(cx.mv, 0) / 100) * v.up - 1))::numeric, 1)$a$; b := $b$round((100 * (coalesce(fv.n / u.n, 1 + coalesce(cx.mv, 0) / 100) * v.up - 1))::numeric, 1)$b$;
  if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (4)'; end if; f := replace(f, a, b);
  execute f;
end $do$;
