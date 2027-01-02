# What runs by itself (written Jan 1, 2027)

Every timer is a pg_cron job inside the database. Nothing else runs on a schedule: no other server, no browser, no script.
Everything here only reads the vendors' systems. No job sends an email, places an order or deletes anything.

Times are Central. pg_cron counts in UTC, so each job is set for both UTC hours that can be the right one (winter and summer); it looks
at the Chicago clock itself, or does no harm the second time.

## The morning, in order

| When | Job (`cron.job.jobname`) | What it does | Needs |
|---|---|---|---|
| 4:30 | `weather-night`, every minute to 4:59 | Weather: the last 12 days of NOAA's record, yesterday's Weather Service report, the week's forecast. About 32 small requests, four a minute at most, done in about ten minutes. It sends only weather station numbers and places | Nothing |
| 5:05 | `reviews-read` | Google reviews for a third of the stores, so each store every third day. About 16 cents a month | The function secret `MONID_API_KEY` |
| 6:00 | `ct-night-six` (again 6:10, 6:20 if the first could not start) | Crunchtime: yesterday's sales, labor, items sold with sales by hour, the month's bills, then the store list. About 10 minutes | The gate word in the vault |
| 6:00 | `orc-night-plan`, then `orc-night-tick` every minute from 6:01 to 7:59 | Oracle: yesterday's net, checks, discounts, kitchen times, counter, what sold, offers, voids | The saved Oracle sign-in at Kernel |
| 7:00 | `ct-night-seven` (again 7:10, 7:20) | Crunchtime: whatever yesterday still lacks, stores whose items don't add up to sales, and sales and labor of the two days before once more. About 6 minutes | The same |
| 7:00 | `orc-night-plan` | Puts an Oracle step that failed once back in line | The same |
| 7:40 | `kept-answers` | Works out Find money and Delivered and rung up | Nothing |
| 7:45 | `kept-donuts` | Works out the Donuts pages and the donut order finding | Nothing |
| 7:47 | `kept-streaks` | Works out Streaks (Home, Stores > Streaks, each store's page) | Nothing |
| 7:50 | `kept-moneyback` | Works out Donuts > Money back | Nothing |
| 7:52 | `kept-suggest` | The old forecast's suggestions for the next six days, kept as a rival in the live donut test. It no longer scores anything by itself. It orders and sends nothing | The register days from 7:45 |
| 7:57 | `kept-standing` | Donuts > Orders > Suggested: what to change on each store's standing order. About 30 seconds. It orders and sends nothing | The register days from 7:45 |
| 8:05 and 8:10, again at 10:05 and 10:10 | `kept-donut-live-1`, `kept-donut-live-2` | The live donut test, January 4 to February 2: saves each rule's order for tomorrow and the day after. A second run adds only what is missing. `select donut_live_check();` says whether all is well | `kept-suggest` |
| Mondays 8:10 (9:10 in summer) | `weather-effects` | Works out again what weather and holidays moved with. About 8 seconds | Nothing |

- In winter the other three kept answers (not `kept-streaks`, which runs once, at 7:47 all year) also run an hour earlier, at 6:40, 6:45 and 6:50; in summer an hour later. The second run replaces the first.
- `ct-night-tick` (every 10 seconds) is not on the clock. It exists only while Crunchtime has calls waiting, in the morning or for a load by
  hand, and takes itself away when the line is empty. If it is missing in the afternoon, that is right.
- `ct-history-tick` (every 10 seconds) is the same kind of thing for a long load of history. It exists only while one is on, sends nothing from 3:55 to
  7:45 AM, waits an hour after a refusal and ends for the day at the third. `select public.ct_history_status();` says where it stands.
- Supplyit, National DCP and the emails have no timer. Those are read or sent only when someone does it.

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
- Oracle: `orc-night-tick` and `orc-night-plan`. Reviews: `reviews-read`. Kept answers: `kept-answers`, `kept-donuts`, `kept-moneyback`, `kept-streaks`, `kept-suggest`, `kept-standing`, `kept-donut-live-1`, `kept-donut-live-2`.

A morning that was missed: `select public.ct_nightly('six', true);` any time before midnight reads yesterday; give the day to read an earlier one
(`select public.ct_nightly('six', true, date '2027-01-02');`). Then `select public.insights_refresh();`, `select public.keep_sellthrough();`,
`select public.keep_donuts();` and `select public.keep_moneyback();`, one at a time.

## The limits every job keeps

Crunchtime gets two calls at once at the most, one request at a time inside each, a second between requests; a 429 stops everything for six hours.
Oracle is read one step at a time and never signs in a third time within 30 minutes. Nothing is ever tried in a loop.
