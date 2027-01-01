-- Loading older Supplyit months by hand, through night_call (the only way to site-look since Jan 1, 2027). The same rules as the loader
-- script that read May 2025 to December 2026. Additive: one table, two functions, none of them open to app users. NO TIMER: nothing is sent
-- until somebody runs  select public.sup_load_next();  and each run sends at most one request.
--   sup_load_step   the list: for every two stores a "check" (nothing kept), then a "load" (order lines and invoices, kept in raw_pulls)
--   sup_load_next   judges the answer that is in, and only when it is "ok" sends the next step. An answer that is not in yet: says so,
--                   sends nothing. Anything but "ok" stops the list for good (a 403 included): no retry.
--   sup_load_judge  the rules for one answer. Reads only what it is given.
create table if not exists public.sup_load_step (
  id bigint generated always as identity primary key, label text not null, frm text not null, upto text not null, kind text not null check (kind in ('check', 'load')),
  stores text[] not null, expect text, request_id bigint, sent_at timestamptz, done_at timestamptz, outcome text, got jsonb);
comment on column public.sup_load_step.expect is 'check: the store the site must show as current when the look opens; empty = no store chosen yet';
alter table public.sup_load_step enable row level security;
revoke all on table public.sup_load_step from public, anon, authenticated;

create or replace function public.sup_load_judge(p_kind text, p_stores text[], p_expect text, p_label text, p_frm text, p_upto text, p jsonb) returns jsonb language plpgsql immutable set search_path to 'public' as $$
declare v_sets jsonb; s jsonb; st text; pg jsonb; nm text; cur text; codes text[]; o jsonb; v jsonb; ko text; kv text; got jsonb := '{}'; d1 text; d2 text; nb text; x text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('outcome', 'bad answer'); end if;
  if coalesce(p->>'error', '') <> '' then return jsonb_build_object('outcome', 'error: ' || left(regexp_replace(p->>'error', '\S+@\S+', '(email)', 'g'), 200)); end if;
  x := coalesce(p->'result'->>'stopped', p->>'stopped', ''); if x <> '' then return jsonb_build_object('outcome', 'stopped by the site: ' || left(x, 200)); end if;
  v_sets := coalesce(p->'result'->'sets', p->'sets', '[]'); if jsonb_typeof(v_sets) <> 'array' then return jsonb_build_object('outcome', 'bad answer'); end if;
  for s in select * from jsonb_array_elements(v_sets) loop
    x := case when jsonb_typeof(s->'posted') = 'object' then concat_ws(' ', s->'posted'->>'status', left(s->'posted'->>'text', 120)) else coalesce(s->>'posted', '') end;
    if x ~ '^(401|403|407|429|5\d\d) ' or x || ' ' || coalesce(s->>'err', '') ~* 'captcha|too many requests|rate limit|access denied|forbidden|not authorized|temporarily blocked' then
      return jsonb_build_object('outcome', 'pushback at ' || coalesce(s->>'option', '?') || ': ' || left(regexp_replace(x, '\S+@\S+', '(email)', 'g'), 200)); end if;
  end loop;
  if p_kind = 'check' then
    pg := p->'result'->'out'->0->'page'; if pg is null then return jsonb_build_object('outcome', 'no page'); end if;
    x := ltrim(coalesce(pg->>'outline', '')); nm := '(not found)';   -- "Unified CML <store> Account Console ..."
    if x like 'Unified CML%Account Console%' then nm := regexp_replace(split_part(substr(x, 12), 'Account Console', 1), '\s', '', 'g'); end if;
    if nm = '' then cur := ''; else
      select string_agg(distinct substring(m from '\((\d{6})\)\s*$'), ',') into cur from jsonb_array_elements_text(pg->'menu') m where m ~ '\(\d{6}\)\s*$' and regexp_replace(regexp_replace(m, '\(\d{6}\)\s*$', ''), '\s', '', 'g') = nm;
      cur := coalesce(cur, 'name not in the list'); end if;
    if cur is distinct from coalesce(p_expect, '') then return jsonb_build_object('outcome', 'current store at open was ' || coalesce(nullif(cur, ''), 'none') || ', expected ' || coalesce(nullif(p_expect, ''), 'none')); end if;
    foreach st in array p_stores loop
      if (select count(*) from jsonb_array_elements(v_sets) e where e->>'option' = '~(' || st || ')') <> 1 then return jsonb_build_object('outcome', st || ': page not read'); end if;
      select e into s from jsonb_array_elements(v_sets) e where e->>'option' = '~(' || st || ')';
      if coalesce(s->>'err', '') <> '' then return jsonb_build_object('outcome', st || ': page not read: ' || left(s->>'err', 120)); end if;
      -- only our own stores count: the page can hold other six-digit numbers in brackets
      select array_agg(distinct m[1]) into codes from regexp_matches(coalesce(s->>'outline', ''), '\((\d{6})\)', 'g') m where exists (select 1 from jsonb_array_elements_text(pg->'menu') e where e like '%(' || m[1] || ')%');
      if codes is distinct from array[st] then return jsonb_build_object('outcome', 'after choosing ' || st || ' the export page names ' || coalesce(array_to_string(codes, ','), 'none')); end if;
    end loop;
    return jsonb_build_object('outcome', 'ok', 'at_open', cur);
  end if;
  if p->>'kept' is distinct from p_label then return jsonb_build_object('outcome', 'not kept: ' || left(coalesce(p->>'kept', 'nothing said'), 120)); end if;
  d1 := to_char(to_date(p_frm, 'MM/DD/YYYY'), 'FMMM/FMDD/YYYY'); d2 := to_char(to_date(p_upto, 'MM/DD/YYYY'), 'FMMM/FMDD/YYYY');
  foreach st in array p_stores loop
    if (select count(*) from jsonb_array_elements(v_sets) e where e->>'option' = '~(' || st || ')') <> 2 then return jsonb_build_object('outcome', st || ': not two exports', 'got', got); end if;
    select e into o from jsonb_array_elements(v_sets) e where e->>'option' = '~(' || st || ')' and e->>'url' like '%ExportOrders%';
    select e into v from jsonb_array_elements(v_sets) e where e->>'option' = '~(' || st || ')' and e->>'url' like '%ExportInvoices%';
    if o is null or v is null then return jsonb_build_object('outcome', st || ': an export is missing', 'got', got); end if;
    foreach s in array array[o, v] loop
      nb := coalesce(s->>'note', '');
      if nb !~ ('StartDate was [^;"]* now ' || d1 || '; EndDate was [^;"]* now ' || d2 || '"') then return jsonb_build_object('outcome', st || ': dates not set: ' || left(nb, 200), 'got', got); end if;
    end loop;
    ko := case when o->>'posted' like '200 text/csv%' then 'csv' when o->>'posted' like '200 text/html%' then 'page' else 'other' end;
    kv := case when v->>'posted' like '200 text/csv%' then 'csv' when v->>'posted' like '200 text/html%' then 'page' else 'other' end;
    if ko <> kv or ko = 'other' then return jsonb_build_object('outcome', st || ': mixed answer, orders ' || ko || ', invoices ' || kv, 'got', got); end if;
    if (o->>'rows')::int >= 12000 or (v->>'rows')::int >= 12000 then return jsonb_build_object('outcome', st || ': reached the row cap', 'got', got); end if;
    got := got || jsonb_build_object(st, case when ko = 'csv' then jsonb_build_array((o->>'rows')::int, (v->>'rows')::int) else '"nothing"'::jsonb end);
  end loop;
  return jsonb_build_object('outcome', 'ok', 'got', got);
end $$;
revoke all on function public.sup_load_judge(text, text[], text, text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.sup_load_next() returns jsonb language plpgsql set search_path to 'public' as $$
declare c sup_load_step; n sup_load_step; r record; j jsonb; a jsonb; b jsonb; v_clock time := (now() at time zone 'America/Chicago')::time; u text := 'https://app.supplyit.com'; rid bigint; labels jsonb; rows8 int;
begin
  if not pg_try_advisory_xact_lock(hashtext('sup_load_next')) then return jsonb_build_object('say', 'another run is at it'); end if;
  select * into c from sup_load_step where sent_at is not null and done_at is null order by id limit 1;
  if c.id is not null then
    select h.status_code, h.timed_out, h.error_msg, h.content into r from net._http_response h where h.id = c.request_id;
    if not found then
      return jsonb_build_object('say', 'no answer yet', 'step', c.id, 'seconds', round(extract(epoch from now() - c.sent_at)), 'left', (select count(*) from sup_load_step where sent_at is null)); end if;
    if r.timed_out or r.error_msg is not null or r.status_code is distinct from 200 then a := jsonb_build_object('outcome', 'the reader answered ' || coalesce(r.status_code::text, left(coalesce(r.error_msg, 'timed out'), 120)));
    else begin j := r.content::jsonb; exception when others then j := null; end; a := sup_load_judge(c.kind, c.stores, c.expect, c.label, c.frm, c.upto, j); end if;
    update sup_load_step set done_at = now(), outcome = a->>'outcome', got = a->'got' where id = c.id;
  end if;
  select * into n from sup_load_step where outcome is not null and outcome <> 'ok' order by id limit 1;
  if n.id is not null then return jsonb_build_object('say', 'STOPPED', 'step', n.id, 'kind', n.kind, 'stores', n.stores, 'why', n.outcome, 'got', n.got); end if;
  -- eight stores in a row with nothing at the start of a range: the site has nothing that far back
  select count(*) filter (where e.value = '"nothing"') into rows8 from (select id, got from sup_load_step where label = (select label from sup_load_step where done_at is not null order by id desc limit 1) and kind = 'load' and outcome = 'ok' order by id limit 4) q, jsonb_each(q.got) e;
  if rows8 >= 8 then return jsonb_build_object('say', 'NOTHING THERE'); end if;
  if v_clock between '05:45' and '07:45' then return jsonb_build_object('say', 'morning reads are on: not sending'); end if;
  select * into n from sup_load_step where sent_at is null order by id limit 1;
  if n.id is null then return jsonb_build_object('say', 'DONE', 'last', a); end if;
  select jsonb_agg('~(' || z || ')' order by o) into labels from unnest(n.stores) with ordinality q(z, o);
  b := jsonb_build_object('site', 'supplyit', 'mode', 'explore', 'urls', jsonb_build_array(u || '/Access/Home/Relocate'), 'each_click', jsonb_build_object('start', u || '/Access/Home/Relocate', 'labels', labels));
  if n.kind = 'check' then b := b || jsonb_build_object('more_urls', jsonb_build_array(u || '/Location/Exchange/ExportOrders'), 'rows', 3);
  else b := b || jsonb_build_object('keep', n.label, 'more_urls', jsonb_build_array(u || '/Location/Exchange/ExportOrders', u || '/Location/Exchange/ExportInvoices'),
    'pick_option', jsonb_build_object('DateRangeList.SelectedOptionValue', 'Custom'), 'date_boxes', jsonb_build_object('DateRangeList.DoubleTextBox.StartDate', n.frm, 'DateRangeList.DoubleTextBox.EndDate', n.upto),
    'set_checks', jsonb_build_object('WithDetails', 'on'), 'press', 'Build Report', 'post_form', true, 'rows', 12000); end if;
  rid := night_call('site-look', b, 170000);
  update sup_load_step set request_id = rid, sent_at = now() where id = n.id;
  return jsonb_build_object('say', 'sent', 'step', n.id, 'kind', n.kind, 'stores', n.stores, 'label', n.label, 'before', a, 'left', (select count(*) from sup_load_step where sent_at is null));
end $$;
revoke all on function public.sup_load_next() from public, anon, authenticated;
