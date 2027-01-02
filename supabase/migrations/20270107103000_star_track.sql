-- SUPERSTAR STORES, part 4: the morning's work, and the number behind each thing to do. Nothing leaves the database.
-- Who is asking, for a page or for a text on somebody's behalf. An owner: every store. A store manager: the stores they are listed for, and none when none is listed. Somebody listed for more than one store: a district person.
-- Anyone else with access: every store, as on every other page
create or replace function public.star_who(p_user uuid) returns table (uid uuid, role text, stores text[]) language sql stable security definer set search_path to 'public' as $$
  select m.user_id, case when m.role = 'owner' then 'owner' when coalesce(p.job, '') = 'manager' then case when cardinality(coalesce(p.stores, m.stores)) > 1 then 'district' else 'manager' end when p.job = 'scheduler' then 'scheduler' when cardinality(coalesce(p.stores, m.stores)) >= 1 then 'district' else 'office' end,
    case when m.role = 'owner' then null when coalesce(p.job, '') = 'manager' then coalesce(p.stores, m.stores, '{}') else coalesce(p.stores, m.stores) end from members m left join todo_people p on p.user_id = m.user_id where m.user_id = p_user $$;
-- A store's own clock. Illinois is Central, Michigan Eastern. Indiana has both: the nearest weather station says which (all of these stores are Eastern)
create or replace function public.star_tz(p_code text) returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select case l.state when 'IL' then 'America/Chicago' when 'MI' then 'America/Detroit' when 'IN' then coalesce((select t.tz from wx_store w join wx_stations t on t.id = w.station where w.code = l.code and w.part = 'air' order by w.rank limit 1), 'America/Indiana/Indianapolis') end from ct_locations l where l.code = p_code), 'America/Chicago') $$;

-- What a thing to do is checked by, and where it should get to. x keeps what the number needs
create or replace function public.star_measure(w jsonb) returns jsonb language sql immutable set search_path to 'public' as $$
  select case w->>'kind' when 'trim' then jsonb_build_object('m', 'hours', 'less', (w->>'hours_week')::numeric / 2) when 'hire' then jsonb_build_object('m', 'ot', 'less', 25 * (w->>'people')::numeric) when 'spread' then '{"m":"ot","half":true}' when 'past40' then '{"m":"ot","half":true}'
    when 'ask' then jsonb_build_object('m', 'rate', 'from', w->'from', 'to', w->'to', 'what', w->'what', 'goal', w->'like') when 'visits' then '{"m":"visits","goal":0}' when 'check' then '{"m":"check","goal":0}' when 'broke' then '{"m":"sales","goal":0}'
    when 'stars' then jsonb_build_object('m', 'stars', 'goal', w->'mark') when 'topic' then jsonb_build_object('m', 'topic', 'topic', w->'topic', 'goal', 0) when 'food' then '{"m":"food","goal":28}' when 'order' then case when w ? 'now_usd' then jsonb_build_object('m', 'dollars', 'p', w->'p', 'goal', w->'target_usd') when w ? 'target' then jsonb_build_object('m', 'cases', 'p', w->'p', 'goal', w->'target') else '{}' end
    when 'donuts' then jsonb_build_object('m', 'donuts', 'goal', w->'mark') when 'munchkins' then jsonb_build_object('m', 'munchkins', 'goal', w->'mark') else '{}' end $$;
-- The number itself over some days. Null when too little is on file to say: that is "too early", never a guess. hours, ot, cases and dollars are a week's. visits, check and sales are percent on the same weekdays a year ago
create or replace function public.star_number(p_code text, p_m text, p_x jsonb, p_from date, p_to date) returns numeric language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $$
declare v numeric; n int; r record; v_days int := p_to - p_from + 1;
begin
  if p_m in ('hours', 'ot') then
    select count(*), case p_m when 'ot' then sum(ot_hours) else sum(reg_hours + ot_hours) end into n, v from ct_labor_used where location_code = p_code and day between p_from and p_to and cost > 0; return case when n >= 12 then round(v / n * 7, 1) end;
  elsif p_m in ('visits', 'check', 'sales') then
    select count(*) n, sum(a.net) net, sum(b.net) ly, sum(a.checks) ck, sum(b.checks) lck into r from sales_day a join sales_day b on b.location_code = a.location_code and b.day = a.day - 364 where a.location_code = p_code and a.day between p_from and p_to and a.net >= 100 and b.net >= 100 and a.checks > 0 and b.checks > 0;
    return case when r.n >= 12 then round(100 * (case p_m when 'visits' then r.ck::numeric / r.lck when 'sales' then r.net / r.ly else (r.net / r.ck) / (r.ly / r.lck) end - 1), 1) end;
  elsif p_m = 'rate' then
    select count(distinct day), 100.0 * sum(case p_x->>'what' when 'food' then drink_food else drink_donut end) / nullif(sum(drink), 0) into n, v from ct_addons_hour where location_code = p_code and way in ('1', '3') and day between p_from and p_to and hour >= (p_x->>'from')::int and hour < (p_x->>'to')::int; return case when n >= 10 then round(v, 1) end;
  elsif p_m = 'stars' then
    select count(*), avg(stars) into n, v from gr_reviews where code = p_code and gone_at is null and (reviewed_at at time zone 'America/Chicago')::date between p_from and p_to; return case when n >= 3 then round(v, 1) end;
  elsif p_m = 'topic' then
    if v_days < 27 then return null; end if; select count(*) into n from gr_reviews where code = p_code and gone_at is null and stars <= 2 and p_x->>'topic' = any (topics) and (reviewed_at at time zone 'America/Chicago')::date between p_from and p_to; return n;
  elsif p_m = 'food' then
    if v_days < 27 then return null; end if; select count(*), sum(s.net) into n, v from ct_sales_day s where s.location_code = p_code and s.day between p_from and p_to and s.net >= 100; if n < 24 then return null; end if;
    return round(100 * (select sum(f.food) from ct_food_day f where f.location_code = p_code and f.day between p_from and p_to) / v, 1);
  elsif p_m in ('cases', 'dollars') then
    if v_days < 27 then return null; end if;
    select case p_m when 'dollars' then sum(o.amount) else sum(o.qty_billed * o.pack_units) / nullif(max(o.pack_units), 0) end into v from ct_order_lines o where o.location_code = p_code and o.product_number = p_x->>'p' and o.invoice_date between p_from and p_to;
    return case when (select max(o.invoice_date) from ct_order_lines o where o.location_code = p_code and o.invoice_date > p_to - 30) >= p_to - 7 then round(coalesce(v, 0) / v_days * 7, 2) end;
  elsif p_m in ('donuts', 'munchkins') then
    select count(*), case p_m when 'donuts' then 100 * sum(d1q + dsq + 6 * d6q + 12 * d12q + dxp) / nullif(sum(dd), 0) else 100 * sum(m1q + 3 * m3q + 5 * m5q + 10 * m10q + 25 * m25q + 50 * m50q + mxp) / nullif(sum(md), 0) end into n, v from donut_money_days where location_code = p_code and ok and src = 'kitchen' and day between p_from and p_to; return case when n >= 10 then round(v) end;
  end if;
  return null;
end $$;
-- there = it got where it should. moved = at least a third of the way. still = it hasn't. none = too little on file
create or replace function public.star_verdict(p_was numeric, p_goal numeric, p_now numeric) returns text language sql immutable set search_path to 'public' as $$
  select case when p_was is null or p_goal is null or p_now is null then 'none' when case when p_goal >= p_was then p_now >= p_goal else p_now <= p_goal end then 'there' when (p_now - p_was) / nullif(p_goal - p_was, 0) >= 1 / 3.0 then 'moved' else 'still' end $$;
-- "65 hours of overtime a week"
create or replace function public.star_said(p_m text, p_x jsonb, v numeric) returns text language sql immutable set search_path to 'public' as $$
  select case when v is null then null else case p_m when 'hours' then star_n0(v::float8) || ' hours a week' when 'ot' then star_n0(v::float8) || ' hours of overtime a week' when 'visits' then 'visits ' || case when v < 0 then star_n1(-v::float8) || '% down' else star_n1(v::float8) || '% up' end || ' on a year ago' when 'sales' then 'sales ' || case when v < 0 then star_n1(-v::float8) || '% down' else star_n1(v::float8) || '% up' end || ' on a year ago'
    when 'check' then 'the average check ' || case when v < 0 then star_n1(-v::float8) || '% down' else star_n1(v::float8) || '% up' end || ' on a year ago' when 'rate' then star_n0(v::float8) || ' of 100 drinks with ' || case p_x->>'what' when 'food' then 'food' else 'a donut' end when 'stars' then star_n1(v::float8) || ' stars' when 'topic' then v::int || case when v = 1 then ' complaint' else ' complaints' end when 'food' then star_n1(v::float8) || '% of sales'
    when 'cases' then star_n1(v::float8) || ' cases a week' when 'dollars' then '$' || star_n0(v::float8) || ' a week' when 'donuts' then star_n0(v::float8) || ' of 100 donuts rung up' when 'munchkins' then star_n0(v::float8) || ' of 100 Munchkins rung up' end end $$;

-- Each morning: the plan, this week's snapshot, the list of things to do kept in step with it, and the two looks at a number after "done". Safe to run again the same day
create or replace function public.star_morning(p_day date default null) returns jsonb language plpgsql security definer set search_path to 'public' set jit to 'off' as $fn$
declare v_day date := coalesce(p_day, (now() at time zone 'America/Chicago')::date); t0 timestamptz := clock_timestamp(); j jsonb := star_make(); wk date := date_trunc('week', v_day)::date; a star_actions; r record; n_new int := 0; n_over int := 0; n_check int := 0; v numeric; vd text; d date; mx jsonb; g numeric;
begin
  if j is null then return '{"none":true}'; end if;
  perform pg_advisory_xact_lock(hashtext('star_morning'));
  insert into star_weeks (week, code, area, state, things, num, mark, taken_on) select wk, s.k, x.k, x.v->>'s', coalesce((x.v->>'n')::int, 0), (x.v->>'num')::numeric, case x.k when 'reviews' then (j->'marks'->>'stars')::numeric when 'ordering' then 28 when 'waste' then case when x.v ? 'num' then (j->'marks'->>'donuts')::numeric end when 'sales' then 0 end, v_day
    from jsonb_each(j->'stores') s(k, v) cross join lateral jsonb_each(s.v->'areas') x(k, v) on conflict do nothing;
  for r in select s.k code, w from jsonb_each(j->'stores') s(k, v) cross join lateral jsonb_array_elements(s.v->'acts') w loop
    select * into a from star_actions q where q.key = r.w->>'key' and q.ended_at is null; mx := star_measure(r.w);
    if a.id is null then
      -- one that ended lately stays away: 4 weeks after it was done, 90 days after "leave it"
      if exists (select 1 from star_actions q where q.key = r.w->>'key' and q.ended_at > v_day - case when q.state = 'done' then 28 else 90 end and (q.state in ('cant', 'done') or q.ended_why = 'Left as it is')) then continue; end if;
      insert into star_actions (key, code, area, kind, title, line, steps, why, dont, dollars, sure, sure_why, usd, usd_high, role, measure, x, goal, due, made_on, counts, size) values (r.w->>'key', r.code, r.w->>'area', r.w->>'kind', r.w->>'title', r.w->>'line', r.w->'steps', j->'stores'->r.code->'areas'->(r.w->>'area')->>'say', r.w->>'dont', r.w->>'dollars', r.w->>'sure', r.w->>'sure_why', (r.w->>'usd')::numeric, (r.w->>'usd_high')::numeric, r.w->>'who', mx->>'m', mx, (mx->>'goal')::numeric, v_day + 7, v_day, (r.w->>'counts')::boolean, (r.w->>'size')::numeric) returning * into a;
      insert into star_log (action_id, via, what) values (a.id, 'flattop', 'On the plan'); n_new := n_new + 1;
    elsif a.state = 'open' and a.given_at is null then -- nobody has been told: it keeps up with the numbers. Once told, it stays as they read it
      update star_actions q set title = r.w->>'title', line = r.w->>'line', steps = r.w->'steps', why = j->'stores'->r.code->'areas'->(r.w->>'area')->>'say', sure = r.w->>'sure', sure_why = r.w->>'sure_why', usd = (r.w->>'usd')::numeric, usd_high = (r.w->>'usd_high')::numeric, x = mx, goal = (mx->>'goal')::numeric, due = greatest(q.due, v_day + 1), counts = (r.w->>'counts')::boolean, size = (r.w->>'size')::numeric, updated_at = clock_timestamp()
        where q.id = a.id and (q.line, q.why, q.usd, q.usd_high, q.counts, q.sure, q.steps) is distinct from (r.w->>'line', j->'stores'->r.code->'areas'->(r.w->>'area')->>'say', (r.w->>'usd')::numeric, (r.w->>'usd_high')::numeric, (r.w->>'counts')::boolean, r.w->>'sure', r.w->'steps');
    end if;
  end loop;
  -- off the plan today: it came right, or what it was measured by moved on. Nobody's win, and it says so. One that is marked done waits for its two looks
  for a in select * from star_actions q where q.ended_at is null and q.state in ('open', 'on') and j->'stores' ? q.code and not exists (select 1 from jsonb_array_elements(j->'stores'->q.code->'acts') w where w->>'key' = q.key) loop
    update star_actions q set state = 'over', ended_at = now(), ended_why = 'It isn''t on the plan any more', updated_at = clock_timestamp() where q.id = a.id; insert into star_log (action_id, via, what) values (a.id, 'flattop', 'Came off the plan'); n_over := n_over + 1;
  end loop;
  for a in select * from star_actions q where q.ended_at is null and q.state = 'done' and q.measure is not null loop
    d := (a.done_at at time zone 'America/Chicago')::date;
    if a.two is null and v_day > d + 15 then
      v := star_number(a.code, a.measure, a.x, d + 1, d + 14); vd := star_verdict(a.num0, a.goal, v); update star_actions q set two = jsonb_build_object('on', v_day, 'num', v, 'v', vd), updated_at = clock_timestamp() where q.id = a.id;
      insert into star_log (action_id, via, what, num) values (a.id, 'flattop', case vd when 'there' then 'Two weeks on: it moved' when 'moved' then 'Two weeks on: it moved' when 'still' then 'Two weeks on: the number hasn''t moved' else 'Two weeks on: too early to tell' end, v); n_check := n_check + 1;
    end if;
    if v_day > d + 29 then
      v := star_number(a.code, a.measure, a.x, d + 1, d + 28); vd := star_verdict(a.num0, a.goal, v); n_check := n_check + 1;
      if vd = 'still' then -- back to whoever has it, with the number, and the wait begins again
        update star_actions q set state = 'open', four = jsonb_build_object('on', v_day, 'num', v, 'v', vd), done_at = null, two = null, answered_at = null, seen_at = null, again = q.again + 1, waits_from = case when q.given_at is not null then now() end, due = v_day + 7, updated_at = clock_timestamp() where q.id = a.id;
        insert into star_log (action_id, via, what, num) values (a.id, 'flattop', 'Said done, and four weeks on the number hasn''t moved. Back on the plan', v);
      else update star_actions q set four = jsonb_build_object('on', v_day, 'num', v, 'v', vd), ended_at = now(), ended_why = case vd when 'none' then 'Too little on file to tell' else 'It moved' end, updated_at = clock_timestamp() where q.id = a.id;
        insert into star_log (action_id, via, what, num) values (a.id, 'flattop', case vd when 'none' then 'Four weeks on: too little on file to tell' else 'Four weeks on: it moved' end, v); end if;
    end if;
  end loop;
  -- nothing to measure (finding out how an item is rung up): said done is done
  update star_actions q set ended_at = now(), ended_why = 'Done', updated_at = clock_timestamp() where q.ended_at is null and q.state = 'done' and q.measure is null and q.done_at < now() - interval '7 days';
  insert into kept_answers (k, answer, took_ms, made_at) values ('superstar', j, (extract(epoch from clock_timestamp() - t0) * 1000)::int, now()) on conflict (k) do update set answer = excluded.answer, took_ms = excluded.took_ms, made_at = excluded.made_at;
  return jsonb_build_object('day', v_day, 'week', wk, 'new', n_new, 'over', n_over, 'checked', n_check, 'ms', (extract(epoch from clock_timestamp() - t0) * 1000)::int);
end $fn$;

-- ONE PLACE TO ANSWER. p_user: on whose behalf. p_via: page, text or email. p: { say, reason?, note? }
--   on, done, seen        anyone who may see the store                 cant   with a reason                 ask    a short question, in note
--   back                  put it back to open (the page's Undo)         given  somebody was really told: the wait for an answer starts here. Not by a store manager
--   again, leave          after a "can't": ask once more, or leave it   tell   answer a question, in note    for the owner, the office or a district person
create or replace function public.star_answer(p_user uuid, p_action bigint, p jsonb, p_via text default 'page') returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare me record; a star_actions; no constant jsonb := '{"allowed":true,"saved":false}'; s text := p->>'say'; v_note text := nullif(btrim(p->>'note'), ''); v_reason text := nullif(btrim(p->>'reason'), ''); v_what text; z date;
begin
  select * into me from star_who(p_user); if me.uid is null then return '{"allowed":false}'; end if;
  if p_via not in ('page', 'text', 'email') or jsonb_typeof(p) is distinct from 'object' or s is null or s not in ('on', 'done', 'cant', 'ask', 'seen', 'back', 'given', 'again', 'leave', 'tell') then return no || '{"why":"shape"}'; end if;
  if length(v_note) > 600 or length(v_reason) > 300 then return no || '{"why":"long"}'; end if;
  select * into a from star_actions q where q.id = p_action for update;
  if a.id is null or me.stores is not null and not a.code = any (me.stores) then return no || '{"why":"gone"}'; end if;
  if s in ('given', 'again', 'leave', 'tell') and me.role = 'manager' then return no || '{"why":"owner"}'; end if;
  if a.ended_at is not null then return no || '{"why":"over"}'; end if;
  if s = 'cant' and v_reason is null then return no || '{"why":"reason"}'; end if; if s in ('ask', 'tell') and v_note is null then return no || '{"why":"note"}'; end if;
  if s in ('given', 'on', 'done') and a.num0 is null and a.measure is not null then -- where the number stood before anyone began: the 28 days up to now, six months for stars
    z := (now() at time zone 'America/Chicago')::date - 1; a.num0_from := z - case a.measure when 'stars' then 179 else 27 end; a.num0_to := z; a.num0 := star_number(a.code, a.measure, a.x, a.num0_from, z);
    a.goal := case when a.x ? 'less' then round(greatest(a.num0 - (a.x->>'less')::numeric, 0), 1) when a.x ? 'half' then round(a.num0 / 2, 1) else a.goal end;
  end if;
  if s = 'seen' then if a.seen_at is not null then return jsonb_build_object('allowed', true, 'saved', true, 'state', a.state); end if; a.seen_at := now(); v_what := 'Seen';
  elsif s = 'on' then a.state := 'on'; a.reason := null; a.done_at := null; a.answered_at := now(); v_what := 'On it';
  elsif s = 'done' then a.state := 'done'; a.reason := null; a.done_at := now(); a.two := null; a.answered_at := now(); v_what := 'Done';
  elsif s = 'cant' then a.state := 'cant'; a.reason := v_reason; a.done_at := null; a.answered_at := now(); v_what := 'Can''t';
  elsif s = 'ask' then a.question := v_note; a.question_at := now(); a.answered_at := coalesce(a.answered_at, now()); v_what := 'Asked';
  elsif s = 'tell' then a.question := null; a.question_at := null; v_what := 'Answered';
  elsif s = 'back' then a.state := 'open'; a.reason := null; a.done_at := null; a.answered_at := null; v_what := 'Back to open';
  elsif s = 'again' then a.state := 'open'; a.reason := null; a.answered_at := null; a.waits_from := now(); a.again := a.again + 1; v_what := 'Asked again';
  elsif s = 'leave' then a.ended_at := now(); a.ended_why := 'Left as it is'; if a.state <> 'cant' then a.state := 'over'; end if; v_what := 'Left as it is';
  elsif s = 'given' then a.given_at := now(); a.given_to := case when p->>'to' in ('manager', 'scheduler', 'district', 'owner') then p->>'to' else a.role end; a.given_how := p_via; a.waits_from := now(); a.due := (now() at time zone 'America/Chicago')::date + 7; v_what := 'Told the ' || case a.given_to when 'manager' then 'store manager' when 'scheduler' then 'person who makes the schedule' when 'district' then 'district person' else 'owner' end; end if;
  if s in ('on', 'done', 'cant', 'ask') and a.seen_at is null then a.seen_at := now(); end if;
  update star_actions q set state = a.state, reason = a.reason, done_at = a.done_at, two = a.two, answered_at = a.answered_at, seen_at = a.seen_at, question = a.question, question_at = a.question_at, given_at = a.given_at, given_to = a.given_to, given_how = a.given_how, waits_from = a.waits_from, again = a.again, due = a.due, num0 = a.num0, num0_from = a.num0_from, num0_to = a.num0_to, goal = a.goal, ended_at = a.ended_at, ended_why = a.ended_why, updated_at = clock_timestamp() where q.id = a.id;
  insert into star_log (action_id, by, by_role, via, what, note, num) values (a.id, p_user, me.role, p_via, v_what, coalesce(v_reason, v_note), case when s in ('given', 'on', 'done') then a.num0 end);
  return jsonb_build_object('allowed', true, 'saved', true, 'state', a.state, 'id', a.id);
end $fn$;
create or replace function public.dunkin_star_answer(p_action bigint, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$ begin if auth.uid() is null then return '{"allowed":false}'; end if; return star_answer(auth.uid(), p_action, p, 'page'); end $$;
do $$ declare f text; begin foreach f in array array['star_who(uuid)', 'star_tz(text)', 'star_measure(jsonb)', 'star_number(text, text, jsonb, date, date)', 'star_verdict(numeric, numeric, numeric)', 'star_said(text, jsonb, numeric)', 'star_morning(date)', 'star_answer(uuid, bigint, jsonb, text)', 'dunkin_star_answer(bigint, jsonb)'] loop execute format('revoke all on function public.%s from public, anon, authenticated; grant execute on function public.%s to service_role', f, f); end loop; end $$;
grant execute on function public.dunkin_star_answer(bigint, jsonb) to authenticated;
