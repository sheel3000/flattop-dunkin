// A read-only look at what the Crunchtime key can open. GET only, one small call per feed, for one location and one day.
// Answers with shapes: status, how many rows, and the field names with their types. Never a value from a row, never a credential,
// never a person's name. The only values it reports are counts and a few settings words (active or not, register type).
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word for this test, not a credential
const HOST = "https://webservices.net-chef.com";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmy = (d: Date) => String(d.getUTCDate()).padStart(2, "0") + "-" + MON[d.getUTCMonth()] + "-" + String(d.getUTCFullYear()).slice(2);
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
function shape(v: any, depth = 0): any {
  if (v === null) return "null"; if (Array.isArray(v)) return v.length ? [shape(v[0], depth + 1)] : "[]";
  if (typeof v === "object") { if (depth >= 3) return "{...}"; const o: any = {}; for (const k of Object.keys(v).slice(0, 60)) o[k] = shape(v[k], depth + 1); return o; }
  return typeof v;
}
function rowsOf(j: any): any[] | null { if (Array.isArray(j)) return j; if (j && typeof j === "object") for (const k of Object.keys(j)) if (Array.isArray(j[k])) return j[k]; return null; }
const tally = (a: any[]) => { const o: Record<string, number> = {}; for (const x of a) { const k = String(x ?? "none").slice(0, 30); o[k] = (o[k] ?? 0) + 1; } return o; };
Deno.serve(async (req: Request) => {
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  const env = (k: string) => (Deno.env.get(k) ?? "").trim();
  const headers = { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" };
  const get = async (path: string) => { try { const r = await fetch(HOST + path, { method: "GET", headers, signal: AbortSignal.timeout(40000) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not JSON */ } return { status: r.status, j, len: t.length, msg: j && typeof j === "object" && !Array.isArray(j) && typeof j.message === "string" ? j.message.slice(0, 200) : r.status >= 400 && t.length < 300 && !/@/.test(t) ? t.slice(0, 200) : null }; } catch (e) { return { status: 0, j: null, len: 0, msg: String((e as Error).name) }; } };
  const body = await req.json().catch(() => ({})) as any;
  const loc0 = await get("/location/v1/getAllLocations"), locs = rowsOf(loc0.j) ?? [];
  const na = (l: any) => l?.locationNameAddressDetails?.[0] ?? {}, de = (l: any) => l?.locationDetailDetails?.[0] ?? {};
  const active = locs.filter((l: any) => /^(y|true|1)$/i.test(String(na(l).activeFlag)));
  const about = { locations: locs.length, active: tally(locs.map((l: any) => na(l).activeFlag)), states: tally(locs.map((l: any) => na(l).stateProvince)), register: tally(locs.map((l: any) => de(l).posType)), software: tally(locs.map((l: any) => de(l).software)), purchase_type: tally(locs.map((l: any) => de(l).purchaseType)), franchise_groups: new Set(locs.map((l: any) => String(na(l).franchiseCode ?? ""))).size, timezones: tally(locs.map((l: any) => de(l).timezone)) };
  const pool = (active.length ? active : locs).map((l: any) => String(l.locationCode));
  const now = new Date(), y = new Date(now.getTime() - 86400000 * (Number(body.back) || 1)), sun = new Date(y.getTime() - 86400000 * y.getUTCDay()), D = dmy(y);
  // find a location that has sales for the day: at most four tries, spread through the list
  const tries: any[] = []; let pick = pool[Number(body.n) || 0];
  if (typeof body.n !== "number") for (const i of [0, Math.floor(pool.length / 3), Math.floor(2 * pool.length / 3), pool.length - 1]) {
    const r = await get(`/salesmix/v1/getSalesMixByPage?locationCode=${encodeURIComponent(pool[i])}&transactionDate=${D}&pageSize=3`); tries.push({ place_in_list: i, status: r.status, msg: r.msg }); if (r.status === 200) { pick = pool[i]; break; } await new Promise((ok) => setTimeout(ok, 300));
  }
  const L = encodeURIComponent(pick ?? ""), wkEnd = new Date(sun.getTime() + 86400000 * 7), sat = new Date(sun.getTime() + 86400000 * 6);
  const feeds: [string, string][] = [
    ["sales mix", `/salesmix/v1/getSalesMixByPage?locationCode=${L}&transactionDate=${D}&pageSize=5`],
    ["sales mix, with detail", `/salesmix/v1/getSalesMixByPage?locationCode=${L}&transactionDate=${D}&pageSize=5&includeDetails=true&posNumber=1`],
    ["check menu mix", `/checkmenumix/v1/getCheckMenuMixByPage?locationCode=${L}&businessDate=${D}&pageSize=5&includeDetails=true`],
    ["current inventory", `/inventory/currentinventory/v1/getCurrentInventoryByPage?locationCode=${L}&pageSize=5`],
    ["physical inventory (last Sunday)", `/inventory/physicalinventorystandard/v1/getPhysicalInventoryStandardsByPage?locationCode=${L}&inventoryDate=${dmy(sun)}&pageSize=5`],
    ["purchase orders (changed in the last 7 days)", `/purchaseorder/v1/getPurchaseOrdersByPage?locationCode=${L}&minutesSinceUpdate=10000&pageSize=5`],
    ["purchase orders (any store, changed in the last day)", `/purchaseorder/v1/getPurchaseOrdersByPage?minutesSinceUpdate=1440&pageSize=5`],
    ["confirmed receipts", `/confirmreceiptstandard/v1/getConfirmReceiptsStandardByPage?locationCode=${L}&pageSize=5`],
    ["time clock", `/timeclock/v1/getAllTimeClockEnhanced?locationCode=${L}&laborDate=${D}`],
    ["schedules", `/employee/v1/getSchedules?locationCode=${L}&startDate=${ymd(new Date(sun.getTime() + 86400000))}`],
    ["daily sales forecast (week ending Sunday)", `/salesforecast/v1/daily/getSalesForecast?locationCode=${L}&weekEndingDate=${dmy(wkEnd)}`],
    ["daily sales forecast (week ending Saturday)", `/salesforecast/v1/daily/getSalesForecast?locationCode=${L}&weekEndingDate=${dmy(sat)}`],
  ];
  const out: any[] = [];
  for (const [feed, path] of feeds) {
    const r = await get(path), a = rowsOf(r.j);
    out.push({ feed, path: path.split("?")[0], status: r.status, rows: a ? a.length : null, top: r.j && !Array.isArray(r.j) && typeof r.j === "object" ? Object.keys(r.j).slice(0, 20) : null, shape: a && a[0] ? shape(a[0]) : r.j && !a ? shape(r.j) : null, chars: r.len, msg: r.msg });
    await new Promise((ok) => setTimeout(ok, 400));
  }
  return Response.json({ day: D, last_sunday: dmy(sun), about, sales_tries: tries, feeds: out });
});
