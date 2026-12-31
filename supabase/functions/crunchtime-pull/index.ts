// Reads the store list and one day's sales totals from Crunchtime into the dunkin database. GET only: nothing is ever sent to Crunchtime
// but the question. One call for the stores, then one small call a store for the day, five at a time.
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word while this is being tried, not a credential
const HOST = "https://webservices.net-chef.com";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmy = (d: Date) => String(d.getUTCDate()).padStart(2, "0") + "-" + MON[d.getUTCMonth()] + "-" + String(d.getUTCFullYear()).slice(2);
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
function rowsOf(j: any): any[] { if (Array.isArray(j)) return j; if (j && typeof j === "object") for (const k of Object.keys(j)) if (Array.isArray(j[k])) return j[k]; return []; }
async function db(path: string, body: unknown, prefer = "resolution=merge-duplicates") {
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { method: "POST", headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json", prefer }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("database said " + r.status);
}
Deno.serve(async (req: Request) => {
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  const headers = { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" };
  const get = async (path: string) => { try { const r = await fetch(HOST + path, { method: "GET", headers, signal: AbortSignal.timeout(30000) }); const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not JSON */ } return { status: r.status, j }; } catch { return { status: 0, j: null }; } };
  const body = await req.json().catch(() => ({})) as any, back = Math.min(Math.max(Number(body.back) || 1, 1), 14);
  const now = new Date(Date.now() - 6 * 3600000), day = new Date(now.getTime() - 86400000 * back), D = dmy(day), iso = day.toISOString().slice(0, 10);
  const loc = await get("/location/v1/getAllLocations");
  if (loc.status !== 200) return Response.json({ ok: false, why: "the store list answered " + loc.status });
  const stores = rowsOf(loc.j).map((l: any) => { const a = l?.locationNameAddressDetails?.[0] ?? {}; return { code: String(l.locationCode), name: a.locationName ?? null, city: a.city ?? null, state: a.stateProvince ?? null, active: /^(y|true|1)$/i.test(String(a.activeFlag)), loaded_at: new Date().toISOString() }; });
  await db("ct_locations?on_conflict=code", stores);
  const todo = stores.filter((s) => s.active), rows: any[] = []; let empty = 0, failed = 0, limited = 0;
  for (let i = 0; i < todo.length; i += 5) {
    await Promise.all(todo.slice(i, i + 5).map(async (s) => {
      const r = await get(`/salesmix/v1/getSalesMixByPage?locationCode=${encodeURIComponent(s.code)}&transactionDate=${D}&pageSize=50`);
      if (r.status === 404) { empty++; return; } if (r.status === 429) { limited++; failed++; return; } if (r.status !== 200) { failed++; return; }
      const h = rowsOf(r.j).map((x: any) => x?.salesMixHeaderDetails ?? x).filter(Boolean), sum = (k: string) => h.reduce((t: number, x: any) => t + num(x[k]), 0);
      rows.push({ location_code: s.code, day: iso, net: sum("totalNetSales"), gross: sum("grossSales"), tax: sum("salesTax"), voids: sum("totalVoidedAmount"), void_count: sum("numberOfVoids"), comps: sum("complimentary"), paid_outs: sum("paidOuts"), deposits: sum("bankDeposits"), over_short: sum("overShort"), registers: h.length, loaded_at: new Date().toISOString() });
    }));
    if (limited) break;   // Crunchtime said slow down: stop, don't push
    await new Promise((ok) => setTimeout(ok, 350));
  }
  if (rows.length) await db("ct_sales_day?on_conflict=location_code,day", rows);
  await db("ct_pulls", { day: iso, asked: todo.length, got: rows.length, empty, failed, note: limited ? "stopped: Crunchtime asked for fewer requests" : null }, "return=minimal");
  return Response.json({ ok: true, day: iso, stores: stores.length, active: todo.length, got: rows.length, empty, failed, limited });
});

