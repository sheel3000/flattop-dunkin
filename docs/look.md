# The look: which picture for which question

One page for whoever builds a screen. See every part with made-up numbers: `cd app && npx vite`, then `/kit.html` (`?dark` for dark). The reader owns 100 stores and is standing up with a phone: five seconds a card.

## Pick by the question
| The question | Use | From |
|---|---|---|
| What does this card tell me? | `<Card title say>` with `lead`, `moved`, `past`, `few` | `components/kit`, `components/takeaway` |
| One number | `Tile` (`trend`, `trendL`), or `Big` | `components/kit` |
| This against usual, a target or last year | `Against` | `components/look` |
| Then and now, or this store and the middle one, over many rows | `Dumbbell` | `components/look` |
| How has it run? | `Trend` (`named`, `band`, `usual`, `span`) | `components/charts` |
| Which day or hour? | `Columns` (`usual`, or `mark` for a different number on each bar) | `components/charts` |
| Who is highest, and where do I act? | `Ranked` (`lines`) | `dunkin/parts` |
| What is it made of? (2 to 6 parts) | `Share` | `components/look` |
| Which hour of which day? | `HeatSum` | `components/look` |
| What shape is each store in? | `Strips` | `components/look` |
| Where does every store stand on one number? | `Strip` | `dunkin/parts2` |
| Look one up | a table: `SortTable`, `StoreTable` | `dunkin/parts` |

A table is for looking things up: three or more numbers a row, or a list people search. If the point is who is highest, use `Ranked`. Over about 12 rows, fold.

## How
**Takeaway.** Each helper hands back null when there is nothing clear to say, and the card keeps its plain title. Clear means 1 point for percents and 5% for the rest (`gap` changes it). One row, a tie or a missing row says nothing; with `onFile: "days"` a missing row is said out loud instead. The title goes small above the sentence and stays the card's `h2`.
```tsx
const say = lead(days.map((d) => ({ k: d.long, v: d.pct })), (d) => "Labor ran highest on " + d.k, { pct: true });
<Card title="Labor by day" say={say}>…</Card>
past(rows, 28, (n, of) => n + " of " + of + " stores are over 28%"); moved(now, was, (up) => "Sales are " + (up ? "up" : "down") + " on last year"); few(rows, (n, of) => n + " of " + of + " stores make up half of it");
```
**Against.** A bar from zero, the other number as a named line, the gap written. `judge` says which way is good; leave it out and nothing turns red or green. `own` when the rows are in different units. A limit's name ends in "line" ("28% line") and reads "3.2 pts over". `wt` is the other number as written, `""` when the name already has it.
```tsx
<Against un="Usual Friday" own rows={[{ k: "s", name: "Net sales", v: 5612, t: "$5,612", was: 5260, wt: "$5,260", run }]} />
<Against un="28% line" judge="down" rows={[{ k: "f", name: "Food cost", v: 31.2, t: "31.2%", was: 28, wt: "" }]} />
```
**Dumbbell.** Gray ring is `a` (then, or the middle store), blue dot is `b` (now, or this store). Its scale doesn't start at zero, so use it when numbers sit close together. Give `g` when the page already writes the gap.
```tsx
<Dumbbell an="Last year" bn="This year" rows={[{ k: code, name, a: 9.1, b: 9.72, at: "$9.10", bt: "$9.72", run }]} />
```
**Trend and Columns.** `named` writes each line's name on it, so drop the `Legend`. A name with no room goes under the chart by itself. `usual` is one line across; `band` a normal range; `span` a stretch to point at.
```tsx
<Trend named fmt={k} exact={money} labels={L} series={[{ n: "This year", v }, { n: "Last year", v: ly, dash: true, color: "var(--fu-axis)" }]} span={{ a: 9, z: 11, t: "Snow" }} />
<Columns name="Labor" fmt={p1} data={data} usual={{ v: 22.4, n: "Usual" }} />
```
**Ranked with lines.** Rows must be sorted. `act` turns the rows before that line red and counts them on top, so don't repeat the count in `say`. Only for a number somebody has judged: today that is the 28% food cost line.
```tsx
<Ranked word="stores" rows={rows} lines={[{ at: 28, t: "28% line", act: "over the 28% line" }, { at: mid, t: "Middle store " + p1(mid) }]} />
```
**Share.** Sorts itself. `rest` is what is left or not explained: gray, last. `hot` points at a part that isn't the biggest. More than 6 parts: `Ranked`.
```tsx
<Share label="Sales by channel" parts={[{ k: "Drive-thru", v: 61200, t: "$61K" }, { k: "Not explained", v: 900, t: "$900", rest: true }]} />
```
**HeatSum.** Names the busiest box unless two tie. It adds up the totals itself: where the page already has totals, pass them (`rowT`, `colT`, `allT`) so no number changes. `totals={false}` for percents and averages.
```tsx
<HeatSum name="Checks" cols={["Mon", …]} colL={["Monday", …]} rows={hours} v={(r, c) => at(r, c)} fmt={num} />
```
**Strips.** Each store on its own scale from zero, so it shows shape and not size (say so if it could be misread). `usual` must be fair for every column: a usual day, not a usual Friday.
```tsx
<Strips name="Net sales" un="Usual day" labels={days} fmt={money} rows={[{ k: code, name, v, t: "$2,881", usual: 3050, run }]} />
```

## Labels
- Names beside the marks. The number that matters is on the mark, the rest in the hover card. Never a number on every point of a long line.
- What is normal is a line with its name and number on it: "Usual $5,260", "Middle store 24.1%".
- Units always. Short on the chart (`$61K`), full in the card (`$61,204`). Percents have one decimal. Dates in words.
- Words are 13px or more, 12 in a tight grid. Press targets 44px.
- Red means act, green means good, both only with `judge` or `act` and always with a word or a sign beside them. Blue is the thing, gray what it is held against.

## Titles
- Do: "Labor ran highest on Sunday". "4 of 12 stores are over 28%". "Sales are up on last year".
- Don't say why ("Snow hurt sales"), don't grade ("Great week"), don't hedge ("Labor seems high"), don't repeat the number drawn right under it.
- A number in a title is already on the card, or is a count of its rows. Under about 50 characters. One takeaway a card.
- "1 of 12 stores is", "4 of 12 stores are": write both.
- No takeaway when the data is partial, unless the sentence says so.

## Banned
Two scales on one chart. Pies and gauges for more than one number. Bars that don't start at zero. Red or green for something nobody judged. A legend where names fit on the marks. Rainbow colors, raw hex, new packages. A second version of a part listed here. A tooltip as the only place a key number lives.

Colors were run through the dataviz checker on white and on the dark card: blue, red and green stay apart for color-blind readers in both. On white, blue (2.9 to 1) and green (2.8 to 1) are under 3 to 1, so a bar always has its number in dark text beside it. Gray is for comparisons, never a category.
