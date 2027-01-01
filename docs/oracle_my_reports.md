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
- The session ends about 15 minutes after each sign-in whatever is done, so the reader signs in again (owner approved, Oracle only).
- One request at a time. All readings go through one worker (`queue_driver.py` in the working files) so that cannot be broken by
  accident.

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
  be checked this way.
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

### Daily Operations (report 1) : all stores together, today so far (earlier work, table `orc_rows`)

- 26 parts: labor hours by job, revenue center, order channel, order types, day parts down to quarter-hours, tenders, menu mix.
  All stores together unless asked store by store. Past days work the same way as above.

### Sales by Weekday (report 165) : not loaded (Crunchtime gives net by store and day)

- One answer holds net sales for every store for the seven days ending on the chosen date (one column per weekday). Fast.
  Net only, no checks.

### Service by Weekday, quick service (report 187) : not loaded

- Check count, average spend per check and average speed of service by day part for each of seven days, all stores together
  (no split by store).

### Sales and Service For 2 Dates (report 172) : not usable here

- Compares two date selections by store, revenue center and day part; its default is yesterday against the month to date and the main
  part did not come back in 40 seconds. Too heavy to use for loading.

### Discounts (report 30)

- By discount name for all stores together: count, amount, share; plus totals (discount amount and count, checks discounted, gross
  sales). No split by store in one answer: per store it is one request per store and day.

### Menu Item Waste by Location (report 335) : nothing recorded

- Asked for today and for the year to date, all stores: "No information is available for the selected range" both times.
  Stores do not record waste in Oracle, so there is nothing to keep (Dec 24 to 30 included).

### Not open or not there

- KDS Speed of Service by order type: not in this login's library. Kitchen Display Detail and Kitchen Performance are listed but
  blocked for this login. KDS Order Aging is open but is a list by employee, which is never kept.

## Tables and functions

- `orc_locations` (location_id, name, location_code): Oracle's number for each store.
- `orc_store_day` (location_code, day, net, checks, speed_hours, prep_hours, parked_cars, read_at): one row per store and business
  day. Filled by `orc_store_day_refresh()` from `raw_pulls` (site oracle, what `orc_storeday`).
- `orc_store_quarter` (location_code, day, minute, net, checks, labor_cost, parked_cars, read_at): one row per store, day and
  quarter-hour with anything in it. Filled by `orc_store_quarter_refresh()` from `raw_pulls` (what `orc_quarters`).
- Both tables: row level security on, no policies. Refresh functions are for the service role only.
- For the app (signed-in members only; anyone else gets `{allowed: false}`):
  - `dunkin_orc_days(p_from, p_to, p_code)`: no store = every store for up to 35 days, rows `[store, day, net, checks, net a year
    ago, checks a year ago]`; one store = up to 800 days, rows `[day, net, checks, net a year ago, checks a year ago, speed_hours,
    prep_hours, parked_cars]`. A year ago = the same weekday 364 days earlier. The two times are left out before 2026.
  - `dunkin_orc_quarters(p_day, p_code)`: no store = every store by hour, rows `[store, hour, net, checks, labor_cost]`; one store =
    by quarter-hour, rows `[minute after midnight, net, checks, labor_cost]`. `days` lists the days on file.
  - `dunkin_orc_kitchen(p_from, p_to, p_under)`: per store, 2026 on: days, days with an expediter time, median expediter seconds,
    share of days under `p_under` seconds (300), median prep seconds, and a reading: `believable` (under on 7 days in 10),
    `cleared late`, or `no expediter time`.
