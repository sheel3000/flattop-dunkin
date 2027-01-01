-- Closing counts, the member side. Every one of these answers {"allowed": false} to anyone who is not in members.
--   dunkin_donut_count_form(store, day)   what the count form shows: the kinds that came (or usually come), the register, and what is already counted
--   dunkin_donut_count_save(p)            the one way a count gets in. Adds lines, never changes one
--   dunkin_donut_count_view(days)         who counted, and the counts next to deliveries minus the register
--   dunkin_donut_count_import(p)          for the photo counter, later. Switched off (donut_count_switch.photo_import): answers {"saved": false, "why": "off"} and keeps nothing
-- members.stores (null: every store) is respected here, so a store manager can be let in for one store later without touching these again.

-- null: not a member. Otherwise the stores on the donut kitchen's list that this person may count
create or replace function public.donut_count_stores() returns text[] language sql stable security definer set search_path to 'public' as $fn$
  select (select coalesce(array_agg(s.code order by s.code), '{}') from sup_stores s join ct_locations l on l.code = s.code and l.active where m.stores is null or s.code = any (m.stores))
  from members m where m.user_id = auth.uid() limit 1 $fn$;
revoke all on function public.donut_count_stores() from public, anon, authenticated;

-- A whole number from 0 to 5000, or null for anything else
create or replace function public.donut_count_number(p jsonb) returns integer language sql immutable set search_path to '' as $fn$
  select case when jsonb_typeof(p) = 'number' and p::text ~ '^\d{1,4}$' and p::text::int <= 5000 then p::text::int end $fn$;
revoke all on function public.donut_count_number(jsonb) from public, anon, authenticated;

create or replace function public.dunkin_donut_count_form(p_store text default null, p_day date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare st text[] := donut_count_stores(); t date := donut_night(); d date := coalesce(p_day, donut_night()); v_at timestamptz; dw int; r jsonb; came jsonb; u jsonb; has boolean;
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  r := jsonb_build_object('allowed', true, 'tonight', t, 'first', t - 31, 'stores', to_jsonb(st));
  if p_store is null or not p_store = any (st) or d > t or d < t - 31 then return r; end if;
  dw := extract(isodow from d)::int; select max(made_at) into v_at from donut_usual_lines;
  select jsonb_object_agg(pc, jsonb_build_object('product', product, 'category', category, 'came', q)) into came
    from (select product_code pc, max(product) product, max(category) category, round(sum(invoiced)) q from sup_order_lines where location_code = p_store and day = d and donut_group(category) is not null group by 1) x where q > 0;
  has := came is not null;
  -- what usually comes that weekday, for a night whose delivery isn't on file yet, and to say "usually 24" beside a kind
  select jsonb_object_agg(l.product_code, jsonb_build_object('product', l.product, 'category', l.category, 'usual', round(l.usual_delivered), 'often', l.taken_days * 2 >= l.days_on_file and l.usual_delivered > 0)) into u
    from donut_usual_lines l where l.location_code = p_store and l.dow = dw and l.made_at = v_at and l.grp is not null;
  return r || jsonb_build_object('store', p_store, 'day', d, 'basis', case when has then 'delivered' when u is not null then 'usual' else 'none' end,
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('code', k, 'product', v->>'product', 'fancy', v->>'category' = 'Fancies', 'came', (v->>'came')::numeric, 'usual', (u->k->>'usual')::numeric, 'photo', donut_photo_kind(v->>'product')) order by v->>'category' = 'Fancies', v->>'product'), '[]')
      from jsonb_each(case when has then came else coalesce(u, '{}') end) q(k, v) where v->>'category' <> 'Munchkins' and (has or (v->>'often')::boolean)),
    -- other donuts any store takes these weeks, for a kind that isn't on the list
    'more', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'product', product, 'photo', donut_photo_kind(product)) order by product), '[]') from (select product_code code, max(product) product from donut_usual_lines where made_at = v_at and grp = 'Donuts' and product not ilike 'unfinished%' group by 1) q
      where not coalesce((case when has then came else coalesce(u, '{}') end) ? code and (has or (u->code->>'often')::boolean), false)),
    'came', case when has then (select jsonb_build_object('Donuts', coalesce(sum((v->>'came')::numeric) filter (where v->>'category' <> 'Munchkins'), 0), 'Munchkins', coalesce(sum((v->>'came')::numeric) filter (where v->>'category' = 'Munchkins'), 0)) from jsonb_each(came) q(k, v)) end,
    'rung', (select jsonb_build_object('Donuts', round(donuts), 'Munchkins', round(munchkins)) from donut_register_days where location_code = p_store and day = d),
    'usual', (select jsonb_object_agg(g.grp, jsonb_build_object('came', round(g.usual_delivered), 'gap', round(g.usual_left), 'days', g.days_both)) from donut_usual_groups g where g.location_code = p_store and g.dow = dw and g.made_at = (select max(made_at) from donut_usual_groups)),
    'count', (select jsonb_object_agg(c.grp, jsonb_build_object('left', c.pieces_left, 'out', c.pieces_out, 'kinds', c.kinds, 'whole', c.whole, 'source', c.source, 'saves', c.saves, 'at', c.typed_at, 'me', c.typed_by = auth.uid(), 'note', c.note)) from donut_count_latest(d, d, p_store) c),
    'photo', (select jsonb_build_object('id', p.id, 'counts', p.counts, 'corrected', p.corrected, 'at', coalesce(p.taken_at, p.sent_at)) from donut_photo_counts p
      where p.location_code = p_store and p.day = d and not exists (select 1 from donut_counts c where c.location_code = p_store and c.day = d and c.typed_at > p.sent_at) order by p.id desc limit 1),
    'nights', (select coalesce(jsonb_agg(jsonb_build_array(n.day, n.grp, n.pieces, n.pieces_out, n.delivered, n.rung) order by n.day desc, n.grp), '[]') from donut_left_days(t - 31, t, p_store) n where n.basis = 'counted'));
end $$;
revoke all on function public.dunkin_donut_count_form(text, date) from public, anon;
grant execute on function public.dunkin_donut_count_form(text, date) to authenticated;

-- p: { id: uuid made on the phone, store, day, source: hand | photo | photo_corrected, photo_id?, note?, whole?: true, sure?: true,
--      donuts?: { kinds: [{ code, left }] } or { left }, each with out?,   munchkins?: { left, out? } }
-- Answers { allowed, saved: true, at, again? } or { allowed, saved: false, why, ... }. why: shape, store, day, none, number, kind, twice, note, over.
-- over: more left than came. which says where; the same save with sure: true is kept, since a tray can be from the day before
create or replace function public.dunkin_donut_count_save(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare st text[] := donut_count_stores(); t date := donut_night(); s text; d date; v_id uuid; src text; nt text; ph bigint; whole boolean; x jsonb; k jsonb; g text; n int; o int; code text; nm text; seen text[] := '{}'; rows jsonb := '[]'; over jsonb := '[]'; v_at timestamptz; lim numeric; tot int;
  no_ constant jsonb := '{"allowed": true, "saved": false}';
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 20000 or coalesce(p->>'id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return no_ || '{"why": "shape"}'; end if;
  v_id := (p->>'id')::uuid; s := p->>'store'; src := coalesce(p->>'source', 'hand'); nt := nullif(btrim(coalesce(p->>'note', '')), ''); whole := coalesce(p->'whole', 'true') <> 'false'::jsonb;
  if s is null or not s = any (st) then return no_ || '{"why": "store"}'; end if;
  -- sent twice by a phone that lost the connection: say it is in, and add nothing
  select min(typed_at) into v_at from donut_counts where save_id = v_id and typed_by = auth.uid(); if v_at is not null then return jsonb_build_object('allowed', true, 'saved', true, 'again', true, 'at', v_at); end if;
  if exists (select 1 from donut_counts where save_id = v_id) then return no_ || '{"why": "shape"}'; end if;
  if coalesce(p->>'day', '') !~ '^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then return no_ || '{"why": "day"}'; end if;
  begin d := (p->>'day')::date; exception when others then return no_ || '{"why": "day"}'; end;
  if d > t or d < t - 31 then return no_ || '{"why": "day"}'; end if;
  if src not in ('hand', 'photo', 'photo_corrected') then return no_ || '{"why": "shape"}'; end if;
  if length(nt) > 300 then return no_ || '{"why": "note"}'; end if;
  if p ? 'photo_id' and p->'photo_id' <> 'null'::jsonb then
    if jsonb_typeof(p->'photo_id') <> 'number' then return no_ || '{"why": "shape"}'; end if;
    select id into ph from donut_photo_counts where id::text = p->>'photo_id' and location_code = s and day = d; if ph is null then return no_ || '{"why": "shape"}'; end if; end if;
  if jsonb_typeof(p->'donuts') is distinct from 'object' and jsonb_typeof(p->'munchkins') is distinct from 'object' then return no_ || '{"why": "none"}'; end if;
  foreach g in array array['Donuts', 'Munchkins'] loop
    x := p->lower(g); continue when x is null or x = 'null'::jsonb; if jsonb_typeof(x) <> 'object' then return no_ || '{"why": "shape"}'; end if;
    o := null; if x ? 'out' and x->'out' <> 'null'::jsonb then o := donut_count_number(x->'out'); if o is null then return no_ || jsonb_build_object('why', 'number', 'which', g); end if; end if;
    select nullif(sum(invoiced), 0) into lim from sup_order_lines where location_code = s and day = d and donut_group(category) = g;
    if g = 'Donuts' and x ? 'kinds' then
      if jsonb_typeof(x->'kinds') <> 'array' or jsonb_array_length(x->'kinds') not between 1 and 80 then return no_ || '{"why": "none"}'; end if; tot := 0;
      for k in select e from jsonb_array_elements(x->'kinds') e loop
        if jsonb_typeof(k) <> 'object' then return no_ || '{"why": "shape"}'; end if; code := k->>'code'; n := donut_count_number(k->'left'); nm := null;
        if code = 'other' then nm := 'Another kind';
        else select max(product) into nm from donut_usual_lines where product_code = code and grp = 'Donuts'; if nm is null then select max(product) into nm from sup_order_lines where location_code = s and day = d and product_code = code and donut_group(category) = 'Donuts'; end if; end if;
        if nm is null then return no_ || jsonb_build_object('why', 'kind', 'which', left(code, 40)); end if;
        if n is null then return no_ || jsonb_build_object('why', 'number', 'which', nm); end if;
        if code = any (seen) then return no_ || jsonb_build_object('why', 'twice', 'which', nm); end if; seen := seen || code; tot := tot + n;
        rows := rows || jsonb_build_object('g', g, 'c', code, 'p', nm, 'l', n);
        if n > (select sum(invoiced) from sup_order_lines where location_code = s and day = d and product_code = code having sum(invoiced) > 0) then over := over || to_jsonb(nm); end if;
      end loop;
      if o is not null then rows := rows || jsonb_build_object('g', g, 'o', o); end if;
    else
      tot := donut_count_number(x->'left'); if tot is null then return no_ || jsonb_build_object('why', 'number', 'which', g); end if;
      rows := rows || jsonb_build_object('g', g, 'l', tot, 'o', o);
    end if;
    if tot + coalesce(o, 0) > lim and not over ? g then over := over || to_jsonb(g); end if;
  end loop;
  if jsonb_array_length(over) > 0 and p->'sure' is distinct from 'true'::jsonb then return no_ || jsonb_build_object('why', 'over', 'which', over); end if;
  insert into donut_counts (save_id, location_code, day, grp, product_code, product, pieces_left, pieces_out, whole, source, photo_id, note, typed_by)
    select v_id, s, d, e->>'g', e->>'c', e->>'p', (e->>'l')::int, (e->>'o')::int, whole, src, ph, nt, auth.uid() from jsonb_array_elements(rows) with ordinality q(e, i) order by i on conflict do nothing;
  return jsonb_build_object('allowed', true, 'saved', true, 'at', now(), 'store', s, 'day', d);
end $$;
revoke all on function public.dunkin_donut_count_save(jsonb) from public, anon;
grant execute on function public.dunkin_donut_count_save(jsonb) to authenticated;

-- Five stores to start with, picked from the usual weeks: the one that sells out, the one with the most left, the biggest, the smallest and the one in the middle.
-- Stores open all night are left out (no closing moment to count at), and so are stores with under 14 days of both numbers
create or replace function public.donut_count_picks() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb := '[]'; x record; taken text[] := '{}'; why text;
begin
  for why in select unnest(array['out', 'most', 'big', 'small', 'middle']) loop
    for x in with g as (select u.location_code c, avg(u.usual_delivered) q, greatest(sum(u.usual_left), 0) / nullif(sum(u.usual_delivered) filter (where u.usual_left is not null), 0) p, sum(u.days_both) n from donut_usual_groups u join ct_locations l on l.code = u.location_code and l.active
          where u.grp = 'Donuts' and u.made_at = (select max(made_at) from donut_usual_groups) and not exists (select 1 from kept_answers a, jsonb_array_elements(a.answer->'stores') e where a.k = 'moneyback' and e->>'code' = u.location_code and e->>'night' = 'true') group by 1),
        m as (select percentile_cont(0.5) within group (order by q) mq, percentile_cont(0.5) within group (order by p) mp from g where n >= 14 and p is not null)
      select g.* from g, m where g.n >= 14 and g.p is not null and not g.c = any (taken)
      order by (case why when 'out' then g.p when 'most' then -g.p when 'big' then -g.q when 'small' then g.q else abs(g.q - m.mq) / nullif(m.mq, 0) + abs(g.p - m.mp) / nullif(m.mp, 0) end)::numeric, g.c limit 1
    loop taken := taken || x.c; r := r || jsonb_build_object('code', x.c, 'why', why, 'came', round(x.q), 'share', round(100 * x.p)); end loop;
  end loop; return r;
end $$;
revoke all on function public.donut_count_picks() from public, anon, authenticated;

-- rows: [store, day, group, left, out (null: nobody said), delivered, rung up, source, saves], counted nights only, newest first
create or replace function public.dunkin_donut_count_view(p_days integer default 90) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare st text[] := donut_count_stores(); t date := donut_night(); a date := donut_night() - least(greatest(coalesce(p_days, 90), 7), 400) + 1; f date;
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  select greatest(min(day), a) into f from donut_counts where location_code = any (st) and day >= a;
  return jsonb_build_object('allowed', true, 'tonight', t, 'from', a, 'stores', to_jsonb(st), 'picks', (select coalesce(jsonb_agg(e), '[]') from jsonb_array_elements(donut_count_picks()) e where e->>'code' = any (st)),
    'rows', case when f is null then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_array(d.location_code, d.day, d.grp, d.pieces, d.pieces_out, d.delivered, d.rung, d.source, (select count(distinct c.save_id) from donut_counts c where c.location_code = d.location_code and c.day = d.day and c.grp = d.grp)) order by d.day desc, d.location_code, d.grp), '[]')
      from donut_left_days(f, t, null) d where d.basis = 'counted' and d.location_code = any (st)) end);
end $$;
revoke all on function public.dunkin_donut_count_view(integer) from public, anon;
grant execute on function public.dunkin_donut_count_view(integer) to authenticated;

-- p: { v: 1, store, day, at?, corrected?, counts: { glazed: 12, munchkin: 35, ... } }, keyed by the counter's own ids. It waits in donut_photo_counts until a
-- person opens the form for that store and night, looks it over and saves. It never becomes a count by itself
create or replace function public.dunkin_donut_count_import(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare st text[] := donut_count_stores(); t date := donut_night(); d date; v_id bigint; bad text; at_ timestamptz; no_ constant jsonb := '{"allowed": true, "saved": false}';
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  if not coalesce((select photo_import from donut_count_switch), false) then return no_ || '{"why": "off"}'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or p->'v' is distinct from '1'::jsonb or jsonb_typeof(p->'counts') is distinct from 'object' or p->'counts' = '{}'::jsonb or length(p::text) > 5000 then return no_ || '{"why": "shape"}'; end if;
  if coalesce(p->>'store', '') <> all (st) then return no_ || '{"why": "store"}'; end if;
  begin d := (p->>'day')::date; at_ := (p->>'at')::timestamptz; exception when others then return no_ || '{"why": "day"}'; end;
  if d is null or d > t or d < t - 31 then return no_ || '{"why": "day"}'; end if;
  select k into bad from jsonb_each(p->'counts') q(k, v) where k not in ('glazed', 'choc_frosted', 'choc_sprinkles', 'straw_sprinkles', 'straw', 'vanilla_sprinkles', 'vanilla', 'boston', 'jelly', 'creme', 'old_fashioned', 'glazed_choc', 'double_choc', 'powdered', 'cinnamon', 'cruller', 'blueberry', 'coffee_roll', 'fritter', 'crumb', 'maple', 'bar', 'other', 'munchkin') limit 1;
  if bad is not null then return no_ || jsonb_build_object('why', 'kind', 'which', left(bad, 40)); end if;
  select k into bad from jsonb_each(p->'counts') q(k, v) where donut_count_number(v) is null limit 1; if bad is not null then return no_ || jsonb_build_object('why', 'number', 'which', bad); end if;
  insert into donut_photo_counts (location_code, day, counts, corrected, taken_at, sent_by) values (p->>'store', d, p->'counts', p->'corrected' is not distinct from 'true'::jsonb, at_, auth.uid()) returning id into v_id;
  return jsonb_build_object('allowed', true, 'saved', true, 'id', v_id);
end $$;
revoke all on function public.dunkin_donut_count_import(jsonb) from public, anon;
grant execute on function public.dunkin_donut_count_import(jsonb) to authenticated;
