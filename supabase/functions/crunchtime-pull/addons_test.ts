// deno test supabase/functions/crunchtime-pull/addons_test.ts   (made-up checks)
import { addons, donutHours, kindOf } from "./addons.ts";
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + " " + JSON.stringify(a) + " is not " + JSON.stringify(b)); };
let no = 0;
const check = (time: string | null, way: string, lines: [string, number, number][]) => { const n = String(++no); return { checkMenuMixCheckDetails: [{ checkNumber: n, timeOfSale: time, guestCount: 1 }], checkMenuMixItemDetails: lines.map(([recipeName, posQuantity, posValue], i) => ({ checkNumber: n, posLineNumber: i + 1, timeOfSale: time, revenueCenter: way, recipeName, posQuantity, posValue, serverID: "never kept" })) }; };
Deno.test("kinds", () => {
  for (const [n, k] of [["Iced Coffee Medium Original Blend", "drink"], ["Bacon Egg & Cheese", "food"], ["6 Donuts", "donut"], ["10 Munchkins", "donut"], ["M-Cream", null], ["Espresso Shot (added to a bev)", null], ["Banana Bread Latte Small", "drink"], ["Coffee Cake Muffin", "food"], ["1 LB Coffee Original", "other"], ["Something New", "other"]] as const) eq(kindOf(n, 1), k, n);
  eq(kindOf("6 Donuts", 0), null);
});
Deno.test("one store-day", () => {
  const G = [
    check("08:15:00", "1", [["Hot Coffee Medium Original Blend", 1, 3], ["M-Cream", 1, 0]]),                                           // a drink alone
    check("08:20:00", "1", [["Iced Coffee Large Original Blend", 2, 8], ["Bacon Egg & Cheese", 1, 5], ["999100612-Dunkin Meal Deal", 1, -2]]),  // with food, a discount
    check("08:30:00", "3", [["Hot Coffee XLarge Original Blend", 1, 4], ["1 Donut", 1, 2]]),
    check("1:05 PM", "3", [["12 Donuts", 1, 12]]),
    check("08:50:00", "1", [["Hot Coffee Small Original Blend", 1, 0]]),                                                                // nothing paid: left out
  ];
  const R = addons("300001", "2026-12-30", [{ checkMenuMixGroupDetails: G.slice(0, 2) }, { checkMenuMixGroupDetails: G.slice(2) }]);
  eq(R.map((r) => [r.hour, r.way, r.checks, r.drink, r.food, r.donut, r.drink_food, r.drink_donut, r.drink_any, r.items, r.one, r.two, r.three, r.cup_s, r.cup_m, r.cup_l, r.cup_xl, r.amount, r.amount_drink_only, r.amount_drink_any]),
    [[8, "1", 2, 2, 1, 0, 1, 0, 1, 4, 1, 0, 1, 0, 1, 2, 0, 14, 3, 11], [8, "3", 1, 1, 0, 1, 0, 1, 1, 2, 0, 1, 0, 0, 0, 0, 1, 6, 0, 6], [13, "3", 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 12, 0, 0]]);
  eq(JSON.stringify(R).includes("never kept"), false, "person");
  eq(addons("300001", "2026-12-30", [null, {}, { checkMenuMixGroupDetails: [null, {}] }]), [], "odd pages");
});
Deno.test("donut lines by hour", () => {
  const D = donutHours("300001", "2026-12-30", [{ checkMenuMixGroupDetails: [
    check("08:15:00", "1", [["1 Donut", 2, 3.5], ["D-Variety, Glazed", 1, 0], ["D-Variety, Boston Kreme", 1, 0], ["Hot Coffee Medium Original Blend", 1, 3]]),
    check("08:50:00", "3", [["1 Donut", 1, 1.75], ['"F-Variety, Coffee Roll"', 1, 2.5]]), check("2:05 PM", "3", [["25 Munchkins", 1, 11], ["1 Donut", -1, -1.75]]), check(null, "3", [["6 Donuts", 1, 10]])] }, null]);
  eq(D.lines, { "1 Donut": { "8": [3, 5.25], "14": [-1, -1.75] }, "D-Variety, Glazed": { "8": [1, 0] }, "D-Variety, Boston Kreme": { "8": [1, 0] }, '"F-Variety, Coffee Roll"': { "8": [1, 2.5] }, "25 Munchkins": { "14": [1, 11] }, "6 Donuts": { x: [1, 10] } });
  eq(donutHours("300001", "2026-12-30", []).lines, {});
});
