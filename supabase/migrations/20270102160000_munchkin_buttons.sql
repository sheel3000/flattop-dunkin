-- "Glazed 2" and "Chocolate" on the register are Munchkin flavors, not donuts. They come and go with Munchkin boxes and with nothing else: over 1,553 store-days a box of Munchkins brings 0.116 and 0.104 of them,
-- a single donut 0.000 and 0.003, and by the hour they showed up without a Munchkin sale on 3 of 1,588 times. "Glazed 2" was read as the Glazed donut, which gave it about 45% too many picks.
-- Three lines changed in place: donut_flavor() no longer knows "Glazed 2"; the count of donuts with a flavor picked leaves both out; donut_hours() puts both with the Munchkins. Nothing is taken away. Pieces, sales and what was rung up don't change.
do $do$
declare f text; a text; b text;
begin
  f := pg_get_functiondef('public.donut_flavor(text)'::regprocedure); a := $a$ when 'glazed 2' then 'Glazed'$a$;
  if position('''glazed 2''' in f) > 0 then
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_flavor is not the one this file was written for'; end if;
    execute replace(f, a, '');
  end if;
  f := pg_get_functiondef('public.donut_register_refresh(date)'::regprocedure); a := $a$'munchkin|assorted|specialty donut \$'$a$; b := $b$'munchkin|assorted|specialty donut \$|, glazed 2"?$|variety, chocolate"?$'$b$;
  if position('glazed 2' in f) = 0 then
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_register_refresh is not the one this file was written for'; end if;
    execute replace(f, a, b);
  end if;
  f := pg_get_functiondef('public.donut_hours(date,date,text)'::regprocedure); a := $a$when l.key ~* 'munchkin' then$a$; b := $b$when l.key ~* 'munchkin|, glazed 2"?$|variety, chocolate"?$' then$b$;
  if position('glazed 2' in f) = 0 then
    if length(f) - length(replace(f, a, '')) <> length(a) then raise exception 'donut_hours is not the one this file was written for'; end if;
    execute replace(f, a, b);
  end if;
end $do$;
