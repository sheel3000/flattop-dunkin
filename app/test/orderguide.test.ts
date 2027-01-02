// The arithmetic and the words of Buying > Orders > What to order. Run: npx tsx test/orderguide.test.ts. Made-up numbers only.
import assert from "node:assert/strict";
import { csv } from "../src/dunkin/donutorders";
import { group, lines, listText, missing, named, order, sheet, total, typed, uses, why, type Item, type One } from "../src/dunkin/orderguide";
let n = 0; const is = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n++; };
const I = (p: string, name: string, q: number[], price: number, food = 1, cat = "DD Food COGS", g: string | null = null): Item => { const av = q.reduce((a, b) => a + b, 0) / 8; return [p, name, cat, "Case (6)", q, av, Math.floor(av + 0.5), price, food, g]; };
const milk = I("P1", "Dairy, Coffee Milk", [4, 4, 4, 4, 4, 4, 4, 4], 10), cups = I("P2", "Cup, Hot Large", [0, 1, 0, 1, 0, 1, 0, 3], 60, 1, "DD Paper COGS"), glove = I("P3", "Vinyl Glove, Large", [1, 1, 1, 1, 1, 1, 1, 1], 20, 0, "DD Uniforms");
// 8,000 visits over the 8 trucks used 32 cases: 4 a thousand visits. 500 visits to this truck, 1,000 to the one after
const v: One["v"] = [8000, 500, 1000];
is([milk[6], cups[6], order(milk, null, v), order(cups, null, v)], [4, 1, 4, 1], "with nothing typed it is the usual: the average, rounded");
is(uses(milk, v), { then: 4, first: 2 }, "cases used between the trucks");
is([order(milk, 2, v), order(milk, 0, v)], [5, 5], "nothing left when the truck comes: what is used and a quarter spare"); is(order(milk, 5, v), 2, "3 left when it comes, 5 needed");
is(order(milk, 20, v), 0, "plenty: none"); is(order(milk, 3, null), 4, "no visits forecast: the count can't be used, so the usual");
is(order(milk, 2.03, v), 5, "a hair over a case isn't another case short");
is([why(milk, null, v), why(cups, null, v), why(milk, 5, v), why(milk, 1, v)], ["The same every truck", "Last truck brought 2 cases more than usual. Look first", "Uses about 4 by the truck after. 3 still there when this one comes", "Uses about 4 by the truck after. None left when this one comes"], "why, in few words");
is(why(I("P9", "Egg, Fried", [6, 6, 2, 7, 5, 5, 6, 5], 60), null, v), "Between 2 and 7 a truck", "a swing"); is(why(I("P9", "Egg, Fried", [5, 5, 5, 5, 5, 5, 5, 0], 60), null, v), "Last truck brought 4 cases less than usual. Look first", "a missed one");
is([named("Dairy, Coffee Milk"), named("Bagel, Plain (Deplete)"), named("Cup, Hot Large"), named("Eggs")], ["Coffee Milk", "Bagel, Plain", "Cup, Hot Large", "Eggs"], "names");
is([group(milk), group(cups), group(glove), group(I("x", "Coffee beans", [1, 1, 1, 1, 1, 1, 1, 1], 1, 1, "DD Food COGS", "Coffee")), group(I("x", "Donut, JB Yeast Ring", [1, 1, 1, 1, 1, 1, 1, 1], 1))], ["Milk and foam", "Cups, lids and paper", "Supplies and retail", "Coffee and tea", "Donut supplies"], "groups");
is([typed("2"), typed(" 1.5 "), typed("1,5"), typed("0"), typed(""), typed("-1"), typed("2 cases"), typed("1e3"), typed(".5")], [2, 1.5, 1.5, 0, null, null, null, null, 0.5], "what was typed");
const o: One = { code: "100001", trucks: 8, last: "2026-12-31", next: "2027-01-07", after: "2027-01-14", dows: [4], v, items: [cups, glove, milk], out: [] }, L = lines(o, { P1: 5 });
is(L.map((l) => [l.n, l.q, l.usd]), [["Coffee Milk", 2, 20], ["Cup, Hot Large", 1, 60], ["Vinyl Glove, Large", 1, 20]], "in the order of the groups, with the count used"); is(total(L), 100, "dollars");
is(csv(sheet(o, "100001 Main", L)).split("\r\n")[1], '100001 Main,2027-01-07,Milk and foam,P1,Coffee Milk,Case (6),4,4,5,2,count,10,20', "a line of the sheet"); is(sheet(o, "x", L).every((r) => r.length === 13), true, "every line has every column");
is(listText("Main", L).split("\n"), ["Main", "", "Milk and foam", "2  Coffee Milk (from your count)", "", "Cups, lids and paper", "1  Cup, Hot Large", "", "Supplies and retail", "1  Vinyl Glove, Large"], "the list to paste"); is(listText("Main", lines(o, { P1: 50 })).includes("Coffee Milk"), false, "nothing to order is left out");
is([missing(o, "2027-01-06"), missing(o, "2027-01-07"), missing({ ...o, dows: [2, 5], last: "2026-12-29" }, "2027-01-01"), missing({ ...o, dows: [2, 5], last: "2026-12-29" }, "2027-01-02")], [false, true, false, true], "a truck that should be on file by now");
console.log(n + " checks, no problems");
