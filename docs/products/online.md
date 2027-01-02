# Can guests find it: the delivery apps and Google

Two screens: **Sales > Delivery > Is it on** and **Guests > Reviews > Google page**. A store's own lines are under Stores, a store, Selling. Home shows a red line only while an app looks switched off.

## Is it on
- From our own registers only (`ct_addons_hour`, ways 21 and 20). We don't read the apps' public pages, so "off" means "no orders when many should have come".
- **Not on an app:** no order in any day on file in four weeks, 14 days or more, at a store open two weeks. January 2, 2027: four not on DoorDash (353976, 359605, 359793, 363936), one not on Uber Eats (348346).
- **Switched off:** open hours with no order where about 12 would have come, at the store's own pace for each hour, adjusted for how busy the apps were that day everywhere. Why 12: orders come by chance, so quiet gaps happen. A line at 10 would cry wolf about 17 times a year across all stores, a line at 12 about twice. October 25 to December 31, 2026 had one real case (357721, December 6 to 7) and no false one.
- **The limit:** a store with four orders a day has to be off about three days before this can tell, and it is known the next morning, not the same hour. To know within the hour we would need the apps' own merchant access.
- **Starts late:** before 7 AM against stores of its state with as many app orders, three times the normal wobble or more, in both halves of the days. **Stops early:** `star_apps()`, the same list Slow hours uses.
- Dollars are the middle store's app sales in the same state for a year. Sales before the app's fee, not profit.

## Google page
- Each listing is read on Sundays: open or closed, hours, phone, website, order button, stars. Reviews come back in the same answer and are dropped before anything is saved.
- **Wrong hours:** three visits or more rung up in an hour Google calls closed, on three weekdays or more, over eight weeks without holidays. Three weekdays, because Google shows holiday hours for the week it is read.
- **Stars against Starbucks** within 3 miles. Against every coffee place, all 98 stores were behind: small shops outscore chains nearly everywhere, so that said nothing.
- **No rank.** We tried "coffee" from each store's door. Half the stores came out exactly 10th, the same search a few minutes later left one of them out of the first 20, and shops from Missouri and Florida were mixed in. `gp_ranks` holds that first try and nothing reads it: drop it in the next clean-up.
- What owner.com does that we can't yet: change the listing, answer reviews, and see searches, calls and directions. All of it needs manager access to the listings. Ask Dunkin' who has it.

## Stores with no sales
A store that never rang up $100 in a day is left out of every menu, list and count (`sold` in `dunkin_history`), and comes back by itself on its first day of sales. January 2, 2027: 344412, 345200, 366097.
