# Donut orders by type

Written Jan 1, 2027. **It only shows. Nothing places, changes or sends an order.** The order as a whole: `docs/donut_suggestions.md`.

**Being tested again (`docs/donut_test_plan.md`). Every dollar on this page is withdrawn**: a donut that ran out was counted at $1.60 though it was never paid for (about $1.20 is lost), and the order as it came was charged for flavors running out on top of what it really sold. The tables stay here as a record.

## Why

A store can have 130 donuts left and be out of sprinkles since ten. The first test looked at the day's total only, so it never saw that. Counted by flavor, the first version saved 14 cents a store and day, not the $8.93 its card said. It is replaced.

## How the order is built now (donuts)

1. **What people ask for by flavor** (`donut_mix`): the flavors picked at the register in the last weeks, half as much every 28 days back, leaning on all stores as if they were 240 more picks. About one donut in three has its flavor picked.
2. **Kinds the register doesn't name** keep the share they have today: Choc Frosted Cake, Chocolate Frosted, Strawberry Frosted, Da Donut, Bud's Special and custom donuts.
3. **Pack by pack** (`donut_kinds`): one pack of each kind, then the next pack to the kind where it is worth most, until the next one isn't worth its price or the floor is reached (a fifth under what it takes now; what it takes now where it may have sold out or on a named day).
4. When a flavor is out, a quarter of people are counted on to take another (half in the score). Nobody has measured it.

**Munchkins are still split as they are today.** The picks came nearer on the whole, but at only 14 of 23 stores, and an order built from them cost no less.

## Is the split better?

Settings picked on December 9 to 17, scored on December 18 to 22 and 27 to 30. Share of donuts put on the wrong flavor:

| Split | Over the stretch |
|---|---|
| The same number of packs of each | 24.3% |
| As it is today | 12.4% |
| **Picks leaning on all stores (in use)** | **7.7%**, better at 42 of 45 stores |
| What small counts alone would give | 4.8% |

## Are the picks a fair sample?

Partly. Single donuts carry about one pick for every two; boxes are half of all donuts and carry about two picks a box, so the mix leans toward what sells one at a time. For it: stores that pick a lot and stores that pick little agree (0.88 out of 1), and a store's own taste on odd days shows up on even days (0.62). With boxes corrected as far as the numbers allow, the new order still costs less ($54.49 against $63.89). Only counts can settle it.

## The score, flavors counted

414 store-days, December 18 to 30 without the holidays, one day ahead. Cost = left at the kitchen's price + short at the price in the heading, a store and day. **Flavors are an estimate from the picks.**

| | $1.60 | $3.20 | $4.80 |
|---|---|---|---|
| As it came | $71.64 | $97.25 | $122.87 |
| First version | $71.50 | $102.38 | $133.37 |
| Middle of the last 8 plus 20% | $87.10 | $147.62 | $208.13 |
| **Suggested** | **$64.02** | **$80.20** | **$92.02** |
| Saves, give or take the days | $7.62 ± 2.78 | $17.06 ± 9.09 | $30.85 ± 18.73 |
| Better at, of 46 stores | 36 | 36 | 39 |

At $1.60 it orders 379 instead of 406, leaves 107 instead of 133, and runs short of 16.9 instead of 16.0. So at the low cost the gain is less left over, not fewer empty trays.

Not a clean test: settings for the day's total had been looked at on these same days.

**Where it costs more than the store's own order** ($1.60): 306395 ($29.60), 350473 ($14.30), 359290 ($11.30), 357350 ($8.00), 343414 ($6.20), then 355037, 355519, 345283, 351391, 352291. 306395 and 350473 have big days that look like pre-orders, which the store knows about and the register only shows afterward.

## Munchkins and the limit of a fifth: the owner decides

An order never drops more than a fifth under today's until a store has 10 closing counts. For Munchkins that limit costs money. Test days, cost a store and day at 44 cents:

| Most it may drop | Cost | Short, pieces a day |
|---|---|---|
| **A fifth (in use)** | $39.28 | 10.4 |
| 30% | $35.46 | 13.8 |
| 40% | $34.26 | 16.3 |
| No limit | $34.12 | 18.3 |

30% gets most of it. The setting is `step_down` in `donut_suggest_set`, which donuts share: it needs a second row before Munchkins can differ.

## Tried, and not used

- **Stores that behave alike, pooled**: no gain on days it hadn't seen.
- **Capping very big days**: no real gain.
- **The store's own change to its order**: from day to day it hardly says how the day goes (0.17 to 0.19). But on the 81 store-days where a store raised its order by a fifth and by 60 or more, it sold 1.27 times the forecast, against 1.04 otherwise. Worth about $1.50 a store and day more if Supplyit's coming orders were read each morning. They aren't, so it is used in looking back only (`own_order_ahead` is 0).
- **Last year's orders for the season**: say no more than the checks.
- Not tested on their own: stores that lost visits to a new one nearby, and limited-time flavors.

Used: visits from the forecast page (`donut_visits`), a donut miss of 16.0% instead of 17.0%, and last year's extra orders in full on days like Christmas Eve (355 expected instead of 311; 453 were sold, so still too low).

## What only counts can fix

- The five kinds the register doesn't name.
- What is truly left: today it is delivered minus rung up.
- When a flavor ran out, and whether people took another.
- The mix in boxes.
- Going under the limit of a fifth.

If the true mix were known, donuts would save about $2.40 to $2.70 a store and day more, Munchkins about $1.80 (worked out, not measured).

## Run it again

```sql
select public.donut_type_test(date '2026-12-18', 1);   -- from that day, one cost of running short at a time: 1, 2 or 3. All three over 9 days took 72 seconds
select public.donut_mix_score();                        -- how near the split comes
```

`keep_donut_suggestions()` does the newest days by itself. Members read `kinds` in `dunkin_donut_suggest(day, times)`: flavor, takes now, likely asked for, suggested, left, short, stores fewer, stores more, stores it can be read at.
