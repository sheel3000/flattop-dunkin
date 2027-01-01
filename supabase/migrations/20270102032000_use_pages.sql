-- What the pages read for "Should have used", the finding on Find money (kind 'use'), its questions, and its place in the morning timer.

-- The check came out 1.11 on bacon: the seasoned sandwich and wrap carry their bacon in their own recipe, so the line under each of them takes none. The snacking bacon's line still does.
update public.recipe_fixes set qty = 0, why = 'None: the bacon is in the recipe of the sandwich or wrap this line sits under.' where key in ('4 Seasoned Bacon Default', '2 Seasoned Bacon Default');

-- Every product: how much was bought, how much the recipes used, how the stores spread, and dollars a year. One store: its products next to the other stores. One product: its stores. Members only.
create or replace function public.dunkin_use(p_store text default null, p_product text default null) returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare z jsonb := insight_assume(); o numeric := coalesce((z->>'use_over')::numeric, 0.05); h jsonb; v_to date;
begin
  if auth.uid() is null or not exists (select 1 from members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  select max(upto) into v_to from use_store;
  if v_to is null then return jsonb_build_object('allowed', true, 'none', true); end if;
  select jsonb_build_object('allowed', true, 'from', min(s.frm), 'mid', min(s.mid), 'to', v_to, 'stores', count(distinct s.location_code), 'made', max(s.made_at), 'over', o, 'floor', z->'use_usd') into h from use_store s where s.upto = v_to;
  if p_store is not null then
    return h || jsonb_build_object('store', p_store, 'products', (select coalesce(jsonb_agg(jsonb_build_object('product', r.product, 'name', p.name, 'grp', p.grp, 'one', p.one, 'many', p.many, 'mode', p.mode, 'about', p.about, 'bought', round(r.bought, 1), 'used', round(r.used, 1), 'paid', round(r.paid),
        'gap', r.gap, 'gap1', r.gap1, 'gap2', r.gap2, 'q1', r.q1, 'mid', r.mid, 'q3', r.q3, 'over', r.over, 'usd', r.usd, 'usd_gap', r.usd_gap, 'pack', r.pack, 'orders', r.orders, 'ran_out', r.ran_out, 'days', r.days) order by r.usd desc, p.sort), '[]'::jsonb)
      from use_rows(o) r join use_products p on p.product = r.product where r.code = p_store));
  elsif p_product is not null then
    return h || coalesce((select jsonb_build_object('product', p.product, 'name', p.name, 'one', p.one, 'many', p.many, 'mode', p.mode, 'about', p.about, 'rows', (select coalesce(jsonb_agg(jsonb_build_object('code', r.code, 'bought', round(r.bought, 1), 'used', round(r.used, 1), 'gap', r.gap, 'gap1', r.gap1, 'gap2', r.gap2, 'usd', r.usd, 'usd_gap', r.usd_gap, 'pack', r.pack, 'ran_out', r.ran_out, 'mid', r.mid, 'q1', r.q1, 'q3', r.q3) order by r.gap desc), '[]'::jsonb) from use_rows(o) r where r.product = p.product)) from use_products p where p.product = p_product), '{"none":true}'::jsonb);
  end if;
  return h || (with r as materialized (select w.*, l.state st from use_rows(o) w left join ct_locations l on l.code = w.code),
      s as (select product, st, round((percentile_cont(0.5) within group (order by gap))::numeric, 4) m from r group by 1, 2 having count(*) >= 10)
    select jsonb_build_object('check', (select k.answer from kept_answers k where k.k = 'use_check'),
      'left', (select coalesce(jsonb_agg(l.code order by l.code), '[]'::jsonb) from ct_locations l where l.active and l.code <> '000000' and not exists (select 1 from r where r.code = l.code) and exists (select 1 from ct_sales_day d where d.location_code = l.code and d.net >= 100 and d.day > v_to - 14)),
      'products', (select jsonb_agg(q.j order by q.g desc) from (select sum(r.usd_gap) g, jsonb_build_object('product', p.product, 'name', p.name, 'grp', p.grp, 'one', p.one, 'many', p.many, 'mode', p.mode, 'about', p.about, 'n', count(*), 'bought', round(sum(r.bought)), 'used', round(sum(r.used)), 'paid', round(sum(r.paid)), 'gap', round(1 - sum(r.used) / sum(r.bought), 4),
            'usd_gap', sum(r.usd_gap), 'usd', sum(r.usd), 'usd_top', sum(r.usd_top), 'over_n', count(*) filter (where r.usd > 0), 'ran_out', count(*) filter (where r.ran_out), 'q1', min(r.q1), 'mid', min(r.mid), 'q3', min(r.q3), 'pack', max(r.pack),
            'states', (select jsonb_object_agg(s.st, s.m) from s where s.product = p.product and s.st is not null)) j
          from r join use_products p on p.product = r.product group by p.product having count(*) >= 20) q)));
end $fn$;
revoke all on function public.dunkin_use(text, text) from public, anon;
grant execute on function public.dunkin_use(text, text) to authenticated, service_role;

-- The finding. Bacon keeps its own, so it is not in here, and neither are cream and sugar. Each store's dollars are only what it is over the middle store, in the better of two stretches.
create or replace function public.insight_use() returns jsonb
language plpgsql stable security definer set search_path = public set jit = off as $fn$
declare o numeric := (insight_assume()->>'use_over')::numeric; v jsonb;
begin
  with r as materialized (select w.*, p.name from use_rows(o) w join use_products p on p.product = w.product where p.mode = 'judge'),
  s as (select r.code, sum(r.usd) usd, sum(r.usd_top) top, sum(r.usd_gap) gap, sum(r.paid) paid, count(*) filter (where r.usd > 0) n, (select jsonb_agg(jsonb_build_array(q.name, q.usd, q.gap, q.mid, q.product) order by q.usd desc) from (select * from r x where x.code = r.code and x.usd > 0 order by x.usd desc limit 6) q) lines from r group by 1),
  p as (select r.product, r.name, sum(r.usd) usd, sum(r.usd_top) top, sum(r.usd_gap) gap, count(*) filter (where r.usd > 0) n, min(r.mid) mid, 1 - sum(r.used) / sum(r.bought) share from r group by 1, 2)
  select jsonb_build_object('allowed', true, 'from', (select min(frm) from use_store where upto = (select max(upto) from use_store)), 'mid', (select min(mid) from use_store where upto = (select max(upto) from use_store)), 'to', (select max(upto) from use_store),
    'stores', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'usd_year', usd, 'usd_top', top, 'gap_year', gap, 'paid', round(paid), 'n', n, 'lines', coalesce(lines, '[]'::jsonb)) order by usd desc), '[]'::jsonb) from s),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('product', product, 'name', name, 'usd_year', usd, 'usd_top', top, 'gap_year', gap, 'n', n, 'mid', mid, 'share', round(share, 4)) order by usd desc), '[]'::jsonb) from p)) into v;
  return v;
end $fn$;
revoke all on function public.insight_use() from public, anon, authenticated;

-- One more kind, 'use', in the three functions every finding goes through. They are changed in place, from whatever is live when this runs, because other work adds kinds to them too;
-- nothing else in them changes, and running this twice changes nothing. As with every other kind, each refresh writes that kind's own list of stores again from scratch.
do $do$
declare f text; g text;
begin
  f := pg_get_functiondef('public.insight_assume()'::regprocedure);
  if f !~ 'use_over' then
    g := regexp_replace(f, '\}''::jsonb', ',"use_over":0.05,"use_usd":1000}''::jsonb');
    if g = f then raise exception 'insight_assume is not the one this file was written for'; end if;
    execute g;
  end if;
  f := pg_get_functiondef('public.insight_rows_of(text, jsonb)'::regprocedure);
  if f !~ 'p_what = ''use''' then
    g := regexp_replace(f, '  end if;\nend \$function\$', $a$  elsif p_what = 'use' then
    return query with s as (select e->>'code' c, (e->>'usd_year')::numeric u, (e->>'usd_top')::numeric h, e from jsonb_array_elements(j->'stores') e where (e->>'usd_year')::numeric >= (z->>'use_usd')::numeric)
      select 'use', s.c, 'cost', s.u, greatest(s.u, s.h), null::int, 'Buys more ' || lower(s.e->'lines'->0->>0) || coalesce(' and ' || lower(s.e->'lines'->1->>0), '') || ' than it rings up', jsonb_build_object('n', s.e->'n') from s
      union all select 'use', '', 'cost', sum(s.u), sum(greatest(s.u, s.h)), count(*)::int, 'Food and drink bought but never rung up at ' || count(*) || ' stores', null from s having count(*) > 0;
  end if;
end $function$$a$);
    if g !~ 'p_what = ''use''' then raise exception 'insight_rows_of is not the one this file was written for'; end if;
    execute g;
  end if;
  f := pg_get_functiondef('public.insights_refresh(text)'::regprocedure);
  if f !~ 'insight_use' then
    g := replace(replace(f, '] loop', ', ''use''] loop'), E'      end case;\n', $a$        when 'use' then -- the store and product rows first, then the proof that recipes and book agree, then the finding
          perform use_refresh();
          insert into kept_answers (k, answer, made_at) select 'use_check', c, now() from use_check() c where c is not null on conflict (k) do update set answer = excluded.answer, made_at = excluded.made_at;
          j := insight_use();
      end case;
$a$);
    if g !~ 'insight_use' or g !~ '''use''\] loop' then raise exception 'insights_refresh is not the one this file was written for'; end if;
    execute g;
  end if;
end $do$;

-- Questions: what the bills and the register can't say. Stores are read from the finding, not written here.
insert into public.store_questions (seed, kind, stores, question, why, live) values
  ('use-count', 'food', '{}', 'Can five stores count ten items on the shelf, twice, four weeks apart?', 'Nobody counts the shelf today. Two real counts would say how much of the gap is stock and how much is gone.', null),
  ('use-written', 'food', '{}', 'Where do staff meals, remakes and thrown-out food get written down?', 'None of it is on file, so all of it sits in the gap between bought and rung up.', null),
  ('use-coffee', 'food', '{}', 'How often is a full pot or batch poured out, and at what hours?', 'Coffee that is brewed and poured out is bought and never rung up.', null),
  ('use-moves', 'food', '{}', 'Does one store ever order food for another, or lend it?', 'Moves between stores are not on file. They would make one store look over and the other under.', null),
  ('use-hash', 'food', '{}', 'How many hash browns really go in a six-piece sleeve?', 'Nearly every store buys more hash browns than it rings up, by about the same share.', null)
on conflict (seed) do nothing;
