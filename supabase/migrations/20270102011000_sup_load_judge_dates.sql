-- sup_load_judge: the two date boxes may be set in either order. A jsonb request sorts its names, so through night_call the end date is set
-- before the start date; the first version wanted the start first and refused a good answer. Each must still end on its own day, with no
-- "NOT", "ended as" or "no such box" in the note. Nothing else is changed.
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
      if nb !~ ('StartDate was [^;"]* now ' || d1 || '[;"]') or nb !~ ('EndDate was [^;"]* now ' || d2 || '[;"]') or nb ~ 'NOT |ended as|no such box|no calendar|not offered|not reached|stops at' then return jsonb_build_object('outcome', st || ': dates not set: ' || left(nb, 200), 'got', got); end if;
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
