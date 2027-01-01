-- Checks for the reviews functions. Everything happens in one transaction that is rolled back. Every review here is made up.
-- Run against a database that has the three reviews migrations: psql -v ON_ERROR_STOP=1 -f supabase/checks/reviews.sql
begin;
do $t$
declare me uuid := gen_random_uuid(); j jsonb; r jsonb; seen timestamptz; i integer;
  mk constant text := $$select jsonb_agg(jsonb_build_object('id', 'zz' || g, 'stars', 1 + g %% 5, 'body', case when g %% 5 = 0 then 'They got my order wrong and were so rude' else 'Great coffee' end, 'at', now() - g * interval '1 day')) from generate_series(%s, %s) g$$;
begin
  -- not a member: nothing, from every function
  perform set_config('request.jwt.claims', jsonb_build_object('sub', me, 'role', 'authenticated')::text, true);
  assert public.dunkin_reviews('overview') = '{"allowed": false}' and public.dunkin_review_list() = '{"allowed": false}' and public.dunkin_review_save('zz1', 'answered') = '{"allowed": false}' and public.dunkin_review_history('zz1') = '{"allowed": false}', 'a stranger got in';
  insert into public.members (user_id) values (me);
  insert into public.gr_places (code, place_id, how, proof) values ('999999', 'zz-place', 'store number', 'made up');
  -- the first reading
  execute format(mk, 1, 10) into j; r := public.gr_ingest('999999', j, 3.4, 10, now() - interval '3 days');
  assert (r->>'new')::int = 10 and (r->>'gone')::int = 0, 'first reading ' || r;
  assert (select topics from public.gr_reviews where review_id = 'zz5') = array['people', 'order'], 'topics of a low review';
  assert (select topics from public.gr_reviews where review_id = 'zz3') = array['drink'], 'topics of a high review';
  -- the same again changes nothing
  r := public.gr_ingest('999999', j, 3.4, 10, now() - interval '2 days'); assert (r->>'new')::int = 0 and (r->>'gone')::int = 0, 'second reading ' || r;
  -- one leaves, one gains a reply, one is new
  j := (select jsonb_agg(case when e->>'id' = 'zz5' then e || '{"reply": "Sorry about that"}' else e end) from jsonb_array_elements(j) e where e->>'id' <> 'zz3') || jsonb_build_array(jsonb_build_object('id', 'zz0', 'stars', 2, 'at', now()));
  r := public.gr_ingest('999999', j, 3.3, 10, now());
  assert (r->>'new')::int = 1 and (r->>'gone')::int = 1 and (r->>'new_replies')::int = 1, 'third reading ' || r;
  assert (select gone_at is not null from public.gr_reviews where review_id = 'zz3') and (select reply_seen_at is not null from public.gr_reviews where review_id = 'zz5'), 'gone and reply dates';
  -- it comes back
  execute format(mk, 1, 10) into j; r := public.gr_ingest('999999', j || jsonb_build_array(jsonb_build_object('id', 'zz0', 'stars', 2, 'at', now())), 3.3, 11, now());
  assert (r->>'back')::int = 1 and (select gone_at is null from public.gr_reviews where review_id = 'zz3'), 'back again ' || r;
  -- an empty answer, and one with most reviews missing, mark nothing as gone
  r := public.gr_ingest('999999', '[]', null, null, now()); assert r->>'ok' = 'false', 'empty ' || r;
  execute format(mk, 1, 2) into j; r := public.gr_ingest('999999', j, 3.3, 11, now()); assert (r->>'gone')::int = 0 and r->>'note' is not null, 'bad answer ' || r;
  -- full pages: only what is newer than the oldest one in the answer can be missing
  insert into public.gr_places (code, place_id, how, proof) values ('999998', 'zz-place2', 'store number', 'made up');
  execute replace(format(mk, 101, 200), '''zz''', '''yy''') into j; perform public.gr_ingest('999998', j, 3, 400, now() - interval '3 days');
  execute replace(format(mk, 99, 198), '''zz''', '''yy''') into j; r := public.gr_ingest('999998', j, 3, 402, now()); assert (r->>'new')::int = 2 and (r->>'gone')::int = 0, 'older than the page is not gone ' || r;
  -- a rating a day
  assert (select count(*) from public.gr_ratings where code = '999999') in (3, 4), 'ratings by day';
  -- the states
  r := public.dunkin_review_save('zz2', 'drafted', null, null); assert r->>'why' = 'no draft', 'a draft needs words';
  r := public.dunkin_review_save('zz2', 'drafted', ' ask the store ', 'Thank you'); assert (r->>'saved')::boolean and r->>'note' = 'ask the store', 'draft ' || r; seen := (r->>'changed')::timestamptz;
  r := public.dunkin_review_save('zz2', 'answered', null, 'Thank you', seen - interval '1 minute'); assert r->>'why' = 'changed' and r->>'state' = 'drafted', 'someone else was first ' || r;
  r := public.dunkin_review_save('zz2', 'answered', null, 'Thank you'); assert r->>'why' = 'changed', 'no seen date on a row that exists';
  r := public.dunkin_review_save('zz2', 'answered', null, 'Thank you', seen); assert (r->>'saved')::boolean, 'answered ' || r; seen := (r->>'changed')::timestamptz;
  r := public.dunkin_review_save('zz2', 'answered', null, 'Thank you', seen); assert (r->>'same')::boolean and (select count(*) from public.gr_work_log where review_id = 'zz2') = 2, 'the same again is not logged';
  r := public.dunkin_review_save('zz2', 'done'); assert r->>'why' = 'state', 'unknown state'; r := public.dunkin_review_save('nope', 'answered'); assert r->>'why' = 'review', 'unknown review';
  r := public.dunkin_review_save('zz2', 'answered', repeat('x', 1001), null, seen); assert r->>'why' = 'too long', 'long note';
  update public.gr_reviews set reply = 'Sorry' where review_id = 'zz4'; r := public.dunkin_review_save('zz4', 'no reply'); assert r->>'why' = 'google has a reply', 'Google comes first ' || r;
  assert jsonb_array_length(public.dunkin_review_history('zz2')->'rows') = 2 and public.dunkin_review_history('zz2')#>>'{rows,0,by}' = 'you', 'history';
  -- the list
  r := public.dunkin_review_list(array['999999'], null, null, 'waiting'); assert not exists (select 1 from jsonb_array_elements(r->'rows') e where e->>'id' in ('zz2', 'zz4')), 'answered ones are not waiting';
  assert (public.dunkin_review_list(array['999999'], array[1, 2], null, 'all')->>'total')::int = (select count(*) from public.gr_reviews where code = '999999' and stars <= 2 and gone_at is null), 'by stars';
  assert (public.dunkin_review_list(array['999999'], null, 'order', 'all')->>'total')::int = 2, 'by topic';
  assert public.dunkin_review_list(array['999999'], null, null, 'answered', null, false, 5, 0)->'counts'->>'answered' = '2', 'counts';
  -- the overview adds up to what is in the table
  r := public.dunkin_reviews('overview'); assert (r->>'allowed')::boolean and jsonb_array_length(r->'stores') >= 2, 'overview';
  assert (public.dunkin_reviews('store', '999999')->>'rating')::numeric = 3.3, 'one store'; assert public.dunkin_reviews('store', '000001')->>'listed' = 'false', 'a store with no listing';
  -- closed stores are in nothing
  update public.gr_places set closed = true where code = '999998'; assert not exists (select 1 from jsonb_array_elements(public.dunkin_reviews('overview')->'stores') e where e->>'code' = '999998'), 'closed';
  -- whose turn: never more than a third, and nobody read in the last 60 hours
  assert (select count(*) from public.gr_due()) <= (select ceil(count(*) / 3.0) from public.gr_places where place_id is not null and not closed), 'a third'; assert not exists (select 1 from public.gr_due() where code = '999999'), 'read today';
  -- nobody outside can run them
  assert not has_function_privilege('anon', 'public.dunkin_reviews(text, text)', 'execute') and not has_function_privilege('anon', 'public.dunkin_review_save(text, text, text, text, timestamptz)', 'execute') and not has_function_privilege('authenticated', 'public.gr_ingest(text, jsonb, numeric, integer, timestamptz)', 'execute') and not has_function_privilege('authenticated', 'public.gr_read_now(boolean)', 'execute') and not has_table_privilege('authenticated', 'public.gr_reviews', 'select'), 'grants';
  assert not (select active from cron.job where jobname = 'reviews-read'), 'the timer must be off';
  raise notice 'reviews checks: all good';
end
$t$;
rollback;
