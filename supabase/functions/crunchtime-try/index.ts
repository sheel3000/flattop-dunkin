// Tries Crunchtime GET feeds and says what each answers: status, row count and field names with types (no values).
// With keep: "label", the rows of every page asked for are stored as they came in raw_pulls (site crunchtime, what label),
// minus fields that name a person. GET only; an address holding "save" is refused.
// Body: { tries: [{ label, path, pages }], keep }. {L} in a path is replaced by each store code in stores: [..] (at most 12).
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word while this is being tried, not a credential
const HOST = "https://webservices.net-chef.com";
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const PERSON = /user|employee|email|phone|ssn|birth|firstname|lastname|address1|contact/i;
function rowsOf(j: any): any[] { if (Array.isArray(j)) return j; if (j && typeof j === "object") for (const k of Object.keys(j)) if (Array.isArray(j[k])) return j[k]; return []; }
function shape(v: any, d = 0): any { if (v === null) return "null"; if (Array.isArray(v)) return v.length ? [shape(v[0], d + 1)] : "[]"; if (typeof v === "object") { if (d >= 4) return "{...}"; const o: any = {}; for (const k of Object.keys(v).slice(0, 70)) o[k] = shape(v[k], d + 1); return o; } return typeof v; }
function slim(v: any): any { if (Array.isArray(v)) return v.map(slim); if (v && typeof v === "object") { const o: any = {}; for (const k of Object.keys(v)) if (!PERSON.test(k) && v[k] !== null) o[k] = slim(v[k]); return o; } return v; }
Deno.serve(async (req: Request) => {
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  try {
    const headers = { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" };
    const body = await req.json().catch(() => ({})) as any, keep = /^[a-z_]{3,30}$/.test(String(body.keep ?? "")) ? String(body.keep) : "";
    const stores: string[] = (Array.isArray(body.stores) ? body.stores : []).map(String).filter((s: string) => /^\d{4,8}$/.test(s)).slice(0, 12);
    const out: any[] = [], kept: any[] = []; let limited = false;
    for (const t of (Array.isArray(body.tries) ? body.tries : []).slice(0, 12)) {
      const base = String(t.path ?? ""), pages = Math.min(Math.max(Number(t.pages) || 1, 1), 40);
      if (!base.startsWith("/") || /save|delete|post\b/i.test(base.split("?")[0])) { out.push({ label: t.label, refused: true }); continue; }
      for (const L of (base.includes("{L}") ? stores : [""])) {
        const path0 = base.replaceAll("{L}", encodeURIComponent(L)); let rows = 0, status = 0, said = "", shp: any = null, n = 0;
        for (let p = 1; p <= pages; p++) {
          const path = pages > 1 || /ByPage/.test(path0) ? path0 + (path0.includes("?") ? "&" : "?") + "pageSize=100&pageNumber=" + p : path0;
          let r: Response; try { r = await fetch(HOST + path, { method: "GET", headers, signal: AbortSignal.timeout(60000) }); } catch (e) { said = String((e as Error).name); break; }
          const text = await r.text(); status = r.status; n++; let j: any = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
          if (r.status === 429) { limited = true; break; }
          if (r.status !== 200) { said = text.replace(/\d{5,}/g, "#").slice(0, 200); break; }
          const list = rowsOf(j); rows += list.length; if (!shp && list[0]) shp = shape(list[0]);
          if (keep && list.length) kept.push({ label: t.label, store: L || null, page: p, rows: slim(list) });
          if (!j?.hasNext) break;
        }
        out.push({ label: t.label, store: L || undefined, status, calls: n, rows, said: said || undefined, shape: shp ? JSON.stringify(shp).slice(0, 1800) : null });
        if (limited) break; await new Promise((ok) => setTimeout(ok, 300));
      }
      if (limited) break;
    }
    let saved: string | null = null;
    if (keep && kept.length) { const key = env("SUPABASE_SERVICE_ROLE_KEY"); const w = await fetch(env("SUPABASE_URL") + "/rest/v1/raw_pulls", { method: "POST", headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json", prefer: "return=minimal" }, body: JSON.stringify({ site: "crunchtime", what: keep, body: { sets: kept } }) }); saved = w.ok ? keep : "not saved: database said " + w.status; }
    return Response.json({ ok: true, limited, saved, out });
  } catch (e) { return Response.json({ ok: false, why: String((e as Error).message).slice(0, 200) }); }
});

