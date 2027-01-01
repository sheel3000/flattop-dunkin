-- The ingredient lists of recipes past R14242 are not known yet: that read left out includeDetails=true. When they are read again, the real list should win over what we filled in by hand.
-- A fix that names a product now stands only while its recipe has no ingredients on file. A fix with no product (a second prep name for the same food) stays. Today's answer doesn't change.
do $do$
declare f text := pg_get_functiondef('public.recipes_refresh()'::regprocedure); g text;
begin
  if f ~ 'f\.product = '''' or c\.parts = 0' then return; end if;
  g := replace(f, 'from recipe_fixes f where f.key = w.part)),', 'from recipe_fixes f where f.key = w.part and (f.product = '''' or c.parts = 0))),');
  g := replace(g, 'on f.key = w.part where w.nested and f.product <> ''''', 'on f.key = w.part where w.nested and f.product <> '''' and not exists (select 1 from ct_recipes c where c.number = w.part and c.parts > 0)');
  if g !~ 'f\.product = '''' or c\.parts = 0' or g !~ 'c\.number = w\.part and c\.parts > 0' then raise exception 'recipes_refresh is not the one this file was written for'; end if;
  execute g;
end $do$;
revoke all on function public.recipes_refresh() from public, anon, authenticated;

-- Iced coffee and cold brew in the packs they are bought in, as a real list would have them, so the check reads the same before and after.
update public.recipe_fixes set qty = qty / 223, unit = 'Frac' where product in ('P10236', 'P10238') and unit = 'Oz Fl';
update public.recipe_fixes set qty = qty / 137.5, unit = 'Frac' where product = 'P10237' and unit = 'Oz Fl';
update public.use_products set unit = 'Frac', per = 1 where product in ('P10236', 'P10238', 'P10237');
