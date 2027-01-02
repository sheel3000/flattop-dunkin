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
| **Exam 2** | Other seasons of 2026, when more item days are found | The same frozen rule, nothing changed in between. One look |
| **Exam 3, the one that counts** | Live, from January 3, 2027, 28 days | Every morning's numbers are saved before the day, with a version mark and every rival beside them, and never rewritten. Nobody can peek at a day that hasn't happened |

**A saving is claimed only if exams 1 and 2 both pass, and it is called proven only after exam 3.** A change to the rule after exam 1 makes a new version, and the count starts over.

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

On December's 9 days the totals score of the old orders had a 95% range of about $5.84 a store and day either way (the checker's count). For 14 days that is roughly **$4.50 either way**. So a true gain of $3 or $4 a store and day on donuts will most likely come out "not shown". **Inside the noise means "not shown": not a small gain, not a near pass, and not proof that the rule fails.** With the bar raised for asking twice, a pass needs a gain of about $5.30 or more in these days; to show a $3 gain would take about 30 days or more of the same kind, and a $2 gain about 70.

## What is left out, decided now

- Store-days with no kitchen delivery, or no register items, on file.
- Store-days where the rule has under 5 days to learn from, or no earlier same weekday. It gives no order there.
- For every comparison the same store-days are used for all orders compared.
- **Nothing else.** Days that may have sold out (95% or more rung up) stay in the headline. The result without them is shown beside it.
- Each group's count of store-days left out, and why, is part of the result.

## The rules being tested, frozen

Code: branch `suggest2` at commit `4c8a5df`. Fingerprints (md5) of the functions in the database: `donut_expect` 7f1dbd2b, `donut_order_rows` 3196b1ec, `donut_kinds` 1b137832, `donut_mix` c9529e54, `donut_split` 67fb01f9, `donut_short` fc8ca557, `donut_special` cfe3ad1a. If one differs on the day, the exam doesn't run.

Settings: half_life 28, own_weekday 5, own_spread 10, own_orders 0.5, season 1, own_order 0.5 (past days only), own_order_ahead 0, visits_forecast 1, sold_out 0.95, sold_out_often 0.15, days_needed 5, round_up 0.85, step_down 0.2, counts_needed 10, lean 240, kind_swing 0.165, take_another 0.25, plain_needed 10, plain_better 0.2.

| Name | What it is |
|---|---|
| **Money rule (the one that counts)** | The rule above with one guess taken out: what one short costs is the store's own net price less its own cost, from October 25 to November 14. Nothing else differs |
| Page rule | The same as it stands on the page: $1.60 a donut, 44 cents a Munchkin |
| Munchkins, 30% | The money rule with Munchkins allowed to drop 30% instead of 20%. For the owner's question only. It can't rescue the main result |

One day ahead. Donuts go through `donut_kinds` and Munchkins through `donut_split`, as in the live job, with the store's latest normal same weekday as the sheet.

**What a morning may use**: for an order for day D, the register, kitchen deliveries and flavors through D minus 2, and the visits forecast made on the morning of D minus 1. Its own past misses through D minus 2. Nothing from D or D minus 1.

## The rivals

1. **As it came.** What the kitchen delivered.
2. **Same weekday last week**, as it came (the week before that if last week's was a holiday).
3. **The middle of the last 8 same weekdays sold, plus a fixed spare**, in packs, at least one pack of each kind. No forecast. The spare is the one (0 to 80%, in steps of 5) that made the most money on the warm-up days, one for donuts and one for Munchkins. Beside it, for reading: the same with 20%.
4. **The same cut everywhere**: the store's usual order less the share our rule takes off over the whole exam, the same for every store and day, not even rounded to packs. It is told that share after the fact, which favors it. **If we don't beat this one, the money comes from ordering less, not from knowing the day.**
5. **The store's own share, no forecast** (the checker's rival): over all the days a store has on file through D minus 2, the share of what came that was rung up; of those shares the one that (price less cost) / price of the days stay under (about the 78th in a hundred for donuts), at most 1. The order is what came that day times that share, up to a full pack, never above what came. Munchkins the same way with their own price and cost, never under one pack of each kind. It sees the store's own order for the day, big pre-orders and all, which our rule doesn't. **If we don't beat it, the forecast isn't earning its place.**
6. The usual order, unchanged (for reading only).

Only 3 to 5 same weekdays will be on file in these weeks, so "the last 8" is fewer. The result prints how many.

## How it is scored

For a store and day: **dollars rung up less dollars paid to the kitchen**, against the order as it came.

- Cost: what the kitchen charged that store that day, a piece. Delivery fees are left out (about 11.6% on top, mostly per delivery, so a smaller order doesn't save them).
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
| Orders known to the day before yesterday | **Better than real life**: Supplyit is still read by hand |

## The headline

The money rule against the order as it came, totals, donuts and Munchkins each on their own: **dollars a store and day, with the low and high end of a 95% range, and the number of stores better and worse.** The low end is said first. No yearly figure unless it passes.

**The headline says in so many words: "if everybody whose flavor is gone takes another."** A score of totals can't avoid that: it lets a smaller order lose only the donuts past the total. That is the kindest case. Right beside it, same size, the same figure if half do and if nobody does. Those two are estimates, because nobody knows what was wanted by flavor.

Donuts and Munchkins are **two separate questions**, each with its own pass line. They are never added up, both are always reported, and the one that passes never leads alone. Asking twice makes a lucky pass twice as likely, so the bar is raised: the range shown is 95%, but to pass, the low end of the wider **97.5% range** has to be above zero.

**Named risks, right under it, never folded in:**

- *The drink goes too.* Each missing donut that would have been sold on its own (half of them are) takes the rest of an average check with it: $8.37 less the donut, of which 70% is kept after food (the 70% is assumed).
- *Some of what was "left" was really wanted* (given away by right, sold and not rung up, or eaten). Shown if 0, 10 and 25% of it was.

## How sure

Two ranges, and **the wider one is used**:

1. Stores and days drawn again at random, both at once, 4,000 times (seed 20270101), the middle 95%.
2. The plain one: the average of each day, and a t range with one degree of freedom less than there are days (13 for 14 days).

Days count because one snow day hits every store. With 14 days a range is rough, and it says so. Also shown: the result without the 2 best and the 2 worst days, and how much of it comes from store-days that rang up more than came.

## What counts as what, for donuts and for Munchkins each

**Pass**: all eight hold.
1. The low end of the 97.5% range is above zero.
2. On average it beats the same cut everywhere, the store's own share, and the middle of the last 8 plus a fixed spare.
3. It is better at more than half the stores.
4. It is still above zero on average if the drink goes too.
5. It is still above zero on average if only half take another flavor.
6. It is still above zero on average with the visits forecast turned off (that forecast was tuned on 2026).
7. The leak tests hold.
8. It doesn't live in one corner: still above zero on average with any one week left out, and with the three biggest stores left out.

**Fail**: any one holds.
1. On average it makes less than the order as it came.
2. It makes less than the same weekday last week, or than the middle of the last 8 plus a fixed spare.
3. It is worse at half the stores or more.
4. A leak test below fails.

**Anything else: not shown.** "Not shown" goes on the page as "We can't say yet", with no dollars.

If it beats the order as it came but not the same cut everywhere, we say: order less, and the forecast adds nothing we can show. If the store's own share does best, we say that too; it was written down here before the look, but it is one more try, and it says so.

## Flavors, the second question

- Every pick in the register is put in half A or half B at random (seed 20270101). The rule learns from A only. B is the judge only. No pick is on both sides, on any day.
- Three splits at the same total: ours, the store's own, and the same number of packs of each. Measure: pieces a store and day that would be missing, each day's flavors drawn 200 times around the store's half B share over the exam days, added up to what really sold.
- Shown if nobody, half, or everybody takes another flavor.
- **What this can't fix**: halves of the same picks still share the same lean. Boxes are half of all donuts and carry few picks. If boxes are filled differently, both halves are wrong together. Only a count can tell.
- **The money with flavors in** (the "half" and "nobody" rows beside the headline): what sold that day is split by the half B shares, never more of a kind than came, adding up to what really sold. The order as it came loses nothing, because that is what it sold. A new order loses each kind it has too few of, less the share who take another. Kinds the register doesn't name are split as they came.

## Is it solid? Shown every time

None of these can rescue a result. Each is the gain a store and day for the money rule:

- by weekday, by store size (three groups by what they take), by state
- leaving out each week in turn, and the three biggest stores one at a time and together
- kitchen cost 20% up and down; price 20% up and down
- days that may have sold out, in and out
- one day ahead and two
- Munchkins held to a fifth, to 30%, and not held at all

A gain that lives in one week or in three stores is not a gain.

## The live test (exam 3)

`donut_live_test` holds one line for each store, day, group, days ahead (1 and 2) and rule, written by the morning job at 7:52 Central. A line is **only ever added**: a second run the same morning changes nothing, and a day is never written on or after the day itself. Each line has the version (`2027-01-a`), the time it was made, how far the register and the orders it knew went, and the price and cost used. Saved beside the money rule: the page's rule, Munchkins at 30% and without a limit, last week's order, the middle of the last 8 plus the fixed spare and plus 20%, the store's own share, and the usual order. Scoring only reads it. First day: January 3 one day ahead, January 4 two days ahead. Nothing about it is shown before 28 days are in.

## Leak tests

Run first on December (already looked at), then again with the exam.

1. **Hide the future.** Delete everything after the morning in question from a copy of the data and work the order out again. It must come out the same to the piece.
2. **Shuffle the days.** Give each store-day the rule's order of another day of that store. What the rule gains over the same cut everywhere must go to about zero or below. (The gain from simply ordering less stays: that is not knowledge of the day.)
3. **Tell it the answer.** Give it what really sold. It must look far too good. If it doesn't, the score is broken.
4. **The order as it came against itself.** Zero, and a range of zero to zero.

## One look

The exam is run once, by one command, from a commit that is pushed before it. Its raw output is kept as it comes. If the code crashes before printing a result, it may be fixed and run again, and the log says so. If a mistake is found after the result is seen, both results are shown.

Before it runs: all days October 25 to December 2 are in (the item helper says so), and an independent checker has read this plan.

The morning job may work out orders for these days by itself, because the rule learns from its own past misses. Nobody reads them, and the page shows none of it. They land in `donut_tests` and `donut_expects`; only row counts are looked at. Nothing in the exam reads them: it works everything out again in a copy where, for each morning, everything later has been deleted, so the spare, the past misses and the choice of a plain rule for a store can't lean on a later day.

Kept for the checker: one line for each store, day and rule with order, came, rung up, cost and price, so the whole thing can be added up again from the raw rows by someone else's code.

## Log

| When (Eastern) | What |
|---|---|
| Jan 1, before 7:30 PM | **Versions tried, all on December 2026 and September 14 to 20.** Totals: at least 11 ways to forecast (`docs/donut_suggestions.md`), look-alike stores, capping big days, the store's own changes, last year's orders, visits from the forecast page. Flavors: equal packs, today's split, 4 weeks of picks, picks leaning on all stores (strengths up to several hundred), several ways to fill packs. Guard for Munchkins: 20, 30, 40% and none. Costs of running short: 1, 2 and 3 times $1.60. Settings for flavors were picked on December 9 to 17; for totals on December 12 to 30 |
| Jan 1, before 7:30 PM | First card said $8.93 a store and day; with flavors counted 14 cents. Second version: $7.62. **Both withdrawn** |
| Jan 1, 7:25 PM | The page says "Being retested" and shows no savings |
| Jan 1, 7:30 PM | This plan. The load had reached the newest exam days; I have not looked at any result on them. Looked at so far: how many store-days were loaded, and which days have a holiday's name |
| Jan 1, 7:50 PM | **The independent checker's objections, all taken**: the headline says what it assumes about flavors, with half and none beside it; passing needs the half row and the run without the visits forecast above zero; what 14 days can show is written down; the wider of two ranges; two chances, never added; the store's own share as a rival; how many same weekdays; without the best and worst days; part of "left" really wanted; nothing later than D minus 2. The checker's own December figures for our old orders, donuts a store and day: +$3.60 if everybody takes another flavor, -$5.65 if half do, -$14.90 if nobody does |
| Jan 1, 8:10 PM | The owner asks for a sturdy test. Added: three exams, the raised bar, the simple rule with a fixed spare as a rival to beat, the list of slices, two more conditions to pass. December is still the only thing looked at |
