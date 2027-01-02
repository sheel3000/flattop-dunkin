# Ordering donuts better: what we hold, what is missing, and how to test an idea

Written Jan 1, 2027. This page is the groundwork. **Suggested orders were built on it the same day: see `docs/donut_suggestions.md`.** They are only shown: nothing in this project places, changes or sends an order.

> Later on Jan 1: counting at close and in the morning exists (`docs/closing_count.md`). Once stores count, what was left and what sold by kind come from `donut_left_days()` and `donut_sold_days()`. Until then the gaps below stand.

## How an order works, as the data shows it

- A store has a **standing order** in Supplyit: pieces by product and weekday. On each day's order it is `starting`.
- Somebody on the customer's side can change one day (`cust_adj`). The export doesn't say who, when, or whether it was the store or the office.
- The kitchen rounds up to a full pack (`sup_adj`). Of 44,850 kitchen changes on file, all but 10 are exactly that, and none takes anything off.
- `ordered = starting + cust_adj + sup_adj` on every line. `invoiced` is what was billed; it differs from `ordered` on about 1 line in 600. Nothing on file says what was physically counted off the truck.
- **Packs**: 12 donuts, 6 coffee rolls or fritters, 120 Munchkins, of one kind. So the smallest change to one flavor is a dozen, and a kind a store carries costs at least one pack a day.
- On some stores part of the standing order is worked out by Supplyit's own forecast (`calculator` in `sup_order_templates`, 148 lines). It gives loose numbers such as 46, which are then rounded by hand or by the kitchen.
- A product on the standing order that isn't coming mostly leaves no line at all. Chocolate Crunch Munchkin was in 37 stores' templates on December 14 to 31, 2026, and came to none of those stores on those days. So the template is not proof of what comes; the order lines are.

## The one function to start from

`dunkin_donut_usual(p_store, p_dow)` (members; 1 is Monday), from two tables a service job can read for every store at once: `donut_usual_lines` and `donut_usual_groups`. The last 8 weeks, holidays left out, refreshed each morning.

| For each store, weekday and product | Field |
|---|---|
| Standing order on the latest such day, and in the template as last read | `standing`, `standing_day`, `template`, `by_forecast` |
| Usual (middle) delivery on the days it was taken, lowest and highest | `usual_delivered`, `low_delivered`, `high_delivered` |
| Days it was taken, of the days with an order | `taken_days`, `days_on_file` |
| Smallest pack, and the share of lines in whole packs of it | `pack`, `pack_fit` |
| Days changed, the last change and its size | `changed_days`, `last_change_day`, `last_change` |
| Times the flavor was picked at the register on a usual day: **the least it could be** | `usual_picked` |

| For each store, weekday and group (Donuts with fancies, or Munchkins) | Field |
|---|---|
| Usual delivery, rung up, and left; days with both on file | `usual_delivered`, `usual_rung`, `usual_left`, `days_both` |
| Kinds taken, and one smallest pack of each | `kinds`, `smallest` |
| Days more was rung up than came | `days_over` |

Only use rows with the newest `made_at`: an older one is a product no longer taken.

## What a good suggestion needs

| Need | What we hold | What is missing |
|---|---|---|
| What was ordered and came, by product | Every line from January 1, 2025: 37 stores in both years, 47 now | Nothing: read every morning from January 3, 2027, with the orders three days ahead (`sup_ahead()`) |
| What sold, by group | Register items, 46 stores, 28 days (Sep 14 to 20 and Dec 7 to 30, 2026, not all) | More days. At 3 or 4 of each weekday a usual is a hint. The morning read doesn't bring items in |
| What sold, by flavor | A flavor is picked on about 36% of donuts rung up; Munchkin flavors only by the box | Flavor picked every time, or shelf counts by flavor |
| What was left at close | Nothing. "Left" is deliveries minus the register, the most it could be | A count at close, by flavor or at least donuts and Munchkins. Two weeks at a few stores would do to start |
| What was thrown out or given away | Nothing: Supplyit's waste screen is empty; Oracle has a "Menu Item Waste" report nobody has pulled | A waste log, or that report if stores fill it in |
| When a flavor ran out | Nothing direct | Sales by item and hour. A kind that sells every hour and then stops at 9 AM was ordered too low, and its day's sales read lower than what people wanted. Our item lines are by day; hours are on file for checks only |
| Cut-off time and lead days | Nothing | Until what time, how many days ahead, and whether weekends and holidays differ |
| Pack rules | Smallest pack by product, from the lines | Whether half packs or mixed trays can be had, and at what price |
| Flavors a store must carry | Nothing | Dunkin's required list by period, and the least on the shelf at close that Dunkin' expects |
| How an order is changed | That it was changed | Who does it, on which screen, for one day or for the standing order, and whether the owner wants the standing order or the day changed |
| Known busy days | Holidays (`sched_holiday`), a year of orders | Local events, big pre-orders, offers such as free-donut days. A day like that must be left out of a usual or named |
| A new flavor | Its start and end day in the template | The calendar of what is coming |

A first version could work without the flavor data: keep the kinds, and set the **number of packs a weekday by group** from deliveries, the register and a few weeks of closing counts. The flavors then share those packs the way they do today.

## Cautions

- **Ordering less is not free.** A sold-out shelf loses a sale and often the drink with it. Set the cost of one donut short against one donut left before picking a number, and ask the owner for it.
- Deliveries minus the register overstates waste. Don't show it as waste.
- A usual built from days that sold out repeats the shortage.
- Stores that sell out have `days_over` above 0 or nothing left: never suggest less there.
- Fewer kinds is often the only way down: a slow store at one pack of each kind can't go lower without dropping one, and that is the owner's call and Dunkin's rule.

## How to test an idea before anyone uses it

1. **Get the days first**: register items for every day back to May 2025 for the 46 stores, then the closing counts.
2. For each store and day from a start date on, work out the order from **only what was known by the cut-off** for that day. Nothing from the day itself or after it.
3. Round to packs, keep the required kinds, and hold it against what was rung up and what was really ordered.
4. Score it three ways, by store: pieces left, pieces short (rung up above the suggestion), and dollars, using the kitchen's price for a piece left and the owner's cost for a piece short. Report holidays and offer days on their own.
5. Hold it against three plain rules: the standing order as it is; the same weekday last week; the middle of the last 8. If it doesn't beat the middle of the last 8, use that.
6. A sold-out day hides what people wanted. Score only days with something left, and say how many were left out.
7. Test on weeks it never saw: build on May 2025 to August 2026, check on September to December 2026.
8. Then a trial on paper: show the number to a few managers for two weeks next to what they order, with closing counts, and change nothing.
9. Only then let a person copy it into Supplyit. Sending it there by machine needs the owner's and the kitchen's yes.

## Questions for the owner

Until what time can a day's order be changed, and how many days ahead? Who changes it: the manager, a district manager or the office? Which flavors must every store carry, and how much should be left at close? What does running out cost, in the owner's words: is one short worse than three left? Would five stores count what is left at close for two weeks?
