-- PROFIT BY MENU ITEM, part 2: reading a register line's name. Additive.
-- kind  item: on the menu, with a price. in: part of an item, rung on its own line at no charge (bread, egg, cream, swirl) or as a charge that belongs to it (specialty donut, lemonade base).
--       extra: a line of its own (oat milk, a shot, cold foam, extra bacon). offer: money off. name: only says what was picked. out: not judged here (Baskin-Robbins, mugs, catering odds and ends).
-- pool  for in and offer: what it is shared over (menu_shares). Several, split by a comma, for an offer on more than one item (the $6 meal deal)
-- key   for a syrup: the drinks named after it take it first
create or replace function public.menu_read(p_item text) returns table (kind text, pool text, key text, cat text, fam text, size text, rank integer, pieces numeric)
language plpgsql immutable set search_path to 'public' as $fn$
declare n text := btrim(regexp_replace(translate(p_item, U&'\200B\201C\201D', ''), '\s+', ' ', 'g')); c text := item_category(p_item); m text; f text;
begin
  kind := 'item'; pool := null; key := null; size := ''; rank := 0; pieces := 1; fam := n; cat := 'Other';
  -- offers
  if n ~ '^999' then
    kind := 'offer'; cat := 'Offers'; f := regexp_replace(n, '^999\d*-', ''); fam := btrim(f);
    pool := case
      when n ~* 'meal deal' then 'o:bec,o:hash,o:medcoffee'
      when n ~* 'scoop|waffle|sundae|cake|cappy|ppq|froz(en)? bev|-BR' then 'o:br'
      when n ~* 'LR7490|LR7225|free (coff|h/?i )|coffee and tea' then 'o:coffeetea'
      when n ~* 'LR5147' then 'o:coffee'
      when n ~* 'LR7493|free spec' then 'o:specialty'
      when n ~* 'LR7243|free non-?coffee' then 'o:noncoffee'
      when n ~* 'espresso' then 'o:espresso'
      when n ~* 'peppermint|sig(nature)? latte' then 'o:siglatte'
      when n ~* 'refresher' then 'o:refresher'
      when n ~* 'LR5144|classic bfst|breakfast sand|free clas(sic b|$)' and n !~* 'LR5149' then 'o:sandwich'
      when n ~* 'LR7489|bites|bagel' then 'o:bites'
      when n ~* 'LR7488|bake' then 'o:bakery'
      when n ~* 'LR5149|donut' then 'o:donut'
      when n ~* 'LR5150|3 ?ct' then 'o:munch3'
      when n ~* 'hash|BOGO Ha' then 'o:hash'
      when n ~* 'lbs? coffee' then 'o:beans' when n ~* 'k-?cup' then 'o:kcup'
      when n ~* '(md|med|medium).*(hot|iced?|h/i|cof)' then 'o:medcoffee' when n ~* 'h/i b' then 'o:coffeetea'
      when n ~* 'lil treat' then 'o:drinks'
      else 'o:all' end;
    return next; return;
  end if;
  -- not judged here
  if c in ('Baskin-Robbins', 'Mugs and gifts') or n ~* '^(IC|BARK)[, +]|toy|dunkin joy|local item|play-doh|tin 25|halloween munch|munchkin (book|box)|bucket|bundle|donut kit|charity|urn|gift|squishy|bagged ice|^cup$|photo|banana$' then kind := 'out'; cat := case when c = 'Baskin-Robbins' or n ~ '^IC, ' then 'Baskin-Robbins' else 'Gifts, tins and odds and ends' end; return next; return; end if;
  -- donuts
  if n ~ '^\d+ (Donuts?\*?|Munchkins?)$' then pieces := substring(n from '^\d+')::numeric; fam := case when n ~ 'Munch' then 'Munchkins' else 'Donuts' end; cat := fam; size := case when pieces = 1 then 'One' when fam = 'Donuts' and pieces = 6 then 'Half dozen' when fam = 'Donuts' and pieces = 12 then 'Dozen' else pieces::text || case when fam = 'Munchkins' then ' count' else '' end end; rank := pieces::integer; return next; return; end if;
  if n ~* '^donuts, \d+$' then pieces := substring(n from '\d+$')::numeric; fam := 'Donuts'; cat := 'Donuts'; size := pieces::text; rank := pieces::integer; return next; return; end if;
  if n = '1 Specialty Donut' then fam := 'Specialty donut'; cat := 'Donuts'; return next; return; end if;
  if n ~* 'specialty donut \$' then kind := 'in'; pool := 'donutup'; cat := 'Donuts'; fam := 'Specialty donut charge'; return next; return; end if;
  if n ~* '^"?x?[DF][- ]' then
    if n ~* 'coffee roll' then fam := 'Coffee roll'; cat := 'Donuts'; elsif n ~* 'fritter' then fam := 'Apple fritter'; cat := 'Donuts'; else kind := 'name'; end if; return next; return; end if;
  -- lines that are part of an item. First the food
  if n ~* 'sourdough carrier' then kind := 'in'; pool := 'sourdough'; elsif n ~* 'carrier$' and n !~* 'donut' then kind := 'in'; pool := 'bread';
  elsif n = 'M-Fried Egg' then kind := 'in'; pool := 'egg'; elsif n = 'M-2 Fried Eggs' then kind := 'in'; pool := 'sourdoughegg'; elsif n = 'M-Fried Egg WUW' then kind := 'in'; pool := 'eggwrap';
  elsif n = 'M-American Cheese (Sandwich)' then kind := 'in'; pool := 'american'; elsif n = 'M-White Cheddar Cheese' then kind := 'in'; pool := 'cheddar'; elsif n ~* '^M-2 ?pc .*ch(z|eese)' then kind := 'in'; pool := 'grilled';
  elsif n = '4 Bacon' then kind := 'in'; pool := 'bacon4'; elsif n = '2 Bacon' then kind := 'in'; pool := 'bacon2'; elsif n = 'Sausage WUW' then kind := 'in'; pool := 'sausagewrap'; elsif n = 'Turkey Sausage WUW' then kind := 'in'; pool := 'turkeywrap';
  elsif n in ('M-Queso', 'M-Crumbled Bacon', 'Crumbled Bacon') then kind := 'in'; pool := 'loaded'; elsif n ~* '^Chipotle Aioli( \(Loaded HB\))?$' then kind := 'in'; pool := 'chipotle';
  elsif n ~ '^M-(Plain|Everything|Sesame|Cinnamon Raisin|Multigrain) Bagel$' then kind := 'in'; pool := 'bagel'; elsif n ~ '^M-(Plain Cream Cheese|Strawberry Cream Cheese|Veggie Cream Cheese SS)$' then kind := 'in'; pool := 'creamcheese';
  elsif n ~* '^(blueberry|chocolate chip|coffee cake|corn|pumpkin) muffin$' then kind := 'in'; pool := 'muffin';
  -- then what goes in a drink
  elsif n ~ '^M-(Cream|Sugar|Regular Cream & Sugar|Splenda|Stevia|Sweet ''N Low|Honey|Whole Milk Coffee|Skim Milk)$' or n = 'Equal' then kind := 'in'; pool := 'cream';
  elsif n = 'M-Skim Milk Espresso Beverages' then kind := 'in'; pool := 'swirl'; elsif n = 'M-Sugar Cookie Milk Espresso' then kind := 'in'; pool := 'cookiemilk';
  elsif n ~* '^[a-z'' ]+ (swirl|syrup|shot)$|^M-Liquid Cane Sugar$' and n !~* 'espresso|coolatta|caramel chocolate|charge' then kind := 'in'; pool := 'swirl';
    key := case when n = 'Mocha Swirl' then '(Cocoa|Triple) Mocha' when n ~ '^Toasted White' then 'White Ch' when n ~ '^(M-Liquid|French|Butter|Hazelnut)' then null when n ~ 'Shot$' then null else '\y' || regexp_replace(n, ' (Swirl|Syrup)$', '') || '\y' end;
  elsif n ~* 'vanilla bean coolatta syrup' then kind := 'in'; pool := 'vbean';
  elsif n ~* '^oatmilk base refresher|refresher default$|cold foam refreshers?$' then kind := 'in'; pool := 'dream'; elsif n ~* 'mixology f\d' then kind := 'in'; pool := 'mixology';
  elsif n ~* 'base energy' then kind := 'in'; pool := 'zero'; elsif n ~* 'base refresher|tea base$' then kind := 'in'; pool := 'refresher'; end if;
  if kind = 'in' then cat := 'Parts'; fam := regexp_replace(n, '^M-', ''); return next; return; end if;
  -- lines of their own
  if c in ('Food add-ons', 'Drink add-ons') or n ~* '^M ?- ?|add.?l swirl|^add |^extra |extras\)|^top-|^mod-' then
    fam := regexp_replace(regexp_replace(n, '^(M ?- ?|Mod-)', ''), ' \((Sandwich|Bread|Sandwich Extras|Wrap Extras|Spread)\)$| WUW$| \(added to a bev\)$| Mod$', '');
    if n ~* 'default|^M ?- ?(no|less|add ice|toasted|not|sliced|warmed|on side|cut|black$|milk|extra hot|light|half|every.*topping)|ice$' then kind := 'name'; return next; return; end if;
    kind := 'extra'; cat := case when c = 'Food add-ons' then 'Food extras' else 'Drink extras' end;
    fam := case when n ~* 'oatmilk' then 'Oat milk' when n ~* 'almond milk' then 'Almond milk' when n ~* 'sugar cookie milk' then 'Sugar cookie milk' when n ~* 'banana milk' then 'Banana milk' when n ~* 'coffee milk' then 'Coffee milk' when n ~* 'protein' then 'Protein milk' when n ~* 'cookie butter cold foam' then 'Cookie butter cold foam' when n ~* 'cold foam$' and n !~* 'banana|caramel|marsh|straw|choc|purple' then 'Cold foam' when n ~* 'cold foam' then 'Other cold foams'
      when n ~* 'espresso shot|^espresso' then 'Espresso shot' when n ~* 'whipped cream' then 'Whipped cream' when n ~* 'swirl charge' then 'Extra swirl' when n ~* 'cup water' then 'Cup of water' when n ~* 'cup for pup' then 'Cup for pup' when n ~* 'butter' then 'Butter' when n ~* 'cream cheese|\ycc\y' then 'Cream cheese' when n ~* 'turkey sausage' then 'Extra turkey sausage' when n ~* 'sausage' then 'Extra sausage' when n ~* 'bacon' then 'Extra bacon' when n ~* 'egg' then 'Extra egg' when n ~* 'cheese|cheddar' then 'Extra cheese' when n ~* 'avocado' then 'Avocado spread' when n ~* 'aioli' then 'Chipotle aioli' when n ~* 'queso' then 'Queso' else fam end;
    size := case when n ~* 'espresso$|espresso beverages$' and n ~* 'milk' then 'in espresso drinks' when n ~* ' coffee$' and n ~* 'milk' then 'in coffee' else '' end;
    return next; return;
  end if;
  if n ~* 'default|^crumbled bacon|^fountain|special instructions|^\d+ .*default|dog toy' or (c = 'Other' and n !~* 'stuffer') then kind := 'name'; return next; return; end if;
  -- the menu. Size first
  m := lower(substring(n from '(?i)(?:^|\s)(x-?large|large|medium|med|small|sm)(?:\s|$)'));
  if m is not null then
    size := case when m ~ '^x' then 'Extra large' when m = 'large' then 'Large' when m ~ '^m' then 'Medium' else 'Small' end; rank := case size when 'Small' then 1 when 'Medium' then 2 when 'Large' then 3 else 4 end;
    n := btrim(regexp_replace(n, '(?i)(^|\s)(x-?large|large|medium|med|small|sm)(\s|$)', ' '));
  end if;
  fam := n;
  if c in ('Hot coffee', 'Iced coffee and cold brew') then
    if n ~* 'box|joe' then cat := 'Coffee for a group'; fam := 'Box O'' Joe'; elsif n ~* 'refill' then cat := 'Hot coffee'; fam := 'Refill'; elsif n ~ '^Hot' then cat := 'Hot coffee'; fam := 'Hot coffee'; elsif n ~* 'cold brew|nitro' then cat := 'Iced coffee'; fam := case when n ~* 'cookie butter' then 'Cookie butter cold brew' when n ~ '^(Cold Brew|Nitro)' then 'Cold brew' else 'Cold foam cold brew' end; else cat := 'Iced coffee'; fam := 'Iced coffee'; end if;
  elsif c = 'Hot chocolate' then if n ~* 'box' then cat := 'Coffee for a group'; fam := 'Box of hot chocolate'; else cat := 'Hot chocolate'; fam := case when n ~* 'cookie butter' then 'Cookie butter hot chocolate' else 'Hot chocolate' end; end if;
  elsif c = 'Tea' then if n ~* 'retail|premium' then cat := 'To take home'; fam := 'Tea box'; elsif n ~ '^Iced' then cat := 'Tea'; fam := 'Iced tea'; else cat := 'Tea'; fam := 'Hot tea'; end if;
  elsif c in ('Hot espresso', 'Iced espresso, chai and matcha') then
    fam := regexp_replace(regexp_replace(n, ' (Original|Regular|Decaf)\y', '', 'g'), 'Chcoolate', 'Chocolate'); cat := case when n ~* 'matcha|chai' then 'Matcha and chai' else 'Espresso drinks' end;
    if fam ~ ' Cloud$' then fam := regexp_replace(fam, '^Iced (Latte|Dunkalatte) (.*) Cloud$', 'Iced \2 Cloud \1'); end if;
    if fam ~ '(Single|Double|Triple) Espresso' then size := substring(fam from '(Single|Double|Triple)'); rank := case size when 'Single' then 1 when 'Double' then 2 else 3 end; fam := 'Espresso'; end if;
  elsif c = 'Frozen drinks' then cat := 'Frozen drinks'; fam := replace(n, ' Original', '');
  elsif c = 'Refreshers and other iced' then if n ~* '^DD ' then cat := 'Bottles'; fam := 'Bottled drinks'; elsif n ~ '^Iced Tea' then cat := 'Tea'; fam := 'Iced tea lemonade'; else cat := 'Refreshers and energy'; fam := case when n ~* 'build your own' then 'Build Your Own Dream Refresher' when n ~ '^Lemonade' then 'Lemonade' else regexp_replace(regexp_replace(n, 'Refreshers$', 'Refresher'), ' Dunkin (Refresher|Zero)', ' \1') end; end if;
  elsif c = 'Bottled drinks' then cat := 'Bottles'; fam := case when n ~* 'dirty soda' then 'Dirty soda' when n ~* 'milk|nesqui' then 'Bottled milk' when n ~* 'juice|orange|tropicana|apple|simply|lemonade' then 'Bottled juice' when n ~* 'water|aquafina' then 'Bottled water' else 'Soda and sports drinks' end;
  elsif c = 'Coffee beans and K-Cups' then cat := 'To take home'; fam := case when n ~* 'k-?cup' then 'K-Cups' when n ~* 'tea' then 'Tea box' else 'Pound of coffee' end;
  elsif c = 'Bagels' then cat := 'Bagels'; if n ~ '^Bagel w/ CC' then fam := 'Bagel with cream cheese'; elsif n = 'Bagel' then fam := 'Bagel'; else fam := 'Bagels by the bag'; pieces := coalesce(substring(n from '\d+')::numeric, 1); size := pieces::text; rank := pieces::integer; end if;
  elsif c = 'Muffins' then cat := 'Bakery'; fam := 'Muffins'; pieces := coalesce(substring(n from '\d+')::numeric, 1); size := case when pieces = 1 then 'One' else pieces::text end; rank := pieces::integer;
  elsif c = 'Breakfast sandwiches' then cat := 'Sandwiches'; if n ~* 'only$' then fam := 'One part on its own'; end if;
  elsif c = 'Wraps, hash browns and snacks' then cat := case when n ~* 'wrap' then 'Wake-Up Wraps' else 'Snacks' end; fam := case when n ~* '^6pc hash' then 'Hash browns' else n end;
  elsif c = 'Other bakery' then cat := 'Bakery'; fam := case when n = 'Croissant Only' then 'Croissant' else n end;
  end if;
  return next;
end $fn$;
revoke all on function public.menu_read(text) from public, anon, authenticated; grant execute on function public.menu_read(text) to service_role;
