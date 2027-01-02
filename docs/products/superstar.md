# Superstar stores: five things in shape, and somebody on what isn't

**Where:** the top card on every store's page, and Home > Superstar (Every store, Who's on it, Messages). One page to print for a manager: open a store's plan and tap "One page to print".

**The chore it replaces.** Opening five pages for one store to see what's wrong, telling somebody, remembering who was told, and checking a month later whether it helped.

**How it works**
1. **Every morning at 8:28 each store gets a plan.** Labor, Sales, Reviews, Ordering and Waste each say "In shape", "One thing to fix", "Needs work" or "Can't tell yet", with the number behind it and one or two things to do.
2. **You tell the manager, and press "I told them".** From then on we track it: told, seen, on it, done, or can't and why. Nothing is sent by itself.
3. **The number has the last word.** Four weeks after "done" we look ourselves (three months for reviews): "It moved", or "Said done, and the number hasn't moved" and it goes back on the plan.

**Superstar** is all five in shape four weeks in a row. We count "3 of 5", never a percent.

## When an area is in shape
| | In shape means | Why this is fair |
|---|---|---|
| Labor | Not on the trim list, and no steady overtime (20 hours or more, six weeks running) | Two quarters, or six weeks. Never one bad week. 24-hour and new stores say "can't tell" |
| Sales | Level with a year ago or up over four whole weeks, and food or donuts leave with about as many drinks as at the 12 stores nearest in visits | Each store against its own last year |
| Reviews | 3.1 stars or more over six months, and under six complaints about one thing in four months | Half the stores reach 3.1. Under six reviews says "can't tell" |
| Ordering | Food bought at 28% of sales or less, and no coffee, syrup, cups or bottles bought well past what was used | 28% is the only target anybody set |
| Waste | 69 of 100 donuts and 46 of 100 Munchkins rung up, and no milk, bread or hot food bought well past what was used | Half the 46 stores we can see reach these |

- One clear thing open is "one thing to fix". Two or more is "needs work". What is only worth checking is shown and never counts.
- A food line is in Ordering if it sits on a shelf and in Waste if it goes in the bin. Never in both.
- **The marks don't move.** 3.1, 69 and 46 are where the middle store stood on January 2, 2027. If they moved along, half the stores would always be under, and nobody could reach 100%.

## Where the stores are (January 2, 2027)
| | In shape | One thing | Needs work | Can't tell |
|---|---|---|---|---|
| Labor | 56 | 30 | 5 | 13 |
| Sales | 34 | 35 | 28 | 7 |
| Reviews | 47 | 41 | 5 | 11 |
| Ordering | 64 | 17 | 22 | 1 |
| Waste | 43 | 20 | 26 | 15 |

**4 of 104 stores have all five.** 14 have four, 29 three, 29 two, 23 one, 5 none. No store is a superstar before January 18: it takes four weekly looks, and the first was today.

## What it's worth, and how sure
No new money. These are the same dollars as on Find money and Overtime, sorted by store, so don't add them to those pages. A year, if all of it held:
- Trim hours at 17 stores: $79,000 to $199,000. Estimated, from past cuts here.
- Ask for more at 40 stores: $149,000 to $296,000. Estimated. Nobody has tried it.
- Order less, 106 lines at 46 stores: about $136,000. Measured, but no cut has lasted here yet.
- A part-timer in place of overtime at 11 stores: $158,000 at the very most, before hiring and training.
- Donuts and Munchkins at the kitchen's price: $130,000 at the very most. Nobody counts waste.
- Reviews: no dollars. Nobody has shown that stars move visits here.

What is new is the follow-up. What that is worth we'll know in the spring, from "It moved" against "hasn't moved".

## The messages
Shown under Messages, word for word. 95 for Monday, January 4: one each for 94 managers, one for whoever makes the schedules. Ten stores get none.
- **Every day:** only when something broke yesterday. In the last 12 weeks overtime would have set it off five times, and very low sales seven times in December, most of them around Christmas.
- **Monday:** the one to three things worth most. **First Monday of a month:** the five areas instead, from February 1.
- At 9:45 AM on the store's own clock. Illinois is Central. All our Indiana and Michigan stores are Eastern. Never from 8 PM to 8 AM. Never over two a week, unless sales fell far under a usual day.
- **No answer:** a reminder after 3 days, the district or operations person after 7, your weekly list after 14. You can change the days.
- "Can't" with a reason doesn't go up. It becomes a question for you.

## Why we chose it this way
- **Being on the plan is not being told.** The wait for an answer starts when somebody was really told, so nobody gets chased for something they never heard.
- **Its own list, not To do.** To do holds ten things for one person. This is over 300 at 104 stores, and would bury it.
- **Stores are judged, people are asked.** No score for a manager anywhere.
- Decided against: a percent, a ranking of managers, a made-up target, and looking at a number after two weeks.

## How a texting assistant plugs in (Fred)
Everything is in the database, for the server only. Nothing has to be made up.
1. **Ask:** `star_plan(user, store)`. The store's plan as `text` (short, plain) and as data. Leave `store` out for all of theirs. A manager gets their own stores, a district person theirs, an owner all. Anything else says "not yours".
2. **Why? and how?** Every thing to do has `why`, `sure_why` and `dont` (what we can't see), and `how` (the steps). Read those back. If the answer isn't there, save the question.
3. **Answer:** `star_answer(user, action, {say, reason, note}, 'text')`. `say` is `on`, `done`, `cant` (with a reason), `ask` (with a note) or `seen`. The page's own buttons use the same function. 1, 2 and 3 in a reply are `on`, `done` and `cant`; A, B and C are the order of `actions` on the message.
4. **Send:** `star_outbox` has what is due: who (a job and a store, never a number), the words, `due_at`, `state`. After sending, call `star_sent(id, 'text')`. It marks the message and starts the wait for an answer.
5. **The switch:** `star_settings.sending`. Off, and the table refuses anything else. While it is off every message is "held" and marking one sent is an error. A message more than two days late can never be sent, so nothing old goes out the day it is turned on.

Fred keeps the phone numbers on its own side and knows people by their login. The code that says which login goes with which store is `members` and `todo_people`.

## What turning it on needs
- Each manager's login, their store, and their okay to be texted, kept with its date. District people and who makes the schedules, too.
- A texting company, and the US registration for business texting. Both take weeks, so start early.
- STOP, START and HELP answered by themselves.
- The link opens the app, so managers need a sign-in, or the link has to go.
- **Cost a month:** about 412 messages (95 a week), at most 900. At up to 300 characters each counts as two. So 824 to 1,800 pieces, plus replies, times the price of a piece, plus the number and the registration. **We don't have a price.**

## What it doesn't do yet
- It can't see the shelf, the road or the tablet.
- 58 stores have no donut bills on the kitchen's sign-in, so their waste is judged on milk, bread and hot food alone.
- The check that DoorDash and Uber Eats are on at 3 PM shows at five stores. It never counts against a store.
- Six 24-hour stores and seven new ones can't reach five until Labor can be told.

## What we need to know
**From you**
1. Is 3.1 stars good enough to call a store in shape? It is only where the middle store is.
2. May 24-hour stores be held against their own last year on labor? Then all six could get there.
3. Who hears it after a week of silence: a district manager, or somebody in the office?
4. Does the 28% include paper?

**From somebody who runs stores**
1. Can a store manager change the National DCP order, or does the office?
2. Who can offer shifts to another person, or hire a part-timer?
3. Are two messages a week right? What would make you stop reading them?
