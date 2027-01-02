# Loading Crunchtime history (written Jan 1, 2027)

How to load past days from Crunchtime into the dunkin database, one feed and one range of days at a time.
Everything here reads only. Nothing is ever sent to Crunchtime but the question.

## The rules first

- Only our own stores: the functions ask only for store codes that are in `ct_locations`. Never add a code by hand.
- No people data. Labor is kept as store totals only.
- One request to Crunchtime at a time for each call, with a pause of a second before each. At most two calls at once, for everything together.
- The only schedule is the morning read (6:00 and 7:00 AM Central). Anything else runs only when someone queues it with `ct_load`.
- No real numbers (sales, hours, store counts) in a commit or a file name. They stay in the database.

## The feeds

Since Jan 1, 2027 the functions are called only by the database, which sends the word from the vault: load by hand with
`select public.ct_load(...)` (see "The nightly read"). The bodies below are what it sends.

| Feed | Function | Body for one day | Kept in | Noted in `ct_history_log` as | Requests to Crunchtime |
|---|---|---|---|---|---|
| SALES | `crunchtime-pull` | `{"what":"sales","day":"2025-12-01"}` | `ct_sales_day` (net, gross, tax, voids, comps, paid outs, deposits, over/short, registers, checks) | `sales` | 1 a store a day |
| LABOR | `crunchtime-pull` | `{"what":"labor","day":"2025-12-01"}` | `ct_labor_day` (regular hours, overtime hours, cost, head count, punches: store totals only) | `labor` | 1 a store a day |
| HOURS | `crunchtime-pull` | `{"what":"items","only":"hours","day":"2025-12-01"}` | `ct_hours_day` (checks, guests, amount by hour) | `hours` | 1 for every 100 checks: about 5 a store a day |
| ITEMS | `crunchtime-pull` | `{"what":"items","day":"2025-12-01"}` | `ct_items_day` and `ct_hours_day` | `items` | the same as HOURS |
| MIX DETAIL | `crunchtime-more` | `{"what":"detail","day":"2025-12-31","to":"2025-12-01"}` | `ct_mix_detail` (amount by part of the day, kind and account) | `detail` | 1 a store a day |

Three more feeds, added Jan 1, 2027 (`crunchtime-more` version 3), for purchases and counted stock:

| Feed | Function | Body | Kept in | Noted as | Requests to Crunchtime |
|---|---|---|---|---|---|
| ORDERS AND BILLS | `crunchtime-more` | `{"what":"orders","month":"2026-06"}` | `ct_orders` (vendor, status, bill total, dates) | `orders`, with the first day of the month | 1 a store a month |
| ORDER LINES | `crunchtime-more` | `{"what":"orders","month":"2026-06","lines":true}` | `ct_orders` and `ct_order_lines` (product, pack, quantities, price billed) | `order_lines` | 1 a store a month, about a second |
| STOCK COUNTS | `crunchtime-more` | `{"what":"counts","day":"2026-11-28"}` | `ct_counts` (quantity and value by product and storage place) | `counts` | about 4 a store a count |

READ FIRST: these "counts" are Crunchtime's own book quantities, not shelf counts (see the nightly section). Do not take stock or usage from them.
Counts loaded this way hold counted lines only: lines Crunchtime keeps under no storage place (UNASGN) are book quantities
that are never counted, and are left out (`crunchtime-more` version 4). Dec 19 and Dec 26, 2026, loaded earlier another way,
hold both kinds, so compare days with `storage <> 'UNASGN'`.
Bills are found by the date on the bill. A month noted as `order_lines` also counts as done for `orders`. A month that is not
over should be asked again later with `"again":true`, because bills keep arriving. Counts are taken on Saturdays; a day
without a count answers 404. Orders are always asked one own store at a time. No person fields are kept from either feed.
With the script: `tools/ct_history.sh lines 2026-12-01 2025-07-01` walks the months back; `tools/ct_history.sh counts 2026-11-28 2026-10-03`
walks the Saturdays in steps of 7 days; `orders` works like `lines`. Measured: ORDER LINES about 2.1 seconds a store a month
(all open stores, one month: about 4 minutes); STOCK COUNTS about 4.3 seconds a store a count (all open stores, one Saturday:
about 8 minutes). Both answered for July 2025 and June 2025; bills answered nothing for December 2024.

Function addresses: `https://aivtwfnbawtiprbtsgma.supabase.co/functions/v1/crunchtime-pull` and `.../crunchtime-more`.

More fields, all optional, the same for every feed:

- `"to":"2025-12-31"`: a run of days in one request, at most 31. May be earlier than `day` to walk backward.
- `"stores":["123456"]`: only these stores (codes not in `ct_locations` are dropped).
- `"closed":true`: also stores that are no longer open. Left out, only open stores are asked.
- `"again":true`: ask again what was already answered.
- `"pause":1500`: milliseconds before each request (1000 or more; 1050 if left out).
- `"seconds":100`: how long one call may work (at most 120). Left out: 100 for SALES and LABOR, 45 for HOURS and ITEMS,
  80 for MIX DETAIL. Do not raise it for HOURS and ITEMS: a call that reads about 80 pages of checks runs out of the
  function's CPU allowance and dies ("CPU Time exceeded", seen Jan 1 with four copies of HOURS).

A day noted as `items` also counts as done for `hours`. A day noted as `hours` is still asked again for `items`.
What a call has read is written and noted as it goes: every 20 store-days for SALES and LABOR, every 3 for HOURS and ITEMS
(`crunchtime-pull` version 7, Jan 1, 2027), every 10 for MIX DETAIL. A call that dies part-way loses only the last few.
Days must be before today (the functions count today six hours behind UTC).

What the answer looks like:

```
{"ok":true,"what":"labor","mode":"day","noted_as":"labor","day":"2025-12-15","to":"2025-12-15","stores":1,
 "asked":1,"got":1,"empty":0,"failed":0,"skipped":0,"left":0,"limited":0,"stopped":null,"noted":true,
 "calls":1,"statuses":{"200":1},"said":"","ms":926}
```

- `asked`: store-days asked of Crunchtime in this call. `got`: loaded. `empty`: Crunchtime has nothing for that store and day (404). `failed`: anything else.
- `skipped`: store-days already answered before, not asked again.
- `left`: store-days of this request still open. Send the same request again until it says `left: 0`.
- `stopped`: `"time"` is normal (the call ran out of its seconds; send it again). Anything else is a stop rule, below.
- `limited`: above 0 means Crunchtime said 429.

## Running the script (retired Jan 1, 2027: use `ct_load`)

```
tools/ct_history.sh <what> <first-day> <last-day> [minutes]
```

`what` is `sales`, `labor`, `hours`, `items` or `detail`. The last day may be earlier than the first to walk backward.
It can be stopped at any moment and started again with the same line.

```
tools/ct_history.sh sales  2025-12-31 2025-12-01        # December 2025, newest day first
tools/ct_history.sh labor  2025-11-30 2025-11-01 60     # November 2025, stop after an hour
tools/ct_history.sh hours  2025-12-31 2025-12-01
tools/ct_history.sh detail 2025-12-31 2025-12-01        # asked a month at a time, one store through its days, then the next store
CT_LANE=b tools/ct_history.sh labor 2026-11-30 2026-11-01   # a second copy of the same feed on other days
```

- `CT_LANE`: a short name that tells two copies of the same feed apart. A second copy with the same feed and lane is refused.
- `CT_PROGRESS`: the file of finished days (default `~/.flattop-dunkin-history.tsv`). It only saves time. What counts is
  `ct_history_log` in the database. When in doubt, start with an empty file: a day that is already answered costs one quick
  call and no request to Crunchtime.
- `CT_EXTRA`: more body fields, for example `CT_EXTRA='"stores":["123456"]'`.

The script ends with code 0 when it reached the last day, 3 on a 429, 4 on another stop from the function, 1 when the function
gave no proper answer three times.

## Seconds for one store and one day (measured Jan 1, 2027)

| Feed | Seconds a store a day | All open stores, one day | All open stores, one month, one copy |
|---|---|---|---|
| SALES | 1.2 | about 2 minutes | about 1 hour |
| LABOR | 1.2 | about 2 minutes | about 1 hour |
| HOURS and ITEMS | 5 to 6 (more for a busy store) | about 10 minutes | about 5 hours |
| MIX DETAIL | 3 | about 5 minutes | about 2.7 hours |

Crunchtime takes no more than 100 checks a page, so HOURS cannot be made quicker by a bigger page: a bigger `size` is refused with a 400.
Eighteen months with one copy: about 19 hours for SALES, the same for LABOR, about 90 for HOURS, about 48 for MIX DETAIL.

## How far back each feed answers

Tried Dec 31, 2026 with one request each on two long-open stores:

- SALES answered 72 months back, the furthest tried.
- MIX DETAIL, LABOR and the checks feed (HOURS and ITEMS) answered 24 months back, the furthest tried.

So the 18 months wanted (July 2025 on) are in reach on every feed. A store answers 404 for days before it opened and for days it
was shut (nearly every store on Dec 25). Stores that are closed today had nothing on the two days tried (Jul 1 and Dec 31, 2025),
so the load asks open stores only.

## How to tell a range is whole

A day is whole for a feed when every open store has an answer noted for it, loaded (200) or nothing there (404).
Set the feed and the two days:

```sql
with days as (select generate_series(date '2025-12-01', date '2025-12-31', interval '1 day')::date as day),
     stores as (select code from ct_locations where active and code <> '000000')
select d.day,
       (select count(*) from stores) as stores,
       count(distinct l.location_code) filter (where l.status in (200, 404)) as answered,
       count(distinct l.location_code) filter (where l.status = 200) as loaded,
       count(distinct l.location_code) filter (where l.status = 404) as nothing_there,
       count(distinct l.location_code) filter (where l.status not in (200, 404)) as to_ask_again
from days d
left join ct_history_log l on l.day = d.day and l.what in ('sales') and l.location_code in (select code from stores)
group by d.day order by d.day;
```

For HOURS use `l.what in ('hours', 'items')`. The range is whole when `answered = stores` on every day.
A day with `to_ask_again` above 0 is asked again simply by running the same line once more.
Then look at the figures themselves: stores with sales each day next to the days around it, and the month's total next to the
months around it. A store missing on one day only, with a 404 noted, was shut that day.

What is on file by feed:

```sql
select what, min(day) as first_day, max(day) as last_day, count(distinct day) as days,
       count(*) filter (where status = 200) as loaded, count(*) filter (where status = 404) as nothing_there,
       count(*) filter (where status not in (200, 404)) as to_ask_again
from ct_history_log group by what order by what;
```

## What is loaded (Jan 1, 2027, 03:30 UTC)

- Before the history load there were only the days the daily pull had brought in: SALES and LABOR from Dec 17, 2026,
  ITEMS and HOURS from Dec 24, 2026, MIX DETAIL for Dec 30, 2026. Those days have no note in `ct_history_log`, so the
  history load asks them once more. That is harmless (the same row is written again), and for SALES it fills the check count,
  which the daily pull did not keep before Dec 29.
- SALES history: Dec 24 to 31, 2025 whole. The rest of December 2025 and November 2025 are loading now, then December and
  November 2026, then back month by month from October 2026 to July 2025.
- MIX DETAIL history: one store's December 2025 (a timing test). It follows SALES, in the same order of months.
- LABOR and HOURS: loaded by a second job with this script. Dec 30 and 31, 2025 were whole for LABOR when this was written.

## The nightly read (applied Jan 1, 2027; timers ON since Jan 1, 2027)

- `supabase/migrations/20270101170000_night_read.sql`: pg_cron and pg_net, two tables (`ct_night_runs`, `ct_night_queue`) and the
  functions. Its long comment at the top says what it does, how, and every stop rule. Read that first.
- `crunchtime-pull`, `crunchtime-more` and `crunchtime-try` read the header `x-night-gate` and ask the database (`night_gate_ok`)
  whether the word is right. No word in their source. The word sits in the vault (`night_gate`), made inside the database.
- `supabase/migrations/20270101172000_night_timers.sql`: the two timers, and how to switch them off.
- `supabase/migrations/20270101171000_dunkin_ct_status.sql`: `dunkin_ct_status()`, what a signed-in member may see of it (below).

What a morning looks like (Central time):

| When | Pass | What is asked |
|---|---|---|
| 6:00 | `six` | Yesterday's SALES, LABOR and ITEMS (which fill HOURS in the same read) for every open store, asked again whatever was there. The bills with lines for yesterday's month (and the month before, in a month's first seven days). Last, the STORE LIST, one request. |
| 7:00 | `seven` | Yesterday for every store with no loaded answer, and ITEMS for every store whose lines don't add up to its net sales. Then SALES and LABOR of the two days before yesterday, whole, once more. ITEMS of those two days only where they are missing or don't add up. |

Items since `20270102020000_night_items.sql` (Jan 1, 2027). Until then the step asked for the same checks and kept only the hours:

- **Cost**: not one request more. One request is 100 checks, about 5 a store a day, 5.5 seconds a store, 5.3 minutes for every open store with two
  calls at once (the hours step of Jan 1). It runs after sales and labor, before the bills, and is over by about 6:10.
- **Whole or not**: a store's item lines have to add up to its net sales within 1%. `ct_items_off(day)` lists the stores that don't; they are asked
  again at seven for yesterday and the two days before. A line Crunchtime has since taken off stays on file, so such a store can stay marked.
  Of the 1,619 store-days on file on Jan 1, two are off: one by 1.8%, one by 4.7%.
- **Size**: about 30,000 lines a day for every store, 174 bytes a line with the two indexes: 5.2 MB a day, 1.9 GB a year.
- **How long to keep them (a proposal: nothing is deleted or summed up yet)**: full lines by store, day and item for 100 days (about 520 MB). Most findings
  use the last 30 days or fewer; Delivered and rung up uses every day on file, and the Munchkins finding goes back to an older week, so those two would have to
  read the sums first. Before a day leaves, two sums: items by store and week (about a quarter of the lines, 450 MB a year) and items by state and day
  (about 2,200 lines a day, 140 MB a year). `donut_register_days` already keeps what rang up of donuts and Munchkins by store and day for good.
  Taking full lines off is a delete, so it waits for the owner.
- **The store list**: `{"what":"stores"}` on `crunchtime-pull` (version 10), one request. Stores that are new, closed or open again go into
  `ct_location_changes`. A list that would close more than a tenth of the stores (or more than five, if that is more) is not believed and changes nothing.

Each pass is queued as calls for half of the stores each, and a ten-second tick sends them: two in flight at most, each call
one request to Crunchtime at a time as always. The tick exists only while there is work. A pass ends with one line in `ct_pulls`
(`night:six`, `night:seven`), and `food_month_refresh` and `prices_refresh` are run if bills or counts came in.

The weekly stock counts are not read at night. They are Crunchtime's own book quantities, not shelf counts (every line is
marked "by exception", the same stores' stock value climbs in a straight line month after month), so `dunkin_food` gives
"used" as null with a "used_note" and food cost is what was bought. A count can still be loaded by hand with `ct_load`.

How long, measured on the two hand runs of Jan 1, 2027: the six o'clock pass 9.9 minutes, the seven o'clock pass 6.2.
Never more than two calls at once (checked against the functions' own log). One stray in the seven o'clock pass, loaded on its second ask. In a month's first week the six
o'clock pass also reads last month's bills, about 2 minutes more.

What the review changed before it was applied (each tried on a scratch Postgres with a pretend function):

- Rows being added while the tick was just taking itself away could have waited for ever, and every later morning behind them.
  `ct_nightly` and `ct_load` now wait for the tick, and a pass puts a missing tick back.
- An answer that could not be read, or a call that could not be sent, would have failed the whole tick every ten seconds. Now only
  that call fails. The same for a refresh of the food and price tables that runs into the two-minute limit.
- One store answering "Not accepting requests" three times could have stopped the whole run. It is now asked twice at most.
- A pass still open after three hours is given up. The six quiet hours after a 429 count from the end of the run, not its start.
- "left" in the summary now counts calls that never got an answer; the line in `ct_pulls` says so when the tables were not refreshed.

What a member can read, `select dunkin_ct_status()` (the Data page's "pulled" only said when something was last loaded):

```
{"allowed":true, "switched_on":true, "late":false,
 "last":{"pass":"seven","day":"2026-12-31","started_at":"..","finished_at":"..","minutes":6.1,
         "state":"good | partly | stopped | running","why":null,"asked":0,"got":0,"nothing_there":0,
         "tables_ok":true,"missing":[{"what":"sales | labor | items | hours | bills | stores","for":"2026-12-31 | 2026-12","stores":2}]},
 "passes":[..the newest 14, each like "last"..],
 "yesterday":{"day":"2026-12-31","stores":0,"feeds":[{"what":"sales","loaded":0,"nothing_there":0,"missing":0}, ..labor, {"what":"items",..,"off":0}, hours]},
 "store_list":{"read_at":"..","open":0,"changes":[{"what":"new | closed | open again","store":"..","on":"2027-01-02"}],"not_listed":[]}}
```

`late` is true when the timers are on, it is past 6:30 AM Central and the first pass has not started. `tables_ok` is null when no
bills came in. Someone who is not a member gets `{"allowed":false}`.

For items, "loaded" counts the stores whose lines add up and "off" those whose lines don't. "not_listed" names open stores that the newest store list leaves out.

Not covered by the nightly read: mix detail, stock, and lines Crunchtime takes off a day or a bill later (rows are only added or updated).
Everything else that runs by itself is on one page: `docs/what_runs_by_itself.md`.

Loads by hand go through the same queue and need no word:

```sql
select public.ct_load('sales', '2026-07-31', '2026-07-01');            -- a day a call, newest first
select public.ct_load('lines', '2026-12-01', '2026-11-01');            -- a month a call
select public.ct_load('counts', '2026-11-28', '2026-10-03');           -- every seventh day
select public.ct_load('labor', '2026-12-30', null, '{"again":true}');  -- ask again (the store list is filled in)
select public.ct_night_status();                                        -- where the queue stands
```

They wait behind the nightly's calls, and the cap of two in flight holds for everything together. After a load of bills or
counts by hand the small tables are worked out again by themselves when the load's run closes.

Stop rules, all in `ct_night_tick`: a 429, the function's own "four errors in a row", Crunchtime's "Not accepting requests"
at the third one in a run (`c_trip` = 3: one or two are strays, left open and asked again at seven, and counted in the run's
summary as "strays"), or a refused gate stop every open run for good; after a 429 nothing new can be queued for six hours. A
call with no proper answer is sent three times at most. Nothing loops.

Tested Jan 1, 2027 on a scratch Postgres with made-up stores and a pretend edge function (not on the real database): a whole six
o'clock pass with calls that run out of time and go on where they stopped, the seven o'clock pass, a stop on "Not accepting
requests" and the seven o'clock pass picking up what was left, a 429, a refused gate, calls that die, time out or never answer,
and loads by hand waiting behind the nightly. Never more than two in flight in any of them.

## Long loads of history: `ct_history_go` (Jan 1, 2027)

`20270102110000_history_loads.sql`. Use this, not `ct_load`, for anything that takes more than a few minutes. It has its own tables and its own timer,
so a fault in it cannot touch the morning read. What is different from `ct_load`:

- One call at a time. On "Not accepting requests" the load stops at once, sends nothing for a full hour, then goes on with the store it left open. The
  third one in a day (Chicago) ends it: nothing starts again before the next day, and someone has to start it (`20270102114000_history_hour_rule.sql`).
- A 429, or any other answer that is not 200 or 404, ends it for the day the first time. Two calls in a row with no answer from Crunchtime, or three that
  died on our side, end it too. Every refusal is a row in `ct_history_refusals`.
- It makes room for the morning by itself: nothing is sent from 3:55 to 7:45 AM Central, nor while the morning's queue has work, nor after 7:45 until
  both passes are over. If one of them was stopped, the load stops too.

```sql
select public.ct_history_plan_items('2026-10-25', '2026-12-23', '{"addons":true}');  -- makes the list: items where missing, donut-kitchen stores. Sends nothing
select public.ct_history_go('items 2026-10-25 to 2026-12-23');                       -- starts it, or goes on after a stop
select public.ct_history_status();                                                   -- where every load stands, and why it waits or stopped
select public.ct_history_hold('items 2026-10-25 to 2026-12-23');                     -- stops it by hand
```

A day runs from 7:45 AM to 7:45 AM Central here, so a night is one day (`20270102201000_history_night_day.sql`). `ct_history_go` says no after the third "Not accepting requests" of a day, or after one 429 or other error that day (`20270102140000_history_go_on.sql`).
A load also ends by itself when the database reaches 2,500 MB, and at the first add-on or donut-hour write that fails.

How far it is: "got" store-days, "next" the day it is on, "waits" why it is waiting. Days read before donut hours were kept are asked once more with
`select public.ct_history_plan_hours('2026-12-07', '2026-12-20');`, which makes the load `donut hours 2026-12-07 to 2026-12-20`; then `ct_history_go`. Stores whose items are on
file are asked with `only: "hours"`, so the item lines are not written a second time (`20270102141000_history_hours_light.sql`).
After a run of days, `select public.keep_items();` (12 days a call, until `left` is 0) brings the kept answers up to date.

Pace, measured: 7 store-days (35 requests) a call of 45 seconds, about 460 store-days an hour. Calls out of the database go in batches: a slow call to another
function (`site-look`, up to 100 seconds) holds back the ones queued after it. That is not Crunchtime being slow. The same holds at 6:00 with Oracle's
calls, and can make the six o'clock pass up to about 26 minutes long.

On file through it since Jan 1, 2027: the recipe list from page 41 to its end, page 105 (`raw_pulls`, two rows, because a call stops at 40 pages).
Those two rows were asked WITHOUT `includeDetails=true`, so they hold no ingredients: that says nothing about the recipes. Recipes have to be asked with
`{"what":"recipes","page":41,"extra":"includeDetails=true"}` (page 20 asked that way is identical to the first pull; without it, none has ingredients).

## Add-on totals: what was bought together (Jan 1, 2027)

`ct_addons_hour` (`20270102111000_addons_hour.sql`), filled by `crunchtime-pull/addons.ts` when an items call says `"addons":true`. Not one request more: it
works on the pages the items read already has. Written last, and a fault in it shows only in the answer (`addons.fault`). Totals only, nothing about one
check or one person.

- One row a store, day, hour and way of ordering: checks with a drink, food, a donut, both; pieces; checks with one, two, three or more pieces; drinks by
  cup; amounts. About 55 rows a store a day.
- A check comes as its own group with its items, linked by `checkNumber`. `revenueCenter` on the item says how it was ordered, as a code.
  The codes are Oracle's order types: each store's November 2026 amount by code against Oracle's net by order type for the same month.

  | `way` | Order type | Stores compared | Middle store is off by |
  |---|---|---|---|
  | 3 | Drive Thru | 42 | 0.03% |
  | 10 | Mobile DT | 41 | 0.00% |
  | 1 | Eat In | 46 | 0.08% |
  | 9 | Mobile Walk In | 46 | 0.00% |
  | 17, 18 | Kiosk Eat In, Kiosk Carry Out | 40, 40 | 0.00% |
  | 21, 20, 19 | DoorDash, Uber Eats, Grubhub | 43, 46, 37 | 0.00% |
  | 15 | Mobile Guest | 34 | 1.67% |
  | 7, 6 | Online Order, Mobile Order | 6, 5 | 0.00% |

  Any other code: not named yet. Show it as "other", don't guess.
- What is a drink, food or a donut goes by the name on the register (`kindOf`). New names fall to `other`.
- Proof on one busy store-day: the same checks as the hours read in every hour, and amounts that add up to net sales to the cent.
- **Donuts by hour.** The same call also fills `ct_donut_hours` (`20270102113000_donut_hours.sql`): every donut, fancy and Munchkin line of the register by
  hour, one row a store-day, about 1.5 KB. Read it with `donut_hours(from, to, store)`: pieces by button, and the flavor where a line names one. A flavor line
  names a piece already counted on another button, so the two are never added together. A day's lines add up to the day's items exactly.
- **Off in the morning read.** `20270102112000_night_addons.sql` turns it on. It is written and tried in a rolled-back transaction, NOT applied.
- Two sample weeks for every open store would be about 5,800 requests, near 3 hours, one call at a time. Days whose items are already on file have to be
  asked again for this, because single checks are never kept.

## What is planned for every store, and its size (Jan 2, 2027)

All of it is made and "ready" (`20270102200000_history_rest.sql`). Start one at a time with `ct_history_go`, in this order. About 480 store-days an hour when
nothing else calls out of the database; add an hour for each refusal (about one in 1,400 to 11,000 requests so far).

| Load | Store-days | Requests | Hours | Size |
|---|---|---|---|---|
| `items other stores 2026-12-01 to 2026-12-25`: items, add-on totals, donut lines, the stores without a donut kitchen | 1,369 | about 5,600 | about 3 | about 85 MB |
| `hours week of ...`, nine weeks: sales by hour, add-on totals, donut lines, every open store. No item lines | 6,419 | about 27,500 | about 13.5 | about 85 MB |

**Where it stands (Jan 2, 2:52 AM Central).** Stopped for the night by the third refusal, at 2:17 AM. Of the December items Dec 10 to 25 are in for every store that
was open, and Dec 9 in part. Left: 495 store-days, Dec 9 back to Dec 1, about 2,000 requests, near an hour. None of the nine weeks has been started.
Order from here: this load, then the weeks of Feb 23, Apr 13, Jul 13 and Sep 14; the other five wait for a decision. Not planned: add-on totals for Dec 24 and Dec 26 to 30
at the stores without a donut kitchen (their items are on file, without them).

The nine weeks, Monday to Sunday, chosen without a holiday in them: Jan 5, Feb 23, Mar 9, Apr 13, May 11, Jun 8, Jul 13, Aug 10 and Sep 14, 2026 (the first day
of each; the February week ends on Mar 1). Newest first. Of the September week the donut-kitchen stores are on file already, without add-on totals.
A store that had not opened yet answers 404, one request a day.

**Book stock every Monday.** `ct_monday_stock()`, timer `ct-monday-stock`: last Saturday's book stock at every open store, after both morning passes are over
(7:50, 8:05, 8:25 or 8:50 AM Central, whichever comes first). About 4 requests a store, near 400 in all, 8 minutes, 2 to 3 MB a week. It goes through `ct_load`, so the
morning's own stop rules hold, and a long load waits for it. First time: Monday, Jan 4, 2027. Book quantities, not shelf counts.

## Known gaps in the items on file (checked Jan 1, 2027)

- Nov 3, 2026, stores 346262, 352059, 352513 and 359605: the item lines come to 1.4% to 1.9% less than net sales. The cause is not known; the pieces may be
  a little short. At the other donut-kitchen stores every store-day from Oct 25 to Dec 6 agrees with net sales within 1%.
- Nov 26, 2026, store 345176: closed for Thanksgiving, so nothing is there. Not the same as zero sold.
- Nov 4, 2026, store 363934 (no donut kitchen): noted as read by an early test, but its items were not kept.
- A note in `ct_history_log` is not proof that item lines are on file. Count the stores in `ct_items_day` as well.

## Stop rules

1. A 429 from Crunchtime: the function stops at once and says `limited` above 0, the script ends with code 3. Do not start it
   again. Tell the coordinator, wait a good while, and go on with one copy only.
2. Four errors in a row: the function stops and says `"stopped":"four errors in a row"`, the script ends with code 4. Read
   `statuses` and `said` before anything else.
3. Three answers in a row that are not a proper answer from the function: the script ends with code 1.
4. A store that keeps failing for a day: after three tries the script moves on. The day stays open and is asked again on the
   next run of the same line. Never loop on a failure.
5. Never more than two copies a job, and never two with the same feed and lane.
6. Keep the pause. One second is the floor the function allows.
