# What runs by itself (written Jan 1, 2027)

Every timer is a pg_cron job inside the database. Nothing else runs on a schedule: no other server, no browser, no script.
Everything here only reads the vendors' systems. No job sends an email, places an order or deletes anything.

Times are Central. pg_cron counts in UTC, so each job is set for both UTC hours that can be the right one (winter and summer); it looks
at the Chicago clock itself, or does no harm the second time.

## The morning, in order

| When | Job (`cron.job.jobname`) | What it does | Needs |
|---|---|---|---|
| Mondays 4:00 | `dcp-daily`, every minute | National DCP: every store's bill list (paid or not, amounts, due dates, credits). 11 requests, one at a time, about 20 minutes. Not what is on each bill, and not the price list. A lost sign-in stops it; the site turns red once the bills are more than a week old. Weekly because the sign-in doesn't last, and Crunchtime brings the orders every morning. `select public.dcp_daily_start('hand');` starts one by hand on any day (its own timer, `dcp-hand`, moves it on and goes away when it ends). Keeps about 0.8 MB a read in `raw_pulls` (`dcp_bills_day`) | The saved National DCP sign-in at Kernel. We can't renew it: Sheel signs in |
| 4:30 | `weather-night`, every minute to 4:59 | Weather: the last 12 days of NOAA's record, yesterday's Weather Service report, the week's forecast. About 32 small requests, four a minute at most, done in about ten minutes. It sends only weather station numbers and places | Nothing |
| 5:05 | `reviews-read` | Google reviews for a third of the stores, so each store every third day. About 16 cents a month | The function secret `MONID_API_KEY` |
| 5:08 | `supplyit-daily`, every minute to 5:59 | Supplyit: donut orders not invoiced yet, today's and the three days ahead, new invoices, and a few stores' standing orders. About 25 minutes. See "Supplyit" below | The saved Supplyit sign-in at Kernel |
| 6:00 | `ct-night-six` (again 6:10, 6:20 if the first could not start) | Crunchtime: yesterday's sales, labor, items sold with sales by hour, the month's bills, then the store list. About 10 minutes | The gate word in the vault |
| 6:00 | `orc-night-plan`, then `orc-night-tick` every minute from 6:01 to 7:59 | Oracle: yesterday's net, checks, discounts, kitchen times, counter, what sold, offers, voids | The saved Oracle sign-in at Kernel |
| 6:38, 7:38, 8:38 | `visits` | What Oracle counts for each of Crunchtime's checks, by store, so visits can be held against a year ago. Under a second. See `visits_and_comps.md` | Nothing |
| 7:00 | `ct-night-seven` (again 7:10, 7:20) | Crunchtime: whatever yesterday still lacks, stores whose items don't add up to sales, and sales and labor of the two days before once more. About 6 minutes | The same |
| 7:00 | `orc-night-plan` | Puts an Oracle step that failed once back in line | The same |
| 7:40 | `kept-answers` | Works out Find money and Delivered and rung up | Nothing |
| 7:45 | `kept-donuts` | Works out the Donuts pages and the donut order finding | Nothing |
| 7:47 | `kept-streaks` | Works out Streaks (Home, Stores > Streaks, each store's page) | Nothing |
| 7:48 (again 8:48 and 9:48 when yesterday's sales came late) | `forecast-morning` | Keeps this morning's forecast of sales and checks for the days ahead, and scores the mornings so far. About 8 seconds. The suggested donut orders read it at 7:52 | Yesterday's sales |
| 7:50 | `kept-moneyback` | Works out Donuts > Money back | Nothing |
| 7:52 | `kept-suggest` | The old forecast's suggestions for the next six days, kept as a rival in the live donut test. It no longer scores anything by itself. It orders and sends nothing | The register days from 7:45 |
| 7:57 | `kept-standing` | Donuts > Orders > Suggested: what to change on each store's standing order. About 30 seconds. It orders and sends nothing | The register days from 7:45 |
| 8:05 and 8:10, again at 10:05 and 10:10 | `kept-donut-live-1`, `kept-donut-live-2` | The live donut test, January 4 to February 2: saves each rule's order for tomorrow and the day after. A second run adds only what is missing. `select donut_live_check();` says whether all is well | `kept-suggest` |
| 8:20 | `kept-results` | Keeps each finding's number for the day and reads the findings somebody is on (Profit > Results) | Nothing |
| 8:21 | `kept-goals` | Works out where each store's month is heading and the suggested goals (Profit > Goals) | Nothing |
| 8:22 | `kept-sellmore` | Selling more: adds yesterday to `sellmore_days`, then works out each store's add-ons and biggest items against stores like it, how they have run, and the alerts (top of a store's page, and Slipping or climbing on Add-ons). About 8 seconds. Sends nothing. Days loaded late join by themselves, 14 a morning. By hand: `select public.keep_sellmore();` | Items and add-ons on file, `kept-itemprofit`, `kept-addons` |
| 8:23 | `kept-store-read` | What we'd do at each store: puts the morning's findings, add-ons and the labor study into moves (top of a store's page, and Find money > Store by store). Under a fifth of a second. Sends nothing | Findings, `kept-use-why`, `kept-addons`, `lever_room` |
| 8:15 | `kept-use-why` | Works out "What we think is happening" on the bacon and the food and drink findings, and which bacon stores are less sure. Under 3 seconds | `insights_refresh` (7:40) |
| 8:16 | `kept-offers-bring` | Works out Sales > Offers > What they bring. About 1 second | Oracle's offers and the forecast of 7:48 |
| 8:17 | `kept-itemprofit` | Works out Profit > By menu item: the last 28 days on file, this month and last, who sells more, and the recipes against last month's bills. About 8 seconds | Items on file, recipes, bills |
| 8:18 | `kept-addons` | Works out Sales > Items > Add-ons for the last 28 days on file. About half a second | Add-on totals on file (`20270102112000_night_addons.sql` brings them in each morning once it is applied) |
| 8:27 (again 9:27, 10:27, 11:27 only while something is off or not in) | `number-checks` | Asks fourteen questions of the numbers and keeps the answers by day, with what each of the last 35 days said. About a fifth of a second. Settings > Data shows them. See `how_numbers_are_checked.md` | Everything above |
| 8:25 | `todo-morning` | To do: ends what came right, makes what is new (3 a store, 10 a person), keeps the rest waiting. About a third of a second. Sends nothing | The findings, the standing orders, food bought, labor, National DCP invoices and Google reviews on file. A rule that fails is named in `todo_runs.errors` and doesn't stop the others. Off: `select cron.alter_job((select jobid from cron.job where jobname = 'todo-morning'), active := false);` |
| 8:26 | `kept-review-acts` | What to fix, from reviews: counts low reviews by topic at each store, and keeps one row a store a day so next week can be held against it. About a fifth of a second. Sends nothing | The review read, 5:05 |
| 8:28 | `kept-superstar` | Superstar stores: the five areas of every store, this week's snapshot, the list of things to do, and the look at a number four weeks after "done". Then the day's messages go in `star_outbox`, held. About two seconds. Sends nothing, and the table refuses a sent time | Store read, findings, comp streaks, reviews (What to fix), slow hours, donut money |
| 8:29 | `kept-app-watch` | Is each store on DoorDash and Uber Eats, and does a tablet look switched off? From the last six weeks of our own register totals. About 2 seconds. Sends nothing, reads no app | Add-on totals on file |
| 8:31 | `kept-google-page` | Holds the hours on each Google listing against the registers, and keeps the page for Guests > Reviews > Google page. About 3 seconds | `gp_pages`, sales by hour |
| Sundays 5:20 to 5:40 | `google-page` | Reads each store's Google listing and the coffee places within 3 miles, through Monid. About 35 stores a run, and a run with nothing due asks nothing. About $0.03 a week. Never keeps a review, never posts | Monid credit |
| Mondays 8:26 | `kept-slow-hours` | Works out Find money > Slow hours for the last 21 ordinary days with 95 stores on file. About 2 seconds. Adds a row, changes none | Add-on totals on file |
| Mondays 8:10 (9:10 in summer) | `weather-effects` | Works out again what weather and holidays moved with. About 8 seconds | Nothing |

- In winter the other three kept answers (not `kept-streaks`, which runs once, at 7:47 all year) also run an hour earlier, at 6:40, 6:45 and 6:50; in summer an hour later. The second run replaces the first.
- `ct-night-tick` (every 10 seconds) is not on the clock. It exists only while Crunchtime has calls waiting, in the morning or for a load by
  hand, and takes itself away when the line is empty. If it is missing in the afternoon, that is right.
- `ct-monday-stock` runs on Mondays after the 7:00 pass (7:50 to 8:50 AM): last Saturday's book stock from Crunchtime, about 8 minutes. It does nothing if that
  morning's read was stopped.
- `ct-history-tick` (every 10 seconds) is the same kind of thing for a long load of history. It exists only while one is on, sends nothing from 3:55 to
  7:45 AM, waits an hour after a refusal and ends for the day at the third. `select public.ct_history_status();` says where it stands.
- The emails, what is on each National DCP bill, and National DCP's price list have no timer. Those are sent or read only when someone does it.

## Supplyit, every morning from Sunday, January 3, 2027

- **5:08 to 5:48 AM Central**, one request at a time, five stores each: 10 requests for the orders of 47 stores, and up to 2 for the standing orders of the 10 stores read longest ago, so every store about once a week. 10 to 12 requests on a usual day, about 25 minutes. After the weekly invoice up to 10 more, over two mornings if the time runs out.
- **Days asked for**: from the first day not invoiced yet (never less than three days back) to four days ahead. Supplyit holds orders three days ahead: the next day is closed, the two after it can still change.
- **Days ahead** go to `sup_orders_ahead`, never to `sup_order_lines`, so no page takes them for a delivery. Read them with `select * from public.sup_ahead();`. The day itself is read again that morning.
- **After it** nothing extra runs: `period-days` at 6:15, then the donut jobs at 7:40 to 7:52, find the new orders by themselves.
- **Turned away** (signed out, a captcha, a 401, 403, 407, 429 or 5xx): it stops there, files what came in, and asks nothing more that day. It never signs in. After two mornings in a row it waits until someone has looked at the sign-in and run `select public.sup_daily_clear();`. A call that only failed is asked once more at the end; a second failure ends the run.
- **Out of Crunchtime's and Oracle's way**: nothing is sent after 5:48, a request is given up on after 170 seconds, and from 3:50 to 8:00 AM it sends only when no other request waits in the queue. A long load left running by hand at 5:08 therefore holds Supplyit back, not the other way round.
- **One reader**: every Supplyit request goes through `sup_send()`, which refuses while another one, or an Oracle read, is out. `sup_load_next()` uses it too. Never call `night_call` for Supplyit directly.
- **By hand**, outside 3:50 to 8:00 AM: `select public.sup_daily_start('hand');`, then `select public.sup_daily_tick();` every two minutes until it says `done`.
- **Look**: Settings > Data, or `select * from public.sup_daily_runs order by id desc limit 5;`. `stores_in` should be 47, `lines_left_over` (lines an order no longer has) 0. Off: `select cron.alter_job((select jobid from cron.job where jobname = 'supplyit-daily'), active := false);`
- **First run, by hand, January 1, 2027, 5:57 to 6:48 PM**: 23 requests (12 of four stores for orders, 10 for all 47 standing orders, 1 for June 13), none turned away. January 1 is now in for all 47 stores, 242 lines more. December 27 to 31: no line had changed. Standing orders: 3 lines changed, none gone. June 12 to 14, 2026 at five stores: Supplyit itself has no order for June 13. The invoice of January 2 did not exist yet.
- **Why one store at a time**: in a store's console Supplyit's export keeps its store picker hidden. Exports for many stores sit in the "Account Console", the kitchen's own administration area, which may show other franchisees' stores. Never open it.

## Is it all right? Where to look

- On the site: Data > Daily read. Good, Partly, Stopped or Late, each feed for yesterday, and changes in the store list.
- In the database, the last run of every job:

```sql
select j.jobname, d.status, left(d.return_message, 120) as said, d.start_time at time zone 'America/Chicago' as central
from cron.job j left join lateral (select * from cron.job_run_details x where x.jobid = j.jobid order by x.start_time desc limit 1) d on true
order by j.jobname;
```

"succeeded" there only means the job's own line ran. Whether the read went well is in the row below it:

| Part | Ask | A failure looks like | What to do |
|---|---|---|---|
| Crunchtime | `select public.ct_night_status();` | `stopped` has words in it; a run with `finished_at` empty for hours; calls `failed` | After "429" or "not accepting requests": wait six hours, then one pass by hand. After "refused the gate": the vault word and the function no longer agree. A few failed calls: the next pass asks again |
| Items | `select * from public.ct_items_off(current_date - 1);` | Stores listed: their item lines are more than 1% off net sales | Nothing at first: 7:00 asks again, for two more mornings. Still there after that: look at that store and day |
| Store list | `select * from public.ct_location_changes order by id desc limit 20;` | Many stores closed on one day; or the store-list call failed with "looks wrong" | A list that would close more than a tenth of the stores changes nothing. Ask Crunchtime if it repeats |
| Oracle | `select stopped, stop_reason, last_ok_day, last_ok_at from public.orc_night_state;` | `stopped` is true, with a reason | Read the reason first. "password", "lockout" or "captcha": a person signs in. Then `docs/oracle_my_reports.md` says how to start it again |
| Reviews | `select * from public.gr_runs order by started_at desc limit 5;` | `status` failed, or "no key" | Check the key and the balance at Monid |
| Kept answers | `select k, made_at, took_ms from public.kept_answers order by k;` and `select what, refreshed_at, ms from public.insight_answers;` | A `made_at` from an earlier day, or `took_ms` climbing toward 120,000 (two minutes is the limit) | Run that function by hand and read the error. A finding that fails keeps its last answer |

A failed morning never takes anything off the pages: they keep showing the last day that came in.

## Switching off, and on again

One job off, nothing lost (put `true` to switch it on again):

```sql
select cron.alter_job((select jobid from cron.job where jobname = 'ct-night-six'), active := false);
```

- Crunchtime: `ct-night-six` and `ct-night-seven`. Calls already waiting are still worked off by the tick. To stop those as well, mark the run as
  stopped, and the next tick ends it: `update public.ct_night_runs set stopped = 'by hand' where finished_at is null;`
- Oracle: `orc-night-tick` and `orc-night-plan`. Reviews: `reviews-read`. Kept answers: `kept-answers`, `kept-donuts`, `kept-moneyback`, `kept-streaks`, `kept-suggest`, `kept-standing`, `kept-donut-live-1`, `kept-donut-live-2`, `kept-results`, `kept-goals`.

A morning that was missed: `select public.ct_nightly('six', true);` any time before midnight reads yesterday; give the day to read an earlier one
(`select public.ct_nightly('six', true, date '2027-01-02');`). Then `select public.insights_refresh();`, `select public.keep_sellthrough();`,
`select public.keep_donuts();` and `select public.keep_moneyback();`, one at a time.

## The limits every job keeps

Crunchtime gets two calls at once at the most, one request at a time inside each, a second between requests; a 429 stops everything for six hours.
Oracle is read one step at a time and never signs in a third time within 30 minutes. Nothing is ever tried in a loop.
