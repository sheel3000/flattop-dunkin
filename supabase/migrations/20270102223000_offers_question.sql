-- One question only the owner can settle, for Find money > Questions. Adding it twice changes nothing.
insert into public.store_questions (seed, kind, stores, question, why, live) values
  ('offers-sit-out', 'offers', '{}', 'Which offers can a store sit out, and could half the stores go four weeks without the meal deal?', 'Every store runs the same offers on the same days, so nobody can tell whether the meal deals bring visits. They took $4.03 million off menu prices in 2026. Half the stores against the other half would show a change of about 2% in visits.', null)
on conflict (seed) do nothing;
