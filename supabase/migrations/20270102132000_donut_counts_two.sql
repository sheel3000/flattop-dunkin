-- Two counts a day, what became of the leftovers, and what sold by kind. Additive: new columns on donut_counts (empty until the first store counts) and new
-- functions; the functions of 20270102130000 and 20270102131000 are replaced in place with the same names and arguments, with more in their answers.
--
--   donut_counts.moment        'open': what is in the case in the morning. 'close': what is left at the end, before it is thrown out
--   .pieces_kept, .pieces_given   at close only: of pieces_left, how many are kept for tomorrow and given away. The rest is thrown out. Both null: nobody said
--   .pieces_out (as before)    thrown out or given away DURING the day, so it is not in pieces_left
-- What sold, by the count = started with - left at close - out during the day. Started with is the morning count when there is one; otherwise the kitchen's
-- delivery plus what was kept the night before. So a store that only counts at close still gets an answer. What is thrown out AT close is inside "left" and is never taken off twice.
--
--   donut_count_lines(from, to, store)   service: the lines of the newest save for each store, day, moment and group
--   donut_sold_check(from, to, store)    service: a store, day and group: started, left, out, sold by the count, rung up, how far apart, and whether they agree
--   donut_sold_days(from, to, store)     service: the same by kind. sure is true only when the day's totals agree with the register. THE ORDER FORECAST READS THIS
--   donut_near(group, started)           how far apart still counts as agreeing: a dozen donuts or a box of 25 Munchkins, or 5% of what the day started with if that is more
--   donut_photo_in(p, by, via)           service: a photo's count, from the counter, an upload page or a text. It waits for a person. Switched off
alter table public.donut_counts add column if not exists moment text not null default 'close', add column if not exists pieces_kept integer, add column if not exists pieces_given integer;
alter table public.donut_counts add constraint donut_counts_moment check (moment in ('open', 'close')),
  add constraint donut_counts_split check (coalesce(pieces_kept, 0) >= 0 and coalesce(pieces_given, 0) >= 0 and coalesce(pieces_kept, 0) + coalesce(pieces_given, 0) <= coalesce(pieces_left, 0)),
  add constraint donut_counts_open_plain check (moment = 'close' or (pieces_kept is null and pieces_given is null and pieces_out is null));
alter table public.donut_photo_counts add column if not exists moment text not null default 'close', add column if not exists via text not null default 'counter';
alter table public.donut_photo_counts add constraint donut_photo_counts_moment check (moment in ('open', 'close')), add constraint donut_photo_counts_via check (via in ('counter', 'upload', 'text'));

create or replace function public.donut_near(p_grp text, p_started numeric) returns numeric language sql immutable set search_path to '' as $fn$ select greatest(case p_grp when 'Donuts' then 12 else 25 end, round(0.05 * coalesce(p_started, 0))) $fn$;
revoke all on function public.donut_near(text, numeric) from public, anon, authenticated;

create or replace function public.donut_count_lines(p_from date, p_to date, p_store text default null)
returns table (location_code text, day date, moment text, grp text, product_code text, product text, pieces_left integer, pieces_out integer, pieces_kept integer, pieces_given integer, whole boolean, source text, note text, typed_at timestamptz, typed_by uuid, save_id uuid, saves integer)
language sql stable security definer set search_path to 'public' as $fn$
  with c as materialized (select * from donut_counts where day between p_from and p_to and (p_store is null or location_code = p_store)),
  last as (select distinct on (c.location_code, c.day, c.moment, c.grp) c.location_code, c.day, c.moment, c.grp, c.save_id from c order by c.location_code, c.day, c.moment, c.grp, c.id desc),
  n as (select c.location_code, c.day, c.moment, c.grp, count(distinct c.save_id)::int n from c group by 1, 2, 3, 4)
  select c.location_code, c.day, c.moment, c.grp, c.product_code, c.product, c.pieces_left, c.pieces_out, c.pieces_kept, c.pieces_given, c.whole, c.source, c.note, c.typed_at, c.typed_by, c.save_id, n.n
  from c join last l using (location_code, day, moment, grp, save_id) join n using (location_code, day, moment, grp) $fn$;
revoke all on function public.donut_count_lines(date, date, text) from public, anon, authenticated;
grant execute on function public.donut_count_lines(date, date, text) to service_role;

-- As before, and only the closing count
create or replace function public.donut_count_latest(p_from date, p_to date, p_store text default null)
returns table (location_code text, day date, grp text, pieces_left numeric, pieces_out numeric, whole boolean, kinds jsonb, source text, saves integer, typed_at timestamptz, typed_by uuid, save_id uuid, note text)
language sql stable security definer set search_path to 'public' as $fn$
  select l.location_code, l.day, l.grp, sum(l.pieces_left)::numeric, sum(l.pieces_out)::numeric, bool_and(l.whole), jsonb_object_agg(l.product_code, l.pieces_left) filter (where l.product_code is not null and l.pieces_left is not null),
    max(l.source), max(l.saves), max(l.typed_at), (array_agg(l.typed_by))[1], l.save_id, max(l.note)
  from donut_count_lines(p_from, p_to, p_store) l where l.moment = 'close' group by l.location_code, l.day, l.grp, l.save_id $fn$;

-- started_from: 'count' (the morning count), 'delivery', or 'delivery and kept'. agree is null until the register's day is on file
create or replace function public.donut_sold_check(p_from date, p_to date, p_store text default null)
returns table (location_code text, day date, grp text, started numeric, started_from text, pieces_left numeric, pieces_out numeric, thrown numeric, kept numeric, given numeric, sold numeric, rung numeric, apart numeric, near numeric, agree boolean, delivered numeric, kept_before numeric, left_cost numeric)
language sql stable security definer set search_path to 'public' set jit to off as $fn$
  with l as materialized (select * from donut_count_lines(p_from - 1, p_to, p_store)),
  e as materialized (select l.location_code c, l.day d, l.grp g, l.moment m, sum(l.pieces_left) q, sum(l.pieces_out) o, sum(l.pieces_kept) k, sum(l.pieces_given) v, bool_and(l.whole) w, bool_or(l.pieces_kept is not null) said from l group by 1, 2, 3, 4),
  ed as (select distinct c, d from e where d >= p_from),
  came as materialized (select o.location_code c, o.day d, donut_group(o.category) g, sum(o.invoiced) q, sum(o.invoiced * o.unit_price) / nullif(sum(o.invoiced), 0) price from sup_order_lines o join ed on ed.c = o.location_code and ed.d = o.day where donut_group(o.category) is not null group by 1, 2, 3),
  j as (select z.c, z.d, z.g, z.q l, z.o, z.k, z.v, z.said, a.q a, came.q dl, came.price, y.k kb, case z.g when 'Donuts' then r.donuts else r.munchkins end r
    from e z left join e a on a.c = z.c and a.d = z.d and a.g = z.g and a.m = 'open' and a.w left join e y on y.c = z.c and y.d = z.d - 1 and y.g = z.g and y.m = 'close' and y.w left join came on came.c = z.c and came.d = z.d and came.g = z.g
    left join donut_register_days r on r.location_code = z.c and r.day = z.d where z.m = 'close' and z.w and z.q is not null and z.d >= p_from),
  s as (select j.*, coalesce(a, dl + coalesce(kb, 0)) st from j)
  select c, d, g, st, case when a is not null then 'count' when dl is null then null when coalesce(kb, 0) > 0 then 'delivery and kept' else 'delivery' end, l, o, case when said then l - coalesce(k, 0) - coalesce(v, 0) end, k, v, st - l - coalesce(o, 0), r,
    st - l - coalesce(o, 0) - r, donut_near(g, st), abs(st - l - coalesce(o, 0) - r) <= donut_near(g, st), dl, kb, round(l * price, 2) from s $fn$;
revoke all on function public.donut_sold_check(date, date, text) from public, anon, authenticated;
grant execute on function public.donut_sold_check(date, date, text) to service_role;

-- Only days whose closing count was made by kind. sold is null where a kind wasn't counted or its start isn't known. sold_out: none left of a kind the day started with, so
-- people wanted at least that many. sure: the day's totals agree with the register, this kind doesn't come out below zero, and no more than donut_near was thrown out in the day without saying of which kind
create or replace function public.donut_sold_days(p_from date, p_to date, p_store text default null)
returns table (location_code text, day date, product_code text, product text, delivered numeric, kept_before numeric, opening numeric, started numeric, pieces_left numeric, kept numeric, given numeric, sold numeric, sold_out boolean, sure boolean)
language sql stable security definer set search_path to 'public' set jit to off as $fn$
  with l as materialized (select * from donut_count_lines(p_from - 1, p_to, p_store) where grp = 'Donuts' and whole and product_code is not null and pieces_left is not null),
  z as (select distinct l.location_code c, l.day d from l where l.moment = 'close' and l.day >= p_from), a as (select distinct l.location_code c, l.day d from l where l.moment = 'open'),
  came as materialized (select o.location_code c, o.day d, o.product_code p, max(o.product) n, sum(o.invoiced) q from sup_order_lines o join z on z.c = o.location_code and z.d = o.day where donut_group(o.category) = 'Donuts' group by 1, 2, 3 having sum(o.invoiced) > 0),
  hd as (select distinct c, d from came),
  k as (select q.c, q.d, q.p, max(q.n) n from (select c, d, p, n from came union all select l.location_code, l.day, l.product_code, l.product from l join z on z.c = l.location_code and z.d = l.day
    union all select l.location_code, l.day + 1, l.product_code, l.product from l join z on z.c = l.location_code and z.d = l.day + 1 where l.moment = 'close' and l.pieces_kept > 0) q group by 1, 2, 3),
  j as (select k.*, came.q dl, y.pieces_kept kb, o.pieces_left op, e.pieces_left lf, e.pieces_kept kp, e.pieces_given gv, case when a.c is not null then coalesce(o.pieces_left, 0) when hd.c is not null then coalesce(came.q, 0) + coalesce(y.pieces_kept, 0) end st
    from k left join came on came.c = k.c and came.d = k.d and came.p = k.p left join hd on hd.c = k.c and hd.d = k.d left join a on a.c = k.c and a.d = k.d
    left join l y on y.location_code = k.c and y.day = k.d - 1 and y.product_code = k.p and y.moment = 'close' left join l o on o.location_code = k.c and o.day = k.d and o.product_code = k.p and o.moment = 'open' left join l e on e.location_code = k.c and e.day = k.d and e.product_code = k.p and e.moment = 'close')
  select j.c, j.d, j.p, j.n, j.dl, j.kb, j.op, j.st, j.lf, j.kp, j.gv, j.st - j.lf, coalesce(j.lf = 0 and j.st > 0, false), coalesce(t.agree and j.st - j.lf >= 0 and coalesce(t.pieces_out, 0) <= t.near, false)
  from j left join donut_sold_check(p_from, p_to, p_store) t on t.location_code = j.c and t.day = j.d and t.grp = 'Donuts' $fn$;
revoke all on function public.donut_sold_days(date, date, text) from public, anon, authenticated;
grant execute on function public.donut_sold_days(date, date, text) to service_role;
comment on function public.donut_sold_days(date, date, text) is 'What sold by kind, from counts: started with (morning count, or delivery plus kept) minus left at close. Use sold only where sure is true; where sold_out is true it is the least people wanted.';

-- The form: both counts of the day, what was kept the night before, what sold by kind, and when a kind that ran out was last picked at the register
create or replace function public.dunkin_donut_count_form(p_store text default null, p_day date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare st text[] := donut_count_stores(); t date := donut_night(); d date := coalesce(p_day, donut_night()); v_at timestamptz; dw int; r jsonb; came jsonb; u jsonb; kp jsonb; ln jsonb; has boolean; b jsonb;
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  r := jsonb_build_object('allowed', true, 'tonight', t, 'first', t - 31, 'stores', to_jsonb(st));
  if p_store is null or not p_store = any (st) or d > t or d < t - 31 then return r; end if;
  dw := extract(isodow from d)::int; select max(made_at) into v_at from donut_usual_lines;
  select jsonb_object_agg(pc, jsonb_build_object('product', product, 'category', category, 'came', q)) into came
    from (select product_code pc, max(product) product, max(category) category, round(sum(invoiced)) q from sup_order_lines where location_code = p_store and day = d and donut_group(category) is not null group by 1) x where q > 0;
  has := came is not null;
  select jsonb_object_agg(l.product_code, jsonb_build_object('product', l.product, 'category', l.category, 'usual', round(l.usual_delivered), 'often', l.taken_days * 2 >= l.days_on_file and l.usual_delivered > 0)) into u
    from donut_usual_lines l where l.location_code = p_store and l.dow = dw and l.made_at = v_at and l.grp is not null;
  select jsonb_agg(to_jsonb(l)) into ln from donut_count_lines(d - 1, d, p_store) l;
  -- kept the night before: { code, or "*donuts" / "*munchkins": [name, pieces] }
  select jsonb_object_agg(coalesce(e->>'product_code', case e->>'grp' when 'Donuts' then '*donuts' else '*munchkins' end), jsonb_build_array(e->>'product', (e->>'pieces_kept')::int)) into kp
    from jsonb_array_elements(ln) e where (e->>'day')::date = d - 1 and e->>'moment' = 'close' and (e->>'whole')::boolean and (e->>'pieces_kept')::int > 0;
  b := case when has then came else coalesce(u, '{}') end;
  return r || jsonb_build_object('store', p_store, 'day', d, 'basis', case when has then 'delivered' when u is not null then 'usual' else 'none' end, 'kept', kp,
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('code', k, 'product', n, 'fancy', f, 'came', (b->k->>'came')::numeric, 'kept', (kp->k->>1)::int, 'usual', (u->k->>'usual')::numeric, 'photo', donut_photo_kind(n)) order by f, n), '[]') from (
      select k, max(n) n, bool_or(f) f from (
        select k, v->>'product' n, v->>'category' = 'Fancies' f from jsonb_each(b) q(k, v) where v->>'category' <> 'Munchkins' and (has or (v->>'often')::boolean)
        union all select k, v->>0, false from jsonb_each(kp) q(k, v) where k !~ '^\*' and k <> 'other'
        union all select e->>'product_code', e->>'product', false from jsonb_array_elements(ln) e where (e->>'day')::date = d and e->>'moment' = 'open' and e->>'product_code' is not null and e->>'product_code' <> 'other') q group by 1) x),
    -- every donut any store takes these weeks, for a kind that isn't on the list
    'more', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'product', product, 'photo', donut_photo_kind(product)) order by product), '[]') from (select product_code code, max(product) product from donut_usual_lines where made_at = v_at and grp = 'Donuts' and product not ilike 'unfinished%' group by 1) q),
    'came', case when has then (select jsonb_build_object('Donuts', coalesce(sum((v->>'came')::numeric) filter (where v->>'category' <> 'Munchkins'), 0), 'Munchkins', coalesce(sum((v->>'came')::numeric) filter (where v->>'category' = 'Munchkins'), 0)) from jsonb_each(came) q(k, v)) end,
    'rung', (select jsonb_build_object('Donuts', round(donuts), 'Munchkins', round(munchkins)) from donut_register_days where location_code = p_store and day = d),
    'usual', (select jsonb_object_agg(g.grp, jsonb_build_object('came', round(g.usual_delivered), 'gap', round(g.usual_left), 'days', g.days_both)) from donut_usual_groups g where g.location_code = p_store and g.dow = dw and g.made_at = (select max(made_at) from donut_usual_groups)),
    -- { open | close: { Donuts | Munchkins: { left, out, kept, given, kinds: { code: [left, kept, given] }, names, ... } } }
    'counts', (select jsonb_object_agg(m, x) from (select m, jsonb_object_agg(g, v) x from (select e->>'moment' m, e->>'grp' g, jsonb_build_object('left', sum((e->>'pieces_left')::int), 'out', sum((e->>'pieces_out')::int), 'kept', sum((e->>'pieces_kept')::int), 'given', sum((e->>'pieces_given')::int),
        'kinds', jsonb_object_agg(e->>'product_code', jsonb_build_array((e->>'pieces_left')::int, (e->>'pieces_kept')::int, (e->>'pieces_given')::int)) filter (where e->>'product_code' is not null), 'names', jsonb_object_agg(e->>'product_code', e->>'product') filter (where e->>'product_code' is not null),
        'whole', bool_and((e->>'whole')::boolean), 'source', max(e->>'source'), 'saves', max((e->>'saves')::int), 'at', max(e->>'typed_at'), 'me', bool_and(e->>'typed_by' = auth.uid()::text), 'note', max(e->>'note')) v from jsonb_array_elements(ln) e where (e->>'day')::date = d group by 1, 2) y group by 1) z),
    'check', (select jsonb_object_agg(c.grp, to_jsonb(c) - 'location_code' - 'day' - 'grp') from donut_sold_check(d, d, p_store) c),
    -- [code, name, started with, left, sold, sold out, sure]
    'sold', (select jsonb_agg(jsonb_build_array(s.product_code, s.product, s.started, s.pieces_left, s.sold, s.sold_out, s.sure) order by s.sold desc nulls last, s.product) from donut_sold_days(d, d, p_store) s),
    -- the last hour a flavor was picked by name. Only about a third of donuts carry one, so a kind that ran out did so in that hour or later
    'last', (select jsonb_object_agg(h.flavor, h.hr) from (select h.flavor, max(h.hour) hr from donut_hours(d, d, p_store) h where h.flavor is not null and h.hour is not null and h.rung > 0 group by 1) h),
    'photo', (select jsonb_object_agg(p.moment, jsonb_build_object('id', p.id, 'counts', p.counts, 'corrected', p.corrected, 'at', coalesce(p.taken_at, p.sent_at))) from (select distinct on (p.moment) p.* from donut_photo_counts p
      where p.location_code = p_store and p.day = d and not exists (select 1 from donut_counts c where c.location_code = p_store and c.day = d and c.moment = p.moment and c.typed_at > p.sent_at) order by p.moment, p.id desc) p),
    'nights', (select coalesce(jsonb_agg(jsonb_build_array(n.day, n.grp, n.pieces, n.pieces_out, n.delivered, n.rung) order by n.day desc, n.grp), '[]') from donut_left_days(t - 31, t, p_store) n where n.basis = 'counted'));
end $$;

-- p: { id, store, day, moment: open | close (close when left out), source, photo_id?, note?, whole?, sure?,
--      donuts?: { kinds: [{ code, left, kept?, given? }], out? } or { left, kept?, given?, out? },   munchkins?: { left, kept?, given?, out? } }
-- kept, given and out belong to the closing count only. why, as before, and: split (kept and given come to more than was left)
create or replace function public.dunkin_donut_count_save(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare st text[] := donut_count_stores(); t date := donut_night(); s text; d date; v_id uuid; mo text; src text; nt text; ph bigint; whole boolean; x jsonb; k jsonb; g text; n int; o int; kp int; gv int; code text; nm text; seen text[] := '{}'; rows jsonb := '[]'; over jsonb := '[]'; v_at timestamptz; lim numeric; one numeric; tot int; L jsonb; op boolean;
  no_ constant jsonb := '{"allowed": true, "saved": false}';
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 20000 or coalesce(p->>'id', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return no_ || '{"why": "shape"}'; end if;
  v_id := (p->>'id')::uuid; s := p->>'store'; mo := coalesce(p->>'moment', 'close'); src := coalesce(p->>'source', 'hand'); nt := nullif(btrim(coalesce(p->>'note', '')), ''); whole := coalesce(p->'whole', 'true') <> 'false'::jsonb;
  if s is null or not s = any (st) then return no_ || '{"why": "store"}'; end if;
  select min(typed_at) into v_at from donut_counts where save_id = v_id and typed_by = auth.uid(); if v_at is not null then return jsonb_build_object('allowed', true, 'saved', true, 'again', true, 'at', v_at); end if;
  if exists (select 1 from donut_counts where save_id = v_id) then return no_ || '{"why": "shape"}'; end if;
  if coalesce(p->>'day', '') !~ '^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then return no_ || '{"why": "day"}'; end if;
  begin d := (p->>'day')::date; exception when others then return no_ || '{"why": "day"}'; end;
  if d > t or d < t - 31 then return no_ || '{"why": "day"}'; end if;
  if src not in ('hand', 'photo', 'photo_corrected') or mo not in ('open', 'close') then return no_ || '{"why": "shape"}'; end if;
  if length(nt) > 300 then return no_ || '{"why": "note"}'; end if;
  if p ? 'photo_id' and p->'photo_id' <> 'null'::jsonb then
    if jsonb_typeof(p->'photo_id') <> 'number' then return no_ || '{"why": "shape"}'; end if;
    select id into ph from donut_photo_counts where id::text = p->>'photo_id' and location_code = s and day = d and moment = mo; if ph is null then return no_ || '{"why": "shape"}'; end if; end if;
  if jsonb_typeof(p->'donuts') is distinct from 'object' and jsonb_typeof(p->'munchkins') is distinct from 'object' then return no_ || '{"why": "none"}'; end if;
  select coalesce(jsonb_agg(to_jsonb(q)), '[]') into L from donut_count_lines(d - 1, d, s) q where q.whole and ((q.day = d and q.moment = 'open' and mo = 'close') or (q.day = d - 1 and q.moment = 'close'));
  foreach g in array array['Donuts', 'Munchkins'] loop
    x := p->lower(g); continue when x is null or x = 'null'::jsonb; if jsonb_typeof(x) <> 'object' then return no_ || '{"why": "shape"}'; end if;
    if mo = 'open' and (x ? 'out' or x ? 'kept' or x ? 'given') then return no_ || '{"why": "shape"}'; end if;
    o := null; if x ? 'out' and x->'out' <> 'null'::jsonb then o := donut_count_number(x->'out'); if o is null then return no_ || jsonb_build_object('why', 'number', 'which', g); end if; end if;
    -- what the day started with: the morning count, or the delivery plus what was kept. Null when neither is on file
    op := exists (select 1 from jsonb_array_elements(L) e where e->>'moment' = 'open' and e->>'grp' = g);
    if op then select sum((e->>'pieces_left')::int) into lim from jsonb_array_elements(L) e where e->>'moment' = 'open' and e->>'grp' = g;
    else select nullif(sum(invoiced), 0) into lim from sup_order_lines where location_code = s and day = d and donut_group(category) = g; lim := lim + coalesce((select sum((e->>'pieces_kept')::int) from jsonb_array_elements(L) e where e->>'moment' = 'close' and e->>'grp' = g), 0); end if;
    if g = 'Donuts' and x ? 'kinds' then
      if jsonb_typeof(x->'kinds') <> 'array' or jsonb_array_length(x->'kinds') not between 1 and 80 then return no_ || '{"why": "none"}'; end if; tot := 0;
      for k in select e from jsonb_array_elements(x->'kinds') e loop
        if jsonb_typeof(k) <> 'object' then return no_ || '{"why": "shape"}'; end if; code := k->>'code'; n := donut_count_number(k->'left'); nm := null; kp := null; gv := null;
        if code = 'other' then nm := 'Another kind';
        else select max(product) into nm from donut_usual_lines where product_code = code and grp = 'Donuts'; if nm is null then select max(product) into nm from sup_order_lines where location_code = s and day = d and product_code = code and donut_group(category) = 'Donuts'; end if; end if;
        if nm is null then return no_ || jsonb_build_object('why', 'kind', 'which', left(code, 40)); end if;
        if n is null then return no_ || jsonb_build_object('why', 'number', 'which', nm); end if;
        if mo = 'open' and (k ? 'kept' or k ? 'given') then return no_ || '{"why": "shape"}'; end if;
        if k ? 'kept' and k->'kept' <> 'null'::jsonb then kp := donut_count_number(k->'kept'); if kp is null then return no_ || jsonb_build_object('why', 'number', 'which', nm); end if; end if;
        if k ? 'given' and k->'given' <> 'null'::jsonb then gv := donut_count_number(k->'given'); if gv is null then return no_ || jsonb_build_object('why', 'number', 'which', nm); end if; end if;
        if coalesce(kp, 0) + coalesce(gv, 0) > n then return no_ || jsonb_build_object('why', 'split', 'which', nm); end if;
        if code = any (seen) then return no_ || jsonb_build_object('why', 'twice', 'which', nm); end if; seen := seen || code; tot := tot + n;
        rows := rows || jsonb_build_object('g', g, 'c', code, 'p', nm, 'l', n, 'k', kp, 'v', gv);
        one := case when op then (select sum((e->>'pieces_left')::int) from jsonb_array_elements(L) e where e->>'moment' = 'open' and e->>'product_code' = code)
          else (select sum(invoiced) from sup_order_lines where location_code = s and day = d and product_code = code having sum(invoiced) > 0) + coalesce((select sum((e->>'pieces_kept')::int) from jsonb_array_elements(L) e where e->>'moment' = 'close' and e->>'product_code' = code), 0) end;
        if n > one then over := over || to_jsonb(nm); end if;
      end loop;
      if o is not null then rows := rows || jsonb_build_object('g', g, 'o', o); end if;
    else
      tot := donut_count_number(x->'left'); if tot is null then return no_ || jsonb_build_object('why', 'number', 'which', g); end if; kp := null; gv := null;
      if x ? 'kept' and x->'kept' <> 'null'::jsonb then kp := donut_count_number(x->'kept'); if kp is null then return no_ || jsonb_build_object('why', 'number', 'which', g); end if; end if;
      if x ? 'given' and x->'given' <> 'null'::jsonb then gv := donut_count_number(x->'given'); if gv is null then return no_ || jsonb_build_object('why', 'number', 'which', g); end if; end if;
      if coalesce(kp, 0) + coalesce(gv, 0) > tot then return no_ || jsonb_build_object('why', 'split', 'which', g); end if;
      rows := rows || jsonb_build_object('g', g, 'l', tot, 'o', o, 'k', kp, 'v', gv);
    end if;
    if tot + coalesce(o, 0) > lim and not over ? g then over := over || to_jsonb(g); end if;
  end loop;
  if jsonb_array_length(over) > 0 and p->'sure' is distinct from 'true'::jsonb then return no_ || jsonb_build_object('why', 'over', 'which', over); end if;
  insert into donut_counts (save_id, location_code, day, moment, grp, product_code, product, pieces_left, pieces_out, pieces_kept, pieces_given, whole, source, photo_id, note, typed_by)
    select v_id, s, d, mo, e->>'g', e->>'c', e->>'p', (e->>'l')::int, (e->>'o')::int, (e->>'k')::int, (e->>'v')::int, whole, src, ph, nt, auth.uid() from jsonb_array_elements(rows) with ordinality q(e, i) order by i on conflict do nothing;
  return jsonb_build_object('allowed', true, 'saved', true, 'at', now(), 'store', s, 'day', d, 'moment', mo);
end $$;

-- rows: closing counts, newest first: [store, day, group, left, out, delivered, rung up, source, saves, started, started from, sold by the count, agrees with the register, thrown out, kept, given, cost of what was left, kinds sold out (null when not by kind)]
-- opens: [store, day] with a morning count. kinds: [store, product, nights, sold (sure nights), sure nights, left, started, nights sold out]
create or replace function public.dunkin_donut_count_view(p_days integer default 90) returns jsonb language plpgsql stable security definer set search_path to 'public' set jit to off as $$
declare st text[] := donut_count_stores(); t date := donut_night(); a date := donut_night() - least(greatest(coalesce(p_days, 90), 7), 400) + 1; f date;
begin
  if st is null then return jsonb_build_object('allowed', false); end if;
  select greatest(min(day), a) into f from donut_counts where location_code = any (st) and day >= a;
  if f is null then return jsonb_build_object('allowed', true, 'tonight', t, 'from', a, 'stores', to_jsonb(st), 'rows', '[]'::jsonb, 'opens', '[]'::jsonb, 'kinds', '[]'::jsonb); end if;
  return (with s as materialized (select * from donut_sold_days(f, t, null) x where x.location_code = any (st)), c as materialized (select * from donut_sold_check(f, t, null) x where x.location_code = any (st)),
    so as (select location_code, day, count(*) filter (where sold_out) n from s group by 1, 2), la as materialized (select * from donut_count_latest(f, t, null))
    select jsonb_build_object('allowed', true, 'tonight', t, 'from', a, 'stores', to_jsonb(st),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(c.location_code, c.day, c.grp, c.pieces_left, c.pieces_out, c.delivered, c.rung, la.source, la.saves, c.started, c.started_from, c.sold, c.agree, c.thrown, c.kept, c.given, c.left_cost, case when c.grp = 'Donuts' then so.n end) order by c.day desc, c.location_code, c.grp), '[]')
        from c left join la on la.location_code = c.location_code and la.day = c.day and la.grp = c.grp left join so on so.location_code = c.location_code and so.day = c.day),
      'opens', (select coalesce(jsonb_agg(distinct jsonb_build_array(o.location_code, o.day)), '[]') from donut_counts o where o.moment = 'open' and o.day >= f and o.location_code = any (st)),
      'kinds', (select coalesce(jsonb_agg(jsonb_build_array(location_code, product, n, sold, sure, lft, started, outs) order by location_code, product), '[]') from (select location_code, product, count(*) filter (where pieces_left is not null) n, sum(sold) filter (where sure) sold, count(*) filter (where sure) sure, sum(pieces_left) lft, sum(started) started, count(*) filter (where sold_out) outs from s group by 1, 2) k)));
end $$;

-- A photo's count: { v: 1, moment: open | close, store, day, at?, corrected?, counts: { "Glazed": 12, "Munchkins": 35 } }. Keys are the kitchen's product names, or the
-- counter's own ids (glazed, bar, munchkin) where it can't tell two products apart. p_by: the member it came from. p_via: counter, upload or text.
-- It waits in donut_photo_counts until a person opens the form for that store and day, looks it over and saves. It never becomes a count by itself
create or replace function public.donut_photo_in(p jsonb, p_by uuid, p_via text default 'counter') returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t date := donut_night(); d date; v_id bigint; bad text; at_ timestamptz; no_ constant jsonb := '{"allowed": true, "saved": false}';
begin
  if p_by is null or not exists (select 1 from members m where m.user_id = p_by) then return jsonb_build_object('allowed', false); end if;
  if not coalesce((select photo_import from donut_count_switch), false) then return no_ || '{"why": "off"}'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or p->'v' is distinct from '1'::jsonb or coalesce(p->>'moment', '') not in ('open', 'close') or jsonb_typeof(p->'counts') is distinct from 'object' or p->'counts' = '{}'::jsonb or length(p::text) > 5000 or coalesce(p_via, '') not in ('counter', 'upload', 'text') then return no_ || '{"why": "shape"}'; end if;
  if not exists (select 1 from members m join sup_stores s on s.code = p->>'store' join ct_locations l on l.code = s.code and l.active where m.user_id = p_by and (m.stores is null or s.code = any (m.stores))) then return no_ || '{"why": "store"}'; end if;
  begin d := (p->>'day')::date; at_ := (p->>'at')::timestamptz; exception when others then return no_ || '{"why": "day"}'; end;
  if d is null or d > t or d < t - 31 then return no_ || '{"why": "day"}'; end if;
  select k into bad from jsonb_each(p->'counts') q(k, v) where k not in ('Munchkins', 'Another kind', 'glazed', 'choc_frosted', 'choc_sprinkles', 'straw_sprinkles', 'straw', 'vanilla_sprinkles', 'vanilla', 'boston', 'jelly', 'creme', 'old_fashioned', 'glazed_choc', 'double_choc', 'powdered', 'cinnamon', 'cruller', 'blueberry', 'coffee_roll', 'fritter', 'crumb', 'maple', 'bar', 'other', 'munchkin')
    and not exists (select 1 from donut_usual_lines l where l.product = k and l.grp = 'Donuts') limit 1;
  if bad is not null then return no_ || jsonb_build_object('why', 'kind', 'which', left(bad, 40)); end if;
  select k into bad from jsonb_each(p->'counts') q(k, v) where donut_count_number(v) is null limit 1; if bad is not null then return no_ || jsonb_build_object('why', 'number', 'which', bad); end if;
  insert into donut_photo_counts (location_code, day, moment, via, counts, corrected, taken_at, sent_by) values (p->>'store', d, p->>'moment', p_via, p->'counts', p->'corrected' is not distinct from 'true'::jsonb, at_, p_by) returning id into v_id;
  return jsonb_build_object('allowed', true, 'saved', true, 'id', v_id);
end $$;
revoke all on function public.donut_photo_in(jsonb, uuid, text) from public, anon, authenticated;
grant execute on function public.donut_photo_in(jsonb, uuid, text) to service_role;
create or replace function public.dunkin_donut_count_import(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$ begin return donut_photo_in(p, auth.uid(), 'counter'); end $$;
