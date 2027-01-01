-- The ingredient lists of recipes past R14242 are in (raw_pulls 763 and 764). What changes:
-- 1. ct_recipes.asked says whether a recipe was read with ingredients. Read that way, an empty list means it uses nothing, and a hand-made fix or a cup worked out from a name gives way. Read without, it means not known.
--    A page counts as read with ingredients when any recipe on it has a list.
-- 2. Every product whose unit is known (pieces, or the weight or volume printed on the pack) is now in the check, a pound as 453.6 grams and a gallon as 128 ounces. Nothing is fitted.
--    Left out of the check because a pack's contents aren't printed: brewed coffee (ounces a bag), whipped cream and cold foam (weight of a can), matcha, chai, coffee syrup and oat milk (ounces a carton).
alter table public.ct_recipes add column if not exists asked boolean not null default false;
update public.use_products p set unit = v.u, per = v.n from (values
  ('P10575', 'Ea', 130), ('P13881', 'Ea', 1), ('P10060', 'Ea', 1), ('P10057', 'Ea', 1), ('P10058', 'Ea', 1), ('P14148', 'Ea', 1), ('P10233', 'G', 907.2), ('P10809', 'Oz Fl', 128), ('P10808', 'Oz Fl', 128), ('P10806', 'Oz Fl', 32), ('P10807', 'Oz Fl', 64),
  ('P14116', 'Ea', 1), ('P11170', 'Ea', 1), ('P10275', 'Ea', 1), ('P11334', 'Oz Fl', 64), ('P10803', 'Btl', 1), ('P10802', 'Btl', 1), ('P10685', 'Btl', 1), ('P10680', 'Btl', 1), ('P10310', 'Ea', 1)) v(product, u, n) where v.product = p.product;
do $do$
declare f text := pg_get_functiondef('public.recipes_refresh()'::regprocedure); g text := f; n int := 0; r record;
begin
  if f ~ 'c\.asked' then return; end if;
  for r in select * from (values
    ('declare t timestamptz := clock_timestamp(); p record;', 'declare t timestamptz := clock_timestamp(); v_ask boolean; p record;'),
    ('into v from raw_pulls r where r.id = p.id;', 'into v from raw_pulls r where r.id = p.id; v_ask := exists (select 1 from jsonb_array_elements(v) x where x ? ''recipeEnhancedComponentDetails'');'),
    ('changed, parts, pull_id, made_at)', 'changed, parts, pull_id, made_at, asked)'),
    ('''recipeEnhancedComponentDetails''), 0), p.id, t', '''recipeEnhancedComponentDetails''), 0), p.id, t, v_ask'),
    ('parts = case when excluded.parts = 0 then c.parts else excluded.parts end, pull_id = case when excluded.parts = 0 and c.parts > 0 then c.pull_id else excluded.pull_id end;', 'parts = case when excluded.asked then excluded.parts else c.parts end, pull_id = case when excluded.asked or c.parts = 0 then excluded.pull_id else c.pull_id end, asked = c.asked or excluded.asked;'),
    ('(f.product = '''' or c.parts = 0)', '(f.product = '''' or not c.asked)'),
    ('where c.number = w.part and c.parts > 0)', 'where c.number = w.part and c.asked)'),
    ('where c.name = btrim(f.key) and c.parts > 0)', 'where c.name = btrim(f.key) and c.asked)'),
    ('from ct_recipes c where c.parts = 0 and c.category', 'from ct_recipes c where not c.asked and c.category'),
    ('(select count(*) from ct_recipes where parts > 0), ''ms''', '(select count(*) from ct_recipes where parts > 0), ''not_known'', (select count(*) from ct_recipes where not asked), ''ms''')) q(a, b)
  loop
    if position(r.a in g) = 0 then raise exception 'recipes_refresh is not the one this file was written for: %', r.a; end if;
    g := replace(g, r.a, r.b); n := n + 1;
  end loop;
  execute g;
end $do$;
revoke all on function public.recipes_refresh() from public, anon, authenticated;
