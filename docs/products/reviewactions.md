# What to fix, from reviews

## The chore it takes away
Reading every Google review of a hundred stores, seeing which complaint keeps coming back, and remembering next month to check whether it stopped.

## How it works
1. **Every morning at 8:26 it counts.** Each store's reviews with 1 or 2 stars, by topic: how many in 30 days, how many in the 3 months before, and what the middle store had. At most three things to fix, most complaints first, each with three steps a manager can do this week and a button that puts it on the to-do list.
2. **"Who to talk to" shows when complaints about people pile up.** It gives the days and times of day they were written, the reviews to read in place, and the saved schedule for those weeks if there is one. Where a guest names somebody or says what job it was, it says "read it".
3. **It looks back.** Every store's first thing to fix a week ago and a month ago, and what came after.

Where: on a store's page under What needs attention, on a store's reviews, and for every store at Guests > Reviews > What to fix.

## The rules, and why
- **On the list:** two complaints about the same thing in 30 days, or one in 30 days and three or more in four months. One alone is shown as "a single complaint, not a pattern yet".
- **Worse or better:** at least one and a half complaints away from its own usual month, and half as many again. The rest is "No clear change".
- **Talk to the crew:** three or more complaints about people in 30 days, or five or more in 3 months with one of them in the last 30 days, and above the middle store (none in 30 days, 1 in 3 months). If these complaints fell evenly, luck alone would put about one store of 103 over the first and under one over the second. Three stores are there today.
- **A week is too short on its own.** All stores together got 47 reviews in the last 7 days, and no store more than 3. A week needs 5 to mean something, so the week shows what came in and sends you to the month.
- **Times are the store's own.** Indiana and Michigan are an hour ahead of Illinois.

## Being fair to people
- It never counts, scores or ranks anyone who works for you, and it never says who it was. A name shows only inside the guest's own words, in your browser.
- It says so each time: it's the guest's side, one review isn't proof, talk to the whole shift first, and nothing here is a reason to discipline anyone by itself.
- Guests often write later than they visit, so the time on a review is a hint about the shift and not proof of it.
- No AI reads a review. Plain word rules find the topic, and the steps are fixed words written once for each topic.

We decided against: matching names in reviews to the staff list, a complaint count for each employee, and sending anything to a manager by itself.

## What the first list says (January 2, 2027)
| | Stores |
|---|---|
| Something clear to fix | 23 of 103 |
| Single complaints, not a pattern | 28 |
| No complaint with a clear reason in 30 days | 52, and 38 of those got one review or none |
| Complaints about people pile up | 3 |
| Of 22 stores with something clear a month ago | 5 better, 16 no clear change, 1 worse |

## How sure we are
The counts are exact for the reviews on file, and were counted a second way with no difference. What they mean is less sure: most stores get one or two reviews a month. A store picked for a bad month often has a better one next by itself, so "better" is not proof that a step worked.

## What it doesn't do yet
- Each store is read every third day, so the newest days can still fill in.
- Its own record of what it told each store starts January 2, 2027. From January 9 the week check uses that record, and from February 1 the month check does. Until then both are worked out from the dates on the reviews, by the same rules.
- No schedule is saved in the app yet, so "See who was on" has nothing to open today.
- Nothing is sent. The same actions are ready as plain fields for the store plans and for texts later: `review_acts_plain(store)` gives the topic, complaints, reviews, trend, title and steps, and nothing from a review.

## What we need to know
1. Who should have the talk: the store manager or the district manager?
2. Are the steps what you already ask for? They are our words, not Dunkin's.
3. Do you keep a schedule somewhere we could read, so the shift can be seen in one tap?
