// Checks the arithmetic of Find money > Slow hours on made-up stores. Run: npx tsx test/slowhours.test.ts
import assert from "node:assert/strict";
import { APPS, COUNTER, afternoon, began, burst, crew, event, oneMore, pays, roomApps, roomCounter, terms, type DRow, type HRow, type Slow, type Store } from "../src/dunkin/slowhours.ts";
const near = (a: number, b: number, t = 0.005) => assert.ok(Math.abs(a - b) <= t, a + " is not " + b);

// one sum by hand: a $16 order, 25% off, the app keeps 25% of the $12 paid, food and paper 26.5% of $16
const t = terms({ price: 16, off: 4, cost: 16 * 0.265, rate: 0.25 }); near(t.fresh, 12 - 3 - 4.24); near(t.lost, 3); near(t.share!, 3 / 7.76);
// a fee of 99 cents comes off both
const f = terms({ price: 16, off: 4, cost: 4.24, rate: 0.25, fee: 0.99 }); near(f.fresh, 3.77); near(f.lost, 3.99);
// a new order that leaves nothing never pays
assert.equal(terms({ price: 10, off: 8, cost: 2.5, rate: 0.3 }).share, null);

const hours: HRow[] = [[8, 1000, 9000, 50, 900], [14, 200, 1600, 10, 160], [15, 150, 1200, 6, 96], [16, 100, 800, 4, 64], [17, 50, 400, 2, 32]];
const d: Slow = { made: "2027-01-02", from: "2026-12-02", to: "2026-12-11", days: 10, stores_n: 2, store_days: 10, skipped: [], hours, pm: { drink: 400, drink_only: 240, drink_donut: 80, checks: 478, am_checks: 950, am_drink_only: 300 },
  labor: { days: 1, from: "2026-12-30", to: "2026-12-30", hours: [[8, 2, 900, 100, 120, 4], [14, 2, 160, 20, 60, 2], [15, 2, 120, 16, 60, 2], [16, 2, 80, 12, 60, 2], [17, 2, 40, 8, 60, 2]] }, food: { month: "2026-12", share: 0.25 }, keep: 0.55, latte: { price: 5.5, cost: 0.75 }, donut: { price: 1.66, cost: 0.36 }, events: [], dd_months: [], dd_days: [], chill: { from: "", to: "", days: 0, uses: 0 }, stores: [], pairs: [], pairs_on: null };
const a = afternoon(d); near(a.visits, 50); near(a.day, 150); near(a.check, 8); near(a.app, 2.2); near(a.app25, 2); near(a.app25Check, 16); near(a.counter, 47.8); near(a.counterCheck, (4000 - 352) / 478); near(a.donuts, 8);
const c = crew(d)!; near(c.pm.people, 2); near(c.pm.each, 56 / 16); near(c.am.each, 12.5); near(c.pm.share, 240 / 400); near(c.pm.cost, 120);
const m = oneMore(d); near(m.each, 6); near(m.year, 6 * 2 * 365); near(m.after, 4.4);

// everyone: what comes now times what each costs, over what a new one leaves
const all = pays(d, "apps", APPS[1], true, 0.25, 0); near(all.need![0], (2 * 3) / (12 * 0.75 - 4)); assert.equal(all.need![0], all.need![1]);
// not sure of the rate or the fee: from the cheapest to the dearest
const un = pays(d, "apps", APPS[1], true, null, null); assert.ok(un.need![0] < all.need![0] && un.need![1] > all.need![0]); near(un.need![1], (2 * (4 * 0.7 + 0.99)) / (12 * 0.7 - 4 - 0.99));
// new and lapsed only: regulars cost nothing, so there is no number to make up, only how many must be new
const nw = pays(d, "apps", APPS[1], false, 0.25, 0); assert.equal(nw.need, null); near(nw.share![0], 3 / 8);
// royalty on top makes it harder
assert.ok(pays(d, "apps", APPS[1], true, 0.25, 0, 0.18).need![0] > all.need![0]);
// a latte by the hour isn't on file, so only the share is said; a donut is its own price
const la = pays(d, "counter", COUNTER[4], true, null, null); assert.equal(la.now, null); assert.equal(la.need, null); near(la.share![0], 2.5 / (2.5 + 2.25)); near(pays(d, "counter", COUNTER[3], true, null, null).need![0], (8 * 0.66) / 0.64);

// a free-latte afternoon
const e = event({ day: "2026-11-10", base: [], stores: 10, pm: 1000, pm0: 400, am: 1, am0: 1, usd: 5000, usd0: 3000, all: 0, all0: 0, up: 10, uses: 500, given: 3000, cost: 0.8, hours: 0, hours0: 0, pay: 1300, pay0: 1000, before: 0, after: 0 }, 0.25, 800);
near(e.more, 600); near(e.times, 2.5); near(e.left, 2000 - 400 - 500 - 300); near(e.each, 80); near(e.whole!, (800 - 400 - 200 - 300) / 10); near(e.perUse, 1.2);

// a burst against its own weekdays: flat weeks, one week up by a tenth
const day = (i: number) => new Date(Date.UTC(2026, 9, 25 + i)).toISOString().slice(0, 10), D: DRow[] = Array.from({ length: 60 }, (_, i) => { const on = day(i) >= "2026-12-07" && day(i) <= "2026-12-13"; return [day(i), (on ? 110 : 100) + (i % 7), 200, 3000, 46, on ? 90 : 20, on ? 60 : 0]; });
const b = burst(D, D.filter((r) => r[6] > 20).map((r) => r[0]))!; near(b.orders - b.expected, 70); near(b.band, 0, 1e-9); assert.equal(b.six, 420); assert.equal(burst(D, ["2026-06-01"]), null);
const g = began([["2026-02", 100, 50, 10, 1], ["2026-03", 120, 50, 10, 1], ["2026-04", 114, 50, 10, 11]], "2026-04")!; near(g.dd, -0.05); near(g.wide, 0.2); assert.equal(began([], "2026-04"), null);

// stores: Illinois apart, open all night and early closers left out, clear only past luck in both halves
const st = (code: string, state: string, ap: number, pm: number, ap1: number, pm1: number, am: number, aft: number, yam: number | null, yaf: number | null, close = 20, night = false): Store => [code, state, 10, ap, pm, ap1, pm1, am, aft, yam, yaf, close, night, null];
const S = [st("1", "IL", 300, 30, 150, 15, 1000, 200, 1000, 200), st("2", "IL", 300, 4, 150, 2, 1000, 120, 1000, 110), st("3", "IL", 300, 31, 150, 16, 1000, 210, null, null), st("4", "IN", 500, 50, 250, 25, 1000, 300, 1000, 300), st("5", "IN", 500, 49, 250, 24, 1000, 310, 1000, 300), st("6", "IL", 900, 1, 450, 0, 1000, 10, 1000, 10, 24, true), st("7", "IL", 900, 1, 450, 0, 1000, 10, 1000, 10, 15)];
const ra = roomApps(S, 10); assert.equal(ra[0].code, "2"); assert.ok(ra[0].sure); near(ra[0].usual, (65 / 900) * 30); assert.ok(!ra.some((x) => x.code === "6" || x.code === "7")); assert.ok(ra.filter((x) => x.code !== "2").every((x) => !x.sure));
const rc = roomCounter(S, 10); assert.equal(rc[0].code, "2"); near(rc[0].gap, 8); assert.ok(rc[0].sure); assert.ok(!rc.some((x) => x.code === "6" || x.code === "7"));
console.log("slow hours: all good");
