# Suggested donut orders (Donuts > Orders > Suggested)

Written Jan 1, 2027. **It only shows. Nothing places, changes or sends an order, and nobody is written to.**

**Changed the same evening.** Donuts are now ordered kind by kind and the score counts a flavor running out: `docs/donut_types.md`. **The savings in the tables below look at the day's total only. They were too good: with flavors counted, the version they describe saved about nothing. Don't quote them.** The corrected score was wrong too (`docs/donut_test_plan.md` says how). The new test is in: what may be said is in `docs/donut_test_plan.md`, for Munchkins only.

## How a number is made

1. **Visits**: the forecast page's, as it stood the morning of the order (`forecast_days`). Where it has none: the middle of the last 8 same weekdays' checks, moved halfway by the last two weeks, then by how last year's checks ran in the same week. Snow of 1 in. or more when forecast.
2. **Donuts per check** at that store, newer days counting more, with a weekday pattern: half all stores', half how the store spreads its own orders over the week.
3. **Named days**: the geometric middle of how its checks moved last year and how much more it ordered then. The day after a holiday uses checks only. Never under what it takes now, unless the day runs 20% or more under usual.
4. **Spare**: the forecast's own past misses say how far a day can run over. The order covers running short up to the point where one more left costs as much as one more short.
5. **Packs**: donuts pack by pack to the kind where the next one is worth most (`donut_kinds`). Munchkins: one of each kind, then full packs on top, and flavors share them by what is picked at the register (`donut_split`), or by what sold in the counts once a store has 14 sure days. A kind whose last day has passed in Supplyit's template goes out, and one that has started comes in.
6. **Guards**: never less where a store may have sold out (that weekday in 5 weeks, or 15% of its days). Never more than a fifth under what it takes now, until it has 10 closing counts in 28 days.
7. **A plain rule takes a store over** after 10 test days, if it was a fifth cheaper there.

## Run the test again

```sql
select public.donut_test();               -- every day with the register on file, 1 and 2 days ahead, at 3 costs of running short (about 16 seconds)
select public.keep_donut_suggestions();   -- the same for new days, then suggestions, score and the card (about 47 seconds)
```

After a load of older register items, `keep_donut_suggestions()` finds the missing store-days by itself and tests all of them. Settings are rows in `donut_suggest_set`.
**When October 25 to December 2 is in**: pick settings on days before December only, set `score_from` to 20261201 and `score_clean` to 1, and run both. Until then the card says "First look". If the settings are not picked again on the earlier days, leave `score_clean` at 0.

## First result, totals only, out of date: 15 days, December 12 to 30, 2026, 46 stores, one day ahead

Holidays and 65 store-days that may have sold out are left out. Cost = left at the kitchen's price + short at the price in the heading, a store and day. "Left" is delivered minus rung up, the most it could be.

| Donuts (625 store-days) | Order | Left | Days short | $1.60 | $3.20 | $4.80 |
|---|---|---|---|---|---|---|
| **Suggested** | 344 at $1.60 | 89 | 9.3% | **$36.26** | **$41.97** | **$45.59** |
| Standing order | 388 | 129 | 1.1% | $45.19 | $45.73 | $46.26 |
| Middle of last 8 plus 20% | 316 | 66 | 19.8% | $37.03 | $51.30 | $65.57 |
| Middle of last 8 plus 40% | 357 | 102 | 8.6% | $40.71 | $46.21 | $51.71 |
| Stores better than standing | | | | 38 of 46 | 30 | 27 |

| Munchkins (682 store-days) | Order | Left | Days short | 44 cents | 88 cents | $1.32 |
|---|---|---|---|---|---|---|
| **Suggested** | 721 at 44 cents | 353 | 0.6% | $32.41 | $33.51 | $34.34 |
| Standing order | 786 | 418 | 0.3% | $38.22 | $38.32 | $38.42 |
| Middle of last 8 plus 20% | 630 | 268 | 5.6% | $27.50 | $30.28 | $33.06 |

- **Munchkins lose to the plain rule because of our own guard.** Without the limit of a fifth the forecast costs $27.61, the same as the plain rule, and runs short on 2.9% of days instead of 5.6%.
- **At $4.80 a donut the gain over the standing orders is gone** ($0.30 a day, give or take $5, when each day counts the same).
- Two days ahead: $35.96 for donuts. The cut-off matters little between one and two days.
- It loses most at two stores with a few very big days (about 100 donuts over, which look like pre-orders).
- Not a clean test: the settings were looked at on these same days.

## Ways tried, side by side (average miss, donuts / Munchkins)

| Way | Miss |
|---|---|
| Middle of the last 8 same weekdays | 19.7% / 27.0% |
| Average of the same weekdays | 19.8% / 26.3% |
| First version: visits times donuts per check | 18.1% / 25.0% |
| The same straight from donuts, no visits | 18.3% / 25.1% |
| First version plus the store's own order pattern (60%) | 17.6% / 24.2% |
| First version plus last year's season | 16.6% / 23.7% |
| **Both (kept)** | **16.1% / 23.0%** |
| Both, without visits | 16.0% / 23.0% |
| Both, with the last week's drift at all stores | 16.3% / 23.1% |
| Both, leaving free donut days out | 16.2% / 23.1% |
| Both, half and half with the middle of the last 8 | 17.2% / 24.4% |

- Better than the middle of the last 8 at 40 of 46 stores for donuts, 41 for Munchkins.
- With our own simple visits forecast, visits times donuts per check is no better than going straight from donuts with last year's season on top.
- **With the sales and visits forecast (branch `forecast`, `forecast_days`) it is a little better.** Same 15 days, one day ahead, only what was known that morning:

| Way | Donuts | Munchkins |
|---|---|---|
| Straight from donuts, no season | 17.6% | 24.3% |
| In use now | 16.1% | 23.0% |
| Checks from the `forecast` branch times donuts per check | 15.6% | 22.4% |
| The real checks, had they been known | 14.8% | 21.9% |

  So most of the miss that is left is in donuts per check, not in visits. Not switched over yet: `forecast_kept` was still empty at 5:35 PM on January 1, and 15 days around one Christmas is thin. To switch, take `visits` in `donut_expect()` from `forecast_days(day, day, null, known_to + 1)`, fall back to today's sum where there is no row, and leave `season` and the holiday's checks out, since that forecast has them. Keep our own snow step: its snow days were worse than a plain average.
- Picked on one half of the stores and scored on the other, or picked on December 12 to 19 and scored on December 20 to 30, the settings in use come within a point of the best pick.
- Last year's season was checked on visits over all of 2026: the miss goes from 5.5% to 5.3% (half strength is best there).
- Tried later: pooling stores that behave alike. No gain. Limited-time flavors as a cause: not tried.

## What the hours say about selling out

Sales by hour were on file for 286 store-days on January 1. On 42 of them the register rang up 95% or more of what came, and on all 42 donuts sold to the last hours. So "rung up as much as came" mostly does not mean sold out. Where hours are on file, a day counts as sold out only if donuts stopped early (`donut_stopped`).

That cuts both ways: leaving those days out of the score flatters a smaller order. With them in (690 store-days):

| | Suggested | Standing | Better at | Days short, suggested and standing |
|---|---|---|---|---|
| Donuts, $1.60 | $42.73 | $48.43 | 36 of 46 | 16.2%, 7.2% |
| Donuts, $3.20 | $53.91 | $56.24 | 29 | 12.9%, 7.2% |
| Donuts, $4.80 | $63.78 | $64.06 | 27 | 10.9%, 7.2% |
| Munchkins, 44 cents | $32.62 | $38.37 | 42 | 1.4%, 0.9% |

## Tables and functions

`donut_group_days`, `donut_expects`, `donut_tests`, `donut_suggestions` (kept as they stood that morning, with the score beside them), `donut_suggest_set`. Members read `dunkin_donut_suggest(day, times)` and `dunkin_donut_suggest_store(store, day, times)`, each under 0.1 second. All tables have row security on and no policies.

## Gaps

| Gap | What we do meanwhile | Who can close it |
|---|---|---|
| What running short costs | $1.60, with two and three times that beside it | Bud (`order-short`) |
| Cut-off and days ahead | One to six days ahead. One sign: the January 1 order already read "Closed" at 7:44 PM the evening before | Tarek (`order-cutoff`) |
| What is left at close | Delivered minus rung up | Counts at close (`order-count`) |
| Which flavor sold | Flavors picked at the register | Counts at open and close |
| Required flavors, and the least at close | Every kind keeps a pack; no least is set | Bud or Dunkin' (`order-flavors`, `order-shelf`) |
| Free donut days and big pre-orders | Nothing: they look like busy days | Tarek or the office (`order-offers`, `order-big`) |
| More rung up than came | Left out of the test | A manager (`order-over`) |
| One kind fewer on slow days | Asked, never suggested | Bud (`order-kinds`) |
| Supplyit read by hand | The page says how far orders go. A day is scored only when its order is in | Us |
| Register items before December 3, 2026 | Crunchtime stopped taking requests on January 1 | Crunchtime, then the history load |
