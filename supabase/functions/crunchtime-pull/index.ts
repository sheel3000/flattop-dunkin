// Reads from Crunchtime into the dunkin database. GET only: nothing is ever sent to Crunchtime but the question.
// Body: { what: "sales" | "items" | "labor" | "stock" | "orders" | "vendors", back: days back (default 1), from: first store, count: how many stores, size: page size }.
// Person fields (server ids, user names, employee numbers) are never kept: labor is stored as store totals only.
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word while this is being tried, not a credential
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
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  try {
  const headers = { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" };
  let calls = 0, limited = 0, said = ""; const statuses: Record<string, number> = {};
  const get = async (path: string) => { calls++; try { const r = await fetch(HOST + path, { method: "GET", headers, signal: AbortSignal.timeout(90000) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not JSON */ } if (r.status === 429) limited++; statuses[r.status] = (statuses[r.status] || 0) + 1; if (r.status >= 400 && r.status !== 404 && !said) said = t.replace(/\d{5,}/g, "#").slice(0, 240); return { status: r.status, j }; } catch (e) { statuses[0] = (statuses[0] || 0) + 1; if (!said) said = String((e as Error).name); return { status: 0, j: null }; } };
  // every page of a paged feed, up to a cap
  const pages = async (path: string, size: number, cap: number) => { const out: any[] = []; let status = 0; for (let p = 1; p <= cap; p++) { const r = await get(`${path}&pageSize=${size}&pageNumber=${p}`); status = r.status; if (r.status !== 200) break; out.push(...rowsOf(r.j)); if (!r.j?.hasNext) break; } return { status, rows: out }; };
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

  let stores: { code: string }[];
  if (what === "sales") {
    const loc = await get("/location/v1/getAllLocations"); if (loc.status !== 200) return Response.json({ ok: false, why: "the store list answered " + loc.status });
    const all = rowsOf(loc.j).map((l: any) => { const a = l?.locationNameAddressDetails?.[0] ?? {}; return { code: String(l.locationCode), name: a.locationName ?? null, city: a.city ?? null, state: a.stateProvince ?? null, active: /^(y|true|1)$/i.test(String(a.activeFlag)), loaded_at: stamp }; });
    await db("ct_locations?on_conflict=code", all); stores = all.filter((s) => s.active);
  } else {
    const r = await fetch(env("SUPABASE_URL") + "/rest/v1/ct_locations?select=code&active=is.true&order=code", { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY") } });
    stores = await r.json();
  }
  const from = Math.max(Number(body.from) || 0, 0), todo = stores.slice(from, from + Math.min(Math.max(Number(body.count) || 200, 1), 200));
  let got = 0, empty = 0, failed = 0; const sales: any[] = [], items: any[] = [], hours: any[] = [], labor: any[] = [], stock: any[] = [];
  const one = async (code: string) => {
    const L = encodeURIComponent(code);
    if (what === "sales") {
      const r = await get(`/salesmix/v1/getSalesMixByPage?locationCode=${L}&transactionDate=${D}&pageSize=50`);
      if (r.status === 404) { empty++; return; } if (r.status !== 200) { failed++; return; }
      const h = rowsOf(r.j).map((x: any) => x?.salesMixHeaderDetails ?? x).filter(Boolean), sum = (k: string) => h.reduce((t: number, x: any) => t + num(x[k]), 0);
      sales.push({ location_code: code, day: iso, net: sum("totalNetSales"), gross: sum("grossSales"), tax: sum("salesTax"), voids: sum("totalVoidedAmount"), void_count: sum("numberOfVoids"), comps: sum("complimentary"), paid_outs: sum("paidOuts"), deposits: sum("bankDeposits"), over_short: sum("overShort"), registers: h.length, loaded_at: stamp }); got++;
    } else if (what === "items") {
      const r = await pages(`/checkmenumix/v1/getCheckMenuMixByPage?locationCode=${L}&businessDate=${D}&includeDetails=true`, size, cap);
      if (r.status === 404 && !r.rows.length) { empty++; return; } if (r.status !== 200 && !r.rows.length) { failed++; return; }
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
      for (const [k, x] of im) items.push({ location_code: code, day: iso, item: k.slice(1), part: k[0] === "1", qty: r2(x.qty), amount: r2(x.amount) });
      for (const [h, x] of hm) hours.push({ location_code: code, day: iso, hour: h, checks: x.checks, guests: x.guests, amount: r2(x.amount) });
      got++;
    } else if (what === "labor") {
      const r = await get(`/timeclock/v1/getAllTimeClockEnhanced?locationCode=${L}&laborDate=${D}`);
      if (r.status === 404) { empty++; return; } if (r.status !== 200) { failed++; return; }
      const p = rowsOf(r.j).flatMap((x: any) => x?.timeClockEnhancedDetailDetails ?? []), who = new Set(p.map((x: any) => String(x.employeeNumber)));
      labor.push({ location_code: code, day: iso, reg_hours: r2(p.reduce((t: number, x: any) => t + num(x.hoursRegAdjusted), 0)), ot_hours: r2(p.reduce((t: number, x: any) => t + num(x.hoursOtAdjusted), 0)), cost: r2(p.reduce((t: number, x: any) => t + num(x.valueAdjusted), 0)), people: who.size, punches: p.length, open_punches: p.filter((x: any) => !x.clockOut).length }); got++;
    } else if (what === "stock") {
      const r = await pages(`/inventory/currentinventory/v1/getCurrentInventoryByPage?locationCode=${L}`, size, cap);
      if (r.status === 404 && !r.rows.length) { empty++; return; } if (r.status !== 200 && !r.rows.length) { failed++; return; }
      const seen = new Map<string, any>();
      for (const d of r.rows) for (const x of (d?.currentInventoryDetailDetails ?? (d?.productNumber ? [d] : []))) { const pn = String(x.productNumber ?? ""); if (!pn) continue; const e = seen.get(pn); if (e) { e.on_hand = r2(e.on_hand + num(x.onHandQuantity)); e.on_hand_value = r2(e.on_hand_value + num(x.onHandValue)); e.on_order = r2(e.on_order + num(x.vendorOrderQuantity)); } else seen.set(pn, { location_code: code, product_number: pn, product: x.productName ?? null, category: x.categoryName ?? null, unit: x.inventoryUnit ?? null, unit_price: num(x.unitPrice), on_hand: num(x.onHandQuantity), on_hand_value: num(x.onHandValue), on_order: num(x.vendorOrderQuantity), loaded_at: stamp }); }
      stock.push(...seen.values()); got++;
    } else failed++;
  };
  const wide = what === "items" ? 3 : 5;
  for (let i = 0; i < todo.length; i += wide) { await Promise.all(todo.slice(i, i + wide).map((s) => one(s.code))); if (limited) break; await new Promise((ok) => setTimeout(ok, 350)); }
  if (sales.length) await db("ct_sales_day?on_conflict=location_code,day", sales);
  if (items.length) await db("ct_items_day?on_conflict=location_code,day,item,part", items);
  if (hours.length) await db("ct_hours_day?on_conflict=location_code,day,hour", hours);
  if (labor.length) await db("ct_labor_day?on_conflict=location_code,day", labor);
  if (stock.length) await db("ct_stock?on_conflict=location_code,product_number", stock);
  return note(todo.length, got, empty, failed);
  } catch (e) { return Response.json({ ok: false, why: String((e as Error).message).slice(0, 200) }); }
});

