# Do donuts run out? Asking the register's hours

Written January 1, 2027, 11:49 PM Eastern, **before looking at any sales by hour for this.** It only looks. Nothing places, changes or sends an order, and the live Munchkin test isn't touched.

## Why

Donut orders can't be cut, or moved between flavors, as long as nobody knows which flavors run out. Nobody counts. But the register's lines are on file by hour, button by button: how many donuts, and which flavors were picked. If a flavor runs out, its button goes quiet while people still come in. That can be seen without counting anything.

## What is used

- `donut_hours()`: pieces and flavor picks by store, day and hour (Crunchtime). Visits by hour: checks in `ct_addons_hour`. What came: Supplyit.
- **Days**: October 25 to November 14 to choose how to measure (**look days**). **November 15 to December 20 to judge (judge days)**, those with hours on file, named days apart. Exam 1 used November 15 to December 2 for totals. Nobody has looked at their hours.
- **Early** is before 11:00. **Late** is 15:00 until the store's last hour with 3 visits or more. The hours between are left out, so one doesn't run into the other.
- A day is always compared with its own morning. A busy day sells more at every hour; what matters is whether the evening falls behind what its own morning says.

## Question 1: does a store's case run out?

For each store-day, **evening strength** = (late donuts per late visit / early donuts per early visit) against the same for that store on its other days.

- **Full days**: 95% or more of what came was rung up. **Easy days**: 70% or less.
- **Pass**: on the judge days both hold.
  1. Pick a full day and an easy day at random: the full day has the weaker evening at least **75 times in 100** (50 is a coin toss).
  2. With the mark set where 1 easy day in 10 would be called a sell-out by mistake, at least **half** of the full days are called.

## Question 2: do flavors run out?

For each store, day and flavor: **how tight** = pieces that came, against what that flavor usually sells there on that weekday's traffic (the store's picks on all its other days, scaled up to its donuts rung up). The flavors of all stores and days are put in five equal groups, tightest to loosest.

**Evening picks against expected** = the picks of the flavor late in the day, against its own early picks times what late picks are to early picks for all flavors together at that store.

Why this way: a tight flavor sells well by definition, so its picks as such prove nothing. Its evening against its own morning does.

- **Pass**: on the judge days all three hold.
  1. In the tightest fifth, evening picks are at least **20% lower** against expected than in the loosest fifth.
  2. The 95% range of that gap, by day, doesn't touch zero.
  3. It goes the same way across the five groups: no more than one step out of order.
- **A check that it isn't something else**: the same sum with each flavor's tightness taken from another day of that store must show nothing (under 5%). If a flavor is simply a morning flavor, that would show here as well, and it isn't running out.

## Question 3, only if question 2 passes: do people take another?

On days when more of a store's flavors are tight, late donuts as a whole should fall by as much as those flavors lose if nobody takes another, and not at all if everybody does.

**Taking another** = 1 less (what the evening lost in all) / (what the quiet flavors lost). It has no pass line, because any answer is useful. **It is only used if its 95% range is no wider than half** (say, 30 to 80%). Otherwise: "still not known".

## What follows

- **All fail**: said plainly. Donuts stay as they are until somebody counts.
- **Question 1 or 2 passes**: a donut order can be built from it: more of what goes quiet early, less of what never does. That order is a new rule with its own test, on days not used here. Passing here is not a saving.

## What it can't see

- About one donut in three has its flavor picked. Five kinds have no button and boxes lean the other way, so question 2 is about the flavors that are picked.
- A flavor can also go quiet because the tray looks poor, or because it is moved or taken off.
- A case filled again during the day from another store.

## The answer: no

Looked at once, January 1, 2027, 11:20 PM Central: November 15 to December 6 and December 11 to 20 without Thanksgiving's four days. 1,094 store-days, 44 stores, 28 days.

**For the owner: sales by hour can't tell us reliably that donuts ran out. On days when nearly everything rang up, evenings are weaker, but so are many evenings with plenty left, and by flavor, the hours can't tell us either way. So donut orders stay as they are until stores tap in the flavor they sell or count what is left at close.**

| | Needed | All stores | Without the 24-hour stores | Only the four 24-hour stores |
|---|---|---|---|---|
| **1. The case**: the full day has the weaker evening | 75 in 100 | **69** | 71 | 69 |
| Full days called, with 1 easy day in 10 called by mistake | 50% | **28%** | 35% | 43% |
| Full days, easy days | | 76, 573 | 55, 551 | 21, 22 |
| **2. Flavors**: tightest fifth weaker in the evening than the loosest | 20% | **the wrong way: 38% stronger** | 34% stronger | 44% stronger |

- **Question 1 fails.** There is something in it: the more of the case rings up, the weaker the evening, step by step (1.18 of its usual where under half rang up, 0.69 where all of it did). It holds on average. For one store on one day it is wrong too often to order by.
- **Question 2 fails, and gives no answer either way.** Flavors that came tight had stronger evenings, not weaker. That doesn't show that they never run out. On the look days the measure's own check had already failed (a 17% gap where under 5% was allowed), so it was known to be off. One likely reason is the measure: a flavor that sells well but had a slow morning tends to catch up in the evening, and that can hide a tray going empty. Not checked. Another measure would need other days, because these have now been seen.
- **Question 3 isn't asked**, as written: it needed question 2. Whether people take another flavor is still not known.
- Two of the six 24-hour stores (350816, 356841) have no kitchen orders on file, so they aren't in this. Left out for good: December 7 to 10, hours not on file.
- No donut order is built from this.

## The query

One store and its dates in, one line an hour out: store;YYMMDD;hour;visits;donut pieces;Munchkin pieces;flavor=picks|flavor=picks. All stores and three weeks fit one call.

```sql
with h as materialized (select location_code c, day d, hour h, grp, flavor, sum(rung) r, sum(pieces) p from donut_hours(FROM, TO) group by 1,2,3,4,5),
v as (select location_code c, day d, hour::int h, sum(checks) v from ct_addons_hour where day between FROM and TO group by 1,2,3),
g as (select c,d,h, coalesce(sum(p) filter (where grp='Donuts'),0) n, coalesce(sum(p) filter (where grp='Munchkins'),0) m, coalesce(string_agg(f,'|'),'') f
      from (select c,d,h,grp,sum(p) p, string_agg(flavor||'='||r::float8,'|') filter (where flavor is not null and r>0) f from h group by 1,2,3,4) z group by 1,2,3)
select string_agg(concat_ws(';', coalesce(v.c,g.c), to_char(coalesce(v.d,g.d),'YYMMDD'), coalesce(v.h,g.h), coalesce(v.v,0), coalesce(g.n,0)::float8, coalesce(g.m,0)::float8, coalesce(g.f,'')), E'\n') s
from v full join g on g.c=v.c and g.d=v.d and g.h=v.h
```

## Log

| When (Eastern) | What |
|---|---|
| Jan 1, 11:49 PM | Written. Looked at so far: the shape of the tables, three rows of one store's checks by hour (October 28), and which days are on file |
| Jan 1, 11:51 PM | **Look days read** (`tools/donut_sellouts.py`, October 25 to November 14: 832 store-days, 44 stores). Neither question looks good there. Case: the full day has the weaker evening 65 times in 100 (needs 75), 22% of full days called (needs 50), only 36 full days. Flavors: the wrong way round, tight flavors had the **stronger** evening (1.22 of expected, loosest 0.74), and tightness borrowed from another day gave a 17% gap where under 5 is allowed |
| Jan 1, 11:51 PM | **Measuring fixed, before any judge day is opened.** As written above, with these details: store-days with 20 visits or more early and late, and 10 donuts early for question 1; 2 added above and below in question 1 so that small evenings don't jump; a flavor needs 5 picks at that store on other days; the store's late share is moved with that day's own late visits. Comparing each flavor with its own evening at other stores (`--own`) was tried too and changes nothing that matters. It stays out. The pass lines stay as they were |
| Jan 2, 12:08 AM | **Written before the judge days are opened.** Six stores ring up all night and never close: 306321, 344422, 350816, 355183, 356841 and 358568. The measure takes a store's evening up to its own last hour with 3 visits, but it has no closing time for these six, and their hours from midnight count as early. It isn't changed now. It is run as fixed, and the same is shown with and without those six beside it. The pass lines are read on all stores |
| Jan 2, 12:20 AM | Judge days with hours on file, settled before opening them: November 15 to December 6 and December 11 to 20, Thanksgiving's four days apart. December 7 to 9 have no hours yet and December 10 only 14 stores, so those four are left out and won't be added later |
| Jan 2, 12:20 AM | **Judge days looked at, once.** Both questions fail on all stores, and with and without the 24-hour stores. Nothing was changed after |
| Jan 2, 12:33 AM | The checker's reading taken in: question 2 says nothing about flavors either way, and the owner's sentence says so |
