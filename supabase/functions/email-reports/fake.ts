// Made-up numbers, people and a stand-in database and mail service for email-reports. Used by the test (core_test.ts) and by
// the script that draws the Emails page (app/test/emails.draw.ts). Nobody and nothing here is real, and nothing leaves
// this file: the stand-in for Resend only writes down what it was asked to send. This file is not deployed.
import type { Svc } from "./core.ts";

// ---------- made-up numbers in the shape the two database reads answer in
export const shop = (i: number) => ({ name: `90000${i} - ${i}00 Sample St`, city: "Testville" });
// deno-lint-ignore no-explicit-any
export function dailyData(o: { prev?: boolean; labor?: boolean; tx?: boolean; donuts?: boolean; split?: boolean; deposits?: boolean } = {}): any {
  const prev = o.prev !== false, labor = o.labor !== false, tx = o.tx !== false;
  return {
    kind: "daily", today: "2031-03-06", day: "2031-03-05", prev: "2031-02-26", picked: false, on_file: true, complete: true, holiday: false, usual: 4, skipped: [], stores_open: 5,
    sales: { stores: 4, net: 8000, prev_stores: prev ? 4 : 0, prev_net: prev ? 7600 : null, both: prev ? { stores: 4, now: 8000, was: 7600 } : { stores: 0, now: null, was: null } },
    tx: tx ? { stores: 4, tx: 1000, net: 8000, prev_stores: prev ? 4 : 0, both: prev ? { stores: 4, now: 1000, was: 980, net_now: 8000, net_was: 7600 } : { stores: 0, now: null, was: null, net_now: null, net_was: null } } : { stores: 0, tx: null, net: null, prev_stores: 0, both: { stores: 0, now: null, was: null, net_now: null, net_was: null } },
    labor: labor ? { stores: 4, hours: 200, ot: 6.5, ot_stores: 2, ot_base: 3, ot_states: ["IL"], ot_none: ["IN", "MI"], cost: 1600, net: 8000, share_stores: 4, left_out: 0, prev_stores: prev ? 4 : 0, both: prev ? { stores: 4, hours: 200, hours_was: 190, ot: 6.5, ot_was: 3, cost: 1600, cost_was: 1500, net: 8000, net_was: 7600 } : { stores: 0, hours: null, hours_was: null, ot: null, ot_was: null, cost: null, cost_was: null, net: null, net_was: null } }
      : { stores: 0, hours: null, ot: null, ot_stores: 0, ot_base: 0, ot_states: [], ot_none: [], cost: null, net: null, share_stores: 0, left_out: 4, prev_stores: 0, both: { stores: 0, hours: null, hours_was: null, ot: null, ot_was: null, cost: null, cost_was: null, net: null, net_was: null } },
    up: prev ? [{ ...shop(1), now: 2400, was: 2000, pct: 20 }] : [], down: prev ? [{ ...shop(2), now: 1800, was: 2000, pct: -10 }] : [], movers_stores: prev ? 4 : 0,
    overtime: labor ? [{ ...shop(3), ot: 4.5, hours: 60 }, { ...shop(1), ot: 2, hours: 55 }] : [],
    voids: { total: 90, count: 12, stores: 3, middle: 20, top: [{ ...shop(2), amount: 50, count: 6, net: 1800 }] },
    discounts: { total: 400, net: 8000, middle_pct: 4.5, top: [{ ...shop(4), amount: 160, pct: 8 }] },
    cash: o.deposits === false ? { with_deposit: 0, without: 4, within5: 0, net: null, top: [] } : { with_deposit: 3, without: 1, within5: 2, net: -12.5, top: [{ ...shop(1), amount: -12.5 }] },
    donuts: o.donuts === false ? null : { day: "2031-03-05", stores: 3, donuts_delivered: 1200, donuts_rung: 900, munchkins_delivered: 2000, munchkins_rung: 1100, ...(o.split ? { donuts_alone: 520, donuts_offer: 30, donuts_boxes: 400, donuts_combos: 0, donuts_left: 280, munchkins_alone: 210, munchkins_offer: 15, munchkins_boxes: 940, munchkins_combos: 0, munchkins_left: 850, combos_open: 0 } : {}) },
    coverage: { sales_read: "2031-03-06T11:00:00+00:00", sales_to: "2031-03-05", labor_to: labor ? "2031-03-05" : null, tx_to: tx ? "2031-03-05" : null, items_to: "2031-03-05", kitchen_to: "2031-03-05", kitchen_stores: 3, kitchen_invoice_to: "2031-03-01", dcp_invoice_to: "2031-03-04", dcp_stores: 4, dcp_items_stores: 1, dcp_items_to: "2031-02-28" },
  };
}
/** Oracle's closing read for the daily's day, as email_counter_data answers. open: the day's closing read is not on file */
// deno-lint-ignore no-explicit-any
export function counterData(o: { open?: boolean; day?: string } = {}): any {
  const day = o.day ?? "2031-03-05"; if (o.open) return { day, closed: false };
  return { day, closed: true, read_at: "2031-03-06T07:10:00+00:00", net: 8100, checks: 900, discounts: 450, labor: { hours: 205, overtime: 6, pay: 1701, share: 21 },
    types: [{ name: "Drive Thru", net: 4050, checks: 450 }, { name: "Mobile DT", net: 1620, checks: 170 }, { name: "Eat In", net: 1215, checks: 140 }, { name: "Delivery:Sample App", net: 405, checks: 20 }, { name: "Mobile Walk In", net: 405, checks: 50 }, { name: "Kiosk Eat In", net: 243, checks: 30 }, { name: "Curbside", net: 81, checks: 20 }, { name: "Online Order", net: 81, checks: 20 }],
    top: [{ name: "Sample Donut", family: "Donuts", net: 700, qty: 420 }, { name: "Sample Iced Coffee", family: "Iced Coffee", net: 610, qty: 180 }, { name: "Sample Sandwich", family: "Sandwiches AM", net: 540, qty: 100 }] };
}
const add = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
// deno-lint-ignore no-explicit-any
export function weeklyData(o: { beforeDays?: number; curDays?: number; txDays?: number; over?: boolean; foodDays?: number; foodPct?: number; kitchen?: boolean } = {}): any {
  const start = "2031-02-24", end = "2031-03-02", ps = "2031-02-17", bd = o.beforeDays ?? 7, cd = o.curDays ?? 7, td = o.txDays ?? 7, pct = o.foodPct ?? 26;
  const days = Array.from({ length: 14 }, (_, i) => { const cur = i >= 7, n = cur ? i - 7 : i, on = cur ? n < cd : n >= 7 - bd; return { day: add(ps, i), stores: on ? 4 : 0, tx_stores: on && (!cur || n >= 7 - td) ? 4 : 0, labor_stores: on ? 4 : 0, sal_stores: on ? 4 : 0, both_stores: on ? 4 : 0 }; });
  const st = [1, 2, 3, 4].map((i) => ({ ...shop(i), state: i < 4 ? "IL" : "IN", net: 14000 + i * 100, pnet: bd ? (14000 - i * 50) * bd / 7 : null, days: cd, pdays: bd, tx: td === 7 ? 1700 + i : 900, ptx: bd ? 1650 : null, tx_days: td === 7 ? cd : td, ptx_days: bd, cost: 2800, lnet: 14000 + i * 100, ot: i < 4 ? i * 1.5 : null, ot_on_file: i < 4, hours: 350, pcost: bd ? 2700 : null, plnet: bd ? (14000 - i * 50) * bd / 7 : null, pot: bd && i < 4 ? i : null, ldays: cd, pldays: bd, sdays: cd, psdays: bd, bdays: cd, pbdays: bd }));
  return {
    kind: "weekly", today: "2031-03-03", start, end, prev_start: ps, prev_end: add(ps, 6), picked: false, over: o.over !== false, stores_open: 5, days,
    week: { sales: { days: cd, stores: 4, net: 57000, tx_days: td, tx: td === 7 ? 6810 : 3600, tx_net: td === 7 ? 57000 : 30000 }, labor: { days: cd, stores: 4, hours: 1400, ot: 9, cost: 11200, net: 57000, ot_states: ["IL"], ot_none: ["IN"], store_days: 4 * cd, left_out: 0 } },
    before: bd ? { sales: { days: bd, stores: 4, net: 55500 * bd / 7, tx_days: bd, tx: 6600, tx_net: 55500 * bd / 7 }, labor: { days: bd, stores: 4, hours: 1380, ot: 6, cost: 10800, net: 55500 * bd / 7 } } : { sales: null, labor: null },
    stores: st,
    kitchen: o.kitchen === false ? { latest: "2031-02-15", stores_on_login: 3, week: null, before: null } : { latest: "2031-03-01", stores_on_login: 3, week: { invoice_date: "2031-03-01", stores: 3, total: 3000, from: "2031-02-23", to: "2031-03-01", orders: 2700, fees: [{ name: "Delivery Fee (Delivery Fee)", total: 270, stores: 3 }, { name: "Software fee", total: 30, stores: 3 }] }, before: { invoice_date: "2031-02-22", stores: 3, total: 2900, orders: 2610, fees_total: 290 } },
    dcp_prices: { stores: 1, store: shop(1).name, items: 40, now_from: "2031-02-01", now_to: "2031-02-28", was_from: "2031-01-01", was_to: "2031-01-31", up: 3, down: 1, moves: [{ name: "Sample Cups 1000 per case", category: "Cups", was: 40, now: 42.5, qty: 6 }] },
    food: { from: "2031-02-23", to: "2031-03-01", line: 28, sales_days: o.foodDays ?? 7, kitchen_invoice: o.kitchen !== false, kitchen_latest: o.kitchen === false ? "2031-02-15" : "2031-03-01", stores_with_sales: 4, no_kitchen: 1, no_dcp: 0,
      all: o.kitchen === false ? null : { stores: 3, net: 42000, kitchen: 3000, dcp: 420 * pct - 3000 }, stores: o.kitchen === false ? [] : [{ ...shop(1), net: 14000, kitchen: 1000, dcp: 3200, pct: 30 }, { ...shop(2), net: 14000, kitchen: 1000, dcp: 2640, pct: 26 }, { ...shop(3), net: 14000, kitchen: 1000, dcp: 2080, pct: 22 }] },
    coverage: { sales_to: "2031-03-02", labor_to: "2031-03-02", kitchen_stores: 3, kitchen_invoice_to: "2031-03-01", dcp_invoice_to: "2031-03-01", dcp_stores: 4, dcp_items_stores: 1, dcp_items_to: "2031-02-28" },
  };
}

// ---------- a fake database and a fake mail service
export const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b", C = "00000000-0000-4000-8000-00000000000c", D = "00000000-0000-4000-8000-00000000000d", GONE = "00000000-0000-4000-8000-00000000000e";
export const ADDR: Record<string, string> = { [A]: "person.a@example.test", [B]: "person.b@example.test", [C]: "person.c@example.test", [D]: "person.d@example.test", [GONE]: "person.e@example.test" };
export const KEY = "made-up-key-not-a-real-one";
// deno-lint-ignore no-explicit-any
export type Row = Record<string, any>;
export type Sent = { url: string; key: string; idem: string | null; to: string[]; subject: string; from: string; html: string; text: string };
export type Opt = { key?: string; sending?: boolean; noTables?: boolean; refuse?: boolean; refuseFor?: string; daily?: Row; weekly?: Row; /** what email_counter_data answers; "none" = the database doesn't have that function yet */ counter?: Row | "none" };
export type World = { t: Record<string, Row[]>; tokens: Record<string, string>; sent: Sent[]; rpc: { fn: string; args: Row }[]; opt: Opt; clock: number; ids: number };

/** Owner a, members b and c, d who signed up and was never added, and e who was removed but left a switch on */
export function world(opt: Opt = {}): World {
  return {
    t: {
      members: [{ user_id: A, role: "owner" }, { user_id: B, role: "member" }, { user_id: C, role: "member" }],
      email_settings: opt.noTables ? [] : [{ id: 1, sending_on: opt.sending === true, from_name: "Flattop Reports", from_email: "reports@flattop.ai", reply_to: null, updated_at: null, updated_by: null }],
      email_prefs: [{ user_id: GONE, reports: true }], email_log: [],
    },
    tokens: { "token-a": A, "token-b": B, "token-c": C, "token-d": D }, sent: [], rpc: [], opt, clock: Date.parse("2031-03-06T15:00:00Z"), ids: 0,
  };
}
export function client(w: World): Svc {
  const table = (name: string) => {
    let op = "select", patch: Row = {}, lim = 1e9, ord: [string, boolean] | null = null; const f: ((r: Row) => boolean)[] = [];
    const run = (): { data: Row[] | null; error: Row | null } => {
      if (w.opt.noTables && name.startsWith("email_")) return { data: null, error: { message: `relation "public.${name}" does not exist`, code: "42P01" } };
      const rows = w.t[name], hit = (r: Row) => f.every((g) => g(r));
      if (op === "select") { const got = rows.filter(hit).map((r) => ({ ...r })); if (ord) { const [k, asc] = ord; got.sort((x, y) => (x[k] < y[k] ? -1 : x[k] > y[k] ? 1 : 0) * (asc ? 1 : -1)); } return { data: got.slice(0, lim), error: null }; }
      if (op === "insert") {
        // the database's own guard: one real "sent" row per person, kind and report date
        if (name === "email_log" && patch.status === "sent" && !patch.test && rows.some((r) => r.status === "sent" && !r.test && r.user_id === patch.user_id && r.kind === patch.kind && r.report_date === patch.report_date)) return { data: null, error: { message: "duplicate key value violates unique constraint \"email_log_once\"", code: "23505" } };
        rows.push({ id: ++w.ids, created_at: new Date(w.clock).toISOString(), ...patch }); return { data: null, error: null };
      }
      if (op === "upsert") { const i = rows.findIndex((r) => r.user_id === patch.user_id); if (i >= 0) rows[i] = { ...rows[i], ...patch }; else rows.push({ ...patch }); return { data: null, error: null }; }
      for (const r of rows) if (hit(r)) Object.assign(r, patch);
      return { data: null, error: null };
    };
    // deno-lint-ignore no-explicit-any
    const q: any = {
      select: () => q, eq: (k: string, v: unknown) => { f.push((r) => r[k] === v); return q; }, gte: (k: string, v: string) => { f.push((r) => String(r[k]) >= v); return q; },
      order: (k: string, o: { ascending: boolean }) => { ord = [k, o.ascending]; return q; }, limit: (n: number) => { lim = n; return q; },
      insert: (r: Row) => { op = "insert"; patch = r; return q; }, upsert: (r: Row) => { op = "upsert"; patch = r; return q; }, update: (r: Row) => { op = "update"; patch = r; return q; },
      maybeSingle: () => { const r = run(); return Promise.resolve(r.error ? r : { data: r.data![0] ?? null, error: null }); },
      // deno-lint-ignore no-explicit-any
      then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  return {
    auth: {
      getUser: (t) => Promise.resolve(w.tokens[t] ? { data: { user: { id: w.tokens[t], email: ADDR[w.tokens[t]] } }, error: null } : { data: { user: null }, error: { message: "invalid JWT", status: 401 } }),
      admin: { getUserById: (id) => Promise.resolve(ADDR[id] ? { data: { user: { id, email: ADDR[id] } }, error: null } : { data: { user: null }, error: { message: "User not found", status: 404 } }) },
    },
    from: table,
    rpc: (fn, args = {}) => { w.rpc.push({ fn, args }); if (w.opt.noTables) return Promise.resolve({ data: null, error: { message: "function not found", code: "PGRST202" } }); if (fn === "email_counter_data") return Promise.resolve(w.opt.counter === "none" ? { data: null, error: { message: "function not found", code: "PGRST202" } } : { data: w.opt.counter ?? counterData({ day: String(args.p_day ?? "2031-03-05") }), error: null }); return Promise.resolve({ data: fn === "email_daily_data" ? (w.opt.daily ?? dailyData()) : fn === "email_weekly_data" ? (w.opt.weekly ?? weeklyData()) : null, error: null }); },
  };
}
/** Stands in for Resend. Nothing goes on the network: it only writes down what it was asked to send */
export const post = (w: World): typeof fetch => ((url: string | URL | Request, init?: RequestInit) => {
  const h = init?.headers as Record<string, string>, b = JSON.parse(String(init?.body));
  if (w.opt.refuse || (w.opt.refuseFor && b.to.includes(w.opt.refuseFor))) return Promise.resolve(new Response(JSON.stringify({ name: "validation_error", message: `Invalid to field: ${b.to[0]} is not allowed` }), { status: 422 }));
  w.sent.push({ url: String(url), key: h.Authorization, idem: h["Idempotency-Key"] ?? null, to: b.to, subject: b.subject, from: b.from, html: b.html, text: b.text });
  return Promise.resolve(new Response(JSON.stringify({ id: "made-up-id-" + w.sent.length }), { status: 200 }));
}) as typeof fetch;
