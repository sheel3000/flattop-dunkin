-- Google reviews for any stretch of days, beside the one before and the one a year before. Counts only: no words from a review leave this function.
-- Two days match when they are as far into their own stretch, as in dunkin_period, so November's 30 days meet the first 30 of December.
-- A store counts in a comparison when its reviews on file reach back over both stretches and it traded in both ($100 or more on a day of each).
--   stores: [store, its reviews cover the stretch, fair beside the stretch before, fair beside the year before, last read on]
--   rows:   [store, which, one star .. five stars, answered on Google, 1 to 3 stars answered]. which: c the stretch, p before, y a year before; cp and cy the days of c that match them, only when that is fewer days
--   topics: [store, topic, in 1 to 3 star reviews: c, cp, p, cy, y; in 4 and 5 star reviews: the same five]
--   series: [the day, or the Monday, or the month; store; one star .. five stars]
create or replace function public.dunkin_reviews_span(p_from date, p_to date, p_prev_from date default null, p_prev_to date default null, p_year_from date default null, p_year_to date default null) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare g text := case when p_to - p_from > 180 then 'month' when p_to - p_from > 34 then 'week' else 'day' end; pn integer; yn integer;
begin
  if auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then return jsonb_build_object('allowed', true, 'error', 'dates'); end if;
  pn := least(p_to - p_from, p_prev_to - p_prev_from); yn := least(p_to - p_from, p_year_to - p_year_from);   -- the last matching day, counted from the first
  return (with pl as materialized (select p.code, coalesce(p.whole, false) whole, (p.covered_from at time zone 'America/Chicago')::date since, (p.last_read_at at time zone 'America/Chicago')::date read_on from public.gr_places p where p.place_id is not null and not p.closed and p.last_read_at is not null),
    w as (select least(p_from, p_prev_from, p_year_from) a, greatest(p_to, p_prev_to, p_year_to) z),
    r as materialized (select x.code, x.stars, x.topics, x.reply is not null done, d.day, d.day >= p_from and d.day <= p_to c, coalesce(d.day >= p_from and d.day <= p_from + pn, false) cp, coalesce(d.day >= p_prev_from and d.day <= p_prev_from + pn, false) p,
          coalesce(d.day >= p_from and d.day <= p_from + yn, false) cy, coalesce(d.day >= p_year_from and d.day <= p_year_from + yn, false) y
        from public.gr_reviews x join pl on pl.code = x.code cross join w cross join lateral (select (x.reviewed_at at time zone 'America/Chicago')::date as day) d
        where x.gone_at is null and x.reviewed_at >= (w.a - 1)::timestamptz and x.reviewed_at < (w.z + 2)::timestamptz and d.day >= w.a and d.day <= w.z),
    k as (select r.code, v.k, r.stars, r.done from r cross join lateral (values ('c', r.c), ('cp', r.cp and pn < p_to - p_from), ('p', r.p), ('cy', r.cy and yn < p_to - p_from), ('y', r.y)) v(k, yes) where v.yes),
    tr as (select s.location_code code, coalesce(bool_or(s.day >= p_from and s.day <= p_to), false) c, coalesce(bool_or(s.day >= p_prev_from and s.day <= p_prev_to), false) p, coalesce(bool_or(s.day >= p_year_from and s.day <= p_year_to), false) y
        from public.ct_sales_day s where s.net >= 100 and ((s.day >= p_from and s.day <= p_to) or (s.day >= p_prev_from and s.day <= p_prev_to) or (s.day >= p_year_from and s.day <= p_year_to)) group by 1)
    select jsonb_build_object('allowed', true, 'from', p_from, 'to', p_to, 'grain', g, 'read_to', (select min(pl.read_on) from pl),
      'stores', (select coalesce(jsonb_agg(jsonb_build_array(pl.code, pl.whole or pl.since < p_from, (pl.whole or pl.since < p_prev_from) and coalesce(tr.c and tr.p, false), (pl.whole or pl.since < p_year_from) and coalesce(tr.c and tr.y, false), pl.read_on) order by pl.code), '[]') from pl left join tr on tr.code = pl.code),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.k, q.a, q.b, q.c, q.d, q.e, q.f, q.g) order by q.code, q.k), '[]') from (select k.code, k.k, count(*) filter (where k.stars = 1) a, count(*) filter (where k.stars = 2) b, count(*) filter (where k.stars = 3) c, count(*) filter (where k.stars = 4) d, count(*) filter (where k.stars = 5) e, count(*) filter (where k.done) f, count(*) filter (where k.done and k.stars <= 3) g from k group by 1, 2) q),
      'topics', (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.t, q.l1, q.l2, q.l3, q.l4, q.l5, q.h1, q.h2, q.h3, q.h4, q.h5) order by q.code, q.t), '[]') from (select r.code, t.t,
          count(*) filter (where r.stars <= 3 and r.c) l1, count(*) filter (where r.stars <= 3 and r.cp) l2, count(*) filter (where r.stars <= 3 and r.p) l3, count(*) filter (where r.stars <= 3 and r.cy) l4, count(*) filter (where r.stars <= 3 and r.y) l5,
          count(*) filter (where r.stars > 3 and r.c) h1, count(*) filter (where r.stars > 3 and r.cp) h2, count(*) filter (where r.stars > 3 and r.p) h3, count(*) filter (where r.stars > 3 and r.cy) h4, count(*) filter (where r.stars > 3 and r.y) h5
          from r cross join lateral unnest(r.topics) t(t) group by 1, 2) q),
      'series', (select coalesce(jsonb_agg(jsonb_build_array(q.b, q.code, q.s1, q.s2, q.s3, q.s4, q.s5) order by q.b, q.code), '[]') from (select date_trunc(g, r.day)::date b, r.code, count(*) filter (where r.stars = 1) s1, count(*) filter (where r.stars = 2) s2, count(*) filter (where r.stars = 3) s3, count(*) filter (where r.stars = 4) s4, count(*) filter (where r.stars = 5) s5 from r where r.c group by 1, 2) q)));
end $$;
revoke all on function public.dunkin_reviews_span(date, date, date, date, date, date) from public, anon;
grant execute on function public.dunkin_reviews_span(date, date, date, date, date, date) to authenticated, service_role;

-- dunkin_review_list between two days: the same answer, rules and order, with p_from and p_to in place of "the last so many days".
create or replace function public.dunkin_review_list_days(p_from date, p_to date, p_codes text[] default null, p_stars integer[] default null, p_topic text default null, p_state text default 'all', p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.members m where m.user_id = auth.uid()) then return jsonb_build_object('allowed', false); end if;
  return (with r as (
      select x.*, w.note as w_note, w.draft as w_draft, w.updated_at as w_at, w.updated_by as w_by, case when x.reply is not null then 'answered' else coalesce(w.state, 'new') end as st
      from public.gr_reviews x join public.gr_places p on p.code = x.code and not p.closed left join public.gr_work w on w.review_id = x.review_id
      where (p_codes is null or x.code = any (p_codes)) and (p_stars is null or x.stars = any (p_stars))
        and (p_topic is null or p_topic = any (x.topics) or (p_topic = 'other' and x.body is not null and cardinality(x.topics) = 0))
        and (x.reviewed_at at time zone 'America/Chicago')::date >= p_from and (x.reviewed_at at time zone 'America/Chicago')::date <= p_to),
    f as (select * from r where case p_state when 'all' then r.gone_at is null when 'gone' then r.gone_at is not null when 'waiting' then r.gone_at is null and r.st in ('new', 'drafted') else r.gone_at is null and r.st = p_state end),
    pg as (select * from f order by f.reviewed_at desc, f.review_id limit least(greatest(coalesce(p_limit, 20), 1), 100))
    select jsonb_build_object('allowed', true, 'total', (select count(*) from f),
      'counts', (select jsonb_build_object('all', count(*) filter (where r.gone_at is null), 'new', count(*) filter (where r.gone_at is null and r.st = 'new'), 'drafted', count(*) filter (where r.gone_at is null and r.st = 'drafted'), 'answered', count(*) filter (where r.gone_at is null and r.st = 'answered'), 'no reply', count(*) filter (where r.gone_at is null and r.st = 'no reply'), 'gone', count(*) filter (where r.gone_at is not null)) from r),
      'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.review_id, 'code', pg.code, 'stars', pg.stars, 'body', coalesce(pg.body_en, pg.body), 'translated', pg.body_en is not null, 'at', pg.reviewed_at, 'who', pg.reviewer, 'link', pg.link, 'photos', pg.photos,
          'topics', to_jsonb(pg.topics), 'reply', pg.reply, 'reply_at', coalesce(pg.reply_at, pg.reply_seen_at), 'reply_when', pg.reply_when, 'gone', pg.gone_at, 'state', pg.st, 'by_google', pg.reply is not null, 'note', pg.w_note, 'draft', pg.w_draft, 'changed', pg.w_at,
          'by', case when pg.w_by is null then null when pg.w_by = auth.uid() then 'you' else coalesce((select split_part(u.email, '@', 1) from auth.users u where u.id = pg.w_by), 'another member') end) order by pg.reviewed_at desc, pg.review_id), '[]') from pg)));
end $$;
revoke all on function public.dunkin_review_list_days(date, date, text[], integer[], text, text, integer) from public, anon;
grant execute on function public.dunkin_review_list_days(date, date, text[], integer[], text, text, integer) to authenticated, service_role;
