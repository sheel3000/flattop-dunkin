# Donut orders: what an independent check found

Written January 1, 2027. Read only. The checker built its own test from the raw tables before reading the helper's code or results. Nothing here places, changes or sends an order. **Exam days (November 15 to December 2) were not looked at, only their rows counted.**

## In short

1. **The claim of $7.62 to $30.85 a store and day does not hold.** Scored properly, the same orders run from **$14.90 lost to $3.60 made**, depending on something nobody has measured: whether people take another donut when theirs is gone.
2. **For donuts, no saving has been shown.** Simple rules (last week, or the middle of recent weeks, plus spare) lose money against what the stores order today.
3. **Munchkins look like the real money.** About $4.60 to $7.60 a store and day if no order drops more than a fifth. Still an estimate on December days already looked at.
4. The most donuts could ever save, knowing each day's sales ahead, is **$35.62**. No real rule gets near it.

## What was used

46 stores, December 3 to 30, 2026. Scored December 10 to 30 (21 days, 943 store-days), because a rule needs a week to learn from. Holidays stay in unless a line says otherwise. Each "+-" is a 95% range from day to day; all stores share the same days, so the days are what count.

| | Donuts | Coffee rolls, fritters | Munchkins | From |
|---|---|---|---|---|
| Came, a store and day | 395 | 14 | 826 | `sup_order_lines`, invoiced |
| Rung up | 279 | 7 | 379 | `ct_items_day` |
| Kitchen's price | 33 cents | 71 cents | 9.4 cents | `unit_price` |
| Rung up for | $1.60 ($1.56 after free donut lines) | $2.49 | 44.7 cents | `amount` over pieces |
| Came and not rung up, at the kitchen's price | $39.08 | $5.54 | $42.14 | both |

- Kitchen lines match the invoices: $11.90 apart in $246,034, all 1,108 orders (December 3 to 26).
- Fuel, delivery, software and surcharge lines are set amounts a bill. A smaller order doesn't lower them.
- On 6% of store-days more donuts were rung up than came, on 33 of them by over a tenth. Carried over, moved between stores, or rung wrong: the data can't say which.
- On the 206 store-days with sales by hour, days that rang up 90% or more of what came kept selling as late as other days. Selling out of everything looks rare. Selling out of one flavor can't be seen.

## Would another order have earned more? Donuts, totals

A donut not ordered isn't paid for. One missing loses its full menu price. A bigger order never earns extra, because what more would have sold can't be seen. Totals only, so **this is the kindest case: it assumes everyone whose flavor is gone takes another.**

| Order | Against the order as it came | Short | Stores worse, of 46 |
|---|---|---|---|
| As it came (earns $330.66) | | | |
| Same weekday last week + 20% | -$9.44 +- 12.98 | 19.1 | 30 |
| Same weekday last week + 40% | -$11.58 +- 8.93 | 8.9 | 29 |
| Middle of recent same weekdays + 20% | -$8.44 +- 18.59 | 23.0 | 24 |
| Middle of recent same weekdays + 40% | -$7.93 +- 12.02 | 12.0 | 25 |
| **Checker's rule: trim the store's own order** | **+$6.14 +- 7.21** | 11.0 | 13 |
| Knowing the day's sales ahead | +$35.62 +- 6.47 | 0 | 0 |

- "Middle of the last 8" can't be tested yet: only 1 to 3 earlier same weekdays are on file.
- One or two mornings ahead makes little difference: the trim rule gives +$5.43 two mornings ahead.
- **The trim rule**: take the share of its order a store rang up on the days known so far, go to the 79th of 100 (where one left costs as much as one short), and order that share of what it was going to order. Never more. It keeps what the store knows about big days, which the forecasts miss.
- Not certain: the range crosses zero, and 13 stores do worse.
- If a quarter of what wasn't rung up was really wanted, the trim rule loses $1.06.

## The same with flavors

Flavors are an estimate: the picks on file, and the rest spread like the store's picks, never more of a flavor than came. Best version, pack by pack, which also drops 1.4 of a store's 18 kinds on a day, 21 days:

| People who find their flavor gone | If picks are a fair sample | If flavors sell the way they are ordered |
|---|---|---|
| All take another | +$6.79 | +$6.79 |
| Half do | +$1.84 | -$8.72 |
| Nobody does | -$3.10 | -$24.22 |

**The sign turns on two things nobody has measured.**

## Munchkins

| | No order down more than a fifth | No limit, one pack of each kind kept |
|---|---|---|
| Totals | +$7.61 +- 1.80 | +$13.61 +- 3.48 |
| Half take another kind | +$6.12 | +$9.81 |
| Nobody does | +$4.63 | +$6.01 |
| A quarter of what wasn't rung up was wanted | +$7.48 | +$9.65 |

Worse at 1 of 46 stores, and ahead on all 21 days. The pack is 120 of one kind, and a store takes about 5 kinds at 1.4 packs each, so the gain is mostly "one pack instead of two". The flavor lines assume kinds sell the way they are ordered.

## What the flavor buttons say

- 337 picks for every 1,000 donuts rung up. It differs by store from about one in ten to six in ten.
- About one pick for every two single donuts, and two or three a box. Boxes are half of all donuts, so **the picks lean toward what sells one at a time. Not a fair sample.**
- "Assorted" is pressed mostly with boxes and names no flavor.
- "Glazed 2" and "Chocolate" are Munchkin buttons. The helper is right: they move with Munchkin boxes, not with donuts. The checker had "Glazed 2" wrong at first and ran its tests again.
- Choc Frosted Cake, Da Donut and Bud's Special have no button. Chocolate Frosted and Strawberry Frosted are hardly ever pressed. Together about 64,000 of the 511,000 donuts that came: nothing can be said about them.
- What can be said: which flavors people pick more or less than stores order, as a hint. What can't: that a flavor ran out, or what a flavor had left.

## The helper's claim, rebuilt

414 store-days, December 18 to 30 without the 23rd to 26th. Its inputs rebuild from raw rows: every order matches, and pieces rung up differ by one piece on one store-day. The published averages come out the same ($7.62, $17.06, $30.85). **The scoring was wrong.**

| Error | Size, a store and day |
|---|---|
| The store's own order was charged for 16.0 donuts running out, though the register shows they were sold | **$25.61** of made-up cost at $1.60, $51.23 at $3.20, $76.84 at $4.80 |
| Of those, 5.6 come from 32 store-days that rang up more than came. Those days "saved" $39.04 each | 40% of the $7.62 |
| A missing donut counted at its price on top of what it would have cost | Small, and it went against the suggestion: $7.92 instead of $7.62 |
| The kinds on the sheet came from the day being scored | Not sized |
| Settings looked at on the scored days; holidays left out | Not sized. The helper said so |
| $3.20 and $4.80 a missing donut | Assumed, not measured |

**The same suggested orders, scored on flavor sales that can't exceed what came:**

| People who find their flavor gone | A store and day at $1.60 | Stores worse, of 46 |
|---|---|---|
| All take another | **+$3.60** +- 5.84 | 17 |
| Half do | **-$5.65** +- 9.25 | 27 |
| Nobody does | **-$14.90** +- 13.13 | 39 |

This leans against the suggestion: it gets no credit for a flavor it would have kept in stock. So the truth may be better than these, but the register can't show it.

By hand, 5 stores on December 18, 22 and 29. Three that show the problem:

| Store, day | Came | Rung up | Suggested | Helper said it saves | Totals say |
|---|---|---|---|---|---|
| 344422, Dec 18 | 630 | 848 | 690 | $92.57 | -$21.07 |
| 306395, Dec 18 | 642 | 638 | 420 | -$286.66 | -$272.54 |
| 359290, Dec 29 | 300 | 270 | 348 | $2.03 | -$16.27 |

**What holds**: the data work, the button fix, no use of the day's own order in the forecast (checked in the code), and that the helper found its two main scoring errors itself and took the figure off the page. **Not rebuilt**: the forecast's average miss, and the earlier totals table for December 12 to 30, which the helper has withdrawn.

## The exam plan

Read at commit `d269a38`, before the exam. It is a real improvement. Objections sent:

1. The headline says it holds nothing assumed. It assumes everyone takes another flavor. Say so, and print "half" and "nobody" beside it.
2. Passing must also need a gain when half take another.
3. Fourteen days can only show a gain of about $4.50 a store and day on donuts. A smaller true gain will come out as "not shown". Say that first.
4. Use the wider of two ranges.
5. Donuts and Munchkins are two chances at a pass. Never add them, never lead with only the one that passed.
6. The run without the visits forecast must agree.
7. Add the trim rule as a rival. If the forecast can't beat it, the forecast isn't earning its place.
8. Say how many same weekdays the "last 8" really had.
9. Show it without the two best and two worst days.
10. Show it if 10% or 25% of what wasn't rung up was wanted.
11. Nothing may learn from exam days later than two days before.

## What can't be known without counting

What was thrown out, given away, eaten or moved. Which flavor ran out, and when. Whether people take another. What goes in the boxes. The flavors with no button. Whether a missing donut also loses the drink.

## The honest range

- **Donuts: not shown.** From about $15 lost to $7 made a store and day, zero inside it. If the picks mislead and nobody takes another flavor, the checker's own rule loses $24.
- **Munchkins: about $4.60 to $7.60** a store and day with the limit of a fifth, if what wasn't rung up mostly wasn't wanted. Found on December days, so it needs the exam.
- No yearly figure should be quoted.

## What would make it better, in order

1. **Start with Munchkins**: at stores that take two packs of a kind and ring up under half, try one.
2. **Trim the store's own order** instead of replacing it with a forecast. Leave alone the stores that ring up over 80% of what comes.
3. **Test it for real**: some stores trim, some don't, for four weeks, and compare what was paid and rung up. That needs no count of waste.
4. **Count two kinds of thing at 5 stores for two weeks**: what is left at close, by flavor, and the time a flavor runs out. That settles the two unknowns that decide the sign.
5. Have cashiers press a flavor on boxes.
6. Know the free donut days and big pre-orders ahead.

## Still open

The exam. When it has run, the checker runs it again with its own code from raw rows and adds the result here.
