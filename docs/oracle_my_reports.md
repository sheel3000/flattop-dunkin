# Oracle MICROS reports: what each gives and how it is read

Read between Dec 31, 2026 and Jan 1, 2027 through `site-look` (read-only). No dollar figures here: the numbers are in the database.
The full library (420 reports, 262 open to this login) is listed by name in `oracle_reports.md`.

## How a report is asked for

- A report opens by address, no clicks: `/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup=<report id>`.
  The page then runs the report itself for its default date (today so far, which Oracle calls Most Recent) and all stores.
- Another day is asked with `ask_again`: the page's own request is sent again with only the business date changed.
  **The date must be sent as a plain calendar date: `"type": 1, "system": ""`.** If the named period is left in place
  (Most Recent, Yesterday, Year to Date ...) Oracle ignores the date and answers for the named period. That is also how a named
  range can be asked on purpose (`"type": 3, "system": "Currentyear"`).
- One store: `"locations": ["<Oracle location number>"]`, and store by store with `"each_location": true`. Oracle's location
  numbers are in the table `orc_locations` (107 stores; Oracle's names are `DD` or `DDBR` + our store code). They come from the list
  Oracle gives its Guest Checks page (`/reports/v1/checkSearch/locations`), which holds numbers and store names only.
- Past days work, per store, at least 18 months back (July 1, 2025 answered with 101 stores).
- **A range of dates** is asked with `"span": "star"` inside `ask_again` (reader version 18): a date written `"A..B"` is then sent as
  ONE value `A*B`, the form Oracle's own pages use, with `"type": 2, "system": ""`. Checked on one store for December 1 to 30: the
  answer equals the sum of that store's 30 days to the cent. (`"span": "days"` sends every day of the range as separate values and
  gives the same answer.) Without `span`, two dates are taken by Oracle as two separate days added together. A range is at most 31
  days. Oracle's named periods also work (`"type": 3, "system": "LastMonth"`, `Currentmonth`, `Currentyear`, `Yesterday`), but their
  answer does not say which dates the name stood for, so ranges are asked by their dates.
- **What a request costs Oracle.** One day for all stores: 2 to 10 seconds (Order Channel, Daily Operations parts), 10 to 30 for Speed
  of Service. One month for all stores: about 15 seconds (Order Channel), about 25 per Daily Operations part. One month for ONE store:
  9 to 10 seconds per part, so a month by store for five parts is 535 requests and about 3 hours on the clock. Prefer the all-store
  answers.
- The session ends about 14.5 minutes after each real sign-in whatever is done, and asking to sign in again while it is still alive
  does nothing. So the worker starts no look after 11.7 minutes, waits until minute 16, then signs in again (owner approved, Oracle
  only). A "401" in the middle of a run at that age is the session ending, not trouble.
- One request at a time. All readings go through one worker (`tools/oracle-worker/queue_driver.py`), including one-off looks, so
  that cannot be broken by accident. (Once, before this rule, a one-off look ran for about 70 seconds beside the worker.)

## What the guard stops, and what that costs

- **Custom reports are out of reach.** The reports with six-figure ids (NEW HOURLY SALES, NEW DAILY NET SALES, Dunkin System Sales
  Report, Non-sale Transaction, and the Cash Management set: Over/Short, Paid-In/-Out, Bank Deposits) are "legacy" reports. The page
  asks for them at `/reports/v1/reports/generateLegacy/...`, which is not the allowed `.../generate/` address, so the reader stops the
  request and the report stays on "Loading". That is why they came back empty. Reading them needs one more line in `look_allow`
  (the owner's decision; it runs a report and changes nothing, like `generate`).
- "Edit Parameters" cannot be clicked (the word "edit"), so filters are never changed on the page. Not needed: `ask_again` covers
  dates and stores.

## Report by report

### Speed of Service, quick service (report 506; 505 is the same without parked cars) : LOADED day by day

- Gives, for every store in one answer: Net Sales, Check Count (transactions), Average Speed of Service, Average Prep Time,
  Parked Cars Count. One answer per business day; Oracle takes 10 to 30 seconds to make it.
- Unit of the two times: **hours** as a fraction. Confirmed from the page itself: a value of 0.1215 is displayed 00:07:18
  (x 3600 = seconds). The column format in the answer is named `hour-min-sec`.
- What they measure, from Oracle's Reporting and Analytics manual ("Other Metrics"): Average Speed of Service is the time from an
  order being sent to the expediter screen until it is cleared from it (sum of expediter station times / service rounds; 0 if no
  expediter screen is set up). Average Prep Time is the time from an order appearing on a prep screen until it is cleared. So both are
  kitchen-screen times, and they are only as good as the crew's habit of clearing the screen at handoff.
  (docs.oracle.com, Food and Beverage back office 20.1, `c_common_calc_other.htm` and `c_speed_of_service_qsr_add.htm`.)
- Past days: yes, per store. Before 2026 the two times are not usable (store averages of hundreds of hours).
- **Flaw: on most days one to three stores come back doubled** (net and checks both about twice the truth). Seen against Crunchtime
  net, against Oracle's own Service Performance for that one store, and against Sales by Weekday. Asking again gives the same answer.
  A doubled store-day is recognised by net close to twice Crunchtime's net for that store and day; without a Crunchtime net it cannot
  be checked this way. Proof on one day (Dec 30, 2026): of 104 open stores, 101 had the same net and checks in this report and in
  the sum of the store's own quarter-hours (report 81); the other 3 were exactly twice in this report, net and checks alike.
  `dunkin_orc_days` halves a store-day whose net is 1.9 to 2.1 times Crunchtime's and marks it `halved`; a store-day with no
  Crunchtime net is marked `unchecked`.
- Loaded into `orc_store_day` (see below). A once-a-day reading needs: one sign-in, open report 506, ask for yesterday as a calendar
  date: one request.

### Service Performance, quick service (report 81) : quarter-hours per store, LOADED for chosen days

- Asked for ONE store and one day, its hour part (`ServicePerformance_HourRpt`) gives 24 hours x 4 quarter-hours with Net Sales,
  Labor Cost (the store's, not by person), Check Count, Average Spend per Check, Average Speed of Service, Parked Cars Count.
  The 96 quarter-hours add up to the store's day. About 6 seconds a store; a store closed that day answers "No information is
  available for the selected range".
- Asked for all stores it gives the same table for all stores together (no split by store), plus charts by day part.
- Unit of Average Speed of Service in THIS report: not confirmed (it is not the hours fraction of the Speed of Service report), so it
  is not put in the tidy table.
- Past days: yes. Loaded into `orc_store_quarter`. A once-a-day reading of every store needs 107 requests (about 15 minutes).

### Daily Operations, quick service (report 2) : by store for a whole month (slow; partly loaded)

- Asked for ONE store, its parts give: order types (net, checks, each type such as Drive Thru, Mobile, Eat In, each delivery
  app), tenders (amount, count), hours and pay by JOB CODE (regular, overtime, total; never by person), adjustments (returns, voids,
  manager voids, error corrects, cancels: count and amount), sales figures (net, discounts, tax, service charges, collections) and
  operating costs. Each part is a small answer (a few hundred to a few thousand characters).
- Not useful in it: Cash Collected is 0 everywhere (cash counts are not entered in Oracle); Deposits only repeats the deposit as
  over/short; Average Drive Thru Time is 0 everywhere (no drive-thru timer feeds Oracle).
- Read one MONTH per store by its dates into `orc_store_month`. It is slow for Oracle (see the cost note above), so it is used
  only where a split by store is wanted; the group's mix by month comes from the all-stores answer below.
- On file by store: adjustments (voids, manager voids, returns, cancels, error corrects) for December 2026, every store that traded: 107
  requests, about 9 seconds each, 10 or so in a look. Checked against Crunchtime's voids for the month: within 1% for the group, most
  stores to the dollar. Oracle gives voids and returns as minus dollars, cancels and error corrects as plus dollars. Order types by
  store are on file for November and December 2026, every store that traded, and each store-month equals that store's net and checks
  from the Order Channel report (tenders by store for part of the stores only). Read through `orc_night_add`, seven stores a look and
  five in the first look after a sign-in, which is the slow one.

### Daily Operations, all stores together for a month : the group's order types and tenders, LOADED (24 months)

- The same parts asked for all stores and a whole month give the group's channel mix in two requests a month. Some order types are
  listed twice under one name with two ids; same-named lines are added together. Table `orc_group_month`.

### The closing read : the "today so far" cards for a FINISHED day, LOADED for Dec 31, 2026

- Daily Operations (report 1), all stores together, asked by date: hours by job, order types, day parts with the 96 quarter-hours,
  tenders (4 requests); Sales Mix (report 20) by date (1 request). Filed in `orc_rows` under the business day asked, marked `closed`.
- Against a look taken at 5:42 pm the same day: sales were 98% in, but a quarter of the labor hours were still to come. An afternoon
  look misleads most on labor.
- The agreed nightly set: net and checks by store (1 request), kitchen times (1), the four group parts (4), what sold (1), offers (1).

### Daily Operations (report 1) : all stores together, today so far (earlier work, table `orc_rows`)

- 26 parts: labor hours by job, revenue center, order channel, order types, day parts down to quarter-hours, tenders, menu mix.
  All stores together unless asked store by store. Past days work the same way as above.

### Sales by Weekday (report 165) : not loaded (Crunchtime gives net by store and day)

- One answer holds net sales for every store for the seven days ending on the chosen date (one column per weekday). Fast.
  Net only, no checks.

### Menu Item Quantity Sold by Weekday (report 315) : pieces by item for seven days, load READY, NOT STARTED

- Asked for ONE store and one calendar date, its main part (`MenuItemQtyByWeekday_MainRpt`) gives every item's pieces for each of the seven
  days ending on that date, grouped by family, and each item again by part of day. About 0.4 MB. Column headings are the weekdays.
- Asked for all stores it adds the stores together (no split by store), about 1.2 MB. So by store it is one request per store and week.
- In it: 1, 6 and 12 Donuts, every Munchkin size, specialty donuts, fancies, and the flavor lines picked inside a box (family Bakery
  Modifier). Not in it: offers and money off, and dollars. A free donut is counted as a donut sold.
- Checked on Jan 1, 2027 against Crunchtime's items: one store, Dec 7 to 13, 2026: every donut and Munchkin line equal on all seven days, and
  all pieces together equal on every day once "Mobile DT Placeholder" (not an item; Crunchtime leaves it out) is taken off. All stores
  together, Dec 26 to 30: the donut and Munchkin sizes are within 5 pieces a day. No doubled day in either.
- Oracle's names are not Crunchtime's for the flavors ("Boston Kreme Donut" is "D-Variety, Boston Kreme"), and a few are old names on a
  reused button ("Chocolate Frosted Cake Donut" is Crunchtime's "D-Variety, Red Velvet"). Sizes have the same name in both.
- The load (`20270102180000_orc_items_load.sql`): Feb 15 to Mar 28 and Jul 5 to Aug 15, 2026, 46 stores, 552 requests in 92 looks of six.
  `select orc_items_start();` starts it, `select orc_items_status();` says where it stands and which days look doubled or missing,
  `select orc_items_end('by hand');` ends it. Tables `orc_items_day` and `orc_items_week`. It goes through the night read's own queue and limits,
  ends by itself by 3:05 AM Central, and does not start between 3:05 and 8:15 AM. Two looks that fall short end it; they are not asked again.
  A refusal, a sign-in page or a captcha ends it for good, and, as with every look in that queue, also stops the 6:00 AM read until a
  person clears it. Don't read Supplyit while it is on.
- The reader keeps only the first 1,500 characters of what it sent, so that text is matched by pattern, never read as JSON.

### Service by Weekday, quick service (report 187) : not loaded

- Check count, average spend per check and average speed of service by day part for each of seven days, all stores together
  (no split by store).

### Sales and Service For 2 Dates (report 172) : not usable here

- Compares two date selections by store, revenue center and day part; its default is yesterday against the month to date and the main
  part did not come back in 40 seconds. Too heavy to use for loading.

### Discounts (report 30) : by offer, all stores together, LOADED day by day

- By discount name for all stores together: count, average amount, percent, share; plus totals (discount amount and count, checks
  discounted, gross sales). One answer per business day. Unit: count of uses and dollars (dollars = uses x Oracle's average amount;
  the day's total agrees with Oracle's own total tile).
- No split by store in one answer: per store it is one request per store and day (not loaded; the per-store month total of
  discounts is in `orc_store_month`, kind `sales`).
- Past days: yes. Loaded into `orc_offer_day` beside the day-by-day backfill (one more request a day).

### Order Channel (report 16) : every store's net and checks in ONE answer, LOADED by month (24 months) and by day

- Only one channel is really used, so it says nothing about channels. But its main part (`OrderChannelDailyOps_MainRpt`) lists
  every store with Net Sales and Checks, for one day or for a whole month, in a single all-stores answer, and it is **not doubled**.
- Checks run: December 2026 by store equals the sum of each store's days within $1 for 99 of 104 stores (the other 5 had a day not yet
  compared); six November days, 617 store-days, all within $1 of the Speed of Service answers except exactly its 6 doubled ones; whole
  months within 0.02% of Crunchtime's net wherever Crunchtime holds the month.
- By month: `orc_store_month_sales`, January 2025 to December 2026 (24 requests). By day: into `orc_store_day` (net, checks), which is
  how the day-by-day backfill of 2026 is read; Speed of Service is then only needed for the kitchen-screen times.
- It is also how a doubled store-day is found when there is no Crunchtime: the store's month here against the sum of its days.

### Tender Media (report 50) : not loaded on its own

- By tender for one store: works. The same figures come with Daily Operations (kind `tender` in `orc_store_month`).

### Sales Mix : not loaded

- By menu item for one store and day: works, but about half a megabyte per store and day. Too heavy to load for every store.

### No Sale (report 115) : not kept

- The page carries a chart by employee, which is never kept. The store count could be kept only by asking for named parts of the
  page; left as it is.

### Labor Summary (report 400) : not loaded

- Hours and pay by job and pay type for all stores together. By store the Daily Operations part above gives the same by job.

### Service Performance (report 81), its average speed : left out

- The page shows values like "331:22" whose unit could not be confirmed; not put in any table.

### Over/Short, Paid-In/-Out, Bank Deposits, Adjustments, Processed Transactions

- The first four are custom ("legacy") reports: blocked by the guard, see above. Processed Transactions (610) does not run by
  itself when opened and would need its filters changed on the page, which the reader never does.

### Waste: Menu Item Waste (330), Detail (13320), by Location (335) : asked, nothing recorded

- 330, all stores, December 1 to 31, 2026 (one request): "No information is available for the selected range". 335 had said the same for
  Dec 31 and for the year to date. No store keys waste at the register, so nothing is loaded and no table was made.
- 335 splits by employee, so it is not used. All three are on the normal address and open to this login.
- If stores start keying waste: `supabase/pending/orc_waste.sql` holds the table, the reading step and the test plan.

### Not open or not there

- KDS Speed of Service by order type: not in this login's library. Kitchen Display Detail and Kitchen Performance are listed but
  blocked for this login. KDS Order Aging is open but is a list by employee, which is never kept.

## Tables and functions

- `orc_locations` (location_id, name, location_code): Oracle's number for each store.
- `orc_store_day` (location_code, day, net, checks, speed_hours, prep_hours, parked_cars, read_at): one row per store and business
  day. Filled by `orc_store_day_refresh()` from `raw_pulls` (site oracle, what `orc_storeday`).
- `orc_store_quarter` (location_code, day, minute, net, checks, labor_cost, parked_cars, read_at): one row per store, day and
  quarter-hour with anything in it. Filled by `orc_store_quarter_refresh()` from `raw_pulls` (what `orc_quarters`).
- `orc_store_month` (location_code, period `YYYY-MM`, kind, name, n1..n6, read_at): one row per store, month and line. Kinds:
  `order_type` (n1 net, n2 checks), `tender` (n1 amount, n2 count), `job` (n1 regular hours, n2 overtime hours, n3 total hours,
  n4 regular pay, n5 overtime pay, n6 total pay), `adjust` (n1 count, n2 amount), `sales` (n1 amount). Filled by
  `orc_store_month_refresh()` from `raw_pulls` (what `orc_parts_YYYY_MM`; the month is the one in the label).
- `orc_offer_day` (day, offer, uses, amount, pct, read_at): discounts by offer, all stores together. Filled by
  `orc_offer_day_refresh()` from `raw_pulls` (what `orc_offers`).
- `orc_store_month_sales` (location_code, period, net, checks): every store by month from the Order Channel report
  (`orc_store_month_sales_refresh()`, from `orc_storemonths`). `orc_group_month` (period, kind, name, n1..n6): all stores together by
  month (`orc_group_month_refresh()`, from `orc_allparts`).
- `orc_store_day` has two more columns: `net16_at` (net and checks came from the Order Channel report, `orc_store_day16_refresh()`, from
  `orc_days16`) and `sos_at` (kitchen times came from Speed of Service). Once the quick report has given net and checks, the slow one
  no longer overwrites them.
- `orc_rows` has a column `closed`; `orc_close_refresh()` files a closing read (from `orc_close`) under the day asked. `orc_refresh()`
  (the look during the day) files under the business day the page asked for and leaves a closed day alone.
- All tables: row level security on, no policies. Refresh functions are for the service role only and read only what is new.
- `orc_store_day_checked(p_from, p_to, p_code)` (service only): `orc_store_day` with the doubled store-days halved and a mark.
- For the app (signed-in members only; anyone else gets `{allowed: false}`):
  - `dunkin_orc_days(p_from, p_to, p_code)`: no store = every store for up to 35 days, rows `[store, day, net, checks, net a year
    ago, checks a year ago, mark]`; one store = up to 800 days, rows `[day, net, checks, net a year ago, checks a year ago,
    speed_hours, prep_hours, parked_cars, mark]`. A year ago = the same weekday 364 days earlier. The two times are left out
    before 2026. mark = `halved`, `unchecked` or empty; `counts` gives how many of each.
  - `dunkin_orc_month(p_kind, p_period)`: a month by store (`p_period` empty = the latest on file; `periods` lists them).
    `order_type`: rows `[store, order_type, group, net, checks, avg_check, share_net, share_checks]`, `groups` (the same by group:
    Drive-thru, Mobile, Delivery apps, Kiosk, Eat in / carry out, Other) and `middle` `[group, share_net, share_checks, avg_check]`
    of the middle store (the median across stores). `tender`: `[store, tender, amount, count, share]`. `job`: `[store, job,
    regular_hours, overtime_hours, total_hours, regular_pay, overtime_pay, total_pay]`. `adjust`: `[store, name, count, amount]`.
    `sales`: `[store, name, amount]`. Shares are 0 to 1.
  - `dunkin_orc_store_months(p_code)`: `periods` `[period, days, stores_with_sales, net, checks, same_stores, same_store_net,
    same_store_net_year_ago, unchecked_days]` (always all stores) and `rows` `[store, period, net, checks, avg_check, net_per_day,
    sales_year_ago, net_year_ago, checks_year_ago]`.
  - `dunkin_orc_group_months(p_kind)`: `rows` `[period, order_type, group, net, checks, avg_check, share_net, share_checks]`,
    `groups` `[period, group, ...]`, `totals` `[period, net, checks]`; `tender`: `[period, tender, amount, count, share]`.
  - `dunkin_orc_on(p_day)`: the cards for one business day (empty = the latest closed day): `closed`, `days` `[day, closed]`, `types`,
    `tenders`, `quarters`, `dayparts`, `jobs`, `labor`, `mix`. Same shapes as `dunkin_orc('today')` and `('mix')`.
  - `dunkin_orc_offers(p_from, p_to)`: rows `[offer, uses, amount, avg_amount, share_of_amount, pct]` for all stores together,
    `by_day` `[day, uses, amount]`, `total`, `on_file`.
  - `dunkin_orc_quarters(p_day, p_code)`: no store = every store by hour, rows `[store, hour, net, checks, labor_cost]`; one store =
    by quarter-hour, rows `[minute after midnight, net, checks, labor_cost]`. `days` lists the days on file.
  - `dunkin_orc_kitchen(p_from, p_to, p_under)`: per store, 2026 on: days, days with an expediter time, median expediter seconds,
    share of days under `p_under` seconds (300), median prep seconds, and a reading: `believable` (under on 7 days in 10),
    `cleared late`, or `no expediter time`.

## Reader changes made for this work (all additive; a request that does not use them behaves as before)

- Version 16: `line_table` (reads a whole line-item table by a word in its headings), `pick_first` (chooses a picker before any
  click, and stops if it cannot), and inside `ask_again`: `each_location` (one request per store) and `partial`.
- Version 17: `skip_tables` (drops tables by their first heading before anything is kept) and `ask_again.margin`.
- Proof each time: the recorded requests gave identical results on the old and new file (421 cases), the guard text is unchanged,
  and the deployed file was read back and compared byte for byte. Cases and harness: `tools/site-look-checks/`.
- Version 18: `ask_again.span` (`star` or `days`): how a range `A..B` is sent. Same proof (421 recorded requests identical against
  versions 17 and 15, the 41 cases of versions 16 and 17 identical, guard lines unchanged, deployed file identical byte for byte).
- Version 19 (live as number 20): the busy lock for Oracle and the gate (`x-night-gate`, asked of `night_gate_ok`). 479 recorded requests
  behave as on version 18 apart from the lock calls; deployed file read back identical. `look_allow` is unchanged.

## The nightly read (live since Jan 1, 2027)

- Every morning at 6:00 AM Central, for the finished business day before; at 7:00 a second pass for a step that failed. 11 requests in
  7 looks, one sign-in, about 8 minutes: net and checks by store (16), kitchen times (506), the four group cards (1), what sold (20),
  offers (30), discounts by store (11951), voids and sales figures (1).
- Where: `20270101240000_orc_night.sql` (plan, lock, sign-in limits, stop switch, `dunkin_orc_status()` for the app),
  `20270101241000_orc_night_split.sql`, `20270101242000_orc_night_timer.sql` (the two timers), `supabase/functions/oracle-night` (one step a
  call; answers at once, works afterwards, and starts the next step when one went well) and `site-look` (every Oracle request takes
  the busy lock there; the caller is checked with `night_gate_ok`; the old one-off word is refused).
- Limits kept in the database: never a sign-in within 16 minutes of the last, never a third within 30; no look later than 11.7 minutes
  after a sign-in; five quiet minutes after a look that failed or was cut; a password, lockout or captcha page, or an answer that is not
  200, stops everything until a person looks and runs `select orc_night_clear();`. A step that fails twice stops it too.
- How it went: `select * from orc_night_state;` and `select day, seq, name, state, tries, note from orc_night_step order by 1 desc, 2;`
- A look by hand (no gate word needed): `select orc_night_add(name, body, refresh);` then `select orc_night_tick(true);`. It goes behind the
  night's own steps and through the same limits. The old hand worker in `tools/oracle-worker` can no longer call site-look.
- First run by hand, for Dec 31, 2026: the first try of the group cards (six parts in one look) ran out of time and was split in two;
  everything came in after that. Net, checks and discounts by store equal the closing read of the night before, and all but a few stores
  are within a dollar of Crunchtime.
- The database sends its outgoing calls in batches and waits for the slowest: a long call of another job can delay the first step by a
  minute or two. That is why the steps start each other.
- **Oracle's hours by job are not usable as hours worked.** For Dec 31 they are about twice Crunchtime's. The difference sits in job codes
  that are not paid by the hour (names ending in S or NC, and Franchisee), in blocks of 23.98 or 24 hours a person: a clock nobody
  stops. Nearly all of those hours never reach Crunchtime: without those codes Oracle's hours are within about 1% of Crunchtime's for the
  group on Dec 31, and equal for the one store read by job on Dec 30.
- **Two stores are the exception (read by job for Dec 22, 2026, store totals only).** At 345176 the full block of overtime in Crunchtime is
  DD MANAGER S: it is the only other job clocked that day, and the crew's hours are the same in both. At 343414 it is one of three
  people in DD MANAGER S (two) or DD FRANCHISEE (one), all clocked a full day in Oracle; the totals cannot say which. Crunchtime takes
  that one clock as hours worked, with overtime and cost, so labor at both stores is overstated on such days.
- Overtime is not the same in the two systems. Hours, overtime and labor cost on the site and in the email come from Crunchtime only.
- **Order types by store, once a month by itself** (`20270102012000_orc_month_fill.sql`, timer `20270102013000_orc_month_timer.sql`): from the
  2nd to the 12th, `orc_month_fill()` adds up to four looks each morning behind the night's own steps: first the month's store totals,
  discounts by store (`20270102014000_orc_month_discounts.sql`) and the group's order types and payments (4 requests), then the stores still missing, six a look. About 110 requests and six mornings a
  month; some of those mornings need a second sign-in, inside the same limits. A look that fails is not tried again that day: the next
  morning asks what is still missing. `select orc_month_state('2027-01');` says how many stores are in and how many equal their own
  net and checks. It does not read payments by store, nor voids: those come from
  Crunchtime. Oracle's count of voids is about four times Crunchtime's for the same dollars, so the two counts are never compared.
- Each tick writes a line to `cron.job_run_details`, about 180 a day; nothing cleans that log.
- Tests: `tools/oracle-night-tests/`.
