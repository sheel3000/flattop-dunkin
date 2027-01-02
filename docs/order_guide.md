# What to order from National DCP: the plan for the test

Written January 2, 2027, before the last six weeks were read. Nothing here places, sends or changes an order.

## What was looked at before this was written

- Order lines, visits, kept forecasts, register items and the Crunchtime book up to **November 21, 2026**. The rule and its settings were picked on trucks from October 25 to November 21 (46 stores) and September 27 to November 21.
- From the weeks after that, seen by accident while getting to know the tables: the truck totals of one store (306321) and the lines of its December 17 truck. Nothing was worked out from them.

## The question

For one truck at a time: if a store had ordered what the guide says, would it have run short of fewer things, with no more money on the shelf, than with a simple rule?

## The rule (fixed)

For each store and product, in full packs, decided two days before the truck from what was on file then:

1. **Use a visit**: packs bought against visits over the trucks of the last 10 weeks (a straight line through what had come by each truck and the visits up to it).
2. **Use until the truck after**: that, times the visits forecast made that morning. The truck after comes on the store's usual weekday (a weekday it came on in 4 or more of the last 6 weeks).
3. **Likely still there**: how far bought less used now stands above its second lowest point in those 10 weeks. Never under zero. It is worked out, not counted.
4. **Spare**: one swing of that product's use a visit from week to week (from the register and the recipes, the middle store) together with the forecast's own miss (4.1%), times the use.
5. Use + spare - likely still there, rounded up to a full pack.

Products: food and paper whose use a visit swings 20% or less from week to week by the register and the recipes, bought on 6 or more trucks since mid September. Limited-time things, new ones, ones that stopped, and ones no recipe mentions get no number.

## The rivals

**Same as last time**, and **the average of the last 4 trucks**, rounded. Also, as harder rivals: the average of the last 8; the average of the last 8 plus the same spare; use times the forecast with no "still there" part; and the guide with another store's "still there" (a placebo: if that does as well, the shelf part is doing nothing).

## How a truck is scored

- What was used: the register's items times the recipes, day by day (46 stores), scaled so that a product's use over the whole stretch equals what was bought. Recipes miss waste and staff food; the scale puts it back evenly.
- What was on the shelf: bought less used, lifted by just enough that **the store's own orders never ran out**. So a store's own order can never be scored as short (the mistake the donut audit found), and the shelf is the least it can have been.
- Every rule is given the same shelf before the truck. Then: was it short before the next truck (over a twentieth of a pack), by how many dollars, and what was left in dollars.

**What this can't show.** Nobody counted a shelf, so no real run-out is known. The guide's "still there" and the score's shelf both come from bought less used, so the test checks the arithmetic, not the shelf. On the weeks already looked at, the guide was **further** from what stores really ordered than an average of the last 8 ($25.90 against $18.97 a product and truck). That is printed again for the new weeks. A win here means "worth a look at the shelf", not "the store was wrong". The store's own order is never called worse than the guide.

## The line to pass (46 stores, trucks from November 22, 2026 to the last one whose next truck is on file)

The guide is used for a product only if all of these hold for the whole:

1. Short on fewer product-trucks than **each** of: last time, average of 4, average of 8. 95% range (stores and weeks redrawn together, 1,000 times) under zero against each.
2. No more dollars left than each of them: the top of the range under +3%.
3. Both halves (trucks November 22 to December 12, December 13 on) point the same way on 1.
4. The same way without trucks that cover Thanksgiving, Christmas or New Year's.
5. The same way at every store with a Crunchtime book (about 94), with the book's own "taken off by the recipes" between its Saturdays instead of the register.
6. It beats the placebo on shorts at no more dollars. If not, the "still there" part is dropped.

If 1 or 2 fails against the average of 4 or 8, the page uses that simple rule.

**By product**, if the whole passes: a product gets a number only if, in these weeks, it was short no more often than the averages of 4 and 8 (one point of slack) and left no more than 10% over the lower of the two. Otherwise "use your usual". With about 60 products some will pass or fail by luck; the doc says so.

Also shown, no line: following the guide for six weeks without anyone looking at the shelf (on the weeks looked at, it drifts: 10% short); the same with a shelf count on ordering day; trucks where the shelf already covered the need and a pack or more still came; second trucks in a week; lead times of 3 and 4 days.

The program is `tools/orderguide/exam.py` (run as `dev` on the weeks already looked at, before this was pushed; `exam` for the new weeks). On the old weeks it gave: short 3.8% of product-trucks against 16.8% (last time), 7.9% (average of 4), 7.1% (average of 8); left $40.61 against $42.45, $45.81, $42.77.
