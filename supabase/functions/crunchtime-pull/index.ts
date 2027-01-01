// Reads from Crunchtime into the dunkin database. GET only: nothing is ever sent to Crunchtime but the question.
// Body: { what: "sales" | "items" | "labor" | "stock" | "orders" | "vendors", back: days back (default 1), from: first store, count: how many stores, size: page size }.
//   what: "stores" reads the store list alone, in one request (the morning read sends it once a day). A list that would close more than
//   a tenth of the stores at once is not believed and changes nothing.
// Person fields (server ids, user names, employee numbers) are never kept: labor is stored as store totals only.
//
// A chosen day or run of days (for loading history), for what: "sales" | "labor" | "items":
//   { what, day: "2025-07-01", to: "2025-07-31" (optional; may be earlier than day to walk backward; at most 31 days a request),
//     stores: ["code", ..] (optional; only stores in ct_locations are ever asked), closed: true (also stores that are no longer open),
//     again: true (ask again what was already asked), only: "hours" (items: keep the hour totals, not the item lines),
//     pause: ms between requests (1000 or more; default 1050), seconds: how long one request may work (at most 120; default 100,
//     and 45 for items and hours, which read many pages a store: a longer call can run out of the function's CPU allowance) }
//   This way is gentle on purpose: ONE request to Crunchtime at a time with a pause before each, it stops at once if Crunchtime
//   says 429, and stops after four errors in a row. Each store and day asked is noted in ct_history_log, so the same request can
//   simply be sent again until the answer says left: 0. "back" still works exactly as before when no day is given.
//   What was read is written and noted as it goes (every 20 store-days; every 3 for items and hours), so a call that is cut
//   short loses little and hardly any request to Crunchtime is sent twice.
//   strict: true stops at the FIRST answer that is not good (not 200 or 404), for the history load (ct_history_tick). The morning read does not send it.
//   In ct_history_log the feed is noted as sales, labor, items, or hours (items asked with only: "hours"). A day noted as items
//   also counts as done for hours; a day noted as hours is still asked again for items, because its item lines were not kept.
//   addons: true (items of a chosen day) also keeps what was bought together, as totals by hour (addons.ts, ct_addons_hour), and the donut,
//   fancy and Munchkin lines by hour (ct_donut_hours). It uses the pages already in hand, is written last, and a fault in it is only told in the answer ("addons"). Off unless asked for.
// The gate. The caller shows a word in the header x-night-gate; the database says whether it is the right one (night_gate_ok,
// service only). The word lives in the vault: it is not in this file and is never compared here. Anything but a plain "true"
// from the database, an error included, means no.
import { type AddonRow, addons, type DonutRow, donutHours } from "./addons.ts";
async function gateOk(req: Request): Promise<boolean> {
  const w = req.headers.get("x-night-gate") ?? ""; if (w.length < 40 || w.length > 200) return false;
  try {
    const key = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim(), url = (Deno.env.get("SUPABASE_URL") ?? "").trim();
    const r = await fetch(url + "/rest/v1/rpc/night_gate_ok", { method: "POST", headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify({ p_word: w }), signal: AbortSignal.timeout(10000) });
    return r.ok && (await r.json()) === true;
  } catch { return false; }
}
const HOST = "https://webservices.net-chef.com";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmy = (d: Date) => String(d.getUTCDate()).padStart(2, "0") + "-" + MON[d.getUTCMonth()] + "-" + String(d.getUTCFullYear()).slice(2);
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r2 = (n: number) => Math.round(n * 100) / 100;
function rowsOf(j: any): any[] { if (Array.isArray(j)) return j; if (j && typeof j === "object") for (const k of Object.keys(j)) if (Array.isArray(j[k])) return j[k]; return []; }
function isoDay(v: unknown): string | null {
  if (!v || typeof v !== "string") return null;
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = v.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})/); if (m) { const i = MON.findIndex((x) => x.toLowerCase() === m![2].toLowerCase()); if (i < 0) return null; const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${String(i + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}
function hourOf(v: unknown): number | null {
  if (typeof v !== "string") return null; const m = v.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?/); if (!m) return null;
  let h = Number(m[1]); if (m[3]) { const pm = /p/i.test(m[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; } return h >= 0 && h < 24 ? h : null;
}
async function db(path: string, body: unknown, prefer = "resolution=merge-duplicates") {
  const rows = Array.isArray(body) ? body : [body];
  for (let i = 0; i < rows.length; i += 1000) {
    const r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { method: "POST", headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json", prefer }, body: JSON.stringify(rows.slice(i, i + 1000)) });
    if (!r.ok) throw new Error("database said " + r.status + " for " + path.split("?")[0]);
  }
}
Deno.serve(async (req: Request) => {
  if (!(await gateOk(req))) return new Response("no", { status: 401 });
  try {
  const headers = { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" };
  let calls = 0, limited = 0, said = ""; const statuses: Record<string, number> = {};
  const get = async (path: string) => { calls++; try { const r = await fetch(HOST + path, { method: "GET", headers, signal: AbortSignal.timeout(90000) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not JSON */ } if (r.status === 429) limited++; statuses[r.status] = (statuses[r.status] || 0) + 1; if (r.status >= 400 && r.status !== 404 && !said) said = t.replace(/\d{5,}/g, "#").slice(0, 240); return { status: r.status, j }; } catch (e) { statuses[0] = (statuses[0] || 0) + 1; if (!said) said = String((e as Error).name); return { status: 0, j: null }; } };
  // every page of a paged feed, up to a cap
  const pages = async (path: string, size: number, cap: number, g = get) => { const out: any[] = []; let status = 0; for (let p = 1; p <= cap; p++) { const r = await g(`${path}&pageSize=${size}&pageNumber=${p}`); status = r.status; if (r.status !== 200) break; out.push(...rowsOf(r.j)); if (!r.j?.hasNext) break; } return { status, rows: out }; };
  const body = await req.json().catch(() => ({})) as any, what = String(body.what || "sales"), back = Math.min(Math.max(Number(body.back) || 1, 1), 14), size = Math.min(Math.max(Number(body.size) || 100, 1), 2000), cap = Math.min(Math.max(Number(body.cap) || 40, 1), 200);
  const now = new Date(Date.now() - 6 * 3600000), day = new Date(now.getTime() - 86400000 * back), D = dmy(day), iso = day.toISOString().slice(0, 10), stamp = new Date().toISOString();
  const note = async (asked: number, got: number, empty: number, failed: number) => { await db("ct_pulls", { what, day: iso, asked, got, empty, failed, note: limited ? "stopped: Crunchtime asked for fewer requests" : null }, "return=minimal"); return Response.json({ ok: true, what, day: iso, asked, got, empty, failed, limited, calls, statuses, said }); };

  if (what === "vendors") {
    const r = await get("/vendor/v1/getAllVendors"); if (r.status !== 200) return Response.json({ ok: false, why: "vendors answered " + r.status });
    const v = rowsOf(r.j).map((x: any) => ({ code: String(x.supplyCode ?? x.vendorCode ?? ""), name: x.supplyName ?? x.vendorName ?? null, loaded_at: stamp })).filter((x) => x.code);
    await db("ct_vendors?on_conflict=code", v); return note(1, v.length, 0, 0);
  }
  if (what === "orders") {   // every store at once: orders changed in the last N minutes (under a week)
    const mins = Math.min(Math.max(Number(body.minutes) || 10000, 60), 10079);
    const r = await pages(`/purchaseorder/v1/getPurchaseOrdersByPage?minutesSinceUpdate=${mins}`, size, cap);
    const seen = new Map<string, any>();
    for (const o of r.rows) { const id = String(o.locationCode) + ":" + String(o.transactionNumber ?? o.referenceNumber ?? ""); seen.set(id, { id, location_code: String(o.locationCode), vendor_code: o.vendorCode ?? null, status: Number.isFinite(Number(o.status)) ? Number(o.status) : null, total: num(o.invoiceTotal), order_type: o.orderType ?? null, auto: o.autoOrderFlag === true, e_invoice: o.electronicInvoiceFlag === true, created: isoDay(o.createDate), expected: isoDay(o.expectedDeliveryDate), delivered: isoDay(o.actualDeliveryDate), invoice_date: isoDay(o.invoiceDate), loaded_at: stamp }); }
    const rows = [...seen.values()]; if (rows.length) await db("ct_orders?on_conflict=id", rows);
    return note(1, rows.length, r.status === 404 ? 1 : 0, r.status === 200 || r.status === 404 ? 0 : 1);
  }

  if (what === "stores") {   // the store list alone, one request: who is new, who closed. Nothing is ever taken off ct_locations
    const no = (why: string, more: Record<string, unknown> = {}) => Response.json({ ok: true, what, day: iso, asked: 1, got: 0, empty: 0, failed: 1, left: 1, limited, stopped: limited ? "Crunchtime asked for fewer requests" : null, calls, statuses, said: why, ...more });
    const loc = await get("/location/v1/getAllLocations"); if (loc.status !== 200) return no(said || "the store list answered " + loc.status);
    const all = rowsOf(loc.j).map((l: any) => { const a = l?.locationNameAddressDetails?.[0] ?? {}; return { code: String(l.locationCode ?? ""), name: a.locationName ?? null, city: a.city ?? null, state: a.stateProvince ?? null, active: /^(y|true|1)$/i.test(String(a.activeFlag)), loaded_at: stamp }; }).filter((x) => /^\d{1,12}$/.test(x.code) && x.code !== "000000" && x.name);   // a row without its details says nothing about the store
    const r = await fetch(env("SUPABASE_URL") + "/rest/v1/ct_locations?select=code&active=is.true&code=neq.000000", { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") } }); if (!r.ok) return no("the store list on file could not be read");
    // a list that is cut short, or that closes many stores at once, is not believed: the one on file stays as it is
    const had: string[] = (await r.json()).map((x: any) => x.code), open = new Set(all.filter((x) => x.active).map((x) => x.code)), gone = had.filter((c) => !open.has(c)).length;
    if (!open.size || gone > Math.max(5, had.length * 0.1)) return no("the store list looks wrong: " + open.size + " open, " + had.length + " before");
    await db("ct_locations?on_conflict=code", all);
    await db("ct_pulls", { what, day: iso, asked: 1, got: 1, empty: 0, failed: 0, note: "store list: " + open.size + " open of " + all.length }, "return=minimal");
    return Response.json({ ok: true, what, day: iso, asked: 1, got: 1, empty: 0, failed: 0, left: 0, limited, stopped: null, calls, statuses, said, open: open.size, all: all.length, had: had.length, gone });
  }

  // One-off reads that go through the same gate and queue. left: 0 always, so the queue never sends one twice by itself.
  if (what === "recipes") {   // the recipe list from a page on, kept as one new row of raw_pulls in the shape crunchtime-try keeps. People's names are left out
    // extra: more of the question, such as "includeDetails=true". check: true keeps the answer as ct_recipes_check, which recipes_refresh does not read
    const extra = /^[A-Za-z]{2,40}=[A-Za-z0-9]{1,20}(&[A-Za-z]{2,40}=[A-Za-z0-9]{1,20}){0,3}$/.test(String(body.extra ?? "")) ? "&" + body.extra : "", label = body.check === true ? "ct_recipes_check" : "ct_recipes"; let parts = 0;
    const first = Math.min(Math.max(Math.floor(Number(body.page) || 1), 1), 500), most = Math.min(Math.max(Math.floor(Number(body.pages) || 40), 1), 40), t0 = Date.now(), sets: any[] = []; let status = 0, more = false, rows = 0;
    const person = /user|employee|email|phone|ssn|birth|firstname|lastname|address1|contact|buyer|driver|signature|by$/i;
    const slim = (v: any): any => Array.isArray(v) ? v.map(slim) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).filter((k) => !person.test(k) && v[k] !== null).map((k) => [k, slim(v[k])])) : v;
    for (let p = first; p < first + most && Date.now() - t0 < 100000; p++) {
      if (p > first) await new Promise((ok) => setTimeout(ok, 1050));
      const r = await get(`/recipe/v2/getRecipesEnhancedByPage?activeFlag=true${extra}&pageSize=100&pageNumber=${p}`); status = r.status; if (status !== 200) break;
      const L = rowsOf(r.j); rows += L.length; parts += L.filter((x: any) => x?.recipeEnhancedComponentDetails?.length).length; if (L.length) sets.push({ page: p, rows: slim(L), label: "recipes", store: null }); more = !!r.j?.hasNext; if (!more) break;
    }
    const done = status === 200 || (status === 404 && sets.length > 0);
    if (sets.length) await db("raw_pulls", { site: "crunchtime", what: label, body: { sets } }, "return=minimal");
    return Response.json({ ok: true, what, asked: calls, got: sets.length, empty: 0, failed: done ? 0 : 1, left: 0, limited, stopped: limited ? "Crunchtime asked for fewer requests" : null, calls, statuses, said, rows, with_parts: parts, extra, kept_as: label, first_page: first, last_page: first + sets.length - 1, more: more || !done });
  }
  if (what === "check_fields") {   // one page of one store's checks: the names and kinds of the fields, and how checks and items point to each other. No values but short codes of how an order was placed
    const code = String(body.store ?? ""), D1 = new Date(String(body.day) + "T00:00:00Z"); if (!/^\d{4,8}$/.test(code) || Number.isNaN(D1.getTime())) return Response.json({ ok: false, why: "store and day are needed" });
    const own = await fetch(env("SUPABASE_URL") + "/rest/v1/ct_locations?select=code&code=eq." + code, { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") } }); if (!own.ok || !(await own.json()).length) return Response.json({ ok: false, why: "not one of our stores" });
    const r = await get(`/checkmenumix/v1/getCheckMenuMixByPage?locationCode=${code}&businessDate=${dmy(D1)}&includeDetails=true&pageSize=100&pageNumber=1`), G = rowsOf(r.j).flatMap((d: any) => d?.checkMenuMixGroupDetails ?? []), C = G.flatMap((g: any) => g?.checkMenuMixCheckDetails ?? []), I = G.flatMap((g: any) => g?.checkMenuMixItemDetails ?? []);
    const names = (L: any[]) => { const o: Record<string, string> = {}; for (const x of L) for (const k of Object.keys(x ?? {})) if (x[k] !== null || !o[k]) o[k] = x[k] === null ? "null" : Array.isArray(x[k]) ? "list" : typeof x[k]; return o; };
    const ck = names(C), ik = names(I), link = Object.keys(ik).filter((k) => k in ck).map((k) => { const a = new Set(C.map((x: any) => String(x[k]))), b = new Set(I.map((x: any) => String(x[k]))); return { k, in_checks: a.size, in_items: b.size, both: [...b].filter((x) => a.has(x)).length }; });
    const ways = (L: any[]) => Object.fromEntries(Object.keys(names(L)).filter((k) => /type|mode|dest|channel|revenue|center|dining|order|void|status/i.test(k) && !/user|employee|name|date|time/i.test(k)).map((k) => { const t: Record<string, number> = {}; for (const x of L) { const v = String(x[k]).slice(0, 24); t[v] = (t[v] || 0) + 1; } return [k, Object.keys(t).length <= 15 ? t : Object.keys(t).length + " different"]; }));
    return Response.json({ ok: true, what, asked: 1, got: r.status === 200 ? 1 : 0, empty: r.status === 404 ? 1 : 0, failed: 0, left: 0, limited, stopped: null, calls, statuses, said, groups: G.length, one_check_a_group: G.every((g: any) => (g?.checkMenuMixCheckDetails ?? []).length === 1), checks: C.length, items: I.length, check_fields: ck, item_fields: ik, group_fields: names(G), link, check_ways: ways(C), item_ways: ways(I), total_pages: r.j?.totalPages ?? null });
  }

  const byDay = body.day !== undefined && body.day !== null;
  let stores: { code: string }[] = [];
  if (byDay) { /* a chosen day: the store list is read from ct_locations further down, with no request to Crunchtime */ }
  else if (what === "sales") {
    const loc = await get("/location/v1/getAllLocations"); if (loc.status !== 200) return Response.json({ ok: false, why: "the store list answered " + loc.status });
    const all = rowsOf(loc.j).map((l: any) => { const a = l?.locationNameAddressDetails?.[0] ?? {}; return { code: String(l.locationCode), name: a.locationName ?? null, city: a.city ?? null, state: a.stateProvince ?? null, active: /^(y|true|1)$/i.test(String(a.activeFlag)), loaded_at: stamp }; });
    await db("ct_locations?on_conflict=code", all); stores = all.filter((s) => s.active && s.code !== "000000");
  } else {
    const r = await fetch(env("SUPABASE_URL") + "/rest/v1/ct_locations?select=code&active=is.true&code=neq.000000&order=code", { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") } });
    stores = await r.json();
  }
  const from = Math.max(Number(body.from) || 0, 0), todo = stores.slice(from, from + Math.min(Math.max(Number(body.count) || 200, 1), 200));
  let got = 0, empty = 0, failed = 0; const sales: any[] = [], items: any[] = [], hours: any[] = [], labor: any[] = [], stock: any[] = [], addonRows: AddonRow[] = [], donutRows: DonutRow[] = []; let addonKept = 0, addonFault = "", donutKept = 0, donutFault = "";
  const one = async (code: string, D: string, iso: string, g = get, keepItems = true): Promise<number> => {
    const L = encodeURIComponent(code);
    if (what === "sales") {
      const r = await g(`/salesmix/v1/getSalesMixByPage?locationCode=${L}&transactionDate=${D}&pageSize=50`);
      if (r.status === 404) { empty++; return 404; } if (r.status !== 200) { failed++; return r.status; }
      const h = rowsOf(r.j).map((x: any) => x?.salesMixHeaderDetails ?? x).filter(Boolean), sum = (k: string) => h.reduce((t: number, x: any) => t + num(x[k]), 0);
      sales.push({ location_code: code, day: iso, net: sum("totalNetSales"), gross: sum("grossSales"), tax: sum("salesTax"), voids: sum("totalVoidedAmount"), void_count: sum("numberOfVoids"), comps: sum("complimentary"), paid_outs: sum("paidOuts"), deposits: sum("bankDeposits"), over_short: sum("overShort"), registers: h.length, checks: Math.round(sum("endingCount")), loaded_at: stamp }); got++; return 200;
    } else if (what === "items") {
      const r = await pages(`/checkmenumix/v1/getCheckMenuMixByPage?locationCode=${L}&businessDate=${D}&includeDetails=true`, size, cap, g);
      if (r.status === 404 && !r.rows.length) { empty++; return 404; } if (r.status !== 200 && !r.rows.length) { failed++; return r.status; }
      if (byDay && r.status !== 200) { failed++; return r.status; }   // a chosen day is only kept whole: a page that failed means ask again later
      const im = new Map<string, { qty: number; amount: number }>(), hm = new Map<number, { checks: number; guests: number; amount: number }>();
      const hr = (h: number) => { let x = hm.get(h); if (!x) hm.set(h, x = { checks: 0, guests: 0, amount: 0 }); return x; };
      for (const d of r.rows) for (const g of (d?.checkMenuMixGroupDetails ?? [])) {
        for (const c of (g?.checkMenuMixCheckDetails ?? [])) { const h = hourOf(c.timeOfSale ?? c.checkOpenTime); if (h !== null) { const x = hr(h); x.checks++; x.guests += num(c.guestCount); } }
        for (const it of (g?.checkMenuMixItemDetails ?? [])) {
          const part = num(it.parentLineNumber) > 0 && num(it.parentLineNumber) !== num(it.posLineNumber), name = String(it.recipeName || ("PLU " + it.pluNumber)).trim().slice(0, 120), k = (part ? "1" : "0") + name;
          let x = im.get(k); if (!x) im.set(k, x = { qty: 0, amount: 0 }); x.qty += num(it.posQuantity); x.amount += num(it.posValue);
          const h = hourOf(it.timeOfSale); if (h !== null) hr(h).amount += num(it.posValue);
        }
      }
      if (keepItems) for (const [k, x] of im) items.push({ location_code: code, day: iso, item: k.slice(1), part: k[0] === "1", qty: r2(x.qty), amount: r2(x.amount) });
      for (const [h, x] of hm) hours.push({ location_code: code, day: iso, hour: h, checks: x.checks, guests: x.guests, amount: r2(x.amount) });
      if (byDay && body.addons === true) try { addonRows.push(...addons(code, iso, r.rows)); } catch (e) { addonFault = "add-ons could not be worked out: " + String((e as Error).message).slice(0, 120); }
      if (byDay && body.addons === true) try { donutRows.push(donutHours(code, iso, r.rows)); } catch (e) { donutFault = "donut hours could not be worked out: " + String((e as Error).message).slice(0, 120); }
      got++; return 200;
    } else if (what === "labor") {
      const r = await g(`/timeclock/v1/getAllTimeClockEnhanced?locationCode=${L}&laborDate=${D}`);
      if (r.status === 404) { empty++; return 404; } if (r.status !== 200) { failed++; return r.status; }
      const p = rowsOf(r.j).flatMap((x: any) => x?.timeClockEnhancedDetailDetails ?? []), who = new Set(p.map((x: any) => String(x.employeeNumber)));
      labor.push({ location_code: code, day: iso, reg_hours: r2(p.reduce((t: number, x: any) => t + num(x.hoursRegAdjusted), 0)), ot_hours: r2(p.reduce((t: number, x: any) => t + num(x.hoursOtAdjusted), 0)), cost: r2(p.reduce((t: number, x: any) => t + num(x.valueAdjusted), 0)), people: who.size, punches: p.length, open_punches: p.filter((x: any) => !x.clockOut).length }); got++; return 200;
    } else if (what === "stock") {
      const r = await pages(`/inventory/currentinventory/v1/getCurrentInventoryByPage?locationCode=${L}`, size, cap);
      if (r.status === 404 && !r.rows.length) { empty++; return 404; } if (r.status !== 200 && !r.rows.length) { failed++; return r.status; }
      const seen = new Map<string, any>();
      for (const d of r.rows) for (const x of (d?.currentInventoryDetailDetails ?? (d?.productNumber ? [d] : []))) { const pn = String(x.productNumber ?? ""); if (!pn) continue; const e = seen.get(pn); if (e) { e.on_hand = r2(e.on_hand + num(x.onHandQuantity)); e.on_hand_value = r2(e.on_hand_value + num(x.onHandValue)); e.on_order = r2(e.on_order + num(x.vendorOrderQuantity)); } else seen.set(pn, { location_code: code, product_number: pn, product: x.productName ?? null, category: x.categoryName ?? null, unit: x.inventoryUnit ?? null, unit_price: num(x.unitPrice), on_hand: num(x.onHandQuantity), on_hand_value: num(x.onHandValue), on_order: num(x.vendorOrderQuantity), loaded_at: stamp }); }
      stock.push(...seen.values()); got++; return 200;
    } else { failed++; return 0; }
  };

  if (byDay) {   // a chosen day or run of days: gentle, one request at a time, noted as it goes so it can be continued
    const isDay = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"));
    if (!isDay(body.day) || (body.to !== undefined && body.to !== null && !isDay(body.to))) return Response.json({ ok: false, why: "day and to must look like 2025-07-01" });
    if (!["sales", "labor", "items"].includes(what)) return Response.json({ ok: false, why: "a chosen day works for sales, labor and items" });
    const t0 = Date.now(), pause = Math.max(Number(body.pause) || 1050, 1000), budget = Math.min(Math.max(Number(body.seconds) || (what === "items" ? 45 : 100), 10), 120) * 1000, every = what === "items" ? 3 : 20;
    const a = Date.parse(body.day + "T00:00:00Z"), b = Date.parse(String(body.to ?? body.day) + "T00:00:00Z"), step = b >= a ? 86400000 : -86400000, days: string[] = [];
    for (let t = a; step > 0 ? t <= b : t >= b; t += step) { days.push(new Date(t).toISOString().slice(0, 10)); if (days.length >= 31) break; }
    const today = now.toISOString().slice(0, 10); if (days.some((d) => d >= today || d < "2015-01-01")) return Response.json({ ok: false, why: "days must be before today" });
    const rest = env("SUPABASE_URL") + "/rest/v1/", auth = { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") };
    const lr = await fetch(rest + "ct_locations?select=code,active&code=neq.000000&order=code", { headers: auth }); if (!lr.ok) return Response.json({ ok: false, why: "the store list could not be read" });
    const ours: { code: string; active: boolean }[] = await lr.json(), want = Array.isArray(body.stores) ? new Set(body.stores.map(String)) : null;
    const list = ours.filter((s) => want ? want.has(s.code) : (s.active || body.closed === true)).map((s) => s.code);   // only ever our own stores
    const f0 = Math.max(Number(body.from) || 0, 0), slice = list.slice(f0, f0 + Math.min(Math.max(Number(body.count) || 200, 1), 200));
    const seen = new Set<string>(); let logOk = true;
    const noted = what === "items" && body.only === "hours" ? "hours" : what, covers = noted === "hours" ? "in.(hours,items)" : "eq." + noted;
    const lo = days.reduce((x, y) => x < y ? x : y), hi = days.reduce((x, y) => x > y ? x : y);
    for (let off = 0; off < 20000; off += 1000) {
      const r = await fetch(`${rest}ct_history_log?select=day,location_code&what=${covers}&day=gte.${lo}&day=lte.${hi}&status=in.(200,404)&order=day,location_code&limit=1000&offset=${off}`, { headers: auth });
      if (!r.ok) { logOk = false; break; } const rows: any[] = await r.json(); if (body.again !== true) for (const x of rows) seen.add(x.day + "|" + x.location_code); if (rows.length < 1000) break;
    }
    const pairs: [string, string][] = []; for (const d of days) for (const c of slice) if (!seen.has(d + "|" + c)) pairs.push([d, c]);
    const skipped = days.length * slice.length - pairs.length, log: any[] = [], keepItems = body.only !== "hours";
    const gentle = async (path: string) => { if (calls > 0) await new Promise((ok) => setTimeout(ok, pause)); return get(path); };
    const flush = async () => {
      if (sales.length) await db("ct_sales_day?on_conflict=location_code,day", sales.splice(0));
      if (hours.length) await db("ct_hours_day?on_conflict=location_code,day,hour", hours.splice(0));
      if (items.length) await db("ct_items_day?on_conflict=location_code,day,item,part", items.splice(0));
      if (labor.length) await db("ct_labor_day?on_conflict=location_code,day", labor.splice(0));
      if (log.length && logOk) await db("ct_history_log?on_conflict=what,day,location_code", log.splice(0));
      if (addonRows.length) try { const n = addonRows.length; await db("ct_addons_hour?on_conflict=location_code,day,hour,way", addonRows.splice(0)); addonKept += n; } catch (e) { addonFault = String((e as Error).message).slice(0, 120); }
      if (donutRows.length) try { const n = donutRows.length; await db("ct_donut_hours?on_conflict=location_code,day", donutRows.splice(0)); donutKept += n; } catch (e) { donutFault = String((e as Error).message).slice(0, 120); }
    };
    let asked = 0, settled = 0, run = 0, stopped = "";
    for (const [d, c] of pairs) {
      if (Date.now() - t0 > budget) { stopped = "time"; break; }
      const st = await one(c, dmy(new Date(d + "T00:00:00Z")), d, gentle, keepItems); asked++;
      if (limited) { stopped = "Crunchtime asked for fewer requests"; break; }
      log.push({ what: noted, day: d, location_code: c, status: st, asked_at: stamp });
      if (body.strict === true && st !== 200 && st !== 404) { stopped = st === 0 ? "no answer" : "refused: " + st; break; }   // the slow history load: the first refusal ends it
      if (st === 200 || st === 404) { settled++; run = 0; } else if (++run >= 4) { stopped = "four errors in a row"; break; }
      if (asked % every === 0) await flush();
    }
    await flush();
    if (asked) await db("ct_pulls", { what, day: days[0], asked, got, empty, failed, note: "history " + days[0] + (days.length > 1 ? " to " + days[days.length - 1] : "") + (stopped && stopped !== "time" ? "; stopped: " + stopped : "") }, "return=minimal");
    return Response.json({ ok: true, what, mode: "day", noted_as: noted, day: days[0], to: days[days.length - 1], stores: slice.length, asked, got, empty, failed, skipped, left: pairs.length - settled, limited, stopped: stopped || null, noted: logOk, calls, statuses, said, ms: Date.now() - t0, ...(body.addons === true ? { addons: { rows: addonKept, fault: addonFault || null }, donuts: { days: donutKept, fault: donutFault || null } } : {}) });
  }

  const wide = what === "items" ? 3 : 5;
  for (let i = 0; i < todo.length; i += wide) { await Promise.all(todo.slice(i, i + wide).map((s) => one(s.code, D, iso))); if (limited) break; await new Promise((ok) => setTimeout(ok, 350)); }
  if (sales.length) await db("ct_sales_day?on_conflict=location_code,day", sales);
  if (items.length) await db("ct_items_day?on_conflict=location_code,day,item,part", items);
  if (hours.length) await db("ct_hours_day?on_conflict=location_code,day,hour", hours);
  if (labor.length) await db("ct_labor_day?on_conflict=location_code,day", labor);
  if (stock.length) await db("ct_stock?on_conflict=location_code,product_number", stock);
  return note(todo.length, got, empty, failed);
  } catch (e) { return Response.json({ ok: false, why: String((e as Error).message).slice(0, 200) }); }
});
