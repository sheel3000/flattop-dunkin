// Reads Crunchtime's list of accounts (number and description) into ct_gl, so account numbers can be shown with their names. GET only.
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word while this is being tried, not a credential
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
Deno.serve(async (req: Request) => {
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  try {
    const r = await fetch("https://webservices.net-chef.com/generalledger/v1/getAllGeneralLedgers", { method: "GET", headers: { authenticationtoken: env("CRUNCHTIME_TOKEN"), sitename: env("CRUNCHTIME_SITE"), userid: env("CRUNCHTIME_USER"), password: env("CRUNCHTIME_PASSWORD"), accept: "application/json" }, signal: AbortSignal.timeout(60000) });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not JSON */ }
    if (r.status !== 200 || !Array.isArray(j)) return Response.json({ ok: false, status: r.status, said: t.replace(/\d{5,}/g, "#").slice(0, 240) });
    const seen = new Map<string, any>(); for (const g of j) { const code = String(g.glNumber ?? "").trim(); if (code) seen.set(code, { code, name: String(g.glDescription ?? "").trim().slice(0, 80) || null, loaded_at: new Date().toISOString() }); }
    const rows = [...seen.values()], key = env("SUPABASE_SERVICE_ROLE_KEY");
    for (let i = 0; i < rows.length; i += 1000) { const w = await fetch(env("SUPABASE_URL") + "/rest/v1/ct_gl?on_conflict=code", { method: "POST", headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json", prefer: "resolution=merge-duplicates" }, body: JSON.stringify(rows.slice(i, i + 1000)) }); if (!w.ok) return Response.json({ ok: false, why: "database said " + w.status }); }
    return Response.json({ ok: true, accounts: rows.length });
  } catch (e) { return Response.json({ ok: false, why: String((e as Error).message).slice(0, 200) }); }
});

