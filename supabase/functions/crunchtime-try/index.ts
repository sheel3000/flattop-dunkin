// Tries Crunchtime GET feeds and says what each answers: status, row count and field names with types (no values).
// With keep: "label", the rows of every page asked for are stored as they came in raw_pulls (site crunchtime, what label),
// minus fields that name a person. GET only; an address holding "save" is refused.
// Body: { tries: [{ label, path, pages }], keep, wide (true: a longer list of field names) }. {L} in a path is replaced by each store code in stores: [..] (at most 12).
// Gentle: one request to Crunchtime at a time, with over a second before each one after the first; it stops at once on a 429.
// Only our own stores: store codes that are not in ct_locations are dropped, and feeds that are kept by store (orders, receipts,
// sales, checks, time clock, stock, forecasts) are refused unless the address asks for one store with locationCode={L}: without a
// store those feeds answer for every store on the Crunchtime site, most of them not ours. The vendor price feed is refused.
// The gate. The caller shows a word in the header x-night-gate; the database says whether it is the right one (night_gate_ok,
// service only). The word lives in the vault: it is not in this file and is never compared here. Anything but a plain "true"
// from the database, an error included, means no.
async function gateOk(req: Request): Promise<boolean> {
  const w = req.headers.get("x-night-gate") ?? ""; if (w.length < 40 || w.length > 200) return false;
  try {
    const key = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim(), url = (Deno.env.get("SUPABASE_URL") ?? "").trim();
    const r = await fetch(url + "/rest/v1/rpc/night_gate_ok", { method: "POST", headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify({ p_word: w }), signal: AbortSignal.timeout(10000) });
    return r.ok && (await r.json()) === true;
  } catch { return false; }
}
const HOST = "https://webservices.net-chef.com";
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const PERSON = /user|employee|email|phone|ssn|birth|firstname|lastname|address1|contact|buyer|driver|signature|by$/i;
const BY_STORE = /purchaseorder|confirmreceipt|salesmix|checkmenumix|timeclock|inventory|forecast|commissary|customerorder|vendorpayment|schedule/i;
const NEVER = /vendorproductpricing/i;
function rowsOf(j: any): any[] { if (Array.isArray(j)) return j; if (j && typeof j === "object") for (const k of Object.keys(j)) if (Array.isArray(j[k])) return j[k]; return []; }
function shape(v: any, d = 0): any { if (v === null) return "null"; if (Array.isArray(v)) return v.length ? [shape(v[0], d + 1)] : "[]"; if (typeof v === "object") { if (d >= 4) return "{...}"; const o: any = {}; for (const k of Object.keys(v).slice(0, 160)) o[k] = shape(v[k], d + 1); return o; } return typeof v; }
function slim(v: any): any { if (Array.isArray(v)) return v.map(slim); if (v && typeof v === "object") { const o: any = {}; for (const k of Object.keys(v)) if (!PERSON.test(k) && v[k] !== null) o[k] = slim(v[k]); return o; } return v; }
Deno.serve(async (req: Request) => {
  if (!(await gateOk(req))) return new Response("no", { status: 401 });
  try {
    const headers = { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" };
    const body = await req.json().catch(() => ({})) as any, keep = /^[a-z_]{3,30}$/.test(String(body.keep ?? "")) ? String(body.keep) : "";
    const asked: string[] = (Array.isArray(body.stores) ? body.stores : []).map(String).filter((s: string) => /^\d{4,8}$/.test(s)).slice(0, 12);
    const skey = env("SUPABASE_SERVICE_ROLE_KEY"), lr = await fetch(env("SUPABASE_URL") + "/rest/v1/ct_locations?select=code&code=neq.000000", { headers: { apikey: skey, authorization: "Bearer " + skey } });
    if (!lr.ok) return Response.json({ ok: false, why: "the store list could not be read" });
    const ours = new Set<string>((await lr.json()).map((x: any) => String(x.code))), stores = asked.filter((s) => ours.has(s));
    const out: any[] = [], kept: any[] = [], t0 = Date.now(); let limited = false, made = 0, stopped = "";
    const wait = async () => { if (made++ > 0) await new Promise((ok) => setTimeout(ok, 1050)); };
    for (const t of (Array.isArray(body.tries) ? body.tries : []).slice(0, 12)) {
      const base = String(t.path ?? ""), pages = Math.min(Math.max(Number(t.pages) || 1, 1), 40);
      if (!base.startsWith("/") || /save|delete|post\b/i.test(base.split("?")[0])) { out.push({ label: t.label, refused: true }); continue; }
      if (NEVER.test(base.split("?")[0]) || (BY_STORE.test(base.split("?")[0]) && !/[?&]locationCode=\{L\}(&|$)/.test(base))) { out.push({ label: t.label, refused: true, why: "this feed is only asked one of our stores at a time: put locationCode={L} in the address" }); continue; }
      for (const L of (base.includes("{L}") ? stores : [""])) {
        const path0 = base.replaceAll("{L}", encodeURIComponent(L)); let rows = 0, status = 0, said = "", shp: any = null, n = 0;
        for (let p = 1; p <= pages; p++) {
          const path = pages > 1 || /ByPage/.test(path0) ? path0 + (path0.includes("?") ? "&" : "?") + "pageSize=100&pageNumber=" + p : path0;
          if (Date.now() - t0 > 110000) { stopped = "time"; break; }
          await wait();
          let r: Response; try { r = await fetch(HOST + path, { method: "GET", headers, signal: AbortSignal.timeout(60000) }); } catch (e) { said = String((e as Error).name); break; }
          const text = await r.text(); status = r.status; n++; let j: any = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
          if (r.status === 429) { limited = true; break; }
          if (r.status !== 200) { said = text.replace(/\d{5,}/g, "#").slice(0, 200); break; }
          const list = rowsOf(j); rows += list.length; if (!shp && list[0]) shp = shape(list[0]);
          if (keep && list.length) kept.push({ label: t.label, store: L || null, page: p, rows: slim(list) });
          if (!j?.hasNext) break;
        }
        out.push({ label: t.label, store: L || undefined, status, calls: n, rows, said: said || undefined, shape: shp ? JSON.stringify(shp).slice(0, body.wide === true ? 9000 : 1800) : null });
        if (limited || stopped) break;
      }
      if (limited || stopped) break;
    }
    let saved: string | null = null;
    if (keep && kept.length) { const key = env("SUPABASE_SERVICE_ROLE_KEY"); const w = await fetch(env("SUPABASE_URL") + "/rest/v1/raw_pulls", { method: "POST", headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json", prefer: "return=minimal" }, body: JSON.stringify({ site: "crunchtime", what: keep, body: { sets: kept } }) }); saved = w.ok ? keep : "not saved: database said " + w.status; }
    return Response.json({ ok: true, limited, stopped: stopped || null, calls: made, saved, out });
  } catch (e) { return Response.json({ ok: false, why: String((e as Error).message).slice(0, 200) }); }
});
