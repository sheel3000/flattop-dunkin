# What to order from National DCP: the plan for the test

The plan was written January 2, 2027, before the last six weeks were read; what came of it is at the end. Nothing here places, sends or changes an order.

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

# What came of it

Run once, January 2, 2027, on the commit after the plan (`2357030`). 46 stores, 61 products, 9,736 product-trucks, November 22 to December 31.

| Way | Short, in 100 | Short, $ | Left before the next truck, $ | How far from what the store ordered, $ |
|---|---|---|---|---|
| The store's own order (never short, by the way it is scored) | 0 | 0 | 49.47 | 0 |
| Same as last time | 14.5 | 3.88 | 53.56 | 26.73 |
| Average of the last 4 | 6.0 | 1.12 | 57.20 | 21.83 |
| **Average of the last 8** | **4.8** | **0.79** | **55.21** | **20.47** |
| The guide | 18.9 | 9.14 | 36.95 | 39.68 |

**The guide fails its line.** It was short far more often than the average of the last 8 (13.8 points more, range 0.8 to 29.7) and no better in either half, or at the 86 stores with a Crunchtime book (14.5 against 5.4). One product of 61 passed, which is luck. So the page uses **the average of the last 8 trucks**. It beat the average of 4 on both counts, on the old weeks too (7.1 and $42.77 against 7.9 and $45.81).

**Why it failed, looked at afterwards.** A fault of mine: after a holiday truck that came on Wednesday it took Thursday for the next truck, so it planned for one day. With the true days it is short 6.6 in 100 and leaves $45.71: 1.8 points worse than the average of 8 (0.6 to 3.2), with 17% less left. It still fails. That second run is on weeks already looked at and proves nothing by itself.

**The visits forecast didn't help either**: bought a visit times the forecast, with no shelf part and the true days, was short 6.4 in 100 and left $50.56.

## With a shelf count

Worked out on the same weeks, with the true truck days. Somebody counts two days before the truck, up to about 15% off. Order: use until the truck after plus a quarter, less what will be there.

| | Short, in 100 | Left, $ | The store's own, at the least |
|---|---|---|---|
| October 25 to November 21 (looked at first) | 1.5 | 36.73 | 38.45 |
| November 22 to December 31 | 2.1 | 38.07 | 49.52 |
| The same, spare of a fifth | 3.2 | 34.68 | 49.52 |
| The same, counts up to 30% off and a fifth | 6.3 | 35.17 | 49.52 |

The quarter was picked after seeing these, so it is a choice and not a finding. A spare from each product's own swings did no better than a flat one (3.4 short, $32.93), so the flat one is used.

**Following any of these for weeks without looking at the shelf goes wrong**: the average of 4 ends up short 9.8 in 100 with $83 left.

## What else the trucks say

- **Orders are as tight as whole cases allow, give or take.** A perfect order, knowing the use ahead, would still leave about $19 a product against the stores' $40 (old weeks).
- **After a big truck the next one isn't smaller.** For things on most trucks, real orders correct for the trucks before no more than the same orders shuffled (-0.03 against -0.04 to -0.09, both stretches). For things bought now and then they do (-0.23 against -0.04 to -0.09). Either the shelf isn't looked at, or use the register can't see moves too.
- **Second trucks are rare.** From August 30 to December 31: 2,426 trucks, 41 small bills under $800 at 22 stores ($5,012 in all), 8 trucks off their day outside holiday weeks. Rush fees on the bills: $775.
- **A pack or more came early on 20 in 100 product-trucks** ($94,700 of $743,481 in six weeks at 46 stores): what was there already covered the use and the spare. It is money sitting, not money lost.
- **Crunchtime's book can't stand in for a count**: the middle product shows 2.6 weeks of buying on hand, a quarter show over 5; milk 3.4 weeks.

## Checked

- All 5,242 usuals in the database were worked out again outside it from the order lines: none differ. Visits over the eight trucks match by hand at every store with them.
- A first version lost the visits at 68 stores shut on Christmas. Found while drawing the page, and mended (`20270103012000`).
- Visits: everything here starts June 1, 2026, after the change in how checks are counted (about February 23, 2026). The visits forecast leans a quarter on the year before, so from late February 2027 it may wobble until the `visits` fix is in. Only the shelf count uses it.

## Not known

What was asked for (bills show what came), how many days ahead the order closes, what is on any shelf, what was thrown out or moved between stores.
