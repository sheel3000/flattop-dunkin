# Donut orders: the plan for the real test

Written January 1, 2027, 7:30 PM Eastern, **before anyone looked at a single result on the exam days**. It only tests. Nothing places, changes or sends an order.

## What was wrong with the first test

All of these are ours. Each one made the suggestion look better, or may have.

1. **A donut that ran out was counted at $1.60.** It was never paid for. What is lost is its price less its cost: $1.55 less 34 cents, about **$1.20**.
2. **The order as it came was charged for flavors running out, on top of what it really sold.** What it sold is on the register. It was charged about 16 donuts a store and day that nobody saw missing.
3. **The kinds on the sheet were taken from the day being scored.** The morning before doesn't know that delivery yet.
4. **The spare was worked out a little differently** in the flavor test than in the live job.
5. **The flavors wanted and the flavors suggested came from the same kind of data** (picks at the register). If picks lean one way, both lean the same way and the test can't see it.
6. **Settings for the day's total were picked while looking at the scored days.**
7. Nine days were scored. All stores share the same days, so that is a small sample however many stores there are.

No savings figure from before this plan may be used.

## Three exams, one rule

| | Days | Why |
|---|---|---|
| **Exam 1** | November 15 to December 2, 2026 | Never seen. One look |
| **Exam 2** | **February 15 to March 28 and July 5 to August 15, 2026**, every store and day with a kitchen order on file | Other seasons, the same frozen rule, nothing changed in between. Named before I have seen any of them. Meant as one look, scored twice: see the result |
| **Exam 3, the one that counts** | Live, **January 4 to February 2, 2027**, read on February 5 | Every morning's numbers are saved before the day, with every rival beside them, and can't be rewritten without it showing. Nobody can peek at a day that hasn't happened |

**A saving is claimed only if exams 1 and 2 both pass.** Exam 3 shows it on totals, live. Nothing here is ever called proven. A change to the rule after exam 1 makes a new version, and the count starts over.

### Exam 2, written down before any of its days is looked at

- **Days**: February 15 to March 28 and July 5 to August 15, 2026, 84 days, set by the coordinator while they were being loaded. They take the place of the three shorter stretches named here earlier the same evening (June, March, August). Nobody had seen a result on either.
- **The first 21 days of each stretch are to learn from and aren't scored**, as in exam 1. Scored: **March 8 to 28 and July 26 to August 15**, 42 days. Named days apart.
- **Stores**: every store and day with a kitchen order on file. A store that started later simply has fewer days. A store-day without register pieces is left out and counted.
- **What was rung up comes from Oracle** this time, not Crunchtime: pieces by button, a store and a day. Checked on December 7 to 13 (one store: donuts equal every day, Munchkins equal on four days and 30 to 90 pieces under on three) and December 26 to 30 (all stores, within 5 pieces a day). It counts a free donut as sold, and it has no dollars.
- **Price** is therefore each store's own net price a piece in exam 1's days (October 25 to December 2). **Cost** is what the kitchen charged on the day. The result is also shown with the price 20% up and down. If its sign turns on that, it is "not shown".
- **The rule, the limits, claims A and B and every condition are those of exam 1.** Donuts are shown for reading. Version 2 isn't run: it needs flavors, and Oracle's are named differently.
- **Whole answers only.** Missing lines at the register would look like a gain: less rung up, more packs off, fewer missed. So a store-week counts only if, each day, Oracle's own total for donuts and for fancies equals its lines and equals what was filed. Otherwise it is left out and counted. Left out too: days whose pieces of everything a check are under 0.6 or over 1.6 times the store's middle (Oracle sometimes doubles a day), decided on everything the store sold, never on donuts or Munchkins.
- Shown beside it: the result without store-days under half the store's usual Munchkins a check, and what is left if a quarter or half of what wasn't rung up had been handed out first, with everybody, half and nobody taking another.
- **Oracle against Crunchtime, where both are on file**: all stores together, December 26 to 30: Munchkins equal on four days and 5 pieces apart of 36,813 on the fifth, donuts within 8 pieces of 23,000 to 31,000. Store 306321, December 7 to 13: donuts equal on all seven days; Munchkins equal on four, 30 to 90 pieces under on three, all from one December button whose Oracle name has no number in it ("Play-Doh Munchkins Bucket"). No such button was sold in exam 2's learning weeks; any in the scored weeks is counted and printed.
- **Each stretch has to be above zero by itself.** If one isn't, it is "in one season", and no saving is claimed. Both together is the result.
- 42 days here are two stretches: two seasons seen once each, not 42 separate ones. The range only knows the days, and that is said beside it.
- The program: `tools/donut_exam2.py` reads Oracle's counts and calls `tools/donut_exam.py`, where only a printout was added (the handed-out table). Exam 1 run again with it gives the same numbers, all of them. Tried out on March 1 to 7 and July 19 to 25, learning weeks, looking only at whether it runs: 0 of 522 orders change when the future is left in.

## The questions, in order

1. **Main: totals.** Donuts (with fancies), and Munchkins, a store and day. Would this order have made more money than the order as it came? What came, what it cost and what was rung up are all on file.
2. **Second, on its own, always called an estimate: flavors.** At the same total, is our split of flavors better than the store's? It never goes into the headline.

Nobody counts what is thrown out, anywhere. **Delivered minus rung up is never called waste**: it also holds donuts given away, eaten, moved, or sold and not rung up.

## The days

| Days | Used for |
|---|---|
| September 14 to 20, October 25 to November 14 | Warm-up. The rule learns from them. Never scored |
| **November 15 to December 2** | **The exam.** Never seen |
| November 25, 26, 27 and 28 (Thanksgiving) | Inside the exam, reported apart, not in the headline |
| December 3 to 31 | **Already looked at.** Reported apart, never mixed in |

That leaves **14 exam days**. It is a small sample. They come before the days the settings were picked on, not after: the rule never saw them, but it was built by people who know what December looked like.

### What 14 days can show, said beforehand

On December's 9 days the totals score of the old orders had a 95% range of about $5.84 a store and day either way (the checker's count). For 14 days that is roughly **$4.50 either way**. So a true gain of $3 or $4 a store and day on donuts will most likely come out "not shown". **Inside the noise means "not shown": not a small gain, not a near pass, and not proof that the rule fails.** Those are donut figures. For Munchkins the swing is smaller: on December's 9 days the main rule's range was about $2.60 either way, so 14 days should show a gain of about $3 (at the raised bar, 4 times in 5). To show a gain on donuts 4 times in 5 takes about 50 days for $3 and 115 for $2 at 95%.

## What is left out, decided now

- Store-days with no kitchen delivery, or no register items, on file.
- For every comparison the same store-days are used for all orders compared. Where a rule has too little to go on, it changes nothing.
- **Nothing else.** Days that may have sold out (95% or more rung up) stay in the headline. The result without them is shown beside it.
- Each group's count of store-days left out, and why, is part of the result.

## The rule being tested, frozen

**One main rule, for Munchkins.** Everything else is scored beside it and can't pass, or rescue, anything.

> Take the middle of what the store rang up on its last 8 same weekdays, and add 5%. Take packs off the order that comes, as long as it stays at or above that. Whole packs of 120. Never more than a fifth off. Never the last pack of a kind. First from the kind that comes in the most packs.

- With under 10 days on file, or under 2 same weekdays: no change. That counts as no change, not as left out, and it is the same for every rule that trims.
- "Whole packs, never past a fifth": a fifth of 720 is 144, so one pack comes off, not two.
- It also trims on days the store raised itself.
- The 5% was picked once, on December 3 to 17. No spare and 10% give the same orders.
- In the database: `donut_trim_off` (print 373fd195) and `donut_trim` (print 4f37acf6). Every number stands in the functions. They read no setting and no kept answer, only the kitchen's orders, the register, `donut_special()`, `donut_group()` and Supplyit's template as read on January 1.

**Donuts have no main rule and no general cut.** Nobody can tell which flavors run out. Two small things are scored for reading: a tenth off at stores that never rang up 70% of an order on any day (14 days or more on file), and a dozen more where at least 2 of the last 4 same weekdays rang up 95% or more.

Scored beside it: the same rule without the limit of a fifth; a rule by the share of its order a store rings up (79 days in 100), same limits; every pack the limits allow, same limits; the same number of packs off at random; **version 2**, our old forecast (its functions: `donut_expect` 7f1dbd2b, `donut_order_rows` 3196b1ec, `donut_kinds` 1b137832, `donut_mix` c9529e54, `donut_split` 67fb01f9, `donut_short` fc8ca557, `donut_special` cfe3ad1a), as on the page and with the store's own money.

The program is `tools/donut_exam.py`. If a print differs on the day, it doesn't run.

**What a morning may use**: for an order for day D, the register, kitchen deliveries and flavors through D minus 2, and the visits forecast made on the morning of D minus 1. Its own past misses through D minus 2. Nothing from D or D minus 1.

## The rivals

As it came. Same weekday last week. Last 8 plus a fixed spare and plus 20%, without limits. The usual order. The same cut everywhere. The store's own share, without limits. And the three under the same limits named above, which claim B turns on.

## How it is scored

For a store and day: **dollars rung up less dollars paid to the kitchen**, against the order as it came.

- Cost: what the kitchen charged that store that day, a piece. Delivery fees are left out (about 11.6% on top; in December a set $160, $210 or $360 a store and week, so a smaller order saves none of it).
- Price: that store's net dollars a piece over the exam days, after free donut offers.
- An order smaller than what sold loses the difference at the full net price.
- An order bigger than what came earns nothing extra, even on a day that may have sold out: what more would have sold can't be seen. That counts against us.
- Where more was rung up than came, only what came is counted as sold.
- "Left" is delivered minus rung up, and is called that.

Shown for each rule: order, left, short, share of days short, dollars paid, dollars rung up, and the difference a store and day.

## Measured, worked out, or assumed

| Input | |
|---|---|
| Delivered pieces, kitchen's price | **Measured** (Supplyit) |
| Rung up, dollars, free offers | **Measured** (Crunchtime item lines) |
| Pieces in a button ("25 Munchkins") | **Worked out** from the button's name |
| Net price and cost a store | **Worked out** from the two above |
| Visits expected | **Worked out** by the forecast page. Another helper picked its settings on 2026, so it may have seen these days' visits (never their donuts). The exam is also run with it off |
| What people wanted on a day that sold out | **Not known.** Shown with and without those days |
| Someone who finds no donut buys nothing else either | **Assumed**, so a range: 0, or the rest of an average check |
| Someone who finds their flavor gone takes another | **Assumed**, so a range: none, half, all |
| What people wanted by flavor | **Estimated** from picks, about one donut in three |
| What a kind of donut that started in those weeks was planned at | From Supplyit's template as read on January 1 |
| Orders known to the day before yesterday | **Better than real life** until Supplyit's daily read, due January 3, has run for a week. Each saved morning says how far its orders went |

## The headline

The main rule against the order as it came, totals, donuts and Munchkins each on their own: **dollars a store and day, with the low and high end of a 95% range, and the number of stores better and worse.** The low end is said first. No yearly figure unless it passes.

**The headline says in so many words: "if everybody whose flavor is gone takes another."** A score of totals can't avoid that: it lets a smaller order lose only the donuts past the total. That is the kindest case. Right beside it, same size, the same figure if half do and if nobody does. Those two are estimates, because nobody knows what was wanted by flavor.

Munchkins are the one question that can pass. Donuts are reported beside them, never added. The bar stays raised, as if two questions were asked: the range shown is 95%, but to pass, the low end of the wider **97.5% range** has to be above zero.

**Named risks, right under it, never folded in:**

- *The drink goes too.* Each missing donut that would have been sold on its own (half of them are) takes the rest of an average check with it: $8.37 less the donut, of which 70% is kept after food (the 70% is assumed).
- *Some of what was "left" was really wanted* (given away by right, sold and not rung up, or eaten). Shown if 0, 10 and 25% of it was.

## How sure

Two ranges, and **the wider one is used**:

1. Stores and days drawn again at random, both at once, 4,000 times (seed 20270101), the middle 95%.
2. The plain one: the average of each day, and a t range with one degree of freedom less than there are days (13 for 14 days).

Days count because one snow day hits every store. With 14 days a range is rough, and it says so. Also shown: the result without the 2 best and the 2 worst days, and how much of it comes from store-days that rang up more than came.

## Two claims, written beforehand

**A. "Ordering fewer Munchkins makes more money, where a store takes two packs or more of a kind and rings up well under what comes: whole packs, a fifth of the order at most, one pack of each kind kept."** Against the order as it came. The short form on a page is "One pack less where two don't sell". **Pass** needs all seven:
1. The low end of the 97.5% range is above zero.
2. Better at more of the stores it changes than worse.
3. Above zero on average if the drink goes too.
4. Above zero on average if only half take another kind.
5. Above zero on average if a quarter of what wasn't rung up was really wanted.
6. The leak tests hold.
7. Above zero with any one week left out, and without the three biggest stores.

**Fail** if it makes less than the order as it came, or is worse at as many stores as it is better, or a leak test fails. **Anything else: not shown.**

**B. "This is the rule to use."** Only if A passes and the low end of the 95% range is above zero over each of these: the share rule, every pack the limits allow, and the same packs off at random (200 draws, seed 20270101). If not, we say: **order less, any simple way does as well**, and keep the simplest.

**Donuts**: no claim. Whatever comes out is "shown on totals" at most, never "proven", and it says nothing about flavors.

Changed on January 1 after seeing December: the first version of this page asked for beating the simple rule in order to pass at all. On December our own rule lost to it. So the simple rule became the main rule, and the claim was split in two. Two conditions were changed for it: beating the simple rule went from claim A to claim B, and "better at more than half the stores" became "better at more of the stores it changes than worse", because many stores take one pack of each kind and can't change at all.

## Flavors, the second question

- Every pick in the register is put in half A or half B at random (seed 20270101). The rule learns from A only. B is the judge only. No pick is on both sides, on any day.
- Three splits at the same total: ours, the store's own, and the same number of packs of each. Measure: pieces a store and day that would be missing, each day's flavors drawn 200 times around the store's half B share over the exam days, added up to what really sold.
- Shown if nobody, half, or everybody takes another flavor.
- **What this can't fix**: halves of the same picks still share the same lean. Boxes are half of all donuts and carry few picks. If boxes are filled differently, both halves are wrong together. Only a count can tell.
- **The money with flavors in** (the "half" and "nobody" rows beside the headline): what sold that day is split by the half B shares, never more of a kind than came, adding up to what really sold. The order as it came loses nothing, because that is what it sold. A new order loses each kind it has too few of, less the share who take another. Kinds the register doesn't name are split as they came.

## Is it solid? Shown every time

None of these can rescue a result. Each is the gain a store and day for the main rule:

- by weekday, by store size (three groups by what they take), by state
- leaving out each week in turn, and the three biggest stores one at a time and together
- kitchen cost 20% up and down; price 20% up and down
- days that may have sold out, in and out
- one day ahead and two
- Munchkins held to a fifth, to 30%, and not held at all

A gain that lives in one week or in three stores is not a gain.

## The live test (exam 3)

Off until the checker has tried to break it and couldn't.

- Every morning at 8:05 Central each rule's order for the next day, and at 8:10 for the day after, goes into `donut_live_test`. Rows can only be added. The database sets the clock and refuses a day that has begun.
- Each run has a print over its rows, the rule, its settings and the print before it. `donut_live_check()` works the whole chain out again and names any row that doesn't fit, and every morning missed. A missed morning stays missing.
- If the rule or its scoring isn't word for word the frozen one, nothing is saved and the log says so. If only something that feeds the rules changed, it is saved with a note.
- **The verdict, written now.** Claims A and B with the same conditions as exam 1, one day ahead. Two days ahead is shown beside it and decides nothing. `donut_live_score` works out every order and its dollars; `tools/donut_exam.py live` and `score` work out the ranges, half and nobody taking another kind, the drink, the quarter really wanted, random packs (seed 20270101) and the slices, with the code that runs exam 1. If the two disagree on one order, that is said first.
- **Dates**: January 4 to February 2, 30 days. Read on February 5, once. The first reading is the result. Martin Luther King Day, January 18, is reported apart.
- A missed morning doesn't make the test longer. **Under 25 days scored is "not shown".** The store-days expected, scored and left out, and why, are printed with the result, and any day missing at most stores.
- If something that feeds the rules changed on the way (how buttons are read, how prices are worked out), the result is shown for all days and again for the days before the change. If they disagree on above or below zero, it is "not shown".
- The price and cost are the ones saved that morning. In exam 1 they are the exam days' own.
- The print of the scores is copied out of the database on the day of the read.
- **The limit of all this**: every helper here works as the owner of the database, and an owner can switch any lock off. So each day's print is also kept outside it, committed to the repo by the coordinator when it is at work and at least once a week. That wouldn't stop a rewrite. It would show it.

## Leak tests

Run first on December (already looked at), then again with the exam.

1. **Hide the future.** Delete everything after the morning in question from a copy of the data and work the order out again. It must come out the same to the piece.
2. **Shuffle.** Give each store-day the cut of another store and day, drawn at random. What the rule gains over the same cut everywhere must go to about zero or below. (The gain from simply ordering less stays: that is not knowledge.)
3. **Tell it the answer.** Give it what really sold. It must look far too good. If it doesn't, the score is broken.
4. **The order as it came against itself.** Zero, and a range of zero to zero.

## One look

The exam is run once, by one command, from a commit that is pushed before it. Its raw output is kept as it comes. If the code crashes before printing a result, it may be fixed and run again, and the log says so. If a mistake is found after the result is seen, both results are shown.

Before it runs: all days October 25 to December 2 are in (the item helper says so), and an independent checker has read this plan.

The morning job may work out orders for these days by itself, because the rule learns from its own past misses. Nobody reads them, and the page shows none of it. They land in `donut_tests` and `donut_expects`; only row counts are looked at. Nothing in the exam reads them: it works everything out again in a copy where, for each morning, everything later has been deleted, so the spare, the past misses and the choice of a plain rule for a store can't lean on a later day.

Kept for the checker: one line for each store, day and rule with order, came, rung up, cost and price, so the whole thing can be added up again from the raw rows by someone else's code.

## Exam 1: the result

**Redone by the independent checker from the raw rows with its own code: the same $5.82, the same 37 stores better and none worse, all 644 orders the same** (its ranges: $3.69 to $8.22 redrawn, $3.36 to $8.28 by day and store together). Run once, January 1, 2027, 10:31 PM Central, program a17ef93 (at commit a0dc2a7). 644 store-days, 46 stores, 14 days, November 15 to December 2 without Thanksgiving's four. One store-day left out (no register items). No store-day had too little history. Written down as it came out.

**Munchkins, the main question. If everybody whose kind is gone takes another, it would have made at least $3.36 a store and day more, $5.82 on average, $8.28 at most (95%, the widest of the ranges worked out). Half take another: $3.99. Nobody does: $2.17.**

| | Order | Left | Short | Gain a store and day | 95% range | Stores better, worse |
|---|---|---|---|---|---|---|
| **Main rule** | 662 | 326 | 0.3 | **+$5.82** | $3.72 to $8.19 | 37, 0 |
| As it came | 731 | 394 | 0 | $0 | | |
| Share rule, every pack the limits allow (the same) | 660 | 324 | 0.6 | +$5.81 | $3.68 to $8.22 | 36, 1 |
| The same packs off at random | | | | +$5.63 | | |
| Main rule without the limit of a fifth, for reading | 582 | 252 | 6.3 | +$10.33 | $6.36 to $15.34 | 38, 0 |
| Same weekday last week | 779 | 442 | 0 | -$3.07 | -$7.30 to $1.17 | 4, 42 |
| Version 2, the old forecast | 723 | 387 | 0.2 | +$1.76 | -$3.76 to $7.27 | 22, 24 |

- **Claim A, "one pack less where two don't sell" makes more money: PASS.** All seven conditions hold. Low end at the raised bar $3.53. If the drink goes too $5.70. If a quarter of what wasn't rung up was wanted $5.70. Without any one week $4.66 or more, without the three biggest stores $5.00.
- **Claim B, this is the rule to use: NO.** It beats nothing under the same limits: +$0.01, +$0.01 and +$0.19, low ends below zero. The gain comes from the limits. Any simple way does as well.
- It would have changed 299 of the 644 store-days and made $12.54 on each of those. Every one of the 14 days would have been above zero ($1.33 to $11.17).
- **Where the money is**: the third of the stores that take most would have made $12.75, the middle third $3.74, the smallest $0.51. At nine stores nothing changed: one pack of each kind already, or a pack would be more than a fifth.
- Leak tests hold: 0 of 644 orders change when the future is left in.
- Thanksgiving's four days, apart: +$6.73 to +$11.01.
- **What could turn it: giveaways.** If part of what wasn't rung up had been handed out before it could be sold, the gain is smaller. The checker's figures for these days, with half handed out first: +$5.23 if everybody takes another kind, -$0.74 if half do, -$6.71 if nobody does. The gain is gone at 74%, 46% and 26% handed out. Our own sum, with flavors drawn a little wilder, says 74%, 41% and 16%. Munchkins handed out at close because they were left cost nothing to lose.
- **It would have made this.** No store ordered fewer. It is worked out from what came and what was rung up.

**Donuts, for reading, no claim.** The two small things we suggest would have made +$0.37 (-$0.07 to $0.98): nothing shown. Version 2 would have made +$1.31 if everybody takes another flavor (-$6.88 to $9.20), -$7.41 if half do, -$16.14 if nobody does. The program also prints donut orders trimmed by up to a fifth: +$15 on totals. **That isn't a result**: it assumes everybody whose flavor is gone takes another, nobody asked that question beforehand, and on December such trims lost money once half the people don't. It says how much is at stake in finding out which flavors run out.

**Flavors, an estimate**: at the same total our split would miss 4.9 donuts a day fewer than the store's own (2.9 to 7.1), better at 44 of 46 stores. Both sides of that come from the same picks, which lean toward what sells one at a time.

By the plan, no saving is claimed until exam 2 passes as well.

## Exam 2: the result

**Scored twice. Our loader had dropped 65 donut order lines and the sales of 48 store-days, one of which belonged in the result. Repaired, it gives $4.45 instead of $4.44, with the same verdicts. The first run stands.** First run January 1, 2027, 11:13 PM Central, both programs as cleared (e9a9be5). 1,615 store-days, 46 stores, 42 days: March 8 to 28 and July 26 to August 15, 2026. All 552 store-weeks on file and whole. Left out: 279 store-days without a kitchen delivery on file (mostly stores that weren't on the order sheet yet in spring), 38 without register items or doubled by Oracle. **The independent checker redid it from the raw rows with its own loader: +$4.45, 1,616 store-days, every order the same as in the repaired run** ($3.14 to $5.76 by day and store together; 36 stores better, 0 worse, 10 the same).

**Munchkins, the main question. Ordering without the packs the rule takes off would have made $4.44 a store and day more, if everybody whose kind is gone takes another ($3.08 to $5.83, 95%). Half take another: $2.20. Nobody does: nothing (-$0.05).**

| | Days | Order | Left | Gain a store and day | 95% range | Stores better, worse |
|---|---|---|---|---|---|---|
| **Both together, the result** | 42 | 583 (came: 649) | 247 | **+$4.44**; half +$2.20; nobody about nothing | $3.08 to $5.83 | 36, 0 |
| Spring on its own | 21 | 590 | 242 | +$4.31 | $2.80 to $5.95 | 32, 0 |
| Summer on its own | 21 | 578 | 252 | +$4.57 | $3.02 to $6.22 | 32, 0 |

- **Claim A, "one pack less where two don't sell" makes more money: PASS**, in both seasons, all seven conditions. Low end at the raised bar $2.88. If the drink goes too $3.84. Price 20% down +$4.57, 20% up +$4.32: the sign doesn't turn.
- **Claim B, this is the rule to use: NO**, as in exam 1. Every pack the limits allow does as well (+$4.45).
- Leak tests hold: 0 of 1,615 orders change when the future is left in. Each of the 42 days is above zero.
- The third of the stores that take most would have made $8.76, the middle third $3.08, the smallest $0.32. At 10 stores nothing changed.
- Without store-days under half the store's usual Munchkins a check: +$4.61. Without the store-days that sold a sleeve with no number in its name: the same +$4.44 (half +$2.20, nobody about nothing). Claim A doesn't change.
- **What could turn it.** Of what wasn't rung up, a quarter handed out before it could be sold: +$4.12 if everybody takes another, +$0.15 if half do, -$3.81 if nobody does. Half handed out: +$3.10, -$3.24, -$9.57. The gain is gone at 68%, 26% and 0% handed out. **That is thinner than in exam 1, and it is why this stays a test until stores count.**
- **For reading only: the 24-hour stores.** Without them +$3.87 ($2.55 to $5.34; spring $3.71, summer $4.02). The four of the six that had kitchen orders on file here, by themselves: +$9.51 ($5.32 to $12.97). They are big. What they sell from midnight until the delivery comes from the day before's order.
- 42 days here are two stretches: two seasons seen once each.

**A fault in our loading program, found after the run.** It didn't close two files, so their last lines never reached the local copy: 65 of 71,765 order lines, all donuts, and the sales of 48 store-days. One of those belonged in the result (344422 on August 15). Repaired and run again beside the first: **+$4.45 ($3.09 to $5.84)**, 1,616 store-days, every other order the same, the same verdicts. The first run stands as the result. The loader now stops if a line is missing. Exam 1's loader had every line.

**Donuts, for reading, no claim.** The two small things we suggest: +$0.27 (-$0.16 to $0.88), worse at 19 stores and better at 3. Nothing shown, again. Trims by up to a fifth print +$10 on totals. That isn't a result, for the reason given under exam 1.

### What may be said

Both exams passed and the checker redid both, so the claim may be made, in these words:

> On 56 days in three seasons the rule had never seen, this would have been worth about $4 to $6 a store a day if people take another kind when theirs is gone, and about $2 to $4 if only half do. No store came out worse. Nobody has tried it in a store yet.

Always beside it:

- **Nobody takes another kind: no gain.** A quarter handed out during the day and only half take another: about nothing too. Nobody has counted either.
- The 46 Illinois stores on the donut kitchen's sheet, where two packs or more of a kind come. It changes something at 42 of them. 18 stores bring 81% of it by the checker's count (82% by ours). They are marked "Start here" on the page, by store number only.
- Any simple way of taking a pack off does as well. At most a fifth, whole packs, one pack of each kind kept.
- **No yearly figure.** 56 days aren't a year.

## Log

| When (Eastern) | What |
|---|---|
| Jan 1, before 7:30 PM | **Versions tried, all on December 2026 and September 14 to 20.** Totals: at least 11 ways to forecast (`docs/donut_suggestions.md`), look-alike stores, capping big days, the store's own changes, last year's orders, visits from the forecast page. Flavors: equal packs, today's split, 4 weeks of picks, picks leaning on all stores (strengths up to several hundred), several ways to fill packs. Guard for Munchkins: 20, 30, 40% and none. Costs of running short: 1, 2 and 3 times $1.60. Settings for flavors were picked on December 9 to 17; for totals on December 12 to 30 |
| Jan 1, before 7:30 PM | First card said $8.93 a store and day; with flavors counted 14 cents. Second version: $7.62. **Both withdrawn** |
| Jan 1, 7:25 PM | The page says "Being retested" and shows no savings |
| Jan 1, 7:30 PM | This plan. The load had reached the newest exam days; I have not looked at any result on them. Looked at so far: how many store-days were loaded, and which days have a holiday's name |
| Jan 1, 7:50 PM | **The independent checker's objections, all taken**: the headline says what it assumes about flavors, with half and none beside it; passing needs the half row and the run without the visits forecast above zero; what 14 days can show is written down; the wider of two ranges; two chances, never added; the store's own share as a rival; how many same weekdays; without the best and worst days; part of "left" really wanted; nothing later than D minus 2. The checker's own December figures for our old orders, donuts a store and day: +$3.60 if everybody takes another flavor, -$5.65 if half do, -$14.90 if nobody does |
| Jan 1, 8:10 PM | The owner asks for a sturdy test. Added: three exams, the raised bar, the simple rule with a fixed spare as a rival to beat, the list of slices, two more conditions to pass. December is still the only thing looked at |
| Jan 1, 7:50 to 8:35 PM | **Everything else tried on December, then the rule frozen.** Version 3, first draft (top of the last 4 same weekdays plus a tenth): +$4.11; without the tenth +$4.30; the 79th in a hundred of those weeks +$4.33. Version 3 by share of its order: +$4.46. All under limits and only for kinds that came in twos most weeks. Last 8 plus 0, 5, 20 and 40% on the same sheet: $4.46, $4.46, $4.37, $4.06. **The main rule as frozen, on the order that comes: +$6.24 ($3.84 to $8.95), half take another +$4.66, nobody +$3.08.** The share rule, every pack allowed and random packs: the same $6.24, because on December the limits decide. Donut trims: +$5.29 if everybody takes another flavor, about +$1.50 if half do, -$2.10 if nobody does; dropped. Version 2 on donuts: +$3.06, -$10.64, -$24.34 |
| Jan 1, 8:35 PM | Changed in the scoring after seeing December: the shuffle runs over all stores and days; the rivals in claim B work under the same limits; too little history is no change for every rule |
| Jan 1, 8:35 PM | Leak test on December: version 2 changed 34 of 414 donut orders when the future was left in, so its December figures had a small leak. The main rule: see the exam |
| Jan 1, 8:40 PM | One repair to the frozen function before the exam, found with the live save: stores that raise every one of some weekday got no line at all. Now their latest order is the sheet. The rule as written doesn't change. `donut_trim` was 57fe5e0c, is 4f37acf6. Item days loading; no result looked at |
| Jan 1, 8:55 PM | The checker's second attack, all taken: bounds in claim A, claim B needs a range clearly above zero, exam 2's days named, the live test's verdict, dates and missing days written down, fees are weekly. The rule didn't change |
| Jan 1, 9:03 PM | **The live test is switched on** (version `2027-01-a`, rule print c74d1128091ac3261ddce5a5bc21c8c1), after the checker's third attack found nothing. The exam program is commit a17ef93 |
| Jan 1, 10:05 PM | Exam 2's days named anew by the coordinator, with Oracle's counts, before any was looked at (above). Exam 1 still waiting: items are in back to November 3 |
| Jan 1, 11:05 PM | **Ready for exam 1, nothing looked at.** Items in for October 25 to December 2, 46 stores a day, but one: 345176 was closed on Thanksgiving. On November 3 (warm-up) four stores' items are 1.4 to 1.9% under net sales, cause unknown; left in. Sales by hour are in for these days too. The run: `tools/donut_exam.py` as committed in a17ef93, once with the rule as it stands, once with the future left in (leak test 1), once without the visits forecast, once two days ahead, then one `score` |
| Jan 1, 11:31 PM | **Exam 1 run, one look.** Claim A passes, claim B doesn't (above). Nothing was changed or run again. The old forecast's named days were worked out without the weather and holiday table, which that copy doesn't have; it touches only its own four Thanksgiving figures. The line-by-line output is kept for the checker, who hasn't redone it yet |
| Jan 1, 11:45 PM | The checker redid exam 1 and it holds. Exam 2's program written and its rules settled with the checker's points, before any scored day was looked at. Not to be scored until the checker has cleared it |
| Jan 1, 11:58 PM | Tried exam 2's program on the learning weeks (March 1 to 7, July 19 to 25). Gains were masked; the words of the verdicts there weren't, so I have seen that spring's learning week says pass and summer's says not shown. 7 days each, learning weeks, they count for nothing and nothing was changed for them. Every one of the 512 store-weeks loaded so far is whole |
| Jan 2, 12:08 AM | **Written before exam 2 is run.** The checker has cleared the program as committed in e9a9be5: run once. Oracle's load ended by itself, "all read"; nothing is read or added after this. Added on the owner's word, **for reading only**: the result without the six stores that ring up all night (306321, 344422, 350816, 355183, 356841 and 358568). There, what sells from midnight until the delivery comes from the day before's order. Also decided: if a button with Munchkins in its name and no number was sold on a scored day, the result without those store-days is shown, and if claim A changes on it, or the sign turns with the price 20% up or down, it is "not shown" |
| Jan 2, 12:09 AM | **Counted before the run, no result seen.** Store-weeks on file: 552 of 552 (46 stores, 12 weeks). Missing: none. Not whole: none. Left out as doubled by Oracle: 15 store-days, 9 of them in the scored days. Buttons with Munchkins in the name and no number: 5 sleeves in all, one each on five store-days in the scored summer days. Nothing is read or added from here |
| Jan 2, 12:19 AM | **Exam 2 run, scored twice** (first at 12:13 AM, the repaired copy minutes later). Claim A passes in both seasons, claim B doesn't (above). Afterward a fault in the loader was found and repaired, and the repaired copy was run beside the first: one store-day more, one cent more, nothing else. Nothing in the rule, limits, days or conditions was touched |
| Jan 2, 12:33 AM | The checker redid exam 2 and it holds. Both exams pass, so the claim is on the page in the checker's words, with what could erase it. "Run once" and "one look" are out of exam 2's result and log. Nothing in the rule or the live test was touched |
