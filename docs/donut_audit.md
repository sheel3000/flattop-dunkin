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
2. **Leave donut orders as they are until flavors are counted.** No simple rule for donuts stays above zero if half the people don't take another flavor.
3. **Test it for real, each store swapping week by week** between its own order and the trimmed one. That needs no count of waste, but it takes long: see "How many days it takes". (An earlier version of this page said half the stores for four weeks. That was wrong: it couldn't have shown $5.)
4. **Count two kinds of thing at 5 stores for two weeks**: what is left at close, by flavor, and the time a flavor runs out. That settles the two unknowns that decide the sign.
5. Have cashiers press a flavor on boxes.
6. Know the free donut days and big pre-orders ahead.

## Does the Munchkin finding survive?

Totals, December 10 to 30, a store and day. Each line is assumed, to see what breaks it.

| What if | A fifth at most | No limit, one pack of each kind |
|---|---|---|
| Nothing (totals) | +$7.61 | +$13.61 |
| Kinds sell unevenly, half take another | +$5.70 | +$9.79 |
| The same, and one kind was used up on 1 day in 10 | +$5.68 | +$9.39 |
| The same, on 1 day in 4 | +$5.30 | +$8.54 |
| One kind used up on 1 day in 4, nobody takes another | +$2.31 | +$1.61 |
| A quarter of what wasn't rung up was handed out first, one kind used up 1 day in 10, half take another | +$3.24 | +$3.21 |
| Half was handed out first, one kind used up 1 day in 4, half take another | -$0.38 | -$7.33 |
| The same, nobody takes another | -$8.73 | -$22.76 |

- **It survives a few days of running out of one kind. It survives a quarter being giveaways. It doesn't survive half being giveaways.**
- This takes giveaways as needed before sales. Munchkins handed out at close because they were left cost nothing to lose.
- So the limit of a fifth is right until stores count. "No limit" earns more when all goes well and loses far more when it doesn't.

## How many days it takes

For 4 chances in 5 that a 95% range clears zero. From the swings of normal December days; holidays swing more. It is a rough guide from 18 days.

**Scoring past or live days on paper** (all 46 stores):

| True gain, a store and day | Donuts, trim rule | Donuts, the helper's December orders | Munchkins, a fifth |
|---|---|---|---|
| $2 | 530 days | about 115 | 23 |
| $5 | 90 | about 20 | 6 |
| $10 | 24 | about 7 | 5 |

- With 10 stores it takes about a third more days for donuts ($5: 116) and for Munchkins ($2: 30). **Days matter more than stores**, because a busy day hits every store at once.
- These days shrink chance only. More days do nothing for the flavor question or for what wasn't rung up.

**A real trial**, each store swapping week by week, all 46 stores: days in all

| True gain | Donuts | Munchkins |
|---|---|---|
| $2 | 1,172 | 408 |
| $5 | 188 | 66 |
| $10 | 47 | 17 |

With 10 stores, about 4.6 times as long. A store's profit swings by about $83 a day on donuts and $49 on Munchkins for reasons that have nothing to do with the order. Comparing one half of the stores with the other is worse: on donuts it couldn't show even $10, however long it ran, if stores drift apart as they did in December.

**So counting beats a longer test.** It answers the flavor question that no number of days can.

## The best simple rule

**Munchkins**: take the share of its order the store rang up on every day known so far. Order the 79th-in-a-hundred share of them, in full packs, never more than a fifth down, never the last pack of a kind. In practice: one pack less of a kind that comes two at a time.

**Donuts**: none yet. Trimming by the same rule, packs off the biggest kinds:

| At most | All take another | Half do | Nobody does |
|---|---|---|---|
| A fifth down | +$5.82 +- 4.85 | -$10.57 to -$4.68 | -$26.95 to -$15.18 |
| A tenth down | +$4.32 +- 2.52 | -$4.85 to -$1.42 | -$14.02 to -$7.17 |

(The two ends: picks are fair, or flavors sell the way they are ordered.)

The only donut cut that stayed above zero with half taking another: a tenth off where a store **never** rang up 70% of its order on any day so far. That makes $2.07 to $3.87 there, but it covers 48 of 943 store-days at 8 stores, about 11 to 20 cents a store and day over all. It was one more try on days already looked at.

## The live exam

Checked January 1, 2027, 7:30 PM Central. The live save is built (`20270102166000_donut_live_test.sql`) and **off: it holds no rows. It should stay off until the faults below are fixed.** The checker read the real definitions and rights, and attacked a local copy with made-up rows. Nothing was written to the real database.

**Holds**: changing, deleting, emptying and overwriting rows are all refused. The app's service key can only read. Scores for the registered rule are refused before the read day.

| Fault | How it was found |
|---|---|
| **It will stop itself.** It stops for good when the pack list changes at all, and that list holds 53 products with a share worked out over a rolling 90 days. Plain Croissant's is 0.629, so new orders will move it | Read, and one added product stopped the copy |
| The read-day lock can be passed: a score for an unregistered version, or for a second rule with a past read day, goes in today | Done on the copy |
| The scoring isn't written yet, so it could be chosen after the fact | Read |
| What feeds the rule isn't watched: how buttons become pieces, deliveries, holidays | Read |
| The fingerprint changes with the time zone it is worked out in. The log and the rule aren't in the chain. A row added outside the job goes unnoticed | Done on the copy |
| One database mode skips the locks, and every helper works as the owner | Done on the copy |
| It can be run just after midnight, which locks in older numbers | Read |
| Version 2's live result is still scored every morning, so it can be read early | Read |

**What really stops a rewrite is a copy outside the database.** Each day's fingerprint should be committed to the repo by someone other than the job.

### Dropping the condition that version 3 beats the simple rule

The helper reports that in December "last 8 plus spare" made $2.47 a store and day more than version 3 on Munchkins, and that taking packs off at random did as well (not rebuilt here). It asked to drop beating them as a condition. The checker disagrees in part. Two claims, each with its own line, written before the exam:

- **"Ordering fewer Munchkins makes more money"** can pass without beating those rules.
- **"Version 3 is the rule to use"** can't. If it doesn't beat them, use the simpler one.

## Which Munchkin rule should be the main one?

Rebuilt from raw rows with the checker's own code. The same limits for every rule: whole packs of 120, never more than a fifth under the order that came, never the last pack of a kind, never above what came. One day ahead, December 10 to 30 without the named days, only store-days where both rules give an order: 577 store-days, 13 days. Totals, a store and day, on days already looked at.

| Rule | Gain | Against version 3 |
|---|---|---|
| Version 3 | +$5.35 +- 1.57 | |
| Middle of the last 8 plus 5% | +$5.90 +- 1.74 | +$0.55 +- 0.52, better at 17 stores, worse at 2 |
| The same with no spare, or 10% | +$5.90 | the same |
| The same with 20% | +$5.84 | +$0.49 +- 0.53 |
| **Every pack the limits allow, no history at all** | **+$5.90** | the same as the last 8 plus 5% |
| One pack off where the limits allow it | +$4.60 | -$0.75 +- 0.63 |

**The helper's first figure ($2.47): the direction holds, the size doesn't.** With equal limits the simple rule is ahead by 55 cents. Two unequal comparisons come near $2.47; which one the helper used was not confirmed:

- Counting the fifth in pieces instead of whole packs for the simple rule: +$2.25. Nobody can order that.
- Counting days where version 3 has under 10 days of history, and so says nothing, as no change: +$2.98.

**The helper's second figure holds: version 3 picks no better than chance.** It takes 300 of the 327 packs the limits allow. The same number taken at random gives $5.41 dealt over all days, or $5.29 dealt within each day, against $5.35.

**Why: the limits make the decision, not the rule.** On 322 of 577 store-days no pack can come off at all. On the rest, the last 8 plus 5% takes every pack allowed, and so does the checker's own trim rule. Only 7 of those 255 store-days rang up over 80% of what came. Version 3 earns less because it leaves a pack on 38 store-days: the kind had two packs on too few past weeks, or its sheet day was smaller.

So:

- **Main rule: the middle of the last 8 plus 5%, with the limits.** Equal limits don't turn the comparison round. It earns the same as "every pack the limits allow" and holds back where a store really sells its Munchkins.
- "Every pack the limits allow" goes in as a rival. **If the main rule can't beat it, say that the gain comes from the limits.** On December's normal days the two were the same to the cent, so the exam is unlikely to tell them apart.
- No rule has shown that it knows which day or store to trim. That includes the checker's.
- History could only start to matter if the limit of a fifth were loosened, which needs counts first.
- Freeze the words of the limit: whole packs, and never past a fifth. Rounded the other way the same rule shows $9.13, a different rule.

## The live exam, second attack

Checked January 1, 2027, evening: commit `bc80480`, on local copies. It is still off and holds no rows. **The locks and the scoring hold. Two faults must be fixed before it goes on.** The faults in the first table above are mended, except that the saver's own functions aren't watched.

**Holds**

- Changing, deleting and emptying are refused, in replica mode too. So are early scores, unknown versions, past start days and tests under 28 days.
- The chain comes out the same in another time zone and after a column is added. It names a row slipped in and a price edited with the locks off.
- **The frozen scoring matches the checker's own code on all 575 December store-days**, order and dollars: +$6.99 a store and day on the 414 normal ones, December 18 to 30.

| Still wrong | How it was found |
|---|---|
| **When the rule changes, the job crashes instead of logging "STOPPED".** Nothing is saved, but nobody is told why | Done on the copy |
| **Registering a later version stops the running one** | Done on the copy |
| The saver and its locks can be replaced without the fingerprints changing | Done on the copy |
| The score leaves out store-days without saying so | Done on the copy |
| Scores aren't in the chain | Read |

### Verdict on `bc80480`: not yet

Also tried, with the real rule on real December rows in a local copy:

- **The rule matches the checker's own code** on all 1,564 store-days, one and two days ahead.
- **No leak**: deleting the day before, the day itself and everything later changed none of 10 mornings.
- **The limits are the real ones**: a fifth, whole packs of 120, never the last pack of a kind, applied to the order that comes.
- **Late data**: the register two days behind changed nothing. The kitchen's orders a week behind changed the packs at 5 of 46 stores. Each row says how far it knew, and a later run doesn't replace it.

It may be switched on when these four are done:

1. A changed rule logs "STOPPED" instead of crashing.
2. A later version can't stop the running one.
3. A store with no earlier same weekday gets a "no change" row. Today it gets none and is left out, against the plan.
4. The live verdict is written first: one day ahead as the headline, the pass conditions, the random comparison with its seed, the program that works out the ranges, the exact dates, and what happens when mornings are missed.

Exam 2's days must be named before they are loaded. And the plan's line on fees is wrong: each weekly bill carries a set $160, $210 or $360, not a fee per delivery.

**If something that feeds the rule changes** during the test, saving with a note is right, as long as the result is shown both for all days and for the days before the change. If they disagree on above or below zero, it is "not shown".

**Exam 1, before it runs**: the claim "this is the rule to use" passes on any difference above zero, though the rules tie. It should need a range above zero. And the claim on Munchkins should name its limits: at most a fifth, whole packs, one of each kind kept, where a store has room.

## The live exam, third attack: may be switched on

Checked January 1, 2027, late evening: `20270102167500_donut_live_mend.sql`, commit `449c2eb`. All nine functions tested are the same, by fingerprint, as the ones in the real database. Still off, no rows.

| Was wrong | Now, tried on a local copy |
|---|---|
| A changed rule crashed the job | Logged as STOPPED, once, and the chain still holds |
| A later version stopped the running one | The same days are refused, later days are allowed, and the first goes on |
| A store with nothing on file got no row | It gets a "no change" row |
| The saver could be replaced unseen | Replacing a guard stops the test and is logged |
| The score left days out in silence | It gives expected, scored and why not, and names days missing at most stores |
| The live verdict wasn't written | Written: one day ahead, January 4 to February 2, read February 5, first reading counts, under 25 days is "not shown" |

Everything that held before still holds: all the locks, no leak on 10 mornings, the rule on 1,564 store-days and the scoring on 575 store-days, 0 different.

**Conditions**

- The rule row goes in before January 3, 8:05 AM Central, for January 4 one day ahead. Two days ahead needs it before January 2, 8:10 AM.
- From then on nobody edits the 12 watched functions, not even to tidy them. That stops the test, and it can't be started again on the same days.
- The daily print goes into the repo.
- After the first morning: `donut_live_check()` says ok, with 94 main rows a run (47 stores, donuts and Munchkins).

**Two small things in the exam program**, neither stops the switch-on. Under 25 days, a result below zero prints FAIL where the plan says "not shown". And a store-day saved without a price isn't dropped there, though the database's own score drops it. The `live` command was read, not run: there are no saved mornings yet.

## Exam 1, redone from raw rows

Redone January 1 to 2, 2027, from `ct_items_day` and `sup_order_lines` with the checker's own code, built before opening the helper's line file. **The result holds: +$5.82 a store and day on Munchkins**, 644 store-days, 46 stores (all in Illinois), 14 days, November 15 to December 2 without Thanksgiving's four.

- All 644 orders are the same, pack for pack. Pieces rung up differ on 3 store-days, by a novelty bucket the checker doesn't count.
- 37 stores better, 0 worse, 9 unchanged. All 14 days above zero ($1.32 to $11.17). Short on 5 store-days.
- It changed 299 store-days, by 1.2 packs on average, and made $12.54 on each. The ten best stores bring 56% of it.

| Range, 95% | Low | High |
|---|---|---|
| Stores and days redrawn together | $3.69 | $8.22 |
| By day | $4.13 | $7.51 |
| By store | $4.11 | $7.53 |
| **By day and store together, the strictest** | **$3.36** | **$8.28** |

At the raised bar (97.5%) the strictest low end is $2.93.

### Was anything bent?

No sign of it. By GitHub's own clock, in Central: the program was pushed at 8:00 PM, the plan last changed at 10:00 PM, the output files were made at 10:30 to 10:31 PM, and the result was pushed at 10:31 PM. No pushed version was overwritten. Between the last check and the run, no condition, limit or exam 1 day changed. The program didn't change after the run. What can't be proved: that nobody glanced at those days in the database first.

### If some of what wasn't rung up was handed out first

On these days 394 of 731 Munchkins a store and day weren't rung up.

| Handed out first | All take another kind | Half do | Nobody does |
|---|---|---|---|
| None | +$5.82 | +$4.54 | +$3.25 |
| A quarter | +$5.70 | +$2.90 | +$0.11 |
| Half | +$5.23 | **-$0.74** | **-$6.71** |
| **The gain is gone at** | **74%** | **46%** | **26%** |

Kinds are taken to sell the way they are ordered. The helper's own figures for none handed out are lower ($3.99 and $2.17), because it lets kinds swing from day to day. With a swing of 40% the checker gets $3.94 and $1.93. Use the lower ones.

Munchkins handed out at close, because they were left, cost nothing to lose. Only those given away during the day count here.

### Claim A passes, claim B doesn't

Every pack the limits allow makes $5.81, and the same packs off at random $5.63. The gain comes from ordering less, not from knowing where.

### May the owner be told?

**Yes as a first test result, in "would have" words. Not as a saving yet.** No store ordered fewer: this is worked out from what came and what was rung up. By the plan, a saving is claimed only if exam 2 passes too.

> On 14 days the rule had never seen, taking one Munchkin pack off at stores that get two or more of a kind would have made about $5.80 a store and day more, and at least about $3.40. No store came out worse. It is worked out, not tried.

Beside it, always:

1. It leans on two things nobody has counted: how many are given away during the day, and whether people take another kind. If half are given away and only half the people take another, the gain is gone.
2. A pack or two at most: never more than a fifth, never the last pack of a kind. Nine of 46 stores had nothing to change, and the smallest third made 51 cents.
3. 46 Illinois stores, 14 days in November and December. Not the other stores, not other seasons yet.
4. Any simple way of taking a pack off does as well.
5. No yearly figure. Donuts: nothing shown.

## Exam 2's setup, before anyone scores it

Read at `a5e62c5`: scored March 8 to 28 and July 26 to August 15, 2026, after 21 days each to learn from. Only orders were looked at: every Munchkin line in both stretches comes in packs of 120, at 37 stores in spring and 47 in summer. **Sound, with these to settle first:**

1. **Missing register lines would make a false gain.** Fewer rung up means more packs off and fewer missed. Oracle's days must add up to its own week totals (`orc_items_week`). Leave out any store and week that doesn't, and count it. Also show the result without store-days under half the store's usual Munchkins per check.
2. Push the program that reads Oracle's counts before the run. First let it redo December 26 to 30, where both sources are on file.
3. Each stretch must be above zero by itself. If one isn't, say "in one season" and claim no saving.
4. Print the table above for these days too: none, a quarter and half handed out, by all, half and nobody taking another.
5. Using November's price is fine. A price 20% up moves exam 1 by 2 cents.
6. 42 days are two stretches, not 42 separate seasons. Say so beside the range.

## Exam 2: cleared, run once

Read January 2, 2027, at `e9a9be5`, once Oracle's load has finished. Only learning weeks and orders were looked at, never what sold on the scored days.

**Would missing register lines be caught?** That was the main worry, because they make a false gain.

- A store-week counts only if Oracle's own total for donuts and for fancies, its lines and what was filed are the same. Oracle keeps Munchkins in its Donuts family, so a missing Munchkin line would show.
- That can't see lines Oracle never had. So the checker looked at items per check on the 1,806 store-days of the six learning weeks: none fell under 0.82 of the store's middle. Six days were far over it, doubled in Oracle, and the program leaves those out.
- Oracle against Crunchtime, redone by the checker for December 26 to 30, all stores: Munchkins equal on four days and 5 pieces apart on the fifth, donuts within 7.

The rule, the limits and the conditions are exam 1's. Spring and summer must each be above zero. The helper saw the words of the verdicts for two learning weeks, logged it and changed nothing.

**Settled before the run**: nothing is read again after it. If a Munchkin button without a number turns up on a scored day, the result is also given without those store-days. If that or a price 20% up or down changes the verdict, it is "not shown".

## Exam 2, redone from raw rows

Redone January 2, 2027, from `orc_items_day`, `orc_items_week` and `sup_order_lines` with the checker's own loader, before opening the helper's line files. **It holds: +$4.45 a store and day on Munchkins**, 1,616 store-days, 46 stores, 42 days. Every order is the same as in the helper's repaired run. The first run has the same orders on the 1,615 store-days it holds, and lacks one: 344422 on August 15.

| | Gain | 95%, by day and store together | Stores better, worse, same |
|---|---|---|---|
| **Both stretches** | **+$4.45** | **$3.14 to $5.76** | 36, 0, 10 |
| Spring | +$4.30 | $2.81 to $5.79 | 32, 0, 4 |
| Summer | +$4.58 | $2.96 to $6.20 | 32, 0, 14 |

Redrawn by store and day, the low end is $3.09. All 42 days are above zero. Every pack the limits allow makes $4.46, so claim B fails again.

### Was "one look" broken?

**It was scored twice, and that has to be said. It doesn't spoil the result.** The plan, written before, says: if a mistake is found after the result is seen, both are shown. The fault was in closing two files. Between the clearance and the second run, only the loader and its new check changed: no rule, limit, day or condition. The first run stays the result of record. Write:

> Scored twice. After the first run we found that our loader had dropped 65 donut order lines and the sales of 48 store-days, one of which belonged in the result. Repaired, it gives $4.45 instead of $4.44, with the same verdicts. The first run stands. The checker's own loader gives $4.45.

"Run once" and "one look" should come out of the result and the log.

## Both exams side by side

| | Days | Everyone takes another kind | Half do | Nobody does |
|---|---|---|---|---|
| Exam 1, November | 14 | +$5.82 | +$3.99 | +$2.17 |
| Exam 2, March and summer | 42 | +$4.44 | +$2.20 | -$0.05 |
| Exam 2, a quarter handed out first | 42 | +$4.12 | +$0.15 | -$3.81 |
| Exam 2, half handed out first | 42 | +$3.10 | -$3.24 | -$9.57 |

The flavor columns are the helper's, which are the lower ones. The checker's own, with kinds swinging 30% from day to day: +$4.01 and +$2.26 for exam 1, +$2.25 and +$0.18 for exam 2.

**The claim may now be made, in "would have" words:**

> On 56 days in three seasons that the rule had never seen, taking a pack of Munchkins off, where a store gets two or more of a kind, would have been worth about $4 to $6 a store a day if people take another kind when theirs is gone, and about $2 to $4 if only half do. No store came out worse. Nobody has tried it in a store yet.

**Beside it, always**

1. **If nobody takes another kind, there is no gain.** If a quarter is handed out during the day and only half the people take another, it is about nothing as well. Nobody has counted either.
2. **Which stores**: the 46 Illinois stores on the donut kitchen's sheet, and only those that take two packs or more of a kind. Over both exams it changes something at 42 of them. 18 stores bring 81% of the money, mostly the big ones. Four never change. Not the other stores.
3. At most a fifth of an order, whole packs, one pack of every kind kept. Any simple way of doing it does as well.
4. Without the 24-hour stores exam 2 gives $3.87.

**No yearly figure yet.** 56 days in three stretches aren't a year, the size hangs on two things nobody has measured, and it hasn't been tried in a store. After the live test is read on February 5, a range could be given for the stores that change, if stores have counted by then.

## Do donuts run out? The hours study

Read, not rebuilt: `docs/donut_sellouts.md`. **The "no" is fair as "the hours can't tell us". It isn't fair as "donuts don't run out".**

- The pass lines stood before the days were opened, both questions failed, and nothing was changed after. Good.
- **Question 1** fails by its own line (69 in 100, needed 75). There is a real pattern on average: the more rings up, the weaker the evening. It is too often wrong for one store on one day.
- **Question 2 gives no answer.** On the look days its own check had already failed: a made-up tightness showed a 17% gap where under 5% was allowed. So the measure was known to be off before the judge days. The result says nothing about flavors either way.
- **The owner's sentence should change**: "by flavor the hours show no sell-outs at all" reads as if flavors don't run out. Better: "by flavor, the hours can't tell us either way."
- The commit that settles the judge days was pushed 41 seconds before the one with the answer. The order is right, but the push times can't show that the days were settled before they were opened.

What follows is right: donut orders stay as they are until stores tap in flavors or count.

## Still open

The live test, read on February 5. The checker redoes it from raw rows and adds the result here.
