// More reads from Crunchtime into the dunkin database. GET only.
// { what: "detail", back, from, count }: the sales mix with its detail lines for each store and day: sales by part of the day,
//   payment types, comps and discounts, paid outs, by account. Into ct_mix_detail.
// { what: "orders", from, count, minutes }: orders asked ONE STORE AT A TIME (the feed without a store answers for stores that are
//   not ours). Into ct_orders. No person fields are kept.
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
const head = () => ({ apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json" });
async function db(path: string, rows: unknown[], prefer = "resolution=merge-duplicates") {
  for (let i = 0; i < rows.length; i += 1000) { const r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { method: "POST", headers: { ...head(), prefer }, body: JSON.stringify(rows.slice(i, i + 1000)) }); if (!r.ok) throw new Error("database said " + r.status + " for " + path.split("?")[0]); }
}
Deno.serve(async (req: Request) => {
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  try {
    const headers = { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" };
    let calls = 0, limited = 0, said = ""; const statuses: Record<string, number> = {};
    const get = async (path: string) => { calls++; try { const r = await fetch(HOST + path, { method: "GET", headers, signal: AbortSignal.timeout(60000) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not JSON */ } if (r.status === 429) limited++; statuses[r.status] = (statuses[r.status] || 0) + 1; if (r.status >= 400 && r.status !== 404 && !said) said = t.replace(/\d{5,}/g, "#").slice(0, 240); return { status: r.status, j }; } catch (e) { statuses[0] = (statuses[0] || 0) + 1; if (!said) said = String((e as Error).name); return { status: 0, j: null }; } };
    const pages = async (path: string, cap: number) => { const out: any[] = []; let status = 0; for (let p = 1; p <= cap; p++) { const r = await get(`${path}&pageSize=100&pageNumber=${p}`); status = r.status; if (r.status !== 200) break; out.push(...rowsOf(r.j)); if (!r.j?.hasNext) break; } return { status, rows: out }; };
    const body = await req.json().catch(() => ({})) as any, what = String(body.what || "detail"), back = Math.min(Math.max(Number(body.back) || 1, 1), 14);
    const day = new Date(Date.now() - 6 * 3600000 - 86400000 * back), D = dmy(day), iso = day.toISOString().slice(0, 10), stamp = new Date().toISOString();
    const sr = await fetch(env("SUPABASE_URL") + "/rest/v1/ct_locations?select=code&active=is.true&code=neq.000000&order=code", { headers: head() });
    const stores: { code: string }[] = await sr.json(), from = Math.max(Number(body.from) || 0, 0), todo = stores.slice(from, from + Math.min(Math.max(Number(body.count) || 200, 1), 200));
    let got = 0, empty = 0, failed = 0; const detail: any[] = [], orders: any[] = [];
    const one = async (code: string) => {
      const L = encodeURIComponent(code);
      if (what === "detail") {
        const r = await get(`/salesmix/v1/getSalesMixByPage?locationCode=${L}&transactionDate=${D}&pageSize=50&includeDetails=true&posNumber=1`);
        if (r.status === 404) { empty++; return; } if (r.status !== 200) { failed++; return; }
        const m = new Map<string, number>();
        for (const x of rowsOf(r.j)) for (const d of (x?.salesMixDetailDetails ?? [])) { const k = [num(d.daypartCode), num(d.type), String(d.glNumber ?? "")].join("|"); m.set(k, (m.get(k) ?? 0) + num(d.glValue)); }
        for (const [k, v] of m) { const [dp, kind, gl] = k.split("|"); detail.push({ location_code: code, day: iso, daypart: Number(dp), kind: Number(kind), gl, amount: r2(v) }); }
        got++;
      } else if (what === "orders") {
        const mins = Math.min(Math.max(Number(body.minutes) || 10000, 60), 10079);
        const r = await pages(`/purchaseorder/v1/getPurchaseOrdersByPage?locationCode=${L}&minutesSinceUpdate=${mins}`, 6);
        if (r.status === 404 && !r.rows.length) { empty++; return; } if (r.status !== 200 && !r.rows.length) { failed++; return; }
        for (const o of r.rows) { if (String(o.locationCode) !== code) continue; orders.push({ id: code + ":" + String(o.transactionNumber ?? o.referenceNumber ?? ""), location_code: code, vendor_code: o.vendorCode ?? null, status: Number.isFinite(Number(o.status)) ? Number(o.status) : null, total: num(o.invoiceTotal), order_type: o.orderType ?? null, auto: o.autoOrderFlag === true, e_invoice: o.electronicInvoiceFlag === true, created: isoDay(o.createDate), expected: isoDay(o.expectedDeliveryDate), delivered: isoDay(o.actualDeliveryDate), invoice_date: isoDay(o.invoiceDate), loaded_at: stamp }); }
        got++;
      } else failed++;
    };
    for (let i = 0; i < todo.length; i += 5) { await Promise.all(todo.slice(i, i + 5).map((s) => one(s.code))); if (limited) break; await new Promise((ok) => setTimeout(ok, 350)); }
    if (detail.length) await db("ct_mix_detail?on_conflict=location_code,day,daypart,kind,gl", detail);
    const seen = new Map<string, any>(); for (const o of orders) seen.set(o.id, o);
    if (seen.size) await db("ct_orders?on_conflict=id", [...seen.values()]);
    await db("ct_pulls", [{ what: "more:" + what, day: iso, asked: todo.length, got, empty, failed, note: limited ? "stopped: Crunchtime asked for fewer requests" : null }], "return=minimal");
    return Response.json({ ok: true, what, day: iso, asked: todo.length, got, empty, failed, limited, calls, statuses, said, rows: detail.length + seen.size });
  } catch (e) { return Response.json({ ok: false, why: String((e as Error).message).slice(0, 200) }); }
});

