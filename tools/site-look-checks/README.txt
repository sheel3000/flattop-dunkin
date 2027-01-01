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
