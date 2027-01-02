# What a visit is, and which stores a comp counts

Two rules. Each lives in one place in the database, and every page, finding and email reads it from there.

## Which system is right about what

| Number | From | Why |
|---|---|---|
| Sales | Crunchtime | Oracle ties to it within 0.03% every month of 2026. Oracle is inflated August 31 to September 3, 2025 |
| Visits (checks), average check | Oracle, without Mobile Guest | See below |
| Labor, food, items, sales by hour | Crunchtime | Oracle has no food and only some labor |

## Visits: read `sales_day.checks`, never `ct_sales_day.checks`

`sales_day` is a view with every column of `ct_sales_day`. Its `checks` mean the same thing in every year.

| Days | Count | `checks_how` |
|---|---|---|
| To February 21, 2026 | Crunchtime's daily count as it stands. It is Oracle's without Mobile Guest to within 0.1% a month | Crunchtime |
| From February 22, 2026 | Oracle's for the day, less its Mobile Guest checks (`visits_factor`) | Oracle |
| Oracle not read yet | Crunchtime's times `visits_scale.now_k` | worked out |

- **What changed.** On the business day of February 22, 2026, at every store at once, Crunchtime's daily count began leaving out about 2% more checks on a plain day, and far more on a free coffee or free donut day (16% on December 1, 2026). By every sign they are checks that come to $0. Nobody has confirmed it. Sales did not change.
- **Mobile Guest** is an order type in Oracle: 61,905 checks and $8,234 in December 2026. Crunchtime has never counted it. It is uneven between stores and moves: 2.6% to 12% of checks in a year at store 346590. With it in, that store's visits read -4% while its sales fell 9%; without it, -13%.
- **How sure.** Mobile Guest is on file by store for November and December 2026. For February to October 2026 it is worked out from the monthly totals: tried on November and December, a store's month is 0.4% off on average and within 1.1% 19 times in 20. Single store-days are about 1.5% from Crunchtime's count by the hour. All stores together are exact by month.
- **To make it better.** Read Oracle's order types by store for February to October 2026. `visits_factor_make()` picks them up by itself.
- **Count by the hour** (`ct_hours_day`) has no such change and is within 1% of visits. It can be held against a year ago.
- **The forecast** stays on Crunchtime's daily count, because staffing and the donut test stand on it. It reads `sales_day.checks_ct_now`, which puts the days before February 22, 2026 on today's count. Shown on a page, it is turned into visits with `visits_scale`.
- **Timer** `visits`: 6:38, 7:38 and 8:38 AM Central. By hand: `select public.visits_morning();`

## Comps: read `same_store_from()`

A store counts from 78 weeks (546 days) after its first day of $100 or more, so the day it is held against is at least 26 weeks after it opened.

- Stores trading when sales on file start (January 1, 2025, or the two weeks after) have no opening day on file. They count. An opening day is never guessed.
- Until then a store is "Still settling": its own change, no streak, no finding, no place in a ranking. `dunkin_settling(from, to)` lists them.
- Settling on January 2, 2027: 365831 (counts from February 27, 2027), 366189 (March 25, 2027), 363936 and 363984 (August 2, 2027), 366784 (April 9, 2028), 366541 (May 22, 2028).
- New code that holds a store against a year ago joins `same_store_from()`.

## Not changed, on purpose

`donut_expect`, `donut_money_refresh`, `dunkin_donut_pilot`, `order_guide_store`, `schedule_forecast`, `forecast_keep`, `forecast_score`, `offers_bring_make`, `addons_make`, `menu_stores_make`, `use_check`: each holds Crunchtime's count against itself on one side of the change. How people order shows Oracle's own list, Mobile Guest in. The counter leaves it out of its check count and average, and says so; its sales stay. Today so far (`dunkin_more`) still has it in.

## Where the 78 weeks count

- Same stores, streaks, goals, the stores table, labor, profit, food cost, orders, the Find money map and the labor finding (also as comparisons).
- `insight_new_stores` never holds a sister against a store that opened after sales on file start, and doesn't judge a sister that was settling when the new one opened. `insight_opened` is an older version nothing calls.
- How people order and pay, by month: Oracle's totals hold every store. A settling store is taken off both years once its own months are in `orc_store_month` for both; until then the page says they are still in. December 2025 is being read store by store.
- Items: nothing to do yet. Item sales start September 14, 2026, so no item is held against a year ago before September 2027. They are kept by state, not by store: before then `item_days_kept` needs the settling stores apart.
