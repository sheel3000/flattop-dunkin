// Run: deno test supabase/functions/email-reports/core_test.ts
// Every action and every refusal of email-reports, against a fake database and a fake mail service. Nobody here is real:
// the people, the addresses, the stores, the numbers and the key are made up, and nothing leaves this file. No email is sent.
import { handle, NO_KEY, ORIGIN, RESEND, scrub, type Svc } from "./core.ts";
import { dailyEmail, GAP_NOTE } from "./daily.ts";
import { weeklyEmail } from "./weekly.ts";
import { APP, NOT_IN } from "./look.ts";

const eq = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ": got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b)); };
const yes = (c: unknown, what: string) => { if (!c) throw new Error(what); };

// ---------- made-up numbers in the shape the two database reads answer in
const shop = (i: number) => ({ name: `90000${i} - ${i}00 Sample St`, city: "Testville" });
// deno-lint-ignore no-explicit-any
export function dailyData(o: { prev?: boolean; labor?: boolean; tx?: boolean; donuts?: boolean; deposits?: boolean } = {}): any {
  const prev = o.prev !== false, labor = o.labor !== false, tx = o.tx !== false;
  return {
    kind: "daily", today: "2031-03-06", day: "2031-03-05", prev: "2031-02-26", picked: false, on_file: true, complete: true, holiday: false, usual: 4, skipped: [], stores_open: 5,
    sales: { stores: 4, net: 8000, prev_stores: prev ? 4 : 0, prev_net: prev ? 7600 : null, both: prev ? { stores: 4, now: 8000, was: 7600 } : { stores: 0, now: null, was: null } },
    tx: tx ? { stores: 4, tx: 1000, net: 8000, prev_stores: prev ? 4 : 0, both: prev ? { stores: 4, now: 1000, was: 980, net_now: 8000, net_was: 7600 } : { stores: 0, now: null, was: null, net_now: null, net_was: null } } : { stores: 0, tx: null, net: null, prev_stores: 0, both: { stores: 0, now: null, was: null, net_now: null, net_was: null } },
    labor: labor ? { stores: 4, hours: 200, ot: 6.5, ot_stores: 2, cost: 1600, net: 8000, prev_stores: prev ? 4 : 0, both: prev ? { stores: 4, hours: 200, hours_was: 190, ot: 6.5, ot_was: 3, cost: 1600, cost_was: 1500, net: 8000, net_was: 7600 } : { stores: 0, hours: null, hours_was: null, ot: null, ot_was: null, cost: null, cost_was: null, net: null, net_was: null } }
      : { stores: 0, hours: null, ot: null, ot_stores: 0, cost: null, net: null, prev_stores: 0, both: { stores: 0, hours: null, hours_was: null, ot: null, ot_was: null, cost: null, cost_was: null, net: null, net_was: null } },
    up: prev ? [{ ...shop(1), now: 2400, was: 2000, pct: 20 }] : [], down: prev ? [{ ...shop(2), now: 1800, was: 2000, pct: -10 }] : [], movers_stores: prev ? 4 : 0,
    overtime: labor ? [{ ...shop(3), ot: 4.5, hours: 60 }, { ...shop(1), ot: 2, hours: 55 }] : [],
    voids: { total: 90, count: 12, stores: 3, middle: 20, top: [{ ...shop(2), amount: 50, count: 6, net: 1800 }] },
    discounts: { total: 400, net: 8000, middle_pct: 4.5, top: [{ ...shop(4), amount: 160, pct: 8 }] },
    cash: o.deposits === false ? { with_deposit: 0, without: 4, within5: 0, net: null, top: [] } : { with_deposit: 3, without: 1, within5: 2, net: -12.5, top: [{ ...shop(1), amount: -12.5 }] },
    donuts: o.donuts === false ? null : { day: "2031-03-05", stores: 3, donuts_delivered: 1200, donuts_rung: 900, munchkins_delivered: 2000, munchkins_rung: 1100 },
    coverage: { sales_read: "2031-03-06T11:00:00+00:00", sales_to: "2031-03-05", labor_to: labor ? "2031-03-05" : null, tx_to: tx ? "2031-03-05" : null, items_to: "2031-03-05", kitchen_to: "2031-03-05", kitchen_stores: 3, kitchen_invoice_to: "2031-03-01", dcp_invoice_to: "2031-03-04", dcp_stores: 4, dcp_items_stores: 1, dcp_items_to: "2031-02-28" },
  };
}
const add = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
// deno-lint-ignore no-explicit-any
export function weeklyData(o: { beforeDays?: number; curDays?: number; txDays?: number; over?: boolean; foodDays?: number; foodPct?: number; kitchen?: boolean } = {}): any {
  const start = "2031-02-24", end = "2031-03-02", ps = "2031-02-17", bd = o.beforeDays ?? 7, cd = o.curDays ?? 7, td = o.txDays ?? 7, pct = o.foodPct ?? 26;
  const days = Array.from({ length: 14 }, (_, i) => { const cur = i >= 7, n = cur ? i - 7 : i, on = cur ? n < cd : n >= 7 - bd; return { day: add(ps, i), stores: on ? 4 : 0, tx_stores: on && (!cur || n >= 7 - td) ? 4 : 0, labor_stores: on ? 4 : 0 }; });
  const st = [1, 2, 3, 4].map((i) => ({ ...shop(i), state: "ZZ", net: 14000 + i * 100, pnet: bd ? (14000 - i * 50) * bd / 7 : null, days: cd, pdays: bd, tx: td === 7 ? 1700 + i : 900, ptx: bd ? 1650 : null, tx_days: td === 7 ? cd : td, ptx_days: bd, cost: 2800, lnet: 14000 + i * 100, ot: i * 1.5, hours: 350, pcost: bd ? 2700 : null, plnet: bd ? (14000 - i * 50) * bd / 7 : null, pot: bd ? i : null, ldays: cd, pldays: bd }));
  return {
    kind: "weekly", today: "2031-03-03", start, end, prev_start: ps, prev_end: add(ps, 6), picked: false, over: o.over !== false, stores_open: 5, days,
    week: { sales: { days: cd, stores: 4, net: 57000, tx_days: td, tx: td === 7 ? 6810 : 3600, tx_net: td === 7 ? 57000 : 30000 }, labor: { days: cd, stores: 4, hours: 1400, ot: 15, cost: 11200, net: 57000 } },
    before: bd ? { sales: { days: bd, stores: 4, net: 55500 * bd / 7, tx_days: bd, tx: 6600, tx_net: 55500 * bd / 7 }, labor: { days: bd, stores: 4, hours: 1380, ot: 10, cost: 10800, net: 55500 * bd / 7 } } : { sales: null, labor: null },
    stores: st,
    kitchen: o.kitchen === false ? { latest: "2031-02-15", stores_on_login: 3, week: null, before: null } : { latest: "2031-03-01", stores_on_login: 3, week: { invoice_date: "2031-03-01", stores: 3, total: 3000, from: "2031-02-23", to: "2031-03-01", orders: 2700, fees: [{ name: "Delivery Fee (Delivery Fee)", total: 270, stores: 3 }, { name: "Software fee", total: 30, stores: 3 }] }, before: { invoice_date: "2031-02-22", stores: 3, total: 2900, orders: 2610, fees_total: 290 } },
    dcp_prices: { stores: 1, store: shop(1).name, items: 40, now_from: "2031-02-01", now_to: "2031-02-28", was_from: "2031-01-01", was_to: "2031-01-31", up: 3, down: 1, moves: [{ name: "Sample Cups 1000 per case", category: "Cups", was: 40, now: 42.5, qty: 6 }] },
    food: { from: "2031-02-23", to: "2031-03-01", line: 28, sales_days: o.foodDays ?? 7, kitchen_invoice: o.kitchen !== false, kitchen_latest: o.kitchen === false ? "2031-02-15" : "2031-03-01", stores_with_sales: 4, no_kitchen: 1, no_dcp: 0,
      all: o.kitchen === false ? null : { stores: 3, net: 42000, kitchen: 3000, dcp: 420 * pct - 3000 }, stores: o.kitchen === false ? [] : [{ ...shop(1), net: 14000, kitchen: 1000, dcp: 3200, pct: 30 }, { ...shop(2), net: 14000, kitchen: 1000, dcp: 2640, pct: 26 }, { ...shop(3), net: 14000, kitchen: 1000, dcp: 2080, pct: 22 }] },
    coverage: { sales_to: "2031-03-02", labor_to: "2031-03-02", kitchen_stores: 3, kitchen_invoice_to: "2031-03-01", dcp_invoice_to: "2031-03-01", dcp_stores: 4, dcp_items_stores: 1, dcp_items_to: "2031-02-28" },
  };
}

// ---------- a fake database and a fake mail service
const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b", C = "00000000-0000-4000-8000-00000000000c", D = "00000000-0000-4000-8000-00000000000d", GONE = "00000000-0000-4000-8000-00000000000e";
const ADDR: Record<string, string> = { [A]: "person.a@example.test", [B]: "person.b@example.test", [C]: "person.c@example.test", [D]: "person.d@example.test", [GONE]: "person.e@example.test" };
const KEY = "made-up-key-not-a-real-one";
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Sent = { url: string; key: string; idem: string | null; to: string[]; subject: string; from: string; html: string; text: string };
type Opt = { key?: string; sending?: boolean; noTables?: boolean; refuse?: boolean; refuseFor?: string; daily?: Row; weekly?: Row };
type World = { t: Record<string, Row[]>; tokens: Record<string, string>; sent: Sent[]; rpc: { fn: string; args: Row }[]; opt: Opt; clock: number; ids: number };

/** Owner a, members b and c, d who signed up and was never added, and e who was removed but left a switch on */
function world(opt: Opt = {}): World {
  return {
    t: {
      members: [{ user_id: A, role: "owner" }, { user_id: B, role: "member" }, { user_id: C, role: "member" }],
      email_settings: opt.noTables ? [] : [{ id: 1, sending_on: opt.sending === true, from_name: "Flattop Reports", from_email: "reports@flattop.ai", reply_to: null, updated_at: null, updated_by: null }],
      email_prefs: [{ user_id: GONE, reports: true }], email_log: [],
    },
    tokens: { "token-a": A, "token-b": B, "token-c": C, "token-d": D }, sent: [], rpc: [], opt, clock: Date.parse("2031-03-06T15:00:00Z"), ids: 0,
  };
}
function client(w: World): Svc {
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
    rpc: (fn, args = {}) => { w.rpc.push({ fn, args }); if (w.opt.noTables) return Promise.resolve({ data: null, error: { message: "function not found", code: "PGRST202" } }); return Promise.resolve({ data: fn === "email_daily_data" ? (w.opt.daily ?? dailyData()) : fn === "email_weekly_data" ? (w.opt.weekly ?? weeklyData()) : null, error: null }); },
  };
}
/** Stands in for Resend. Nothing goes on the network: it only writes down what it was asked to send */
const post = (w: World): typeof fetch => ((url: string | URL | Request, init?: RequestInit) => {
  const h = init?.headers as Record<string, string>, b = JSON.parse(String(init?.body));
  if (w.opt.refuse || (w.opt.refuseFor && b.to.includes(w.opt.refuseFor))) return Promise.resolve(new Response(JSON.stringify({ name: "validation_error", message: `Invalid to field: ${b.to[0]} is not allowed` }), { status: 422 }));
  w.sent.push({ url: String(url), key: h.Authorization, idem: h["Idempotency-Key"] ?? null, to: b.to, subject: b.subject, from: b.from, html: b.html, text: b.text });
  return Promise.resolve(new Response(JSON.stringify({ id: "made-up-id-" + w.sent.length }), { status: 200 }));
}) as typeof fetch;
async function call(w: World, token: string | null, body: unknown, method = "POST") {
  const r = await handle(new Request("https://example.test/functions/v1/email-reports", { method, headers: { ...(token ? { authorization: "Bearer " + token } : {}), "content-type": "application/json" }, body: method === "POST" ? JSON.stringify(body) : undefined }),
    { svc: client(w), key: () => w.opt.key, send: post(w), now: () => new Date(w.clock) });
  const text = await r.text();
  return { status: r.status, headers: r.headers, body: text ? JSON.parse(text) : null, text };
}
const everyAddress = Object.values(ADDR);
const holdsAddress = (x: unknown) => everyAddress.some((a) => JSON.stringify(x).includes(a)) || /@example\.test/.test(JSON.stringify(x));

// ---------- who may call
Deno.test("the page's origin only, and POST only", async () => {
  const w = world(), o = await call(w, null, null, "OPTIONS");
  eq(o.status, 204, "OPTIONS"); eq(o.headers.get("access-control-allow-origin"), ORIGIN, "allowed origin"); eq(ORIGIN, "https://flattop-dunkin.netlify.app", "the origin");
  eq((await call(w, "token-a", null, "GET")).status, 405, "GET");
});
Deno.test("no token, or a bad one: 401, whatever is asked", async () => {
  for (const action of ["state", "preview", "test", "set_pref", "set_pref_for", "set_sending", "send_now"]) {
    const w = world({ key: KEY, sending: true });
    eq((await call(w, null, { action, kind: "daily", on: true })).status, 401, action + " without a token");
    eq((await call(w, "not-a-token", { action, kind: "daily", on: true })).status, 401, action + " with a bad token");
    eq(w.sent.length, 0, "nothing sent"); eq(w.rpc.length, 0, "no numbers read"); eq(w.t.email_log.length, 0, "nothing logged");
  }
});
Deno.test("signed in but not in members: 403, whatever is asked", async () => {
  for (const action of ["state", "preview", "test", "set_pref", "set_pref_for", "set_sending", "send_now"]) {
    const w = world({ key: KEY, sending: true }), r = await call(w, "token-d", { action, kind: "daily", on: true, user_id: B });
    eq(r.status, 403, action); yes(/hasn't been added/.test(r.body.error), "says why");
    eq(w.sent.length, 0, "nothing sent"); eq(w.rpc.length, 0, "no numbers read"); eq(w.t.email_prefs.length, 1, "no switch changed"); eq(w.t.email_settings[0].sending_on, true, "master switch untouched");
  }
});
Deno.test("a member who is not an owner cannot do an owner's things", async () => {
  for (const body of [{ action: "set_pref_for", user_id: C, on: true }, { action: "set_sending", on: true }, { action: "send_now", kind: "daily" }, { action: "send_now", kind: "daily", dry: true }]) {
    const w = world({ key: KEY, sending: false }), r = await call(w, "token-b", body);
    eq(r.status, 403, body.action); eq(r.body.error, "Only an owner can do that.", "the words");
    eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_settings[0].sending_on, false, "switch still off"); eq(w.t.email_prefs.length, 1, "no switch changed");
  }
});
Deno.test("the tables are not there yet: it says so", async () => {
  const w = world({ noTables: true }), r = await call(w, "token-a", { action: "state" });
  eq(r.status, 503, "status"); eq(r.body.code, "not_set_up", "code");
});

// ---------- state
Deno.test("state for a member: connected or not, the master switch, their own switch, and nothing else", async () => {
  const w = world({ key: KEY }), r = await call(w, "token-b", { action: "state" });
  eq(r.body, { configured: true, sending_on: false, me: { reports: false, owner: false } }, "a member's state");
  const n = await call(world(), "token-b", { action: "state" });
  eq(n.body.configured, false, "no key: not connected"); yes(!r.text.includes(KEY), "the key is never sent back");
});
Deno.test("state for an owner: how many are switched on, who, and the recent sends", async () => {
  const w = world({ key: KEY });
  await call(w, "token-b", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "state" });
  eq(r.body.opted_in, 1, "one member is on (the removed person's old switch does not count)");
  eq(r.body.people.map((p: Row) => [p.user_id, p.role, p.reports, p.me]), [[A, "owner", false, true], [B, "member", true, false], [C, "member", false, false]], "members only");
  eq(r.body.from, "Flattop Reports <reports@flattop.ai>", "from"); eq(r.body.log, [], "no sends yet"); yes(!r.text.includes(KEY), "the key is never sent back");
});

// ---------- preview
Deno.test("preview works with no key, sends nothing, and is drawn on the server", async () => {
  const w = world();
  const d = await call(w, "token-b", { action: "preview", kind: "daily" }), k = await call(w, "token-b", { action: "preview", kind: "weekly", date: "2031-03-02" });
  eq(d.status, 200, "daily"); eq(d.body.report_date, "2031-03-05", "the day"); eq(d.body.subject, "Dunkin' stores: daily report for Wednesday, March 5", "the subject names the day"); yes(d.body.html.includes("Wednesday, March 5: $8,000 in net sales at 4 stores."), "the first line names the day");
  eq(k.status, 200, "weekly"); eq(k.body.report_date, "2031-03-02", "the Sunday that ends the week"); eq(k.body.subject, "Dunkin' stores: weekly report for February 24 to March 2", "weekly subject");
  eq(w.rpc, [{ fn: "email_daily_data", args: {} }, { fn: "email_weekly_data", args: { p_end: "2031-03-02" } }], "the two reads, with the date asked for");
  eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_log.length, 0, "nothing logged"); yes(!holdsAddress(d.body) && !holdsAddress(k.body), "no address in a preview");
});
Deno.test("preview refuses a kind or a date it cannot read", async () => {
  const w = world();
  eq((await call(w, "token-a", { action: "preview", kind: "monthly" })).status, 400, "kind");
  eq((await call(w, "token-a", { action: "preview", kind: "daily", date: "2031-02-30" })).status, 400, "no such day");
  eq((await call(w, "token-a", { action: "preview", kind: "daily", date: "yesterday; drop" })).status, 400, "not a date");
  eq(w.rpc.length, 0, "no read was made");
});

// ---------- switches
Deno.test("set_pref is the caller's own switch", async () => {
  const w = world();
  eq((await call(w, "token-c", { action: "set_pref", on: true, user_id: B })).body, { ok: true, reports: true }, "on");
  eq(w.t.email_prefs.filter((p) => p.reports).map((p) => p.user_id).sort(), [C, GONE].sort(), "only the caller's row changed, whatever user_id was sent");
  await call(w, "token-c", { action: "set_pref", on: false });
  eq(w.t.email_prefs.find((p) => p.user_id === C)!.reports, false, "off"); eq((await call(w, "token-c", { action: "set_pref", on: "yes" })).status, 400, "on must be true or false");
});
Deno.test("set_pref_for: an owner switches a member, never someone who is not a member", async () => {
  const w = world();
  eq((await call(w, "token-a", { action: "set_pref_for", user_id: B, on: true })).body, { ok: true, user_id: B, reports: true }, "a member");
  eq((await call(w, "token-a", { action: "set_pref_for", user_id: D, on: true })).status, 404, "not a member");
  eq((await call(w, "token-a", { action: "set_pref_for", user_id: "everyone", on: true })).status, 400, "not an id");
  eq(w.t.email_prefs.find((p) => p.user_id === B)!.updated_by, A, "who changed it is kept");
});
Deno.test("the master switch starts off, and cannot be turned on without the key", async () => {
  const w = world(), r = await call(w, "token-a", { action: "set_sending", on: true });
  eq(r.status, 409, "refused"); eq(r.body.error, "Email isn't connected yet. Add RESEND_API_KEY under Edge Functions > Secrets in Supabase.", "the sentence"); eq(r.body.error, NO_KEY, "same words everywhere");
  eq(w.t.email_settings[0].sending_on, false, "still off");
  const k = world({ key: KEY });
  eq((await call(k, "token-a", { action: "set_sending", on: true })).body, { ok: true, sending_on: true }, "on with the key"); eq(k.t.email_settings[0].updated_by, A, "who");
  eq((await call(k, "token-a", { action: "set_sending", on: false })).body, { ok: true, sending_on: false }, "off again");
});

// ---------- a test email
Deno.test("test with no key: the sentence, and nothing is sent or logged", async () => {
  const w = world(), r = await call(w, "token-b", { action: "test", kind: "daily" });
  eq(r.status, 409, "refused"); eq(r.body.error, NO_KEY, "the sentence"); eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_log.length, 0, "nothing logged");
});
Deno.test("test goes to the caller's own address and nowhere else, even when the page asks otherwise", async () => {
  const w = world({ key: KEY, sending: false });
  const r = await call(w, "token-b", { action: "test", kind: "daily", to: ADDR[C], email: ADDR[C], user_id: C, recipients: [ADDR[A], ADDR[C]] });
  eq(r.body, { ok: true, kind: "daily", report_date: "2031-03-05" }, "sent while the master switch is off");
  eq(w.sent.length, 1, "one email"); eq(w.sent[0].to, [ADDR[B]], "to the caller only"); eq(w.sent[0].url, RESEND, "to Resend"); eq(w.sent[0].key, "Bearer " + KEY, "with the key");
  eq(w.sent[0].from, "Flattop Reports <reports@flattop.ai>", "from"); eq(w.sent[0].idem, null, "a test can be sent again"); yes(w.sent[0].subject.endsWith("(test)"), "marked as a test");
  eq(w.t.email_log.map((l) => [l.user_id, l.kind, l.report_date, l.test, l.status]), [[B, "daily", "2031-03-05", true, "sent"]], "logged by user id"); yes(!holdsAddress(w.t.email_log) && !holdsAddress(r.body), "no address in the log or the answer");
});
Deno.test("five tests in ten minutes, then wait", async () => {
  const w = world({ key: KEY });
  for (let i = 0; i < 5; i++) eq((await call(w, "token-b", { action: "test", kind: "weekly" })).status, 200, "test " + (i + 1));
  eq((await call(w, "token-b", { action: "test", kind: "weekly" })).status, 429, "the sixth"); eq(w.sent.length, 5, "five went");
  eq((await call(w, "token-c", { action: "test", kind: "weekly" })).status, 200, "someone else is not held up");
  w.clock += 11 * 60000; eq((await call(w, "token-b", { action: "test", kind: "weekly" })).status, 200, "and again after ten minutes");
});
Deno.test("a refusal from the mail service is logged without the address", async () => {
  const w = world({ key: KEY, refuse: true }), r = await call(w, "token-b", { action: "test", kind: "daily" });
  eq(r.status, 502, "passed on"); yes(/refused it \(422\)/.test(r.body.error), "with the reason"); yes(!holdsAddress(r.body), "no address in the answer");
  eq(w.t.email_log.map((l) => [l.status, l.test]), [["failed", true]], "logged as failed"); yes(w.t.email_log[0].error.includes("(email)") && !holdsAddress(w.t.email_log), "no address in the log");
  eq(scrub("bad: someone@example.test is blocked"), "bad: (email) is blocked", "scrub");
});

// ---------- send now
Deno.test("send_now refuses without the key, and refuses while the master switch is off", async () => {
  const none = world({ sending: true }); await call(none, "token-b", { action: "set_pref", on: true });
  const r = await call(none, "token-a", { action: "send_now", kind: "daily" });
  eq(r.status, 409, "no key"); eq(r.body.error, NO_KEY, "the sentence"); eq(none.sent.length, 0, "nothing sent");
  const off = world({ key: KEY, sending: false }); await call(off, "token-b", { action: "set_pref", on: true });
  const s = await call(off, "token-a", { action: "send_now", kind: "daily" });
  eq(s.status, 409, "switch off"); eq(s.body.error, "Sending is off. Turn it on first.", "the words"); eq(off.sent.length, 0, "nothing sent"); eq(off.t.email_log.length, 0, "nothing logged");
});
Deno.test("send_now: one email each to the members switched on, once", async () => {
  const w = world({ key: KEY, sending: true });
  await call(w, "token-b", { action: "set_pref", on: true }); await call(w, "token-a", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([r.body.sent, r.body.failed, r.body.already, r.body.opted_in, r.body.report_date], [2, 0, 0, 2, "2031-03-05"], "two went");
  eq(w.sent.map((s) => s.to).sort(), [[ADDR[A]], [ADDR[B]]], "one address each: c is off, and the removed person's old switch is ignored");
  eq(w.sent.map((s) => s.idem).sort(), [`flattop-dunkin-daily-2031-03-05-${A}`, `flattop-dunkin-daily-2031-03-05-${B}`], "an idempotency key per person, kind and day");
  yes(w.sent.every((s) => !s.subject.includes("test") && s.html.includes(APP) && s.text.length > 200), "the real subject, the button and a plain-text copy");
  const again = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([again.body.sent, again.body.already], [0, 2], "nobody gets it twice"); eq(w.sent.length, 2, "still two");
  await call(w, "token-c", { action: "set_pref", on: true });
  const late = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([late.body.sent, late.body.already], [1, 2], "someone switched on later gets theirs"); eq(w.sent[2].to, [ADDR[C]], "only them");
  const wk = await call(w, "token-a", { action: "send_now", kind: "weekly" });
  eq([wk.body.sent, wk.body.report_date], [3, "2031-03-02"], "the weekly is its own report"); yes(!holdsAddress(w.t.email_log) && !holdsAddress(wk.body), "no address in the log or the answers");
  eq(w.t.email_log.filter((l) => l.status === "sent" && !l.test).length, 6, "six rows in the log");
});
Deno.test("send_now: one refusal does not stop the others, and it can be tried again", async () => {
  const w = world({ key: KEY, sending: true, refuseFor: ADDR[B] });
  await call(w, "token-b", { action: "set_pref", on: true }); await call(w, "token-c", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([r.body.sent, r.body.failed], [1, 1], "one went, one failed"); yes(!holdsAddress(w.t.email_log), "the failure is logged without the address");
  w.opt.refuseFor = undefined;
  const again = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([again.body.sent, again.body.already], [1, 1], "the failed one goes on the next try"); eq(w.sent.map((s) => s.to[0]), [ADDR[C], ADDR[B]], "each once");
});
Deno.test("send_now dry: works it out with no key and the switch off, and sends nothing", async () => {
  const w = world(); await call(w, "token-b", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "send_now", kind: "weekly", dry: true });
  eq([r.status, r.body.dry, r.body.would_send, r.body.opted_in, r.body.configured, r.body.sending_on], [200, true, 1, 1, false, false], "dry"); eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_log.length, 0, "nothing logged");
});
Deno.test("nothing on file: nothing is sent, and it says why", async () => {
  const empty = { kind: "daily", today: "2031-03-06", day: null, on_file: false };
  const w = world({ key: KEY, sending: true, daily: empty, weekly: weeklyData({ curDays: 5 }) }); await call(w, "token-b", { action: "set_pref", on: true });
  const d = await call(w, "token-a", { action: "send_now", kind: "daily" }), k = await call(w, "token-a", { action: "send_now", kind: "weekly" }), t = await call(w, "token-a", { action: "test", kind: "daily" });
  eq([d.status, k.status, t.status], [409, 409, 409], "refused"); yes(/No complete day/.test(d.body.error) && /5 of its 7 days/.test(k.body.error), "with the reason"); eq(w.sent.length, 0, "nothing sent");
  const p = await call(w, "token-a", { action: "preview", kind: "daily" });
  eq([p.body.ready, p.body.report_date], [false, null], "the preview says it is not ready"); yes(p.body.html.includes("not in yet"), "in words");
});

// ---------- what the emails say
const clean = (html: string) => { yes(!/[\u2014\u2013]/.test(html), "no em or en dashes"); yes(!/NaN|undefined|Infinity|\[object|>null</.test(html.replace(/<style[\s\S]*?<\/style>/, "")), "no broken values"); yes(!/color:\s*(red|green)|#(c13515|b42318|d92d20|16a34a|15803d|dc2626|22c55e)/i.test(html), "no red or green"); yes(html.includes(`href="${APP}"`) && html.includes("Open Flattop"), "the button"); yes(html.includes("What is and is not in"), "the last block"); };
Deno.test("the daily email: the day first, every comparison named, the donut note word for word", () => {
  const m = dailyEmail(dailyData()); clean(m.html);
  eq(GAP_NOTE, "The gap is what was thrown out, given away, or rung up under another button (a combo or an offer). It is the most that could have been wasted, not what was.", "the note");
  yes(m.html.includes(GAP_NOTE), "the donut note is in the email"); yes(m.ready && m.report_date === "2031-03-05", "ready");
  yes(m.text.includes("Sales were up 5.3% from Wed, Feb 26, at the 4 stores with sales on both days."), "the comparison says what with, and how many stores");
  for (const t of ["Net sales", "Transactions", "Average check", "Labor hours", "Overtime hours", "Labor share of sales", "Furthest above", "Furthest below", "Most overtime", "Voids", "Comps and discounts", "Over or short", "Delivered", "Rung up", "$8.00", "20.0%", "100 Sample St"]) yes(m.html.includes(t), "has " + t);
  yes(!/90000\d/.test(m.html), "stores are shown by street, not by number");
});
Deno.test("the daily email: what is missing reads Not in yet, never a zero", () => {
  const m = dailyEmail(dailyData({ prev: false, labor: false, tx: false, donuts: false, deposits: false })); clean(m.html);
  yes(m.text.includes("Wed, Feb 26 is not on file, so there is no comparison with a week earlier."), "no week earlier");
  yes(m.html.split(NOT_IN).length > 6, "Not in yet, many times"); yes(!/\$0\b|>0\.0%<|>0<\/div>/.test(m.html), "no zero stands in for a missing number");
  for (const t of ["Clock-ins for this day are not on file", "Transactions for this day are not on file", "No store has a deposit entered", "No day in the last two weeks has both"]) yes(m.html.includes(t), "says why: " + t);
  yes(!m.html.includes(GAP_NOTE), "no donut note without donut numbers");
});
Deno.test("the weekly email: two whole weeks side by side, by store", () => {
  const m = weeklyEmail(weeklyData()); clean(m.html);
  yes(m.ready && m.report_date === "2031-03-02", "ready");
  yes(m.text.includes("the week before (Feb 17 to 23), at the 4 stores with sales in both weeks."), "the comparison says what with");
  for (const t of ["By store", "Trans.", "OT hrs", "What the donut kitchen billed", "Delivery Fee", "National DCP price changes", "Sample Cups", "Food cost next to the 28% line", "The line is 28%", "What is and is not in"]) yes(m.html.includes(t), "has " + t);
  yes(!m.html.includes("Delivery Fee (Delivery Fee)"), "a fee's name is written once");
  eq(m.html.split("over the line").length - 1, 1, "only the store above 28% is marked");
  yes(m.html.length < 100000, "small enough that Gmail shows all of it");
});
Deno.test("the weekly email: a week before with days missing is not compared", () => {
  const m = weeklyEmail(weeklyData({ beforeDays: 4, txDays: 4 })); clean(m.html);
  yes(m.ready, "this week is whole, so it goes");
  yes(m.text.includes("The week before (Feb 17 to 23) has sales on file for 4 of its 7 days, so the two weeks are not compared yet."), "says why");
  yes(m.text.includes("Transactions are on file for 4 of the week's 7 days"), "transactions not in yet"); yes(!m.html.includes("Trans.</th>"), "no transactions column");
  yes(!/vs Feb 17/.test(m.html), "no percent against a part week");
});
Deno.test("the weekly email: not sent when its own week is not whole or not over", () => {
  const part = weeklyEmail(weeklyData({ curDays: 5 })), early = weeklyEmail(weeklyData({ over: false }));
  yes(!part.ready && /5 of its 7 days \(missing: Sat, Mar 1 and Sun, Mar 2\)/.test(part.why), "part week"); yes(!early.ready && /has not ended yet/.test(early.why), "not over");
  yes(!part.html.includes("$57,000"), "a part week is not added up");
});
Deno.test("food cost: only from real bills and sales, and marked only when over the line", () => {
  const over = weeklyEmail(weeklyData({ foodPct: 30 })), under = weeklyEmail(weeklyData({ foodPct: 26 })), noSales = weeklyEmail(weeklyData({ foodDays: 5 })), noBill = weeklyEmail(weeklyData({ kitchen: false }));
  yes(over.html.includes("Over the 28% line") && over.html.includes(">30.0%<"), "over"); yes(under.html.includes("The line is 28%") && !under.html.includes("Over the 28% line"), "under");
  yes(noSales.html.includes("Sales are on file for 5 of the 7 days from Feb 23 to Mar 1, so food cost cannot be worked out"), "sales missing"); yes(noBill.html.includes("is not on file (the latest is dated Sat, Feb 15)"), "bill missing");
  yes(under.html.includes("1 store is not on the Supplyit login that is read"), "and why the other stores have none");
});
