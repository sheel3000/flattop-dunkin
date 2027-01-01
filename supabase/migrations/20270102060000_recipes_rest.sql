-- The rest of the recipe list (raw_pulls 755 and 756, Jan 1, 2027) came with names, batch sizes and units, and with NO ingredient list on any of its 6,479 recipes.
-- "Prep Iced Coffee" can't really have none, so an empty list is read as "not sent", never as "uses nothing". What this file changes:
-- 1. recipes_refresh reads one page at a time (sorting whole pages ran the disk full), keeps a recipe's ingredients when a later pull sends none, and lets recipe_fixes stand for any recipe without ingredients.
-- 2. Drinks that have a name but no ingredients still say their size, so they take one cup of it (how = 'size'). That alone brings medium cold cups, and medium and large hot cups, to within 1% of the book.
-- 3. Batch sizes are known now (446 ounces of iced coffee, 550 of cold brew), so those packs can be checked.
insert into public.recipe_fixes (key, product, qty, unit, why) values
  ('R17168', 'P10236', 1, 'Oz Fl', 'Prep Iced Coffee: a batch is 446 ounces. Two packs a batch is the whole number that fits what the book takes off.'),
  ('R17169', 'P10238', 1, 'Oz Fl', 'Prep Iced Decaf Coffee: a batch is 446 ounces, two packs, as iced coffee.'),
  ('R17167', 'P10237', 1, 'Oz Fl', 'Prep Cold Brew: a batch is 550 ounces. Four packs a batch is the whole number that fits what the book takes off.'),
  ('Cookie Butter Cold Brew Small', 'P10237', 10, 'Oz Fl', 'As Cold Brew Small.'), ('Cookie Butter Cold Brew Medium', 'P10237', 15, 'Oz Fl', 'As Cold Brew Medium.'), ('Cookie Butter Cold Brew Large', 'P10237', 20, 'Oz Fl', 'As Cold Brew Large.'),
  ('Caramel Cold Foam Cold Brew Small', 'P10237', 10, 'Oz Fl', 'As Cold Brew Small.'), ('Caramel Cold Foam Cold Brew Medium', 'P10237', 15, 'Oz Fl', 'As Cold Brew Medium.'), ('Caramel Cold Foam Cold Brew Large', 'P10237', 20, 'Oz Fl', 'As Cold Brew Large.')
on conflict (key, product) do update set qty = excluded.qty, unit = excluded.unit, why = excluded.why;
update public.use_products set unit = 'Oz Fl', per = 223 where product in ('P10236', 'P10238');
update public.use_products set unit = 'Oz Fl', per = 137.5 where product = 'P10237';
update public.use_products set unit = 'Ea', per = 1 where product in ('P10311', 'P10312');

create or replace function public.recipes_refresh() returns jsonb
language plpgsql security definer set search_path = public set jit = off as $fn$
declare t timestamptz := clock_timestamp(); p record; i int; v jsonb; n int := 0; m int := 0; u int; a int;
begin
  for p in select r.id, jsonb_array_length(r.body->'sets') k from raw_pulls r where r.site = 'crunchtime' and r.what = 'ct_recipes' order by r.id loop
    for i in 0 .. p.k - 1 loop
      select r.body->'sets'->i->'rows' into v from raw_pulls r where r.id = p.id;
      insert into ct_recipes as c (number, name, brand, category, subcategory, plu, recipe_unit, unit_yield, changed, parts, pull_id, made_at)
        select distinct on (h->>'number') h->>'number', btrim(h->>'name'), case when h->>'categoryName' like 'BR%' then 'Baskin-Robbins' else 'Dunkin''' end, h->>'categoryName', h->>'subcategoryName', h->>'pluNumber', h->>'recipeUnitOnePackageType', nullif((h->>'recipeUnitOneYield')::numeric, 0), h->>'lastTouchDate', coalesce(jsonb_array_length(x->'recipeEnhancedComponentDetails'), 0), p.id, t
        from jsonb_array_elements(v) x, lateral (select x->'recipeEnhancedHeaderDetails' h) q where h->>'number' is not null and h->>'name' is not null and coalesce(h->>'categoryName', '') not like 'JJ%' order by h->>'number'
      on conflict (number) do update set name = excluded.name, brand = excluded.brand, category = excluded.category, subcategory = excluded.subcategory, plu = excluded.plu, recipe_unit = excluded.recipe_unit, unit_yield = excluded.unit_yield, changed = excluded.changed, made_at = excluded.made_at,
        parts = case when excluded.parts = 0 then c.parts else excluded.parts end, pull_id = case when excluded.parts = 0 and c.parts > 0 then c.pull_id else excluded.pull_id end;   -- an empty list never replaces a full one
      get diagnostics a = row_count; n := n + a;
      insert into ct_recipe_lines (recipe, seq, part, part_name, nested, qty, unit, pull_id)
        select c.number, e.o, e.v->>'number', btrim(e.v->>'name'), e.v->>'number' like 'R%', coalesce((e.v->>'quantity')::numeric, 0), e.v->>'recipePackage', p.id
        from jsonb_array_elements(v) x join ct_recipes c on c.number = x->'recipeEnhancedHeaderDetails'->>'number' and c.pull_id = p.id, jsonb_array_elements(x->'recipeEnhancedComponentDetails') with ordinality e(v, o) where e.v->>'number' is not null
      on conflict (recipe, seq) do update set part = excluded.part, part_name = excluded.part_name, nested = excluded.nested, qty = excluded.qty, unit = excluded.unit, pull_id = excluded.pull_id;
      get diagnostics a = row_count; m := m + a;
    end loop;
  end loop;
  -- a line counts only while it is from its recipe's latest pull with ingredients and within its number of parts
  with recursive w as (
    select c.name item, l.part, l.nested, l.qty / coalesce(c.unit_yield, 1) q, l.unit, 1 d from ct_recipes c join ct_recipe_lines l on l.recipe = c.number and l.pull_id = c.pull_id and l.seq <= c.parts
    union all
    select w.item, l.part, l.nested, w.q * l.qty / coalesce(c.unit_yield, 1), l.unit, w.d + 1 from w join ct_recipes c on c.number = w.part join ct_recipe_lines l on l.recipe = c.number and l.pull_id = c.pull_id and l.seq <= c.parts
      where w.nested and w.d < 6 and not exists (select 1 from recipe_fixes f where f.key = w.part)),
  z as (select c.name, case when c.name ~ '\mHot\M' and c.name !~ '\m(Iced|Frozen)\M' then 'h' else 'c' end || case when c.name ~ '\m(X-Large|XLarge|XL)\M' then 'X' when c.name ~ '\mLarge\M' then 'L' when c.name ~ '\mMedium\M' then 'M' when c.name ~ '\mSmall\M' then 'S' end s
        from ct_recipes c where c.parts = 0 and c.category = 'DD Beverage Sales' and c.name !~ '^(M-|D-|F-|\d)|Default|Mixology F|Syrup'),
  b as (
    select item, part product, coalesce(unit, '') unit, q, 'recipe' how from w where not nested
    union all select w.item, f.product, coalesce(f.unit, ''), w.q * f.qty, 'fix' from w join recipe_fixes f on f.key = w.part where w.nested and f.product <> ''
    union all select btrim(f.key), f.product, coalesce(f.unit, ''), f.qty, 'fix' from recipe_fixes f where f.product <> '' and f.key !~ '^R\d+$' and not exists (select 1 from ct_recipes c where c.name = btrim(f.key) and c.parts > 0)
    union all select z.name, g.product, 'Ea', 1, 'size' from z join (values ('cS', 'P10310'), ('cM', 'P10311'), ('cL', 'P10312'), ('hS', 'P10318'), ('hM', 'P10320'), ('hL', 'P10321'), ('hX', 'P10322')) g(s, product) on g.s = z.s)
  insert into recipe_uses (item, product, unit, qty, how, made_at) select item, product, unit, sum(q), case when bool_or(how = 'fix') then 'fix' when bool_or(how = 'size') then 'size' else 'recipe' end, t from b group by 1, 2, 3
  on conflict (item, product, unit) do update set qty = excluded.qty, how = excluded.how, made_at = excluded.made_at;
  get diagnostics u = row_count;
  return jsonb_build_object('recipes', n, 'lines', m, 'uses', u, 'named', (select count(*) from ct_recipes), 'with_ingredients', (select count(*) from ct_recipes where parts > 0), 'ms', round(1000 * extract(epoch from clock_timestamp() - t)));
end $fn$;
revoke all on function public.recipes_refresh() from public, anon, authenticated;
