// More reads from Crunchtime into the dunkin database. GET only.
// { what: "detail", back, from, count }: the sales mix with its detail lines for each store and day: sales by part of the day,
//   payment types, comps and discounts, paid outs, by account. Into ct_mix_detail.
// { what: "orders", from, count, minutes }: orders asked ONE STORE AT A TIME (the feed without a store answers for stores that are
//   not ours). Into ct_orders. No person fields are kept.
//
// A chosen day or run of days (for loading history), for what: "detail" only:
//   { what: "detail", day: "2025-07-01", to: "2025-07-31" (optional; may be earlier than day; at most 31 days a request),
//     stores: ["code", ..] (optional; only stores in ct_locations are ever asked), closed: true (also stores no longer open),
//     again: true, pause: ms between requests (1000 or more; default 1050), seconds: how long one request may work (default 80) }
//   Gentle on purpose: ONE request to Crunchtime at a time with a pause before each; it stops at once on a 429 and after four
//   errors in a row. It walks one store through its days before the next store, because Crunchtime answers an old day slowly
//   the first time (up to 30 seconds) and the days next to it much faster. Each store and day asked is noted in ct_history_log
//   (what "detail"), so the same request can be sent again until the answer says left: 0. "back" works as before.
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
    const one = async (code: string, D: string, iso: string, g = get): Promise<number> => {
      const L = encodeURIComponent(code);
      if (what === "detail") {
        const r = await g(`/salesmix/v1/getSalesMixByPage?locationCode=${L}&transactionDate=${D}&pageSize=50&includeDetails=true&posNumber=1`);
        if (r.status === 404) { empty++; return 404; } if (r.status !== 200) { failed++; return r.status; }
        const m = new Map<string, number>();
        for (const x of rowsOf(r.j)) for (const d of (x?.salesMixDetailDetails ?? [])) { const k = [num(d.daypartCode), num(d.type), String(d.glNumber ?? "")].join("|"); m.set(k, (m.get(k) ?? 0) + num(d.glValue)); }
        for (const [k, v] of m) { const [dp, kind, gl] = k.split("|"); detail.push({ location_code: code, day: iso, daypart: Number(dp), kind: Number(kind), gl, amount: r2(v) }); }
        got++; return 200;
      } else if (what === "orders") {
        const mins = Math.min(Math.max(Number(body.minutes) || 10000, 60), 10079);
        const r = await pages(`/purchaseorder/v1/getPurchaseOrdersByPage?locationCode=${L}&minutesSinceUpdate=${mins}`, 6);
        if (r.status === 404 && !r.rows.length) { empty++; return 404; } if (r.status !== 200 && !r.rows.length) { failed++; return r.status; }
        for (const o of r.rows) { if (String(o.locationCode) !== code) continue; orders.push({ id: code + ":" + String(o.transactionNumber ?? o.referenceNumber ?? ""), location_code: code, vendor_code: o.vendorCode ?? null, status: Number.isFinite(Number(o.status)) ? Number(o.status) : null, total: num(o.invoiceTotal), order_type: o.orderType ?? null, auto: o.autoOrderFlag === true, e_invoice: o.electronicInvoiceFlag === true, created: isoDay(o.createDate), expected: isoDay(o.expectedDeliveryDate), delivered: isoDay(o.actualDeliveryDate), invoice_date: isoDay(o.invoiceDate), loaded_at: stamp }); }
        got++; return 200;
      } else { failed++; return 0; }
    };

    if (body.day !== undefined && body.day !== null) {   // a chosen day or run of days: gentle, one request at a time, noted as it goes
      const isDay = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"));
      if (!isDay(body.day) || (body.to !== undefined && body.to !== null && !isDay(body.to))) return Response.json({ ok: false, why: "day and to must look like 2025-07-01" });
      if (what !== "detail") return Response.json({ ok: false, why: "a chosen day works for detail" });
      const t0 = Date.now(), pause = Math.max(Number(body.pause) || 1050, 1000), budget = Math.min(Math.max(Number(body.seconds) || 80, 10), 120) * 1000;
      const a = Date.parse(body.day + "T00:00:00Z"), b = Date.parse(String(body.to ?? body.day) + "T00:00:00Z"), step = b >= a ? 86400000 : -86400000, days: string[] = [];
      for (let t = a; step > 0 ? t <= b : t >= b; t += step) { days.push(new Date(t).toISOString().slice(0, 10)); if (days.length >= 31) break; }
      const today = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10); if (days.some((d) => d >= today || d < "2015-01-01")) return Response.json({ ok: false, why: "days must be before today" });
      const rest = env("SUPABASE_URL") + "/rest/v1/";
      const lr = await fetch(rest + "ct_locations?select=code,active&code=neq.000000&order=code", { headers: head() }); if (!lr.ok) return Response.json({ ok: false, why: "the store list could not be read" });
      const ours: { code: string; active: boolean }[] = await lr.json(), want = Array.isArray(body.stores) ? new Set(body.stores.map(String)) : null;
      const list = ours.filter((s) => want ? want.has(s.code) : (s.active || body.closed === true)).map((s) => s.code);   // only ever our own stores
      const f0 = Math.max(Number(body.from) || 0, 0), slice = list.slice(f0, f0 + Math.min(Math.max(Number(body.count) || 200, 1), 200));
      const seen = new Set<string>(); let logOk = true;
      const lo = days.reduce((x, y) => x < y ? x : y), hi = days.reduce((x, y) => x > y ? x : y);
      for (let off = 0; off < 20000; off += 1000) {
        const r = await fetch(`${rest}ct_history_log?select=day,location_code&what=eq.detail&day=gte.${lo}&day=lte.${hi}&status=in.(200,404)&order=day,location_code&limit=1000&offset=${off}`, { headers: head() });
        if (!r.ok) { logOk = false; break; } const rows: any[] = await r.json(); if (body.again !== true) for (const x of rows) seen.add(x.day + "|" + x.location_code); if (rows.length < 1000) break;
      }
      const pairs: [string, string][] = []; for (const c of slice) for (const d of days) if (!seen.has(d + "|" + c)) pairs.push([d, c]);   // store by store
      const skipped = days.length * slice.length - pairs.length, log: any[] = [];
      const gentle = async (path: string) => { if (calls > 0) await new Promise((ok) => setTimeout(ok, pause)); return get(path); };
      const flush = async () => {
        if (detail.length) await db("ct_mix_detail?on_conflict=location_code,day,daypart,kind,gl", detail.splice(0));
        if (log.length && logOk) await db("ct_history_log?on_conflict=what,day,location_code", log.splice(0));
      };
      let asked = 0, settled = 0, run = 0, stopped = "";
      for (const [d, c] of pairs) {
        if (Date.now() - t0 > budget) { stopped = "time"; break; }
        const st = await one(c, dmy(new Date(d + "T00:00:00Z")), d, gentle); asked++;
        if (limited) { stopped = "Crunchtime asked for fewer requests"; break; }
        log.push({ what: "detail", day: d, location_code: c, status: st, asked_at: stamp });
        if (st === 200 || st === 404) { settled++; run = 0; } else if (++run >= 4) { stopped = "four errors in a row"; break; }
        if (asked % 10 === 0) await flush();
      }
      await flush();
      if (asked) await db("ct_pulls", [{ what: "more:detail", day: days[0], asked, got, empty, failed, note: "history " + days[0] + (days.length > 1 ? " to " + days[days.length - 1] : "") + (stopped && stopped !== "time" ? "; stopped: " + stopped : "") }], "return=minimal");
      return Response.json({ ok: true, what, mode: "day", day: days[0], to: days[days.length - 1], stores: slice.length, asked, got, empty, failed, skipped, left: pairs.length - settled, limited, stopped: stopped || null, noted: logOk, calls, statuses, said, ms: Date.now() - t0 });
    }

    for (let i = 0; i < todo.length; i += 5) { await Promise.all(todo.slice(i, i + 5).map((s) => one(s.code, D, iso))); if (limited) break; await new Promise((ok) => setTimeout(ok, 350)); }
    if (detail.length) await db("ct_mix_detail?on_conflict=location_code,day,daypart,kind,gl", detail);
    const seen = new Map<string, any>(); for (const o of orders) seen.set(o.id, o);
    if (seen.size) await db("ct_orders?on_conflict=id", [...seen.values()]);
    await db("ct_pulls", [{ what: "more:" + what, day: iso, asked: todo.length, got, empty, failed, note: limited ? "stopped: Crunchtime asked for fewer requests" : null }], "return=minimal");
    return Response.json({ ok: true, what, day: iso, asked: todo.length, got, empty, failed, limited, calls, statuses, said, rows: detail.length + seen.size });
  } catch (e) { return Response.json({ ok: false, why: String((e as Error).message).slice(0, 200) }); }
});
