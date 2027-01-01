# Counting the case: what it is, what it says, and how a photo plugs in later

Written Jan 1, 2027. Counting by hand works now, at **Donuts > Delivered and rung up > Count the case** (`#/donuts/count`). Photos come later: the way in exists and is **switched off**.

## The idea

The register rings up "a donut", not which one. Two counts a day close that hole:

- **Morning**: what is in the case once the delivery is put away. It checks the truck (short or wrong kinds) and what was kept from the night before.
- **Close**: what is left, before anything is thrown out, and what becomes of it: thrown out, kept for tomorrow, given away. **This is the one that matters.** A store that only does this one still gets every answer, because the delivery by kind is on file.

**Sold, by kind = started with - left at close.** Started with is the morning count, or the delivery plus what was kept. What went out during the day can be typed in as one number; it comes off the total. What is thrown out at close is already inside "left", so it is never taken off twice.

**The check**: the total sold by the count is held against the register. Within a dozen donuts or 25 Munchkins, or 5% of what the day started with if that is more, they agree (`donut_near()`). Further apart, the page says by how many and no kind is shown as sure.

**Sold out**: none left of a kind the day started with. People wanted at least that many. The page adds the last hour that kind was picked by name at the register. Only about one donut in three carries a name, so it ran out in that hour or later. `donut_hours()` has three days on file so far.

Nothing here orders, texts or emails anything.

## Rules worth knowing

- The night belongs to the day it started on: until 4 AM Central it is still yesterday's close.
- Nothing is overwritten. A correction is a new save; the earlier lines stay in `donut_counts`. The newest save for a store, day, moment and group counts. A count saved for the wrong store can't be taken back from the page yet.
- More left than the day started with is questioned once, then kept if the person says it is right.
- Each save has a name made on the phone, so a count sent twice by a bad connection is kept once. A draft stays on the phone until it is in. The page has to be open to send it; a phone with no connection at all can't open the page.
- The delivery is often not on file yet at close, because Supplyit is read by hand. The form then lists the kinds that usually come that weekday and says so. The register comes in the next morning.
- Munchkins are one number. The register doesn't tell their flavors apart, and neither does the count.

## What other parts read (service only, never from a page)

| Function | Answer |
|---|---|
| `donut_left(store, day)`, `donut_left_days(from, to, store)` | The best answer for what was left. `basis`: `counted`, or `most` (delivered minus rung up: the most it could be), or `none` |
| `donut_sold_days(from, to, store)` | By kind: started, left, sold, sold out, `sure`. Use `sold` only where `sure` is true |
| `donut_sold_check(from, to, store)` | By group: the same with the register next to it, how far apart, whether they agree, and the cost of what was left |

## The pilot

**Donuts > Delivered and rung up > Pilot** (`#/donuts/pilot`). Two weeks of counting only, four weeks with the suggested order, then a week to decide: seven weeks, as on the pitch page. Nobody is in it. An owner picks the stores and presses start, twice.

The suggestion on Jan 1, from the last eight weeks:

| Store | Why | Donuts a day, share not rung up | Matched store |
|---|---|---|---|
| 2880 95th St, Naperville | Sells what it gets | 510, 0% | 2420 Route 34, Oswego (429, 16%). Not a close match: no other store that closes at night sells out like it |
| 108 N Batavia Ave, Batavia | Most left | 355, 56% | 206 E State Street, Geneva (274, 51%) |
| 2040 South Naperville Road, Wheaton | Biggest that closes | 583, 29% | 1101 W Lincoln Hwy, DeKalb (511, 29%) |
| 2035 S. Washington St, Naperville | Smallest | 176, 47% | 15060 S Bell Rd, Homer Glen (159, 48%) |
| 444 N State Route 59, Aurora | In the middle | 330, 30% | 2445 75th St, Darien (321, 35%) |

- All five are within 20 km (about 12 miles) of the first, so one person can visit them. Left out: stores open all night, stores that change their order on half their days or more, and stores whose order Supplyit already works out.
- **Start**: Monday, January 18. The two weeks before it hold no holiday. Starting sooner puts Christmas week or New Year's in "before".
- **The rule**, written down when it starts and not changed after (`donut_pilot_rule()`):
  1. 80% of the nights are counted, or there is no verdict.
  2. Leftover falls 20% or more next to the two weeks before, after the matched stores' own change is taken out. Leftover here is delivered minus rung up, because it is the only measure the matched stores and the weeks before have.
  3. No more kinds sold out a night than in the two counting weeks.
  4. Donut and Munchkin sales within 2 points of the matched stores.
- The suggested order itself is another branch (`suggest`). The four ordering weeks need it.

## Before the next ten stores, and before the rest

| What has to be true | Where it stands |
|---|---|
| A close takes five minutes or less, with the typing under one | 22 kinds and Munchkins took 9 taps on a made-up night, and 2 more to save, because "The rest are 0" does most of it. Nobody has timed it in a store |
| Counts are right: 8 nights in 10 agree with the register | Nothing counted yet. Pilot > Counts shows it by store |
| Managers can sign in | Not decided. See below |
| The pilot passed its rule | Not started |
| Photo cost for each store each month is known | **Unknown.** The price isn't in the counter's public code. Its calls are: see below |
| The delivery is on file the same day | Supplyit is read by hand. At ten stores that has to run each day |
| Photos are agreed | The owner said on Jan 1 that Bud is fine with case photos going through the counter's image service. The camera should see only the case, never people |

**What a photo costs, in calls** (read from the counter's page code, Jan 1): under 32 donuts, one look by its image service, up to four more for a crowded photo and sixteen more at the most, plus one naming call for every 30 donuts it isn't sure of. From 32 donuts, one call to find the trays and one for each tray, plus the naming calls. A full case of 20 trays is so about 21 to 23 calls. Two counts a day is about 60 cases a store a month. Ask the chat that owns the counter for the price of one call of each kind.

## How a photo plugs in

Two ways in are planned: an **upload page** and a **text to Flattop**. Both end in the same place and need no change to the form.

1. Something counts the photo and makes this:

```json
{ "v": 1, "moment": "close", "store": "354549", "day": "2027-01-18", "at": "2027-01-18T21:40:00-06:00", "corrected": false,
  "counts": { "Glazed": 12, "Boston Kreme": 4, "Munchkins": 35 } }
```

2. It calls `donut_photo_in(p, by, via)` with the service role. `by` is the member it came from, `via` is `upload` or `text`. A page with a signed-in member can call `dunkin_donut_count_import(p)` instead.
3. The count waits in `donut_photo_counts`. The next time someone opens that store and day, the form says "A photo count is waiting" and fills in on a tap. **A person always saves it.** It is then marked `photo`, or `photo_corrected` when a number was changed, so how often the photo is right can be measured.

- `moment` is `open` or `close`. `day` follows the 4 AM rule. Every count is a whole number from 0 to 5,000.
- Keys are the kitchen's product names, or the counter's own ids where it can't tell two products apart (`bar` is both long johns). The form then asks the person to split them. Names and ids: `docs/for_the_counter_chat.md`.
- Only kinds that were seen. What isn't in the list stays empty for the person to fill.
- Refusals come back as `{ "saved": false, "why": ... }`: `off`, `shape`, `store`, `day`, `kind`, `number`.
- **To switch it on**: `update public.donut_count_switch set photo_import = true, changed_at = now();`

**Upload page**: needs somewhere to keep the picture and a key for the counting service on the server, never in the page. **Text to Flattop**: needs a list of which phone number is which member and store; that list and the incoming texts belong to the texting side, which then makes the same call.

## Sign-in for store managers: to be decided

Today only members get in, and every member sees every store. Nothing was created or opened for this. The ways to do it:

| Way | For | Against |
|---|---|---|
| **A. One member for each pilot manager, held to one store** | Each count has a name on it. The count functions already respect `members.stores` | The other pages don't respect it yet, so a manager would see every store's numbers until they do. An account for each person |
| B. One account for each store, shared | Five accounts | Nobody knows who counted. Passwords get shared and stay after someone leaves |
| C. A link or PIN for each store, no account | Fastest at close | Anyone with it can type counts. Needs its own limits and a way to cancel it |
| D. A text to Flattop | No sign-in at all | Needs the texting side and the list of numbers |

**The pick: A for the pilot.** Before the first manager gets in, `members.stores` has to be enforced on every page's functions, or a person with a store has to be let into the count page only. The second is less work. For scale, D once texting is there, since the owner wants photos by text anyway.

Until that is decided, the owner or a member who visits the stores can type the counts, from a phone or from paper ("Type a list").
