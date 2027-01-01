-- Crunchtime's recipes, tidied: one row a recipe, one row a part, and what each register line takes off the shelf once the nested recipes are opened up.
-- Source: the kept pulls named ct_recipes in raw_pulls. The latest pull of a recipe wins. Jimmy John's recipes (the same Crunchtime site, not these stores) are skipped.
-- Additive: four new tables, no row of any other table is touched. After a new pull of recipes: select public.recipes_refresh();
create table if not exists public.ct_recipes (number text primary key, name text not null, brand text, category text, subcategory text, plu text, recipe_unit text, unit_yield numeric, changed text, parts integer not null default 0, pull_id bigint, made_at timestamptz not null default now());
create index if not exists ct_recipes_name on public.ct_recipes (name);
create table if not exists public.ct_recipe_lines (recipe text not null, seq integer not null, part text not null, part_name text, nested boolean not null, qty numeric not null, unit text, pull_id bigint, primary key (recipe, seq));
-- What the recipes on file leave open, one row each with the reason. key = a recipe's number or a register line's name. No product = leave that part out.
create table if not exists public.recipe_fixes (key text not null, product text not null default '', qty numeric, unit text, why text not null, primary key (key, product));
-- A register line and what it takes: nested recipes opened, fixes applied. how: 'recipe' or 'fix'
create table if not exists public.recipe_uses (item text not null, product text not null, unit text not null, qty numeric not null, how text not null, made_at timestamptz not null, primary key (item, product, unit));
alter table public.ct_recipes enable row level security; alter table public.ct_recipe_lines enable row level security; alter table public.recipe_fixes enable row level security; alter table public.recipe_uses enable row level security;
revoke all on public.ct_recipes, public.ct_recipe_lines, public.recipe_fixes, public.recipe_uses from anon, authenticated;

insert into public.recipe_fixes (key, product, qty, unit, why) values
  ('R17924', '', null, null, 'Prep Fried Egg Whole: the same egg under a second prep name. Crunchtime takes it off once.'),
  ('R17926', '', null, null, 'Prep Sausage Whole: the same patty under a second prep name.'),
  ('R17923', '', null, null, 'Prep Fried Egg Half: the same half egg under a second prep name.'),
  ('R18097', '', null, null, 'Prep Bacon Portion: the same bacon under a second prep name.'),
  ('R17925', 'P10780', 0.5, 'Patty', 'Prep Sausage Half: half a patty, as in Extra Sausage on a wrap.'),
  ('R14496', 'P10775', 10, 'Slice', 'Prep Seasoned Bacon: a sheet of 10 slices, as in Prep Bacon.'),
  ('R14793', 'P13302', 1, 'Slice', 'Prep White Cheddar Cheese: one slice, as in Prep American Cheese.'),
  ('R16147', 'P10575', 6, 'Pc', 'Prep Hash Browns: six pieces, as the button says.'),
  ('R14479', 'P10060', 1, 'Ea', 'Prep Plain Bagel: one bagel.'),
  ('R15224', 'P13881', 1, 'Ea', 'Prep Avocado Spread: one portion.'),
  ('R15225', 'P13608', 2, 'Ea', 'Prep Plain Bagel Mini: two pieces a portion.'),
  ('R15226', 'P13610', 2, 'Ea', 'Prep Everything Bagel Mini: two pieces a portion.'),
  ('4 Bacon', 'P10775', 2, 'Slice', 'Four half strips, two slices: Add 4 Seasoned Bacon is a fifth of a 10-slice sheet.'),
  ('2 Bacon', 'P10775', 1, 'Slice', 'Two half strips, one slice: Extra Bacon on a wrap is a tenth of a sheet.'),
  ('4 Seasoned Bacon Default', 'P10775', 2, 'Slice', 'Four half strips, two slices.'),
  ('8 Seasoned Bacon Default', 'P10775', 4, 'Slice', 'Eight half strips, four slices.'),
  ('2 Seasoned Bacon Default', 'P10775', 1, 'Slice', 'Two half strips, one slice.'),
  ('M-2 Fried Eggs', 'P10428', 2, 'Ea', 'Two eggs, as the button says.'),
  ('Turkey Sausage WUW', 'P10782', 0.5, 'Patty', 'Half a patty, as in the turkey sausage wrap.'),
  ('Loaded Hash Browns Default', 'P10575', 9, 'Pc', 'Nine pieces. Not in the recipes on file: it fits what Crunchtime takes off.'),
  ('M-2pc WChed Chz & 1pc AmerChz', 'P13302', 2, 'Slice', 'Two slices of white cheddar, as the button says.'),
  ('M-2pc WChed Chz & 1pc AmerChz', 'P10188', 1, 'Slice', 'One slice of American, as the button says.')
on conflict do nothing;

create or replace function public.recipes_refresh() returns jsonb
language plpgsql security definer set search_path = public set jit = off as $fn$
declare t timestamptz := now(); n int; m int; u int;
begin
  insert into ct_recipes (number, name, brand, category, subcategory, plu, recipe_unit, unit_yield, changed, parts, pull_id, made_at)
    select distinct on (h->>'number') h->>'number', btrim(h->>'name'), case when h->>'categoryName' like 'BR%' then 'Baskin-Robbins' else 'Dunkin''' end, h->>'categoryName', h->>'subcategoryName', h->>'pluNumber', h->>'recipeUnitOnePackageType', nullif((h->>'recipeUnitOneYield')::numeric, 0), h->>'lastTouchDate', coalesce(jsonb_array_length(x->'recipeEnhancedComponentDetails'), 0), r.id, t
    from raw_pulls r, jsonb_array_elements(r.body->'sets') s, jsonb_array_elements(s->'rows') x, lateral (select x->'recipeEnhancedHeaderDetails' h) q
    where r.site = 'crunchtime' and r.what = 'ct_recipes' and h->>'number' is not null and h->>'name' is not null and coalesce(h->>'categoryName', '') not like 'JJ%'
    order by h->>'number', r.id desc
  on conflict (number) do update set name = excluded.name, brand = excluded.brand, category = excluded.category, subcategory = excluded.subcategory, plu = excluded.plu, recipe_unit = excluded.recipe_unit, unit_yield = excluded.unit_yield, changed = excluded.changed, parts = excluded.parts, pull_id = excluded.pull_id, made_at = excluded.made_at;
  get diagnostics n = row_count;
  insert into ct_recipe_lines (recipe, seq, part, part_name, nested, qty, unit, pull_id)
    select c.number, e.o, e.v->>'number', btrim(e.v->>'name'), e.v->>'number' like 'R%', coalesce((e.v->>'quantity')::numeric, 0), e.v->>'recipePackage', c.pull_id
    from raw_pulls r, jsonb_array_elements(r.body->'sets') s, jsonb_array_elements(s->'rows') x, ct_recipes c, jsonb_array_elements(x->'recipeEnhancedComponentDetails') with ordinality e(v, o)
    where r.site = 'crunchtime' and r.what = 'ct_recipes' and c.number = x->'recipeEnhancedHeaderDetails'->>'number' and c.pull_id = r.id and e.v->>'number' is not null
  on conflict (recipe, seq) do update set part = excluded.part, part_name = excluded.part_name, nested = excluded.nested, qty = excluded.qty, unit = excluded.unit, pull_id = excluded.pull_id;
  get diagnostics m = row_count;
  -- a line counts only while it is from its recipe's latest pull and within its number of parts
  with recursive w as (
    select c.name item, l.part, l.nested, l.qty / coalesce(c.unit_yield, 1) q, l.unit, 1 d from ct_recipes c join ct_recipe_lines l on l.recipe = c.number and l.pull_id = c.pull_id and l.seq <= c.parts
    union all
    select w.item, l.part, l.nested, w.q * l.qty / coalesce(c.unit_yield, 1), l.unit, w.d + 1 from w join ct_recipes c on c.number = w.part join ct_recipe_lines l on l.recipe = c.number and l.pull_id = c.pull_id and l.seq <= c.parts
      where w.nested and w.d < 6 and not exists (select 1 from recipe_fixes f where f.key = w.part)),
  a as (
    select item, part product, coalesce(unit, '') unit, q, 'recipe' how from w where not nested
    union all select w.item, f.product, coalesce(f.unit, ''), w.q * f.qty, 'fix' from w join recipe_fixes f on f.key = w.part where w.nested and f.product <> ''
    union all select btrim(f.key), f.product, coalesce(f.unit, ''), f.qty, 'fix' from recipe_fixes f where f.product <> '' and f.key !~ '^R\d+$' and not exists (select 1 from ct_recipes c where c.name = btrim(f.key)))
  insert into recipe_uses (item, product, unit, qty, how, made_at) select item, product, unit, sum(q), case when bool_or(how = 'fix') then 'fix' else 'recipe' end, t from a group by 1, 2, 3
  on conflict (item, product, unit) do update set qty = excluded.qty, how = excluded.how, made_at = excluded.made_at;
  get diagnostics u = row_count;
  return jsonb_build_object('recipes', n, 'lines', m, 'uses', u);
end $fn$;
revoke all on function public.recipes_refresh() from public, anon, authenticated;
