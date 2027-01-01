// Reads a delivery app's own payout file in the browser and adds it up by store and payout. No order, guest or comment leaves the browser: only totals do.
// The layouts are the ones the apps publish (docs/delivery_files.md has the pages and the day they were read):
//   DoorDash   the Payouts report from Merchant Portal > Reports, or the same report from its reporting feed (PAYOUT_SUMMARY). One row a store and payout
//   Uber Eats  the Payment Details report from Uber Eats Manager > Reports. One row an order, added up here by store and payout
//   Grubhub    its column names aren't published where we could read them, so nothing is guessed: it waits for one real file
// Costs come back as plus numbers, whichever way the file signs them. Whatever the lines don't explain is kept as its own number, never hidden in another.

export type App = "DoorDash" | "Uber Eats";
export type Payout = { store: string; payout: string; paid_on: string; from_day: string | null; to_day: string | null; orders: number | null; sales: number; tax: number; commission: number; other_fees: number; ads: number; promo_store: number; promo_app: number; credits: number; errors: number; adjustments: number; net: number };
export type Read = { app: App; rows: Payout[]; /** names in the file that don't carry one of our store numbers, with what they add up to */ unknown: { name: string; net: number }[]; /** rows with no payout yet or no date, left out */ skipped: number; /** net less every line, added up */ off: number } | { err: string };

/** A CSV as rows of cells. Quotes, commas and line breaks inside quotes are all right */
export function cells(text: string): string[][] {
  const out: string[][] = []; let row: string[] = [], c = "", q = false; const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) { const x = s[i]; if (q) { if (x === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === ",") { row.push(c); c = ""; } else if (x === "\n" || x === "\r") { if (x === "\r" && s[i + 1] === "\n") i++; row.push(c); c = ""; if (row.some((v) => v.trim())) out.push(row); row = []; } else c += x; }
  row.push(c); if (row.some((v) => v.trim())) out.push(row); return out;
}
/** "Customer discounts from marketing (funded by you)" and "customer_discounts_from_marketing_funded_by_you" are the same column */
export const key = (h: string) => h.toLowerCase().replace(/%/g, " percent ").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
/** "$1,234.50", "(12.00)" and "−3" as numbers. Blank and NULL are 0 */
export const amount = (v: string | undefined): number => { const t = (v || "").trim(); if (!t || /^(null|n\/?a|-)$/i.test(t)) return 0; if (!/\d/.test(t)) return NaN; const neg = /^\(.*\)$/.test(t) || /^[-\u2212]/.test(t.replace(/^\$/, "")), n = Number(t.replace(/[^0-9.]/g, "")); return Number.isFinite(n) ? (neg ? -n : n) : NaN; };
/** 2/20/25, 02/20/2025, 2025-02-20 and the same with a time after it, as 2025-02-20 */
export const day = (v: string | undefined): string | null => { const t = (v || "").trim(); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[1] + "-" + m[2] + "-" + m[3]; m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/.exec(t); if (!m || +m[1] > 12 || +m[2] > 31) return null; return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + m[1].padStart(2, "0") + "-" + m[2].padStart(2, "0"); };
const r2 = (x: number) => Math.round(x * 100) / 100;
export const offBy = (p: Payout) => r2(p.net - (p.sales + p.tax - p.commission - p.other_fees - p.ads - p.promo_store - p.promo_app + p.credits - p.errors + p.adjustments));

const DD = {
  passed: ["tax_subtotal", "customer_delivery_fee", "customer_delivery_fee_tax", "customer_small_order_fee", "customer_small_order_fee_tax", "staff_tip", "total_tips", "courier_tip", "bag_fee", "bag_fee_tax", "cup_fee", "cup_fee_tax", "bottle_deposit_fee", "bottle_deposit_fee_tax"],
  commission: ["commission", "commission_tax"], other: ["alcohol_flat_fee", "alcohol_flat_fee_tax", "flexible_fulfillment_flat_fee", "flexible_fulfillment_flat_fee_tax", "printer_fee", "printer_fee_tax", "tablet_fee", "tablet_fee_tax"],
  ads: ["marketing_fees_including_any_applicable_taxes"], mine: ["customer_discounts_from_marketing_funded_by_you"], theirs: ["customer_discounts_from_marketing_funded_by_doordash", "customer_discounts_from_marketing_funded_by_a_third_party"], back: ["doordash_marketing_credit", "third_party_contribution"], errors: ["error_charges"], adjust: ["adjustments"] };

/** own: the six-digit store numbers that are ours */
export function readPayouts(text: string, own: (code: string) => boolean): Read {
  const all = cells(text), at = all.findIndex((r) => { const k = r.map(key); return (k.includes("net_payout") || k.includes("net_total")) && k.includes("subtotal") || k.includes("total_payout") && k.includes("payout_date"); });
  if (at < 0) { const k = (all[0] || []).map(key); return { err: k.includes("credit") && k.includes("debit") && k.includes("subtotal") ? "This is DoorDash's transactions file. Pick the Payouts report instead: it has one line for each deposit." : "This doesn't look like a DoorDash Payouts report or an Uber Eats Payment Details report. Nothing was read." }; }
  const K = all[at].map(key), body = all.slice(at + 1), app: App = K.includes("total_payout") ? "Uber Eats" : "DoorDash", ix = (...n: string[]) => { for (const x of n) { const i = K.indexOf(x); if (i >= 0) return i; } return -1; };
  const miss = (app === "DoorDash" ? [["payout_date"], ["commission"], ["store_name", "merchant_store_id"]] : [["sales_excluding_tax", "sales_excl_tax"], ["marketplace_fee"], ["store_name", "store_id"]]).filter((n) => ix(...n) < 0).map((n) => n[0].replace(/_/g, " "));
  if (miss.length) return { err: "This " + app + " file has no column for " + miss.join(", ") + ". Nothing was read." };
  let broken = 0; const val = (r: string[], i: number) => { if (i < 0) return 0; const v = amount(r[i]); if (Number.isNaN(v)) { broken++; return 0; } return v; };
  // the apps sign costs differently from file to file, so each column's own total says which way it points
  const column = (i: number) => { const s = body.reduce((t, r) => t + (i < 0 ? 0 : amount(r[i]) || 0), 0), f = s < 0 ? -1 : 1; return (r: string[]) => f * val(r, i); }, sum = (names: string[]) => { const C = names.map((n) => ix(n)).filter((i) => i >= 0).map(column); return (r: string[]) => C.reduce((t, f) => t + f(r), 0); };
  const sN = ix("store_name"), sI = ix("merchant_store_id", "merchant_supplied_id", "external_store_id", "store_id"), who = (r: string[]) => { for (const i of [sI, sN]) { const m = i < 0 ? null : (r[i] || "").match(/\d{6}/g); const c = m && m.find(own); if (c) return c; } return null; }, called = (r: string[]) => ((sN >= 0 && r[sN]) || (sI >= 0 && r[sI]) || "No name").trim();
  const by = new Map<string, Payout>(), lost = new Map<string, number>(); let skipped = 0;
  const put = (r: string[], date: string | null, id: string, p: Omit<Payout, "store" | "payout" | "paid_on">) => {
    if (!date) { skipped++; return; } const c = who(r); if (!c) { const n = called(r); lost.set(n, (lost.get(n) || 0) + p.net); return; }
    const k = c + "|" + id + "|" + date, q = by.get(k); if (!q) { by.set(k, { store: c, payout: id || date, paid_on: date, ...p }); return; }
    for (const f of ["sales", "tax", "commission", "other_fees", "ads", "promo_store", "promo_app", "credits", "errors", "adjustments", "net"] as const) q[f] += p[f]; q.orders = q.orders == null && p.orders == null ? null : (q.orders || 0) + (p.orders || 0);
    if (p.from_day && (!q.from_day || p.from_day < q.from_day)) q.from_day = p.from_day; if (p.to_day && (!q.to_day || p.to_day > q.to_day)) q.to_day = p.to_day;
  };
  if (app === "DoorDash") {
    const sales = ix("subtotal"), passed = DD.passed.map((n) => ix(n)), com = sum(DD.commission), oth = sum(DD.other), ads = sum(DD.ads), mine = sum(DD.mine), theirs = sum(DD.theirs), back = sum(DD.back), err = sum(DD.errors), adj = DD.adjust.map((n) => ix(n)), net = ix("net_payout", "net_total"), pd = ix("payout_date"), id = ix("payout_id"), a = ix("transaction_start_local_date"), z = ix("transaction_end_local_date");
    for (const r of body) put(r, day(r[pd]), id < 0 ? "" : (r[id] || "").trim(), { from_day: a < 0 ? null : day(r[a]), to_day: z < 0 ? null : day(r[z]), orders: null, sales: val(r, sales), tax: passed.reduce((t, i) => t + val(r, i), 0), commission: com(r), other_fees: oth(r), ads: ads(r), promo_store: mine(r), promo_app: theirs(r), credits: back(r), errors: err(r), adjustments: adj.reduce((t, i) => t + val(r, i), 0), net: val(r, net) });
  } else {
    const sales = ix("sales_excluding_tax", "sales_excl_tax"), tax = ix("tax_on_sales"), fac = column(ix("marketplace_facilitator_tax")), back = column(ix("backup_withholding_tax")), price = ix("price_adjustments_excluding_tax"), priceT = ix("tax_on_price_adjustments"), bag = ix("bag_fee"), dfee = ix("delivery_fee"), dfeeT = ix("tax_on_delivery_fee"), tips = ix("tips"), com = sum(["marketplace_fee"]), oth = sum(["delivery_network_fee", "order_processing_fee"]), mine = sum(["offers_on_items_incl_tax", "delivery_offer_redemptions_incl_tax"]), co = column(ix("marketing_adjustment")), misc = ix("other_payments"), net = ix("total_payout"), pd = ix("payout_date"), id = ix("payout_reference_id"), st = ix("order_status"), od = ix("order_date");
    for (const r of body) {
      const n = val(r, net), refund = st >= 0 && /refund/i.test(r[st] || ""), d = od < 0 ? null : day(r[od]), base = { from_day: d, to_day: d, sales: 0, tax: 0, commission: 0, other_fees: 0, ads: 0, promo_store: 0, promo_app: 0, credits: 0, errors: 0, adjustments: 0, net: n };
      // a refund row takes money back for an order already paid: all of it is what the order error cost. Other payments are ads, ad credits and one-off charges
      put(r, day(r[pd]), id < 0 ? "" : (r[id] || "").trim(), refund ? { ...base, orders: 0, errors: -n } : { ...base, orders: st < 0 || /complete/i.test(r[st] || "") ? 1 : 0, sales: val(r, sales), tax: val(r, tax) - fac(r) - back(r) + val(r, bag) + val(r, dfee) + val(r, dfeeT) + val(r, tips), commission: com(r), other_fees: oth(r), ads: -val(r, misc), promo_store: mine(r), credits: co(r), adjustments: val(r, price) + val(r, priceT) });
    }
  }
  if (broken) return { err: broken + (broken === 1 ? " amount" : " amounts") + " in this file couldn't be read as a number. Nothing was kept." };
  const rows = Array.from(by.values()).map((p) => { const q = { ...p }; for (const f of ["sales", "tax", "commission", "other_fees", "ads", "promo_store", "promo_app", "credits", "errors", "adjustments", "net"] as const) q[f] = r2(p[f]); return q; }).sort((x, y) => x.paid_on.localeCompare(y.paid_on) || x.store.localeCompare(y.store));
  if (!rows.length && !lost.size) return { err: "No payout with a date in this file yet. Nothing was read." };
  return { app, rows, unknown: Array.from(lost, ([name, net]) => ({ name, net: r2(net) })).sort((x, y) => Math.abs(y.net) - Math.abs(x.net)), skipped, off: r2(rows.reduce((t, p) => t + offBy(p), 0)) };
}
