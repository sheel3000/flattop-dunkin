# Schedule page, version 2: where each number comes from

Migration `supabase/migrations/20270101043000_schedule2_data.sql` (applied Dec 31, 2026, 10:25 PM Central as `schedule2_data`).
One table (`schedule_rosters`), four functions for the page, two helpers nobody outside the database can call.
Every example number below is made up.

## Rules that hold everywhere

- **A day counts once it is over** (Central time). Today is never in an average and never in "what was worked".
- **Transactions** are checks counted by the hour they were rung (`ct_hours_day.checks`). Crunchtime also gives each register's own count for the day (`ct_sales_day.checks`); it runs about 2% lower on most days, so the two are never mixed. Where a day is on file only as a day total, transactions come back null.
- **Sales** are the register's lines by hour (`ct_hours_day.amount`). They add up to the day's net sales (within 1% on all but a handful of store-days checked).
- **Labor** is the store's total for the day from Crunchtime's clock-ins: hours, overtime hours, cost. Nothing by person. Cost is what that feed puts on the hours (`valueAdjusted`); whether it carries salaried managers or payroll taxes is not known from the feed, so expect it to read lower than labor on a P&L.
- **Holidays**: Thanksgiving, Christmas Eve, Christmas Day, New Year's Day, July 4.
- A store or week with nothing on file gets the same structure back with empty lists and nulls. Nobody who is not on the members list gets anything but `{"allowed": false}`.

## `dunkin_schedule_demand(p_store, p_week)`

`{ allowed, store, week, days[7], last_year[], rate, usual }`

**`days[i]`**: `{ day, weekday (0 = Sunday), holiday, n_days, based_on, basis, hours: [{hour, checks, sales}], checks, sales }`

- `hours` is the average of the most recent same weekdays on file **before the week**: at most eight, none more than 13 weeks older than the newest one used (so a year-old day is never blended with this year's), holidays left out when ordinary days exist.
- Each hour is the total for that hour across those days divided by `n_days`. A day with nothing rung in an hour counts as zero for that hour. Only hours that appear on at least one of the days are listed; no hour is made up.
- Each hour is rounded to two decimals and the day's `checks` and `sales` are the sum of its hours, so the page's numbers always add up. They can differ from a hand average of the day totals by a few hundredths.
- `based_on` lists the days used, oldest first. `basis` says what they are:
  - `weekdays`: ordinary same weekdays.
  - `same_holiday`: the day planned is a holiday and the same holiday a year earlier is on file by the hour, so that one day is used (`n_days` 1).
  - `holidays_only`: the only same weekdays on file are holidays.
  - null with `n_days` 0: nothing on file.
- A holiday whose last-year day is not on file by the hour (not loaded, or the store was closed) falls back to ordinary weekdays. `holiday` still names it.

What the page can say, from the fields alone:

| When | Words |
|---|---|
| `basis` weekdays | "Built from the last 6 Tuesdays on file: Nov 24, Dec 1, Dec 8, Dec 15, Dec 22, Dec 29." |
| `n_days` 1 | "Built from one Tuesday (Dec 29). One day is thin." |
| `basis` same_holiday | "Christmas Eve: built from Christmas Eve last year (Dec 24, 2025)." |
| `holiday` set, `basis` weekdays | "Christmas Eve. Last year's is not on file for this store, so this is an ordinary Thursday. Expect it to be different." |
| `basis` holidays_only | "The only Fridays on file are holidays (Dec 25)." |
| `n_days` 0 | "No Tuesdays on file for this store yet." |

**`last_year[]`**: `{ day, weekday, holiday, checks, sales }` for the same seven days 364 days earlier, only the ones on file. `day` is the earlier date; line it up by `weekday`. Because it is the same weekday and not the same date, a holiday can land on it (`holiday` says so). `sales` comes from the hours when they are on file, otherwise from the day's net sales; `checks` is null unless the hours are on file.

**`rate`**: `{ hourly, from, to, days }` or null. Labor cost divided by labor hours over the 28 days ending on the latest day of labor on file, counting days that have both hours and a cost. "Labor here cost $15.00 an hour over 28 days, Dec 3 to Dec 30." It is a blended average: overtime already worked is inside it, and a week costed with it adds no overtime premium of its own.

**`usual`**: `{ checks_per_labor_hour, sales_per_labor_hour, labor_share, from, to, days }` or null. Over those of the rate's days that also have sales by hour on file (it carries its own dates): transactions divided by labor hours, sales divided by labor hours, and labor cost as a **percent** of sales (24.1 means 24.1%). "Over 27 days this store rang 9 transactions and $75 for each hour of labor; labor was 20.0% of sales."

People needed in an hour is the page's own sum: that hour's `checks` divided by the store's own ratio (`settings.checks_per_person_hour` on the roster), with `usual.checks_per_labor_hour` as the number to start from. `usual` counts every clocked hour, including ones not spent serving.

## `dunkin_schedule_actual(p_store, p_week)`

`{ allowed, store, week, days: [{ day, clocked_hours, overtime_hours, cost, net, checks }] }`

The days of that week that are over and have anything on file. `clocked_hours` is regular plus overtime; `overtime_hours` is the store's total; `net` is the day's net sales (the hours' sum when the day total is not on file); `checks` as above. A part that is not on file is null. A future week is an empty list.

## The roster: `schedule_rosters`, `dunkin_roster_get`, `dunkin_roster_save`

One row per store: `people`, `settings`, when it was saved and by whom. Row security on, no policies, closed to the page's sign-in roles: the two functions are the only way in or out, and each reads or writes only the row of the store it was asked for.

- `dunkin_roster_get(p_store)` gives `{ allowed, store, people, settings, updated_at }` exactly as saved; `[]`, `{}` and null for a store nobody has saved.
- `dunkin_roster_save(p_store, p_people, p_settings)` replaces the whole list and the whole settings object and gives `{ allowed, saved: true, people (count), updated_at }`, or `{ allowed: true, saved: false, why }` with `why` one of `store` (not a store on file), `people`, `settings`.
- A person: `id` (text the browser made, 1 to 64 characters, no spaces, not repeated), `name` (not blank, under 80 characters, one line), `role` (up to 40 characters or null), `max_hours` (0 to 168 or null), `minor` (true or false), `avail` (null, or seven entries Sunday to Saturday, each null or `{from, to}` as "HH:MM"; `to` may be "24:00", and a `to` earlier than `from` ends the next morning), `note` (up to 500 characters or null). Fields left out come back as null, false or seven nulls. Any other field is refused. At most 300 people.
- Since January 2, 2027 a person may also carry `under16` (true), `usual_hours` (0 to 168) and `over40` (true). They come back only when they say something. No age or birthday is kept. A store's rules for a draft are apart, in `schedule_rules`.
- Settings: only `checks_per_person_hour` (above 0, up to 1000, or null), `roles` (up to 30 texts of up to 40 characters) and `usual_week` (up to 300 rows shaped like a saved schedule: `{n, c: [7 texts]}`). Any other key is refused. Under 300,000 bytes in all.
- Names on a roster and in its usual week are typed by operators. They are never logged, never sent to a model, never returned by anything but these two functions, and never come from Crunchtime or Oracle.

## Overtime against hours actually worked, per person: what it would take (not built)

Today the page can show two things honestly: overtime the store clocked in total (`overtime_hours`), and overtime a schedule plans (a person's scheduled hours against `max_hours` or 40, from what operators typed). It cannot say "this person has already worked 33 hours this week", because only store totals are kept.

The request is already being made. `crunchtime-pull` asks Crunchtime's clock-in feed once a store a day and gets a line per punch with an employee number and regular, overtime and adjusted hours; it adds them up and throws the per-person part away. So this needs no new reads, only a decision and four changes:

1. **The rule.** "Nothing about any employee comes from Crunchtime: store totals only" would have to become "hours by employee number are kept; no names, no pay". That is the owner's call, in writing.
2. **A table**, `ct_labor_person_day (location_code, day, employee_number, reg_hours, ot_hours, punches, open_punches)`, one row per store, day and employee number. Hours only: no name and no pay (a person's cost divided by their hours is their wage). Row security on, no policies, closed to the sign-in roles, like the roster.
3. **The pull** writes those rows next to the store total it writes today.
4. **A link and a read.** An optional `employee_number` on a roster person, typed by the operator (`sched_person` refuses unknown fields today, so that is a change to it), and a new function that gives, for one store and week, each roster person's worked hours by day and week to date. The page then adds what is still scheduled and flags who will pass 40.

To settle first with whoever runs payroll: which day the pay week starts (overtime is by pay week, which may not be the Sunday-to-Saturday week the page uses), whether Crunchtime's own overtime hours already follow that week, and whether one person carries the same number at every store (hours at two stores of one employer are normally added together).

## Oracle by quarter-hour

`orc_store_quarter` (store, business day, quarter-hour: net sales, checks, labor cost, parked cars) exists as of Dec 31 but had no rows when this was written, so nothing could be compared by the hour. The demand function does not read it and should not yet:

- Oracle and Crunchtime count transactions differently. On the day totals that are on file from both (`orc_store_day`), net sales agree within 1% almost everywhere, but Oracle's check count runs about 4% above Crunchtime's check-by-check count and is within 1% on only about one store-day in five. A demand built on Oracle would not line up with `usual` or with "what was worked" unless all three moved together.
- Oracle's sign-in lasts minutes and is renewed by hand; Crunchtime's history loads unattended.

It is worth preferring later, for a store-day where it is on file, because it is finer (the rush inside the hour), it carries what labor cost in each quarter-hour (a store total, never by person), and it does not take a request for every hundred checks the way Crunchtime's check feed does. The honest way is a new version of the function that takes demand, `usual` and actual from the same source for a store, says which source in the answer, and is first checked hour by hour against Crunchtime on the days both have.

## Not done here

- `members.stores` (a per-person store limit) is still not enforced anywhere; these four functions would join the list in `20261231204000_people_roles.sql` when it is.
- No timers. The numbers move when the Crunchtime loads move.

## How it was checked

- On a throwaway local database with made-up rows whose answers can be worked out by hand: eight of ten Tuesdays used, a late hour on one day divided by all eight, holidays left out, a year-old day not blended in, a holiday built from last year's, the fall-back when last year's is missing, today left out, a second store's loud numbers never leaking, an empty store, an unknown store, no week.
- On the project, inside transactions that were rolled back, with the test member and made-up people: save then get, a second save replaces, another store untouched, eleven kinds of bad input refused with a reason, a non-member and a call with no sign-in get `{"allowed": false}` from all four. Afterwards the test member is gone and `schedule_rosters` is empty.
- The rate, the three `usual` numbers and a weekday's totals for one real store matched plain queries written separately.
- With the app's public key, the four functions, the two helpers and the table all answer "permission denied".
- Each function in the database has the same md5 as in the migration file.
