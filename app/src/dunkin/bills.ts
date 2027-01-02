// To claim: what each finding is called, what the bill says, why it may still be right, and the words to send the vendor. No screen code, so app/test/bills.test.ts can read it.
// The findings come from dunkin_bills(); the checks behind them are in supabase/migrations/20270103051000 to 053000. Never say fraud, never blame: a bill "says", and we ask.
export type Flag = {
  id: string; kind: Kind; side: "claim" | "owe" | "books"; grp: string; code: string; vendor: string; bill?: string; day: string; says?: number; should?: number; amount: number; sure: number; facts: Record<string, any>;
  seen: string; gone?: string; state?: State; asked_on?: string; asked?: number; got_on?: string; got?: number; reason?: string; name?: string;
};
export type State = "asked" | "credited" | "right" | "refused";
export type Kind = "again" | "twice" | "fee2" | "unused" | "ref2" | "unpaid" | "more" | "fee" | "closed" | "books2" | "nobill" | "high" | "missing" | "price" | "jump";
export type Check = { read: number; found: number; new: number };
export type Answer = { allowed: boolean; today: string; run: { at: string; checks: Record<string, any> } | null; years: { dcp: string; sup: string; ct: string }; rules: { id: number; kind: Kind; code: string | null; reason: string; at: string; name: string | null }[]; totals: { asked: number; asked_n: number; got: number; got_n: number }; flags: Flag[] };
/** [what it is, on the first bill, its dollars, on this bill, its dollars] */
export type Line = [string, number | null, number | null, number | null, number | null];

export const VENDOR: Record<string, string> = { NDCP: "National DCP", SUP: "Donut kitchen", DEAN1: "Dean Foods" };
/** To the cent, with the commas a bill has */
export const usd = (v: number | null | undefined) => v == null ? "Not in" : "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const s = (n: number, w: string) => n.toLocaleString("en-US") + " " + w + (n === 1 ? "" : "s");
const day = (d: string, y = true) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" }), month = (d: string) => day(d).replace(/ \d+,/, "");
/** "COFFEE 6/5 WHOLE BEAN 30 POUNDS" reads "Coffee 6/5 whole bean 30 pounds"; names already in small letters stay */
export const nice = (t: string) => (/[a-z]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()).trim();

/** what: the kind in a few words, for the filter and the list of checks. why: what makes it look wrong. maybe: why it might still be right. reasons: taps for "It's right" */
export const KIND: Record<Kind, { what: string; check: string; why: string; maybe: string; reasons: string[] }> = {
  again: { what: "Sent again, billed twice", check: "An item sent again and billed a second time with no credit", why: "The item is on the first bill and on the bill for sending it again, and no credit for the first one is on file. DCP gives that credit about nine times in ten.", maybe: "The store may have wanted one more, or the credit came another way.", reasons: ["We wanted one more", "Credit came another way"] },
  twice: { what: "Two bills alike", check: "Two bills for the same things within four days", why: "Two bills within four days have the same items, the same cases and the same total.", maybe: "The store may have ordered the same small order twice.", reasons: ["Two real deliveries", "Credit came another way"] },
  fee2: { what: "Second delivery fee", check: "Second delivery fees against the deliveries that came", why: "", maybe: "The store may be set up for two trucks a week, and the fee may be for skipping one. Only DCP can say.", reasons: ["We skipped our second truck", "We agreed to this fee"] },
  unused: { what: "Credit never used", check: "Credits DCP gave that were never taken off a bill", why: "DCP wrote the credit, and its own list still shows it as not used. Most are used within two weeks.", maybe: "DCP may have called it back, or paid it another way.", reasons: ["DCP called it back", "Paid another way"] },
  ref2: { what: "One return, two fees", check: "Two fees for the same return", why: "Two fee bills name the same return.", maybe: "One may be for the pickup and one for the restocking.", reasons: ["Two different fees", "We agreed to this fee"] },
  unpaid: { what: "May still be owed", check: "Bills DCP still shows as unpaid past their due date", why: "DCP draws its money on the due date, and its list still shows these as not paid.", maybe: "They may be void, or paid another way. If not, the money is owed.", reasons: ["It was paid", "DCP voided it"] },
  more: { what: "More than ordered", check: "Donuts billed against donuts ordered", why: "The kitchen billed more pieces than the order says.", maybe: "Most are whole trays across many kinds, so the store may have phoned for more that day.", reasons: ["The store asked for more", "We kept the extra"] },
  fee: { what: "Kitchen fee", check: "Weekly kitchen fees against each store's usual", why: "", maybe: "It may be two separate jobs.", reasons: ["Two separate jobs", "We agreed to this fee"] },
  closed: { what: "Store was closed", check: "Donuts billed for a day the store rang up nothing", why: "The kitchen billed donuts for a day the register shows no sales.", maybe: "The closing may have come after the donuts were made, or the register was down.", reasons: ["We closed too late to cancel", "The store was open"] },
  books2: { what: "Entered twice", check: "One bill entered twice in Crunchtime", why: "Crunchtime has the same bill number twice. The vendor billed it once.", maybe: "Nothing to claim. Food cost reads too high by this much until one is removed.", reasons: ["Fixed in Crunchtime", "Leave it"] },
  nobill: { what: "Never billed", check: "Bills in Crunchtime the vendor never sent", why: "Crunchtime carries a bill the vendor's own list doesn't have.", maybe: "Nothing to claim. Food cost reads too high by this much.", reasons: ["Fixed in Crunchtime", "Leave it"] },
  high: { what: "Crunchtime too high", check: "Bills where Crunchtime is $20 or more above the vendor", why: "The vendor lowered the bill after it reached Crunchtime, most often for donuts that came short.", maybe: "Nothing to claim. Food cost reads a little too high.", reasons: ["Fixed in Crunchtime", "Leave it"] },
  missing: { what: "Missing in Crunchtime", check: "Kitchen bills that never reached Crunchtime", why: "", maybe: "Nothing to claim. Food cost reads too low.", reasons: ["Fixed in Crunchtime", "We know"] },
  price: { what: "Price not like the others", check: "One store's price against the other stores', same week", why: "This store paid more for the same item than the other stores on the same price list that week.", maybe: "It may be a contract item, or sold by weight.", reasons: ["Different price list", "Sold by weight"] },
  jump: { what: "Price jumped and went back", check: "A price that jumped and was back on the next bill", why: "The price went up on one bill and was back on the next.", maybe: "It may have been a real price for those days.", reasons: ["It was the price that week", "Sold by weight"] },
};
export const ORDER: Kind[] = ["again", "twice", "unused", "fee2", "ref2", "closed", "more", "fee", "price", "jump", "unpaid", "books2", "nobill", "high", "missing"];
/** Red is for what must be done. This is a shade of how sure, so it stays gray and blue */
export const sureWord = (v: number) => (v >= 0.75 ? "Almost sure" : v >= 0.5 ? "Likely" : "Worth asking");

export type Group = { grp: string; kind: Kind; side: Flag["side"]; vendor: string; L: Flag[]; codes: string[]; amount: number; sure: number; from: string; to: string; state?: State; old: boolean; asked_on?: string; got: number; gone: boolean };
/** Findings that go to the vendor as one ask make one row; within it, those already acted on are apart from those that aren't */
export function groups(F: Flag[], today: string): Group[] {
  const M = new Map<string, Flag[]>(), year = new Date(Date.parse(today + "T12:00:00Z") - 365 * 864e5).toISOString().slice(0, 10);
  for (const f of F) { const old = f.side === "claim" && f.day < year && !f.state, k = f.grp + "|" + (f.state || "") + "|" + (old ? "old" : ""); M.set(k, (M.get(k) || []).concat([f])); }
  return [...M.values()].map((L): Group => {
    L = L.slice().sort((a, b) => b.day.localeCompare(a.day) || a.code.localeCompare(b.code)); const a = L.reduce((t, f) => t + f.amount, 0), f = L[0];
    return { grp: f.grp, kind: f.kind, side: f.side, vendor: f.vendor, L, codes: [...new Set(L.map((x) => x.code))], amount: a, sure: L.reduce((t, x) => t + x.amount * x.sure, 0) / a, from: L[L.length - 1].day, to: f.day, state: f.state, old: f.side === "claim" && f.day < year && !f.state, asked_on: L.map((x) => x.asked_on || "").sort().pop() || undefined, got: L.reduce((t, x) => t + (x.got || 0), 0), gone: L.every((x) => !!x.gone) };
  }).sort((a, b) => b.amount * b.sure - a.amount * a.sure || a.grp.localeCompare(b.grp));
}
export type Shown = "ask" | "asked" | "books" | "done";
export const placeOf = (g: Group): Shown => (g.state === "asked" ? "asked" : g.state ? "done" : g.side === "books" ? "books" : "ask");
export type Pick = { vendor?: string[]; store?: string[]; kind?: string[] };
export const picked = (F: Flag[], p: Pick) => F.filter((f) => (!p.vendor?.length || p.vendor.includes(f.vendor)) && (!p.store?.length || p.store.includes(f.code)) && (!p.kind?.length || p.kind.includes(f.kind)));
/** Asked for and come back, from the marks themselves: money from vendors only, so a slip in Crunchtime or a bill we may owe never counts */
export const totals = (F: Flag[]) => { const C = F.filter((f) => f.side === "claim"); return { open: C.filter((f) => !f.state).reduce((t, f) => t + f.amount, 0), asked: C.filter((f) => f.asked_on && f.state !== "right").reduce((t, f) => t + (f.asked || 0), 0), got: C.filter((f) => f.state === "credited").reduce((t, f) => t + (f.got || 0), 0) }; };

/** The row's name: what happened, in a few words a store manager would use */
export function title(g: Group): string {
  const n = g.L.length, f = g.L[0], x = f.facts;
  switch (g.kind) {
    case "again": return "Sent again and billed twice";
    case "twice": return "Two bills for the same things";
    case "fee2": return n === 1 ? "Second delivery fee" : s(n, "second delivery fee");
    case "unused": return n === 1 ? "Credit never used" : s(n, "credit") + " never used";
    case "ref2": return "Two fees for one return";
    case "unpaid": return n === 1 ? "Bill still shown as unpaid" : s(n, "bill") + " still shown as unpaid";
    case "more": return n === 1 ? "More donuts billed than ordered" : "More donuts than ordered, " + s(n, "time");
    case "fee": return x.why === "up" ? x.fee + " went up here only" : nice(x.fee) + ", billed twice";
    case "closed": return n === 1 ? "Donuts billed while closed" : "Donuts billed on " + s(n, "closed day");
    case "books2": return "One bill entered twice";
    case "nobill": return n === 1 ? "A bill the vendor doesn't have" : s(n, "bill") + " for donuts that never came";
    case "high": return n === 1 ? "Crunchtime is above the final bill" : s(n, "bill") + " above the final amount";
    case "missing": { const d = new Set(g.L.map((y) => y.day)).size; return x.estimate ? s(d, "day") + " of kitchen bills missing" : "Kitchen bills never reach Crunchtime"; }
    case "price": return "Paid more than the other stores";
    default: return "Price jumped and went back";
  }
}
/** What makes this one look wrong, with its own numbers */
export function why(g: Group): string {
  const f = g.L[0], x = f.facts;
  if (g.kind === "fee2") { const n = x.deliveries as number, all = g.L.every((y) => y.facts.deliveries === n); return n === 1 && all ? (g.L.length === 1 ? "The store got one delivery that week, and was billed for a second one. " : "Each time the store got one delivery that week, and was billed for a second one. ") + "DCP took back none of the 42 like this in 2025 and 2026, so ask what it is for." : "The store got its two regular deliveries that week and was still billed this fee. DCP took back 31 others just like it in 2025 and 2026."; }
  if (g.kind === "fee") return x.why === "up" ? "This weekly fee was " + usd(f.should || 0) + " and is now " + usd(f.says || 0) + ". It didn't go up at the other stores." : "The kitchen billed this for the week of " + day(x.first_day, false) + " and again for the week of " + day(f.day, false) + ", in the same words.";
  if (g.kind === "missing") return x.estimate ? "On these days " + g.codes.length + " stores that get donuts every day have no kitchen bill in Crunchtime. The dollars are an estimate, from the same weekday a week before and after." : "Supplyit shows an order nearly every day since " + month(g.from) + ", and none of them is in Crunchtime.";
  if (g.kind === "price") return "This store paid " + usd(x.price) + " each. " + x.same + " of " + x.stores + " stores paid " + usd(x.usual) + " that week.";
  if (g.kind === "jump") return "The price was " + usd(x.before) + ", then " + usd(x.price) + " on this bill, then " + usd(x.after) + ".";
  if (g.kind === "nobill" && g.L.length > 1) return "The kitchen credited its delivery fee for " + day(f.day, false) + " because nothing came, but Crunchtime still carries that day's bills.";
  if (g.kind === "unused" && g.L.length >= 5) return "DCP wrote all of these on " + day(f.day) + ", and its own list still shows every one as not used.";
  return KIND[g.kind].why;
}
export const sureness = (g: Group) => sureWord(g.sure);

type Name = (code: string) => string;
const about = (f: Flag, rows?: Line[] | null) => (rows?.length ? rows.slice(0, 4).map((r) => nice(r[0]) + (r[3] != null ? " (" + r[3] + ")" : "")).join(", ") + (rows.length > 4 ? " and " + s(rows.length - 4, "more item") : "") : "");
/** The words to send, ready to copy. Invoice numbers, days and dollars only: no names, no blame, and always a way out ("or tell us what it was for") */
export function claim(g: Group, L: Flag[], name: Name, rows?: Record<string, Line[] | null>): string {
  const one = L.length === 1, t = L.reduce((a, f) => a + f.amount, 0), f = L[0], x = f.facts, st = (c: string) => "store " + c + (name(c) && name(c) !== c ? " (" + name(c) + ")" : ""), inv = (b?: string) => (g.vendor === "SUP" && g.kind === "closed" ? "order " : "invoice ") + b;
  const single = g.codes.length === 1 || new Set(L.map((y) => y.code)).size === 1, head = "Hello,\n\n", foot = (ask: string) => "\n\n" + ask + "\n\nThank you.";
  const list = (row: (y: Flag) => string) => L.map((y) => "- " + (single ? "" : "Store " + y.code + ", ") + row(y)).join("\n"), total = one ? "" : "\nTotal: " + usd(t);
  switch (g.kind) {
    case "again": return head + "For " + st(f.code) + ": invoice " + f.bill + " of " + day(f.day) + " bills " + (about(f, rows?.[f.id]) || "items sent again") + ", " + usd(f.amount) + ". The same is already on invoice " + x.first + " of " + day(x.first_day) + ", and we can't find a credit for the first one." + foot("Please credit " + usd(f.amount) + ", or tell us what the second bill was for.");
    case "twice": return head + "For " + st(f.code) + ": invoices " + x.first + " (" + day(x.first_day) + ") and " + f.bill + " (" + day(f.day) + ") have the same items and the same total, " + usd(f.amount) + "." + foot("Were these two deliveries? If not, please credit " + usd(f.amount) + ".");
    case "fee2": return head + "We were billed a second delivery fee " + (single ? "at " + st(f.code) : "at these stores") + ":\n\n" + list((y) => "invoice " + y.bill + ", " + day(y.day) + ", " + usd(y.amount) + ". Deliveries that week: " + ((y.facts.bills || []) as [string, string, number][]).map((b) => day(b[0], false) + " (invoice " + b[1] + ")").join(" and ")) + total + foot(x.deliveries === 1 ? "We see one delivery in " + (one ? "that week" : "each of those weeks") + ". Please tell us what the fee is for, or credit " + usd(t) + "." : "These were our regular deliveries. Please credit " + usd(t) + ", as you did for other stores.");
    case "unused": return head + "Your list shows " + (one ? "this credit" : "these credits") + " as not used:\n\n" + list((y) => "credit " + y.bill + ", " + day(y.day) + (y.facts.ref ? ", for order " + y.facts.ref : "") + ", " + usd(y.amount)) + total + foot("Please apply " + (one ? "it" : "them") + " to our next bill, or tell us when " + (one ? "it was" : "they were") + " used.");
    case "ref2": return head + "For " + st(f.code) + ": invoices " + x.first + " (" + usd(x.first_amount) + ") and " + f.bill + " (" + usd(x.this_amount) + ") are both fees for return " + x.ref + "." + foot("Please credit " + usd(f.amount) + ", or tell us what each fee is for.");
    case "unpaid": return head + "Your list shows " + (one ? "this bill" : "these bills") + " as not paid:\n\n" + list((y) => "invoice " + y.bill + ", " + day(y.day) + ", due " + day(y.facts.due) + ", " + usd(y.amount)) + total + foot("Were they paid or voided? Please tell us before anything is drawn.").replace("Were they", one ? "Was it" : "Were they");
    case "more": return head + "For " + st(f.code) + ", we were billed for more donuts than the order says:\n\n" + list((y) => "order " + y.facts.order + ", " + day(y.day) + ": ordered " + usd(y.should || 0) + ", billed " + usd(y.says || 0) + ", " + usd(y.amount) + " more") + total + foot("Did the store ask for more? If not, please credit " + usd(t) + ".");
    case "fee": return head + "For " + st(f.code) + ": \"" + x.fee + "\", " + usd(f.says || 0) + ", is on invoice " + f.bill + " of " + day(f.day) + (x.why === "up" ? ". It was " + usd(f.should || 0) + " on invoice " + x.first + "." : " and also on invoice " + x.first + " of " + day(x.first_day) + ".") + foot(x.why === "up" ? "Please tell us why it went up, or credit " + usd(f.amount) + "." : "Were these two separate jobs? If not, please credit " + usd(f.amount) + ".");
    case "closed": return head + "Our " + st(f.code) + " was closed on " + (one ? "this day" : "these days") + ", and we were billed for donuts:\n\n" + list((y) => inv(y.bill) + ", " + day(y.day) + ", " + usd(y.amount)) + total + foot("Were they delivered? If not, please credit " + usd(t) + ".");
    case "price": return head + "For " + st(f.code) + ": invoice " + f.bill + " of " + day(f.day) + " bills " + (about(f, rows?.[f.id]) || "one item") + " at " + usd(x.price) + " each. Our other stores paid " + usd(x.usual) + " that week." + foot("Please credit " + usd(f.amount) + ", or tell us why the price is different.");
    case "jump": return head + "For " + st(f.code) + ": invoice " + f.bill + " of " + day(f.day) + " bills " + (about(f, rows?.[f.id]) || "one item") + " at " + usd(x.price) + " each. It was " + usd(x.before) + " before and " + usd(x.after) + " after." + foot("Please credit " + usd(f.amount) + ", or tell us why the price changed.");
    case "books2": return "In Crunchtime, " + st(f.code) + " has " + VENDOR[g.vendor] + " bill " + f.bill + " of " + day(f.day) + " twice: " + x.first + " and " + x.entry + ", " + usd(f.amount) + " each. Please remove one.";
    case "nobill": return "These " + VENDOR[g.vendor] + " bills are in Crunchtime, and the vendor never billed them. Please remove them:\n\n" + list((y) => (single ? "store " + y.code + ", " : "") + y.facts.entry + ", " + day(y.day) + ", " + usd(y.amount)) + total;
    case "high": return "In Crunchtime these bills are above what the vendor billed in the end. Please lower them:\n\n" + list((y) => (single ? "store " + y.code + ", " : "") + y.facts.entry + ", " + day(y.day) + ": " + usd(y.says || 0) + " should be " + usd(y.should || 0)) + total;
    default: return x.estimate ? "Crunchtime has no donut kitchen bills for " + [...new Set(L.map((y) => y.day))].sort().map((d) => day(d)).join(", ") + " at " + new Set(L.map((y) => y.code)).size + " stores. About " + usd(t) + " is missing from food cost. Please ask for those bills to be sent again." : "The donut kitchen's bills for " + st(f.code) + " never reach Crunchtime. " + usd(t) + " since " + month(g.from) + " is missing from its food cost. Please have the kitchen's feed turned on for this store.";
  }
}
