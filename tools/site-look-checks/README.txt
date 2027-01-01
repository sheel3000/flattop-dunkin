How a site-look change is shown to leave old requests alone.
  KERNEL_API_KEY=x SUPABASE_URL=http://db.local SUPABASE_SERVICE_ROLE_KEY=k deno run -A harness.ts <old index.ts> <new index.ts> <cases.json>
Kernel, the database and the network are stand-ins: nothing leaves the machine. For each request in the cases file both versions are
asked, and the page code each would run, the time allowed, the browser options and the answer are compared.
cases_same_v16.json: requests that do not use the version 16 choices (or use them wrongly): every one must come out identical.
cases_new_v16.json: requests that use them: every one must come out different.
Version 16 (Jan 1, 2027) against version 15: 421 recorded requests identical, 20 of 20 in cases_same_v16 identical, 8 of 8 in cases_new_v16 different.
The store and invoice numbers in the cases are made up.
Version 17 (Jan 1, 2027) against version 16: 421 recorded requests identical, the 28 version 16 cases identical (its choices behave as before),
10 of 10 in cases_same_v17 identical, 3 of 3 in cases_new_v17 different. Against version 15: 421 identical.
Version 18 (Jan 1, 2027) against version 17: 421 recorded requests identical, the 41 cases of versions 16 and 17 identical (their
choices behave as before), 13 of 13 in cases_same_v18 identical (no span, or span written wrongly, outside ask_again, or on another
site), 4 of 4 in cases_new_v18 different. Against version 15: 421 identical. cases_gone_v18: with span, a range that is too long,
backwards or not on the calendar is left out, and the page code is then the same as for a request with no usable date (no ask_again).
The lines of the guard are the same in both files; the change is five places: the notes, the list of choices, two lines of the
ask_again page code and the two lines that read the choice.
Version 19 (live as number 20): the busy lock for Oracle and the gate (x-night-gate). harness19.ts compares it with version 18 on every case
file given and plays four scenes (a second request while one is in flight, a lock left behind, an error inside a look, the longest
lock). Result Jan 1, 2027: 479 of 479 identical apart from the lock calls; 177 Oracle requests locked before and after; busy, database
down or lock function missing: none of the 177 touches Oracle. Run: KERNEL_API_KEY=x SUPABASE_URL=http://db.local
SUPABASE_SERVICE_ROLE_KEY=k deno run -A harness19.ts <v18> <v19> <cases.json> ...
