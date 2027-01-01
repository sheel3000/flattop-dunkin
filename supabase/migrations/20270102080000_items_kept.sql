-- Items and Categories for any day, week, month or range.
-- ct_items_day holds one line a store, day and item (about 30,000 a day for every store). Adding up a month of them takes seconds, so the lines are added up once
-- a day for each group of stores (the state, and whether the donut kitchen serves them), and once more by month for long stretches. Nothing in ct_items_day is touched.
--   item_days_kept    one row a day, group and item            item_months_kept  the same by month
--   item_days_on      which stores have item lines that day: what "9 of 31 days on file" and "a store a day" are counted from
-- keep_items() works out the days that are new or were read again since (from ct_history_log, where every read is written down). A timer calls it every ten minutes;
-- when nothing is new it only looks. Nothing is deleted: an item that is gone from a day read again is set to zero.
create table if not exists public.item_days_kept (day date not null, grp text not null, item text not null, part boolean not null, stores integer not null, qty numeric not null, amount numeric not null, made_at timestamptz not null default now(), primary key (day, grp, item, part));
create table if not exists public.item_months_kept (month date not null, grp text not null, item text not null, part boolean not null, qty numeric not null, amount numeric not null, made_at timestamptz not null default now(), primary key (month, grp, item, part));
create table if not exists public.item_days_on (day date not null, grp text not null, codes text[] not null, lines integer not null, amount numeric not null, made_at timestamptz not null default now(), primary key (day, grp));
alter table public.item_days_kept enable row level security;
alter table public.item_months_kept enable row level security;
alter table public.item_days_on enable row level security;
revoke all on public.item_days_kept, public.item_months_kept, public.item_days_on from public, anon, authenticated;
grant all on public.item_days_kept, public.item_months_kept, public.item_days_on to service_role;

-- The menu category of a register item, from its name. Same groups as Crunchtime's sales accounts as far as a name can tell.
-- Checked on Dec 30, 2026, the one day on file both ways: see the numbers in README. A new name that fits none is "Other".
create or replace function public.item_category(p_item text) returns text language sql immutable set search_path to '' as $$
 select case
 when p_item ~ '^999' then 'Discounts'
 when p_item ~* '\y(ppq|scoops?|sundae|royale|polar pizza|fresh pack|br shake|br |shake (small|medium|large)|ice cream|waffle (cone|bowl)|sugar cone|cake cone|cappy blast|cake in a box|creature creations|smoothie|colada|mangonada)|^top-|^banana split|\y(round|sheet|roll|dome|crazy|snowman|log|football|custom|photo|cookie|nut) cake|snowman cake|fruit blast|turtle pie|grasshopper pie|candle|^DEL ' then 'Baskin-Robbins'
 when p_item ~* 'tumbler|\ymug|ornament|sleeve|koozie|sipper|keychain|plush|squishy|charm|straw buddy|gift bag|cup cooler|hydration|silicone band|play-doh tin|bucket empty|reusable cup' then 'Mugs and gifts'
 when p_item ~* '\y1 ?lb |k-?cup|packaged' then 'Coffee beans and K-Cups'
 when p_item ~* '^m-.*(bread|sandwich|wuw|cream cheese|\ycc\y|bacon|egg|sausage|cheese|avocado|jelly|hash|butter spread|chicken|queso)|^mod-|^extra .*(bacon|egg|sausage|cheese|chicken)|^add .*(bacon|sausage|egg)|extras\)|^butter' then 'Food add-ons'
 when p_item ~* '^m-|swirl|cold foam|added to a bev|base (refresher|energy)|\yshot|syrup|cup water|cup for pup' and p_item !~* 'cold brew|^(iced|hot) ' then 'Drink add-ons'
 when p_item ~* 'donut|munchkin|^"?[df][- ]?variety|^"?x?f-|fritter|coffee roll|long john|eclair|cruller' then 'Donuts and Munchkins'
 when p_item ~* 'muffin' and p_item !~* 'english' then 'Muffins'
 when p_item ~* 'bagel' and p_item !~* 'minis' then 'Bagels'
 when p_item ~* 'frozen|coolatta|chiller' then 'Frozen drinks'
 when p_item ~* 'hot chocolate' then 'Hot chocolate'
 when p_item ~* 'refresher|energy|dunkin zero|lemonade' then 'Refreshers and other iced'
 when p_item ~* 'chai|matcha|latte|macchiato|ccino|espresso|americano|cortado' then case when p_item ~* '^hot|^(single|double|triple) espresso' then 'Hot espresso' else 'Iced espresso, chai and matcha' end
 when p_item ~* '\yteas?\y' then 'Tea'
 when p_item ~* 'cold brew|^iced (coffee|1/2|refill)|box joe iced|nitro' then 'Iced coffee and cold brew'
 when p_item ~* '^hot (coffee|1/2|refill)|box o|urn coffee' then 'Hot coffee'
 when p_item ~* '^dd |bottled|juice|pepsi|gatorade|water|aquafina|\ymilk\y|fountain|soda|simply|powerade|celsius|rockstar' then 'Bottled drinks'
 when p_item ~* 'wrap|hash ?brown|snacking bacon|omelet|bites|stuffer|tots|avocado.*toast' then 'Wraps, hash browns and snacks'
 when p_item ~* 'sandwich|egg|bacon|sausage|toast|grilled cheese|biscuit only|english muffin|ham |turkey|melt' then 'Breakfast sandwiches'
 when p_item ~* 'minis|croissant|cookie|brownie|sourdough|cinnamon bun|pretzel|danish|loaf|bread|scone|cake' then 'Other bakery'
 else 'Other' end $$;

create or replace function public.keep_items(p_days integer default 12) returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $$
declare t timestamptz := clock_timestamp(); v_now timestamptz := now(); d date; m date; done date[] := '{}'; left_ integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('keep_items')) then return jsonb_build_object('did', 'nothing', 'why', 'already running'); end if;
  -- every day with item lines on file, one look at the index a day
  for d, left_ in
    with recursive days as (select min(day) as day from ct_items_day union all select (select min(i.day) from ct_items_day i where i.day > days.day) from days where days.day is not null),
    seen as (select l.day, max(l.asked_at) as at from ct_history_log l where l.what = 'items' and l.status = 200 group by 1),
    kept as (select k.day, min(k.made_at) as at from item_days_on k group by 1),
    todo as (select days.day from days left join seen using (day) left join kept using (day) where days.day is not null and (kept.at is null or seen.at > kept.at))
    select todo.day, (count(*) over ())::integer from todo order by todo.day desc limit greatest(p_days, 1)
  loop
    insert into item_days_kept as k (day, grp, item, part, stores, qty, amount, made_at)
      select d, coalesce(l.state, 'No state') || case when s.code is null then '' else '|kitchen' end, i.item, i.part, count(distinct i.location_code), coalesce(sum(i.qty), 0), coalesce(sum(i.amount), 0), v_now
      from ct_items_day i join ct_locations l on l.code = i.location_code left join sup_stores s on s.code = i.location_code where i.day = d and l.active and l.code <> '000000' group by 2, 3, 4
      on conflict (day, grp, item, part) do update set stores = excluded.stores, qty = excluded.qty, amount = excluded.amount, made_at = excluded.made_at;
    update item_days_kept set stores = 0, qty = 0, amount = 0, made_at = v_now where day = d and made_at < v_now and (qty <> 0 or amount <> 0 or stores <> 0);
    insert into item_days_on as k (day, grp, codes, lines, amount, made_at)
      select d, x.grp, array_agg(x.code order by x.code), sum(x.n), sum(x.a), v_now
      from (select coalesce(l.state, 'No state') || case when s.code is null then '' else '|kitchen' end as grp, l.code, count(*) n, coalesce(sum(i.amount), 0) a
            from ct_items_day i join ct_locations l on l.code = i.location_code left join sup_stores s on s.code = i.location_code where i.day = d and l.active and l.code <> '000000' group by 1, 2) x group by 2
      on conflict (day, grp) do update set codes = excluded.codes, lines = excluded.lines, amount = excluded.amount, made_at = excluded.made_at;
    update item_days_on set codes = '{}', lines = 0, amount = 0, made_at = v_now where day = d and made_at < v_now;
    done := done || d;
  end loop;
  for m in select distinct date_trunc('month', x)::date from unnest(done) x loop
    insert into item_months_kept as k (month, grp, item, part, qty, amount, made_at)
      select m, grp, item, part, sum(qty), sum(amount), v_now from item_days_kept where day >= m and day < (m + interval '1 month')::date group by 2, 3, 4
      on conflict (month, grp, item, part) do update set qty = excluded.qty, amount = excluded.amount, made_at = excluded.made_at;
  end loop;
  return jsonb_build_object('did', cardinality(done), 'left', greatest(coalesce(left_, 0) - cardinality(done), 0), 'days', to_jsonb(done), 'ms', round(extract(epoch from clock_timestamp() - t) * 1000));
end $$;
revoke all on function public.keep_items(integer), public.item_category(text) from public, anon, authenticated;
grant execute on function public.keep_items(integer), public.item_category(text) to service_role;

select public.keep_items(40);
select cron.schedule('items-kept', '*/10 * * * *', $$select public.keep_items();$$);
