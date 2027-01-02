-- Donuts > Orders > Suggested: the forecast looks at the store's own order for the day, and the morning's donut sheets are built kind by kind. Functions changed in place, by one or two lines each; nothing is taken away.
-- donut_expect(): where the order for that day is already on file and isn't the store's usual, the store knows something (a big pre-order, a school day). On the 81 store-days in December when a store had put in a fifth and
-- 60 pieces more than usual, it sold 1.27 times the forecast, against 1.04 on other days. So half of that change is taken out of the day when it is history (own_order), and can go into the forecast of a day to come (own_order_ahead).
-- own_order_ahead stays 0 until the coming orders are read from Supplyit each morning: a live morning doesn't have them, so the test may not lean on them either.
insert into public.donut_suggest_set (k, v, says) values ('own_order_ahead', 0, 'The same for a day to come. 0 until Supplyit''s coming orders are read each morning') on conflict (k) do nothing;
do $do$
declare f text; a text; b text;
begin
  f := pg_get_functiondef('public.donut_expect(date,date,integer)'::regprocedure);
  if position('own_order''' in f) = 0 then
    a := $a$  tg as materialized (select cal.d, cal.w, cal.sp, cal.d - p_lead - 1 k from cal$a$;
    b := $b$  -- the store's own standing order for a day against the middle two of its four before on that weekday. 1 where it isn't on file
  oh as materialized (select c, d, case when s4 is null then 1 else least(2.5, greatest(0.5, st / nullif((s1 + s2 + s3 + s4 - greatest(s1, s2, s3, s4) - least(s1, s2, s3, s4)) / 2, 0))) end r from (
      select g.location_code c, g.day d, g.standing st, lag(g.standing, 1) over y s1, lag(g.standing, 2) over y s2, lag(g.standing, 3) over y s3, lag(g.standing, 4) over y s4 from donut_group_days g join cal on cal.d = g.day where cal.sp is null and g.grp = 'Donuts' and g.standing > 0 and g.day >= p_from - 200 window y as (partition by g.location_code, cal.w order by g.day)) q),
$b$ || a;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (1)'; end if; f := replace(f, a, b);
    a := $a$when v.x >= z.so * gd.q then 1.1 else 1 end y
$a$; b := $b$when v.x >= z.so * gd.q then 1.1 else 1 end / case when v.g = 'Donuts' then power(coalesce(oh.r, 1), donut_set('own_order')) else 1 end y
$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (2)'; end if; f := replace(f, a, b);
    a := $a$left join hr on hr.c = r.location_code and hr.day = r.day where cal.sp is null$a$; b := $b$left join hr on hr.c = r.location_code and hr.day = r.day left join oh on oh.c = r.location_code and oh.d = r.day where cal.sp is null$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (3)'; end if; f := replace(f, a, b);
    a := $a$left join lo on lo.c = a.c and lo.t = a.t and lo.g = a.g$a$; b := a || $b$ left join oh on oh.c = a.c and oh.d = a.t and a.g = 'Donuts'$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (4)'; end if; f := replace(f, a, b);
    a := $a$else 1 end up, a.r * coalesce(pw.f, 1)$a$; b := $b$else 1 end up, power(coalesce(oh.r, 1), donut_set('own_order_ahead')) * a.r * coalesce(pw.f, 1)$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_expect is not the one this file was written for (5)'; end if; f := replace(f, a, b);
    execute f;
  end if;

  -- the morning's suggestions: donuts from donut_kinds, Munchkins from donut_split as before
  f := pg_get_functiondef('public.donut_suggest_make()'::regprocedure);
  if position('donut_kinds' in f) = 0 then
    a := $a$e.standing stand, e.kinds, e.smallest, row_number()$a$; b := $b$e.standing stand, e.kinds, e.smallest, e.counts, e.sold_out_same > 0 or e.sold_out_days >= donut_set('sold_out_often') * least(28, greatest(e.days_known, 1)) keep_, row_number()$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_suggest_make is not the one this file was written for (1)'; end if; f := replace(f, a, b);
    a := $a$s as materialized (select * from donut_split((select jsonb_agg(jsonb_build_object('c', a.c, 'g', a.grp, 'ud', a.ud, 't', a.tt, 'day', a.day) order by a.i) from a), t - 1))$a$;
    b := $b$mk as materialized (select a.*, row_number() over (order by a.i) j from a where a.grp = 'Munchkins'),
      s as materialized (select mk.i, s0.lines, s0.pieces from donut_split((select jsonb_agg(jsonb_build_object('c', mk.c, 'g', mk.grp, 'ud', mk.ud, 't', mk.tt, 'day', mk.day) order by mk.j) from mk), t - 1) s0 join mk on mk.j = s0.i),
      -- never under what the store takes now where it may have sold out or the day has a name; otherwise never more than step_down under it until it has counts
      k0 as materialized (select a.i, case when a.keep_ or (donut_special(a.day) is not null and coalesce(a.move, 0) > -20) then a.usual when a.counts >= donut_set('counts_needed') then 0 else a.usual * (1 - st) end fl from a where a.grp = 'Donuts'),
      kd as materialized (select * from donut_kinds((select jsonb_agg(jsonb_build_object('i', a.i, 'c', a.c, 'ud', a.ud, 'day', a.day, 'mean', a.expect, 'spread', a.spread, 'cs', tm * donut_set('short_donuts'), 'floor', k0.fl)) from a join k0 using (i)), t - 1)),
      bo as materialized (select s.i, s.pieces, s.lines, null::text rule, null::text held from s union all select kd.i, kd.pieces, kd.lines, 'model', case when kd.pieces <= k0.fl + 12 and k0.fl > 0 then case when donut_special(a.day) is not null and not a.keep_ then 'named day' when a.keep_ then 'sold out' else 'step' end when kd.pieces <= a.smallest then 'smallest' end from kd join k0 using (i) join a using (i))$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_suggest_make is not the one this file was written for (2)'; end if; f := replace(f, a, b);
    a := $a$a.price, s.pieces, a.rule,$a$; b := $b$a.price, s.pieces, coalesce(s.rule, a.rule),$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_suggest_make is not the one this file was written for (3)'; end if; f := replace(f, a, b);
    a := $a$case when a.tt > a.need then 'named day' else a.held end,$a$; b := $b$case when a.grp = 'Donuts' then s.held when a.tt > a.need then 'named day' else a.held end,$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_suggest_make is not the one this file was written for (4)'; end if; f := replace(f, a, b);
    a := $a$from a join s on s.i = a.i$a$; b := $b$from a join bo s on s.i = a.i$b$;
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_suggest_make is not the one this file was written for (5)'; end if; f := replace(f, a, b);
    execute f;
  end if;
end $do$;
-- The flavor settings were picked on December 9 to 17, so the card counts from the day after until the older days are in
update public.donut_suggest_set set v = 20261218, changed_at = now(), says = 'The first day the test card counts, as a number: 20261218 is December 18, 2026' where k = 'score_from';
