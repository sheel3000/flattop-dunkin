-- SUPERSTAR STORES, part 5: what the pages read, what a texting assistant will read later, and the messages that would be due. Nothing here can send: see star_outbox_guard().
create or replace function public.star_word(s text) returns text language sql immutable set search_path to 'public' as $$ select case s when 'ok' then 'In shape' when 'one' then 'One thing to fix' when 'work' then 'Needs work' else 'Can''t tell yet' end $$;
create or replace function public.star_link(c text) returns text language sql immutable set search_path to 'public' as $$ select 'https://flattop-dunkin.netlify.app/#/' || case when c is null then 'superstar' else 'store/' || c end $$;
-- One thing to do, whole. "Why?" is why, sure_why and dont. "How?" is how. All stored, so whoever answers never has to make anything up
create or replace function public.star_act(a public.star_actions, p_uid uuid) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', a.id, 'code', a.code, 'area', a.area, 'kind', a.kind, 'title', a.title, 'line', a.line, 'why', a.why, 'how', a.steps, 'dont', a.dont, 'dollars', a.dollars, 'sure', a.sure, 'sure_why', a.sure_why, 'usd', a.usd, 'usd_high', a.usd_high, 'role', a.role, 'counts', a.counts, 'state', a.state, 'reason', a.reason, 'due', a.due, 'made', a.made_on,
    'given', a.given_at, 'given_to', a.given_to, 'seen', a.seen_at, 'answered', a.answered_at, 'done', a.done_at, 'again', nullif(a.again, 0), 'question', a.question, 'was', star_said(a.measure, a.x, a.num0), 'goal', star_said(a.measure, a.x, a.goal), 'two', a.two || jsonb_build_object('say', star_said(a.measure, a.x, (a.two->>'num')::numeric)), 'four', a.four || jsonb_build_object('say', star_said(a.measure, a.x, (a.four->>'num')::numeric)),
    'looks', case when a.state = 'done' and a.ended_at is null and a.measure is not null then jsonb_build_array((a.done_at at time zone 'America/Chicago')::date + 16, (a.done_at at time zone 'America/Chicago')::date + 30) end, 'ended', a.ended_at, 'ended_why', a.ended_why,
    'log', (select jsonb_agg(jsonb_build_array(l.at, case when l.by is null then 'Flattop' when l.by = p_uid then 'You' else initcap(coalesce(l.by_role, 'somebody')) end, l.what, l.note, l.via, star_said(a.measure, a.x, l.num)) order by l.id) from star_log l where l.action_id = a.id))) $$;

-- A STORE'S PLAN, as data and as short plain text. p_user: on whose behalf (a manager: own stores; a district person: theirs; an owner: all). p_store: one store, or none for all of theirs
create or replace function public.star_plan(p_user uuid, p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare me record; j jsonb; v_at timestamptz; s jsonb; v jsonb; v_acts jsonb; t text; n int; r int; up int; wks date[];
begin
  select * into me from star_who(p_user); if me.uid is null then return '{"allowed":false}'; end if;
  select answer, made_at into j, v_at from kept_answers where k = 'superstar'; if j is null then return '{"allowed":true,"none":true}'; end if;
  if p_store is not null then
    if me.stores is not null and not p_store = any (me.stores) then return '{"allowed":true,"why":"not yours"}'; end if; s := j->'stores'->p_store; if s is null then return '{"allowed":true,"why":"no store"}'; end if;
    select jsonb_agg(star_act(a, p_user) order by a.ended_at is not null, a.counts desc, a.size desc, a.id) into v_acts from star_actions a where a.code = p_store and (a.ended_at is null or a.ended_at > now() - interval '45 days' and a.state <> 'over');
    select insight_name(p_store) || ': ' || (s->>'ok') || ' of 5 in shape.' || string_agg(E'\n' || initcap(x.a) || ': ' || lower(star_word(s->'areas'->x.a->>'s')) || '. ' || (s->'areas'->x.a->>'say') || '.', '' order by x.o) into t from unnest(array['labor', 'sales', 'reviews', 'ordering', 'waste']) with ordinality x(a, o);
    select t || coalesce(E'\nTo do: ' || string_agg(q.n || '. ' || (q.e->>'title') || '. ' || (q.e->>'line') || '.', ' ' order by q.n), E'\nNothing clear to change.') into t from (select z.e, row_number() over (order by z.o) n from jsonb_array_elements(coalesce(v_acts, '[]')) with ordinality z(e, o) where (z.e->>'counts')::boolean and not z.e ? 'ended' and z.e->>'state' in ('open', 'on') order by z.o limit 3) q;
    return jsonb_build_object('allowed', true, 'role', me.role, 'code', p_store, 'name', insight_name(p_store), 'tz', star_tz(p_store), 'ok', s->'ok', 'cant', s->'cant', 'areas', s->'areas', 'actions', coalesce(v_acts, '[]'), 'text', t, 'day', j->'day', 'days', j->'days', 'marks', j->'marks', 'made_at', v_at,
      'weeks', (select jsonb_agg(jsonb_build_array(w.week, w.ok) order by w.week) from (select week, count(*) filter (where state = 'ok') ok from star_weeks where star_weeks.code = p_store group by 1) w));
  end if;
  select array_agg(w order by w desc) into wks from (select distinct week w from star_weeks order by 1 desc limit 4) q;
  with top as materialized (select q.code, jsonb_object_agg(q.area, jsonb_build_array(q.title, q.line, q.usd, q.usd_high)) t from (select distinct on (a.code, a.area) a.* from star_actions a where a.ended_at is null and a.counts order by a.code, a.area, a.size desc) q group by 1),
  st as materialized (select w.code, count(*) = 20 star from star_weeks w where cardinality(wks) = 4 and w.week = any (wks) and w.state = 'ok' group by 1)
  select jsonb_object_agg(e.k, jsonb_strip_nulls(jsonb_build_object('ok', e.v->'ok', 'cant', nullif((e.v->>'cant')::int, 0), 'areas', (select jsonb_object_agg(x.k, jsonb_build_array(x.v->>'s', x.v->>'say')) from jsonb_each(e.v->'areas') x(k, v)), 'top', top.t, 'star', case when st.star then true end))), count(*), count(*) filter (where (e.v->>'ok')::int = 5), count(*) filter (where st.star) into v, n, r, up
    from jsonb_each(j->'stores') e(k, v) left join top on top.code = e.k left join st on st.code = e.k where me.stores is null or e.k = any (me.stores);
  t := r || ' of ' || n || case when n = 1 then ' store has' else ' stores have' end || ' all five in shape today. Superstar is four weeks in a row: ' || up || ' so far.' || coalesce((select E'\nClosest: ' || string_agg(insight_name(q.k) || ' (' || (q.v->>'ok') || ' of 5)', ', ' order by (q.v->>'ok')::int desc, q.k) from (select * from jsonb_each(v) e(k, v) where (e.v->>'ok')::int < 5 order by (e.v->>'ok')::int desc, e.k limit 3) q), '');
  return jsonb_build_object('allowed', true, 'role', me.role, 'stores', coalesce(v, '{}'), 'text', t, 'five', r, 'star', up, 'day', j->'day', 'days', j->'days', 'marks', j->'marks', 'made_at', v_at,
    'weeks', (select jsonb_agg(jsonb_build_array(q.week, q.n5, q.n, q.by_ok, q.areas) order by q.week) from (select z.week, count(*) filter (where z.ok = 5) n5, count(*) n, jsonb_build_array(count(*) filter (where ok = 0), count(*) filter (where ok = 1), count(*) filter (where ok = 2), count(*) filter (where ok = 3), count(*) filter (where ok = 4), count(*) filter (where ok = 5)) by_ok, jsonb_build_object('labor', sum(la), 'sales', sum(sa), 'reviews', sum(re), 'ordering', sum(od), 'waste', sum(wa)) areas
      from (select week, w.code, count(*) filter (where state = 'ok') ok, count(*) filter (where state = 'ok' and area = 'labor') la, count(*) filter (where state = 'ok' and area = 'sales') sa, count(*) filter (where state = 'ok' and area = 'reviews') re, count(*) filter (where state = 'ok' and area = 'ordering') od, count(*) filter (where state = 'ok' and area = 'waste') wa from star_weeks w where me.stores is null or w.code = any (me.stores) group by 1, 2) z group by 1) q));
end $fn$;

-- THE MESSAGES DUE ON A DAY. Under 300 characters each, in plain words, due at 9:45 on the store's own clock: after the morning rush and never in quiet hours.
--   weekly      Monday: a manager's top one to three. Whoever makes the schedules gets one for all stores together
--   monthly     in its place on the first Monday of a month, once there is a snapshot three weeks old to look back on
--   daily       only when something broke yesterday: sales under 60% of its usual same weekday (not around a holiday), or overtime already past its usual whole week by Tuesday to Thursday (the to-do list's own rule, 15 hours or more). Silence is normal
--   reminder    told and no answer after remind_days: once      escalation    the same after up_days to the district person, and after owner_days on the owner's list
-- "Can't" and a question never go up: they wait for an answer themselves. What nobody was told never goes up either
create or replace function public.star_due(p_day date) returns table (kind text, code text, to_role text, body text, actions bigint[], because text, due_at timestamptz, tz text) language plpgsql stable security definer set search_path to 'public' set jit to 'off' as $fn$
#variable_conflict use_column
declare s star_settings; c record; a record; t text; ids bigint[]; x text; n int; m int; v_old date; v_month boolean := false; z text; v_at time; y date := p_day - 1; tail constant text := E'\nReply 1 on it, 2 done, 3 can''t.'; home constant text := 'America/Chicago';
begin
  select * into s from star_settings where id = 1; v_at := greatest('09:45'::time, s.quiet_to);
  if extract(isodow from p_day) = 1 then
    select max(w.week) into v_old from star_weeks w where w.week <= p_day - 21; v_month := extract(day from p_day) <= 7 and v_old is not null;
    for c in select distinct q.code cd from star_actions q where q.ended_at is null and q.counts and q.role = 'manager' and q.state = 'open' and q.question is null order by 1 loop
      z := star_tz(c.cd); ids := '{}'; n := 0; t := insight_name(c.cd) || case when v_month then ', ' || to_char(p_day - 7, 'FMMonth') || ': ' else ', this week:' end;
      if v_month then
        select coalesce(count(*) filter (where b.state = 'ok') || ' of 5 in shape' || coalesce(' (' || string_agg(b.area, ', ') filter (where b.state = 'ok') || ')', '') || '.' || coalesce(' Better: ' || string_agg(b.area, ', ') filter (where b.state = 'ok' and o.state in ('one', 'work')) || '.', '') || coalesce(' Slipped: ' || string_agg(b.area, ', ') filter (where o.state = 'ok' and b.state in ('one', 'work')) || '.', '') || ' Next:', '') into x
          from star_weeks b left join star_weeks o on o.code = b.code and o.area = b.area and o.week = v_old where b.code = c.cd and b.week = (select max(w.week) from star_weeks w where w.week <= p_day); t := t || x;
      end if;
      for a in select q.id, q.title, q.line from star_actions q where q.code = c.cd and q.ended_at is null and q.counts and q.role = 'manager' and q.state = 'open' and q.question is null order by q.size desc, q.id limit 3 loop
        x := E'\n' || chr(65 + n) || '. ' || a.title || '. ' || coalesce(a.line || '.', ''); if length(t || x || E'\n' || star_link(c.cd) || tail) > 290 then x := E'\n' || chr(65 + n) || '. ' || a.title || '.'; end if;
        exit when length(t || x || E'\n' || star_link(c.cd) || tail) > 290; n := n + 1; t := t || x; ids := ids || a.id; exit when v_month;
      end loop;
      if n > 0 then return query select case when v_month then 'monthly' else 'weekly' end, c.cd, 'manager'::text, case when n = 1 then replace(t, E'\nA. ', E'\n') else t end || E'\n' || star_link(c.cd) || tail, ids, case when v_month then 'First Monday of the month' else 'Every Monday there is something to do' end, (p_day + v_at) at time zone z, z; end if;
    end loop;
    select count(distinct q.code) filter (where q.kind = 'trim'), count(distinct q.code) filter (where q.kind <> 'trim'), coalesce(array_agg(q.id order by q.size desc), '{}') into n, m, ids from star_actions q where q.ended_at is null and q.counts and q.role = 'scheduler' and q.state = 'open' and q.question is null;
    if n + m > 0 then return query select 'weekly'::text, null::text, 'scheduler'::text, 'Schedules this week: ' || concat_ws(', ', case when n > 0 then 'trim hours at ' || n || case when n = 1 then ' store' else ' stores' end end, case when m > 0 then 'move overtime at ' || m end) || '. Start with ' || (select todo_and(array_agg(insight_name(q.code) order by q.s desc)) from (select q.code, max(q.size) s from star_actions q where q.id = any (ids) group by 1 order by 2 desc limit 3) q) || '. ' || star_link(null), ids, 'Every Monday there is something to do'::text, (p_day + v_at) at time zone home, home; end if;
  end if;
  -- yesterday
  if sched_holiday(y) is null and sched_holiday(y - 1) is null and sched_holiday(y - 7) is null then
    for c in select q.location_code cd, q.net, u.usual from ct_sales_day q cross join lateral (select percentile_cont(0.5) within group (order by p.net) usual, count(*) k from ct_sales_day p where p.location_code = q.location_code and p.day in (y - 7, y - 14, y - 21, y - 28) and p.net >= 100) u where q.day = y and q.net is not null and u.k >= 3 and u.usual >= 500 and q.net < 0.6 * u.usual loop
      z := star_tz(c.cd); return query select 'daily'::text, c.cd, 'manager'::text, insight_name(c.cd) || ': sales were ' || round((100 * (1 - c.net / c.usual))::numeric) || '% under a usual ' || to_char(y, 'FMDay') || ' yesterday. Was it open all day? ' || star_link(c.cd) || tail, '{}'::bigint[], 'Something broke: a day far under its usual'::text, (p_day + v_at) at time zone z, z;
    end loop;
  end if;
  if extract(isodow from y) between 2 and 4 then
    for c in select f.codes[1] cd, f.why w, f.usd from todo_found('overtime', p_day) f where split_part(f.why, ' ', 1)::numeric >= 15 and not exists (select 1 from star_outbox b where b.kind = 'daily' and b.code = f.codes[1] and b.day > p_day - 6) loop
      z := star_tz(c.cd); return query select 'daily'::text, c.cd, 'manager'::text, insight_name(c.cd) || ': ' || c.w || ' Move Friday and Saturday shifts to people under 40. ' || star_link(c.cd) || tail, '{}'::bigint[], 'Something broke: overtime past its usual week'::text, (p_day + v_at) at time zone z, z;
    end loop;
  end if;
  -- told, and no answer
  for a in select q.code cd, q.given_to, case when p_day - (q.waits_from at time zone home)::date = s.remind_days then 'r' when p_day - (q.waits_from at time zone home)::date = s.up_days then 'u' end step, array_agg(q.id order by q.size desc) ids, min(q.title) title, count(*) k, max(q.again) again from star_actions q where q.ended_at is null and q.state = 'open' and q.question is null and q.waits_from is not null and p_day - (q.waits_from at time zone home)::date in (s.remind_days, s.up_days) group by 1, 2, 3 loop
    z := star_tz(a.cd);
    if a.step = 'r' then return query select 'reminder'::text, a.cd, a.given_to, insight_name(a.cd) || ': still waiting for a word on "' || a.title || '"' || case when a.k > 1 then ' and ' || (a.k - 1) || ' more' else '' end || '. ' || star_link(a.cd) || tail, a.ids, 'No answer in ' || s.remind_days || ' days', (p_day + v_at) at time zone z, z;
    else return query select 'escalation'::text, a.cd, 'district'::text, insight_name(a.cd) || ': no answer in ' || s.up_days || ' days on "' || a.title || '"' || case when a.k > 1 then ' and ' || (a.k - 1) || ' more' else '' end || case when a.again > 0 then '. It was said done once and the number hadn''t moved' else '' end || '. Can you ask? ' || star_link(a.cd), a.ids, 'No answer in ' || s.up_days || ' days', (p_day + v_at) at time zone z, z; end if;
  end loop;
  if extract(isodow from p_day) = 1 then
    select count(*), count(distinct q.code), array_agg(q.id order by q.size desc) into n, m, ids from star_actions q where q.ended_at is null and q.state = 'open' and q.question is null and q.waits_from is not null and p_day - (q.waits_from at time zone home)::date >= s.owner_days;
    if n > 0 then return query select 'escalation'::text, null::text, 'owner'::text, n || case when n = 1 then ' thing at ' else ' things at ' end || m || case when m = 1 then ' store has' else ' stores have' end || ' had no answer for ' || s.owner_days || ' days: ' || (select string_agg(insight_name(q.code), ', ') from (select distinct q.code from star_actions q where q.id = any (ids) order by 1 limit 3) q) || '. ' || star_link(null), ids, 'No answer in ' || s.owner_days || ' days', (p_day + v_at) at time zone home, home; end if;
  end if;
end $fn$;
-- Puts a day's messages in the outbox, once. Held, every one of them, while the switch is off. The cap holds here too: past it only a store far under its usual day gets through
create or replace function public.star_queue(p_day date default null) returns int language plpgsql security definer set search_path to 'public' as $$
declare d date := coalesce(p_day, (now() at time zone 'America/Chicago')::date); n int; v_cap int := (select week_cap from star_settings where id = 1);
begin
  insert into star_outbox (kind, day, code, to_role, body, actions, because, due_at, tz) select q.kind, d, q.code, q.to_role, q.body, q.actions, q.because, q.due_at, q.tz from star_due(d) q
    where q.code is null or q.because like '%far under%' or (select count(*) from star_outbox b where b.code = q.code and b.to_role = q.to_role and b.day >= date_trunc('week', d)::date and b.day <= d) < v_cap on conflict do nothing;
  get diagnostics n = row_count; return n;
end $$;
-- For whoever sends one day: says a message went out, and starts the wait for an answer. While the switch is off the table refuses it, so this changes nothing
create or replace function public.star_sent(p_id bigint, p_via text) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o star_outbox;
begin
  if p_via not in ('text', 'email') then return '{"saved":false,"why":"shape"}'; end if;
  update star_outbox b set state = 'sent', sent_at = now(), via = p_via where b.id = p_id and b.state in ('waiting', 'held') returning * into o; if o.id is null then return '{"saved":false,"why":"gone"}'; end if;
  insert into star_log (action_id, via, what) select a.id, p_via, case o.kind when 'reminder' then 'Reminded' when 'escalation' then 'Went up to the ' || o.to_role else 'Told' end from star_actions a where a.id = any (o.actions) and a.ended_at is null;
  if o.kind in ('weekly', 'monthly') then update star_actions a set given_at = coalesce(a.given_at, now()), given_to = coalesce(a.given_to, o.to_role), given_how = coalesce(a.given_how, p_via), waits_from = coalesce(a.waits_from, now()) where a.id = any (o.actions) and a.ended_at is null; end if;
  return '{"saved":true}';
end $$;

-- What the pages read. Members only. A store: its plan. None: every store, the settings, what is waiting for the owner, and what was told and answered
create or replace function public.dunkin_superstar(p_store text default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb := star_plan(auth.uid(), p_store); me record;
begin
  if not coalesce((r->>'allowed')::boolean, false) or p_store is not null or r ? 'none' then return r; end if; select * into me from star_who(auth.uid());
  return r || jsonb_build_object('settings', (select to_jsonb(s) - 'id' - 'updated_by' from star_settings s where s.id = 1),
    'asks', (select coalesce(jsonb_agg(star_act(a, me.uid) order by a.updated_at desc), '[]') from star_actions a where a.ended_at is null and (a.state = 'cant' or a.question is not null) and (me.stores is null or a.code = any (me.stores))),
    'told', (select coalesce(jsonb_agg(star_act(a, me.uid) - 'log' order by a.waits_from), '[]') from star_actions a where a.ended_at is null and a.given_at is not null and (me.stores is null or a.code = any (me.stores))),
    'count', (select jsonb_build_object('open', count(*) filter (where a.ended_at is null and a.counts), 'given', count(*) filter (where a.given_at is not null), 'on', count(*) filter (where a.state = 'on' and a.ended_at is null), 'done', count(*) filter (where a.done_at is not null), 'moved', count(*) filter (where a.four->>'v' in ('there', 'moved')), 'still', count(*) filter (where a.again > 0 and a.four->>'v' = 'still')) from star_actions a where me.stores is null or a.code = any (me.stores)));
end $$;
-- The messages that would go out on the next Monday, and how many a week that is. Worked out as you look: nothing is queued by looking
create or replace function public.dunkin_star_messages() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me record; d date := (now() at time zone 'America/Chicago')::date; mon date;
begin
  select * into me from star_who(auth.uid()); if me.uid is null then return '{"allowed":false}'; end if; mon := date_trunc('week', d + 6)::date;
  return jsonb_build_object('allowed', true, 'sending', (select s.sending from star_settings s where s.id = 1), 'monday', mon, 'today', d, 'rows', (select coalesce(jsonb_agg(jsonb_build_object('kind', q.kind, 'code', q.code, 'to', q.to_role, 'body', q.body, 'n', cardinality(q.actions), 'because', q.because, 'at', q.due_at, 'tz', q.tz) order by q.code nulls first), '[]') from star_due(mon) q where (me.stores is null or q.code = any (me.stores)) and q.kind <> 'daily'),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('kind', q.kind, 'code', q.code, 'to', q.to_role, 'body', q.body, 'because', q.because, 'at', q.due_at, 'tz', q.tz)), '[]') from star_due(d) q where q.kind = 'daily' and (me.stores is null or q.code = any (me.stores))),
    'held', (select count(*) from star_outbox b where b.state = 'held' and (me.stores is null or b.code = any (me.stores))), 'sent', (select count(*) from star_outbox b where b.sent_at is not null));
end $$;
-- How long before a reminder and before it goes up, and the quiet hours. An owner only. The sending switch is not among them
create or replace function public.dunkin_star_settings_save(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me record; o star_settings; n star_settings; k text;
begin
  select * into me from star_who(auth.uid()); if me.uid is null then return '{"allowed":false}'; end if; if me.role <> 'owner' then return '{"allowed":true,"saved":false,"why":"owner"}'; end if;
  if jsonb_typeof(p) is distinct from 'object' then return '{"allowed":true,"saved":false,"why":"shape"}'; end if; for k in select jsonb_object_keys(p) loop if k not in ('remind_days', 'up_days', 'owner_days', 'quiet_from', 'quiet_to') then return '{"allowed":true,"saved":false,"why":"shape"}'; end if; end loop;
  select * into o from star_settings where id = 1 for update; n := o;
  begin
    n.remind_days := coalesce((p->>'remind_days')::int, o.remind_days); n.up_days := coalesce((p->>'up_days')::int, o.up_days); n.owner_days := coalesce((p->>'owner_days')::int, o.owner_days); n.quiet_from := coalesce((p->>'quiet_from')::time, o.quiet_from); n.quiet_to := coalesce((p->>'quiet_to')::time, o.quiet_to);
    update star_settings s set remind_days = n.remind_days, up_days = n.up_days, owner_days = n.owner_days, quiet_from = n.quiet_from, quiet_to = n.quiet_to, updated_at = now(), updated_by = me.uid where s.id = 1;
  exception when others then return '{"allowed":true,"saved":false,"why":"order"}'; end;
  insert into star_settings_log (by, was, became) values (me.uid, to_jsonb(o), to_jsonb(n)); return '{"allowed":true,"saved":true}';
end $$;
do $$ declare f text; begin foreach f in array array['star_word(text)', 'star_link(text)', 'star_act(public.star_actions, uuid)', 'star_plan(uuid, text)', 'star_due(date)', 'star_queue(date)', 'star_sent(bigint, text)', 'dunkin_superstar(text)', 'dunkin_star_messages()', 'dunkin_star_settings_save(jsonb)'] loop execute format('revoke all on function public.%s from public, anon, authenticated; grant execute on function public.%s to service_role', f, f); end loop; end $$;
grant execute on function public.dunkin_superstar(text), public.dunkin_star_messages(), public.dunkin_star_settings_save(jsonb) to authenticated;
