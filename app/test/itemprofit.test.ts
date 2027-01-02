// The arithmetic of Profit > By menu item, on a made-up menu. Run, from the repo: node app/test/itemprofit.test.ts
import { extras, four, items, kindOf, kitchenRise, moved, newKinds, offers, prices, productName, reach, sizesOf, stepYear, steps, total, type Answer, type Raw, type StoresAns } from "../src/dunkin/itemprofit.ts";
const bad: string[] = []; let n = 0; const ok = (is: boolean, t: string) => { n++; if (!is) bad.push(t); }, near = (a: number | null | undefined, b: number, t: string, e = 1e-6) => ok(a != null && Math.abs(a - b) < e, t + ": " + a + ", not " + b);
const P = (i: number, v: number) => Array.from({ length: 8 }, (_, k) => (k === i ? v : 0)), R = (fam: string, cat: string, size: string, rank: number, q: number, gross: number, off: number, part: number, cost: number, was = cost): Raw => [fam, cat, size, rank, 1, q, gross, off, P(part, cost), P(part, was)];

// 100 mediums at $3.00 that cost 50 cents, $20 of offers on them; 50 larges at $3.50 that cost 80 cents
const A = R("Cola", "Cold drinks", "Medium", 2, 100, 300, 20, 2, 50, 40), B = R("Cola", "Cold drinks", "Large", 3, 50, 175, 0, 2, 40), D = R("Donuts", "Donuts", "Dozen", 2, 10, 150, 0, 6, 60), D1 = R("Donuts", "Donuts", "One", 1, 40, 60, 0, 6, 16), W = R("Toast", "Snacks", "", 0, 5, 20, 0, 4, 5);
const I = items([A, B, D, D1, W]), cola = I.find((x) => x.name === "Cola")!; ok(I.length === 4, "a dozen and one donut are two lines: " + I.map((x) => x.name)); ok(I[0].name === "Cola", "most kept first");
near(cola.net, 455, "after offers"); near(cola.kept, 365, "kept"); near(cola.price, 455 / 150, "the price is dollars over sold, not the middle of two prices"); near(cola.share, 36500 / 455, "share"); near(cola.each, 0.6, "costs"); near(cola.eachWas, 80 / 150, "cost in July"); ok(cola.g === "Drinks" && I.find((x) => x.name === "Toast")!.g === "Food", "groups");
const T = total(I); near(T.net, 685, "all after offers"); near(T.kept + T.cost, T.net, "kept and cost make what was paid"); near(T.off, 20, "offers");
const Z = sizesOf([B, A, D], "Cola"); ok(Z.length === 2 && Z[0].size === "Medium", "smallest size first"); ok(sizesOf([D, D1], "Donuts").length === 0, "a dozen is not a size of a donut");

// a size up goes by what each rings up at: the offer on the medium is no part of the price of a large
const S = steps([A, B, D]); ok(S.length === 1, "one drink has both sizes"); near(S[0].pay, 0.5, "pays more"); near(S[0].cost, 0.3, "costs more"); near(S[0].keep, 0.2, "kept of it"); near(stepYear(S, 365), 2, "one in ten, a year"); near(stepYear(S, 0), 0, "no days, no year");

// four kinds
const F = four(items([R("Big seller", "Hot drinks", "", 0, 900, 1800, 0, 1, 900), R("Good one", "Hot drinks", "", 0, 50, 300, 0, 1, 50), R("Poor one", "Hot drinks", "", 0, 50, 50, 0, 1, 40), R("Rare one", "Hot drinks", "", 0, 1, 9, 0, 1, 1)]), "Drinks", 10);
ok(kindOf(F, "Big seller") === "sells" && kindOf(F, "Good one") === "keeps" && kindOf(F, "Poor one") === "neither", "three of the four kinds"); ok(F.few === 1 && kindOf(F, "Rare one") === null, "sold less than every other day: counted, not judged"); near(F.keep, 1160 / 1000, "kept on the average sale");

// offers
const ans = (x: Partial<Answer>) => ({ rows: [], extras: [], offers: [], left: [], ups: [], out: {}, net: 0, from: null, to: null, days: 1, store_days: 1, stores: 1, on_file: null, all_on_file: null, month: null, ...x }) as Answer;
const O = offers(ans({ offers: [["$6 Meal Deal", 300, 450, [["Cola", 3, 0.5], ["Toast", 4, 1], ["Bun", 4, 1]]], ["LR5149 Donut", 100, 150, [["Donut", 1.5, 0.4]]], ["$5 off an order", 10, 50, [["all", 0, 0]]], ["Rarely used", 3, 3, [["Cola", 3, 0.5]]]] })), deal = O.on.find((x) => x.name === "$6 meal deal")!, free = O.on.find((x) => x.free)!;
near(deal.uses, 100, "three presses are one deal"); near(deal.list, 11, "at menu price"); near(deal.pays, 6.5, "the guest pays"); near(deal.cost, 2.5, "the deal costs"); near(deal.keep, 4, "the deal keeps"); near(free.pays, 0, "free is free"); near(free.keep, -0.4, "a free item keeps less than nothing"); near(O.whole, 50, "money off a whole order is against no item"); ok(O.on.length === 2, "an offer used three times isn't judged");

// since July
const M = moved(items([A, B, W])); ok(M.length === 1 && M[0].x.name === "Cola" && M[0].part === 2, "only what moved, and which part"); near(M[0].usd, 10, "dollars more"); near(M[0].one, 10 / 150, "more on each");
const KA = ans({ ups: [["Egg, Fried", "IL", 0.2, 0.22, 100, 20, "1"], ["Egg, Fried", "IN", 0.2, 0.22, 50, 10, "1"], ["Bun", "IL", 1, 1.001, 10, 0.01, "4"]], kitchen: [["IL", "munchkin", 100, 10, 10, 50, 10, 20, 2], ["IN", "munchkin", 1000, 100, 150, 400, 80, 200, 30], ["IN", "donut", 100, 30, 33, 0, 0, 0, 0]] }), U = prices(KA);
ok(U.length === 3, "same price everywhere is one line, and what didn't move has none: " + U.map((x) => x.name + x.area)); const egg = U.find((x) => x.name === "Fried eggs")!; near(egg.usd, 30, "both areas together"); ok(egg.area === "", "no area when both pay it"); ok(U[0].area === "Indiana and Michigan", "the area when only one pays it"); near(kitchenRise(U)!.usd, 53, "the kitchen's rise: kinds bought in both, and never the new ones"); near(U[0].pct, 50, "the rise on those kinds"); near(newKinds(KA)!.usd, 20, "new kinds against the specials they replaced, on their own"); ok(newKinds(ans({})) === null, "no kitchen bills, no line"); ok(kitchenRise([egg]) === null, "eggs aren't from the kitchen"); ok(productName("Swirl, Mocha") === "Mocha swirl", "a name people say: " + productName("Swirl, Mocha"));

// who sells more: 16 stores, two states. One is low in both halves, one in a single half, one is open all night
const code = (i: number) => String(100001 + i), ST: StoresAns = { from: "2031-01-01", to: "2031-01-28", days: 28, all: 20, stores: Array.from({ length: 17 }, (_, i) => [i === 16 ? "306321" : code(i), 1400, 1400, 28, 1] as [string, number, number, number, number]), fams: { Cola: Array.from({ length: 17 }, (_, i) => (i === 0 ? [70, 84] : i === 1 ? [70, 200] : i === 16 ? [0, 0] : [140, 140]) as [number, number]) } };
const Q = reach(ST, "Cola", 2, (c) => (Number(c) <= 100008 ? "IL" : "IN"))!, low = Q.rows.find((r) => r.code === code(0))!; near(low.rate, 5.5, "for 100 visits"); ok(Q.low === 1 && low.low, "low only when low in both halves: " + Q.low); near(low.usd, 0.04 * 100 * 2 * 365, "the smaller of the two gaps, a year"); ok(!Q.rows.find((r) => r.round)!.low, "open all night is never held against the rest"); ok(reach(ST, "Nothing", 2, () => "IL") === null, "an item nobody sells");

// extras
const X = extras(ans({ extras: [["Oat milk", "in coffee", 200, 0, 20, 0], ["Swirl", "", 300, 90, null, 0], ["See cashier", "", 500, 0, 0, 0], ["Shot", "", 50, 90, 5, 0]] })); ok(X.length === 2 && X[0].name === "Swirl", "most used first, and a button that does nothing isn't an extra"); ok(X[0].keep === null, "no recipe, no guess"); near(X[1].keep, -0.1, "oat milk given free");
console.log(n + " checks"); if (bad.length) { console.log(bad.length + " problems:\n" + bad.join("\n")); process.exit(1); } console.log("no problems");
