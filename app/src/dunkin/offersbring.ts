// Sales > Offers > What they bring: what can be said of an offer, from the facts in dunkin_offers_bring. No screen and no state, so app/test/offersbring.test.ts reads it as it is.
// Strict on purpose. Three answers only. "More visits came with it" takes a gap above what 95 of 100 ordinary stretches show, with nothing else starting, stopping or snowing at the same time.
// "No change we can see" takes an offer used enough that, had every use been an extra visit, it would have shown. Everything else is "can't tell".

export type Run = { a: string; b: string; n: number; uses: number; usd: number; /** uses for 100 visits, Oracle's both */ per?: number; /** it was already on when the year starts */ on0?: boolean; open?: boolean; /** days without it before this */ quiet?: number;
  /** days looked at from its first day, visits expected and come, net sales expected and come */ k?: number; e?: number; c?: number; en?: number; cn?: number; hol?: string; /** what the same holiday did last year, in the expected number already, % */ holv?: number; holn?: number; /** stores with snow */ snow?: number; /** "name|started" */ also?: string[]; /** the 7 days after it ended: expected, came */ after?: [number, number] };
export type Offer = { name: string; usd: number; uses: number; days: number; big: number; per: number; first: string; last: string; runs: Run[] };
/** days looked at: [low, high, mornings, middle, low for sales, high for sales] */
export type Bands = Record<string, [number, number, number, number, number, number]>;
export type Bring = { none?: boolean; from: string; to: string; first_expected: string; total: { usd: number; uses: number; offers: number }; net: number; checks: number; ct: { net: number; checks: number }; bands: Bands; offers: Offer[]; small: { offers: number; usd: number }; made?: string };
export type Say = "more" | "none" | "unsure";
export const SAY: Record<Say, string> = { more: "More visits came with it", none: "No change we can see", unsure: "Can't tell" };

/** Days that are an offer themselves: last year's lift is in the expected number already, so it is put back before judging */
const OFFER_DAY = /^National (Donut|Coffee) Day$/;
export type Look = { r: Run; /** visits over expected, a share */ g: number; hi: number; lo: number; /** the same over an ordinary day, when the day is an offer day every year */ whole: number | null; is: "up" | "flat" | "small" | "mixed" | "early"; why?: string };
/** One start of an offer. null when it can't be looked at: on since the first day, or off for too short a time before */
export function look(r: Run, B: Bands): Look | null {
  if (r.on0) return null; if (!r.k || !r.e || !B[r.k]) return { r, g: 0, hi: 0, lo: 0, whole: null, is: "early" }; if (r.quiet != null && r.quiet < (r.k === 1 ? 6 : 14)) return null;
  const [lo, hi] = B[r.k], g = r.c! / r.e - 1, day = !!r.hol && OFFER_DAY.test(r.hol), whole = day ? (1 + g) * (1 + (r.holv || 0) / 100) - 1 : null, v = whole ?? g, x = { r, g, hi, lo, whole };
  if (r.also?.length) return { ...x, is: "mixed", why: r.also[0] }; if (r.hol && !day) return { ...x, is: "mixed", why: r.hol }; if (r.snow && v <= hi) return { ...x, is: "mixed", why: "Snow at " + r.snow + " stores" };
  return { ...x, is: v > hi ? "up" : (r.per || 0) / 100 >= hi ? "flat" : "small" };
}
export type Verdict = { say: Say; /** one short line */ why: string; /** the starts that could be looked at */ looks: Look[]; /** the average of the ones that count, with the line they had to pass */ mean?: number; line?: number };
const P = (v: number, s = true) => (s ? (v >= 0 ? "+" : "−") : "") + Math.abs(100 * v).toFixed(1) + "%";
export const isDeal = (n: string) => /Meal Deal/i.test(n);
/** dealEveryDay: one meal deal or another was used on every day of the year */
export function judge(o: Offer, B: Bands, year: number, dealEveryDay = false): Verdict {
  const looks = o.runs.map((r) => look(r, B)).filter((x): x is Look => !!x), L = looks.filter((x) => x.is === "up" || x.is === "flat" || x.is === "small"), ups = L.filter((x) => x.is === "up"), no = (why: string): Verdict => ({ say: "unsure", why, looks });
  if (isDeal(o.name) && dealEveryDay) return no("One meal deal or another ran every day, so there is no day without one");
  if (o.days >= 0.9 * year) return no("It ran all year, so there is no stretch without it");
  const ref = B["7"]?.[1] ?? 0.05, big = Math.max(0, ...o.runs.map((r) => (r.per || 0) / 100)), one = o.runs.every((r) => r.a === r.b);
  if (big < (one ? B["1"]?.[1] ?? ref : B["14"]?.[1] ?? ref) && !ups.length) return no("Too small to see: used on " + (100 * big).toFixed(big < 0.01 ? 2 : 1) + " of 100 visits");
  if (!L.length) { const m = looks.find((x) => x.is === "mixed"); return no(m ? (m.why!.includes("|") ? "Another offer came or went at the same time" : m.why!.startsWith("Snow") ? "It snowed when it started" : m.why + " fell on its first days") : "It started before our first expected number"); }
  // an offer too small to fill a store can't have filled it: a rise on its first day is something else
  if (ups.length && ups.every((x) => (x.r.per || 0) / 100 < x.hi / 2)) return no("Visits were up, by more than it was used");
  const v = (x: Look) => x.whole ?? x.g, mean = L.reduce((t, x) => t + v(x), 0) / L.length, line = L.reduce((t, x) => t + x.hi, 0) / L.length / Math.sqrt(L.length), per = L.reduce((t, x) => t + (x.r.per || 0) / 100, 0) / L.length;
  if (mean > line && ups.length * 2 >= L.length) return { say: "more", why: L.length === 1 ? P(mean) + (L[0].whole != null ? " over an ordinary day" : " over expected") : P(mean) + " on average, " + L.length + " times", looks, mean, line };
  if (ups.length) return { ...no("Up " + P(v(ups[0]), false) + " " + (ups.length === 1 ? "once" : ups.length + " times") + ", level the other " + (L.length - ups.length === 1 ? "time" : L.length - ups.length + " times")), mean, line };
  if (per >= line) return { say: "none", why: P(mean) + (L.length > 1 ? " on average, " + L.length + " times" : " against expected") + ", inside the usual ups and downs", looks, mean, line };
  return { ...no("Too small to see: used on " + (100 * per).toFixed(1) + " of 100 visits"), mean, line };
}
/** A meal deal was used on every day from a to z */
export function dealDays(O: Offer[], a: string, z: string): boolean { const R = O.filter((o) => isDeal(o.name)).flatMap((o) => o.runs).sort((x, y) => (x.a < y.a ? -1 : 1)); let at = ""; const next = (d: string) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); }; for (const r of R) { if (!at) { if (r.a > a) return false; at = r.b; } else if (r.a <= next(at)) { if (r.b > at) at = r.b; } else return false; } return at >= z; }

export type Kind = "Meal deals" | "Loyalty rewards" | "Free-item days" | "Seniors' discount" | "Delivery app offers" | "App coupons and the rest";
export const kindOf = (n: string): Kind => (isDeal(n) ? "Meal deals" : /^LR(5147|7492)\b|National (Donut|Coffee)|Jan Free|^Free (Med|Pep)|^RN7211|^D4868|^D4195/i.test(n) ? "Free-item days" : /^LR/.test(n) ? "Loyalty rewards" : /^Senior/i.test(n) ? "Seniors' discount" : /^DN|DoorDash|Uber ?Eats|GrubHub/i.test(n) ? "Delivery app offers" : "App coupons and the rest");
/** The offer's code at the register, kept apart from its name */
export const codeOf = (n: string) => /^([A-Z]{1,3}\d{4})\s/.exec(n)?.[1] || /\((\d{4,6})\)\s*$/.exec(n)?.[1] || "";
/** As a person would say it. Only the register's short forms are written out; nothing is guessed */
export const plain = (n: string) => n.replace(/^[A-Z]{1,3}\d{4}\s+/, "").replace(/\s*\(\d{4,6}\)\s*$/, "").replace(/^Free Med Free /, "Free Medium ").replace(/\bw\/\s?Purch(ase)?\b\.?/i, "with a purchase").replace(/\bw\/\s?Bev\b/i, "with a drink").replace(/\bw\/p\b/i, "with a purchase").replace(/\bw\/\s?/g, "with ").replace(/\bH\/I\b/g, "Hot or Iced").replace(/\bMe?d\b\.?/g, "Medium").replace(/\bBevs?\b/g, "Drink").replace(/\bBfst Sand\./, "Breakfast Sandwich").replace(/\bSig\b/, "Signature").replace(/\bTst\b/, "Toasted").replace(/\bChoc\b/, "Chocolate").replace(/^DD\b/, "DoorDash").replace(/^UE\b/, "Uber Eats").replace(/^GH\b/, "Grubhub").replace(/UberEats/, "Uber Eats").replace(/^Loyalty Free\b/, "Free").replace(/^Loyalty /, "").replace(/\bBEC\b/, "Bacon, Egg and Cheese").replace(/\bWUW\b/, "Wake-Up Wrap").replace(/\bNDD$/, "on Donut Day").replace(/\bJFD$/, "on Jan 2").replace(/^Senior$/, "Seniors' 10% off").replace(/\s+/g, " ").trim();
export function kinds(O: Offer[], small = 0): { k: Kind; usd: number; uses: number; n: number }[] { const m = new Map<Kind, { k: Kind; usd: number; uses: number; n: number }>(); for (const o of O) { const k = kindOf(o.name), x = m.get(k) || { k, usd: 0, uses: 0, n: 0 }; x.usd += o.usd; x.uses += o.uses; x.n++; m.set(k, x); } const r = m.get("App coupons and the rest"); if (r) r.usd += small; return [...m.values()].sort((a, b) => b.usd - a.usd); }

/** Net sales against expected over the same days. On an offer day every year, over an ordinary day */
export function sales(x: Look): { usd: number; pct: number; /** an extra visit brought in */ each: number | null; /** visits over expected */ more: number } { const e = x.r.en || 0, f = x.whole != null ? 1 + (x.r.holn || 0) / 100 : 1, v = x.whole != null ? 1 + (x.r.holv || 0) / 100 : 1, usd = (x.r.cn || 0) - e / f, more = (x.r.c || 0) - (x.r.e || 0) / v; return { usd, pct: e ? usd / (e / f) : 0, each: more > 0 ? usd / more : null, more }; }
/** Extra visits a day it would take to earn back what was given away, were every guest one who would have come and paid full price anyway: the most it can have cost */
export function breakEven(usd: number, days: number, ct: { net: number; checks: number }, yearDays: number, foodCost = 0.28) { const each = (ct.net / ct.checks) * (1 - foodCost), a_day = usd / days / each; return { each, a_day, share: a_day / (ct.checks / yearDays) }; }
/** Worked out once, on January 2, 2027, from 2026's own days: 92 stores open all year, paired by visits, one of each pair drawn by lot, 3,000 tries. How far apart two such halves drift with nothing different between them, 95 times of 100 */
export const HALF = { days: 28, drift: 0.016, stores: 92 };
