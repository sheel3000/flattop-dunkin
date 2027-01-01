# For the chat that owns the photo counter

Paste everything under the line. Nothing in it is secret.

---

The Dunkin' dashboard (flattop-dunkin.netlify.app) now keeps two donut counts a day for each store: one in the morning and one at close. Right now people type them. Later a photo's count should arrive by itself, from an upload page or a text to Flattop. The receiving side is built and **switched off**, so please build your part and don't send anything yet.

**What we need from the counter: one small result for each finished count.**

```json
{ "v": 1, "moment": "close", "store": "354549", "day": "2027-01-18", "at": "2027-01-18T21:40:00-06:00", "corrected": false,
  "counts": { "Glazed": 12, "Boston Kreme": 4, "bar": 6, "Munchkins": 35 } }
```

- `moment`: `"open"` (what is in the case in the morning) or `"close"` (what is left, before anything is thrown out). Ask the person, or take it from the upload page.
- `store`: the six-digit store number, as text. The counter has no store number today, so it has to ask for one or be given one.
- `day`: the day the shift started on, in Chicago time. Until 4 AM it is still the day before.
- `at`: when the photo was taken, with its offset.
- `corrected`: true if a person changed a count or a name on your page.
- `counts`: whole numbers, 0 to 5,000, added up over all the photos of that count. Only kinds you saw. Use our names from the map. Where one of your kinds could be two of ours, send your own id and we ask the person to split it.

**The name map**

| Your id | Send |
|---|---|
| glazed | Glazed |
| choc_frosted | `choc_frosted` (ours are Chocolate Frosted and Choc Frosted Cake) |
| choc_sprinkles | Choc Frosted Sprinkles |
| straw_sprinkles | Straw Frosted Sprinkles |
| straw | Strawberry Frosted |
| vanilla_sprinkles | Van Frosted Sprinkles |
| boston | Boston Kreme |
| jelly | Jelly |
| creme | `creme` (mostly our Kreme Delight) |
| old_fashioned | Old Fashioned |
| glazed_choc | Chocolate Glazed |
| double_choc | Double Chocolate |
| cruller | French Cruller |
| blueberry | Blueberry Glazed |
| coffee_roll | Coffee Roll |
| fritter | Fritter |
| bar | Chocolate Long John or Vanilla Long John if you can tell them apart, else `bar` |
| munchkin | Munchkins (all flavors together) |
| vanilla, powdered, cinnamon, crumb, maple, other | your own id |

It would help to tell these apart, since the stores carry both: chocolate and vanilla long johns (two of the three kinds the stores take the most of), and the yeast and cake chocolate frosted.

**What to change on your side**

1. Keep Munchkins. "Use this count for the order" drops them today (`delete tonightCounts.munchkin`). The result needs them.
2. Add a store number and morning or close to a count.
3. Make the result above from `tally()`, with `corrected` true when any donut was renamed, added or taken out, or a + or - was used.
4. Give it to whoever calls you: as the answer of a server function that takes the photos, so an upload page and a text can both use it. Keep your service keys on your server. We don't need them and don't want them.
5. Nothing is saved by you into our database. Our side makes that call.

**Questions for you**

- What does one call to `/api/count`, `/api/trays` and `/api/look` cost? We want a cost for a store for a month at two counts a day.
- Can the whole count run on a server from a photo alone? Today the first pass and the naming run in the browser (`engine.js`), which a text message doesn't have.
- Are photos kept anywhere, and for how long, on your side or at the two services?
