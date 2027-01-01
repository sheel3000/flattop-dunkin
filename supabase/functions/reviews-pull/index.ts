// Google reviews into the dunkin database: the newest 100 of each store whose turn it is, and Google's own rating and count.
// Opened only by the word in the vault (header x-night-gate, asked of night_gate_ok), so it is called through night_call(), by gr_nightly() or gr_read_now().
// Read through Monid (litescrape /google/reviews), $0.00015 a store. Only a Google place id is sent there. Nothing is ever posted to Google.
// Needs the function secret MONID_API_KEY. Without it: one line in gr_runs saying "no key", and nothing else happens.
// Body: { all: true } reads every open listing; otherwise the third whose turn it is (gr_due).
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MONID = "https://api.monid.ai/v1", PRICE = 0.00015, AT_ONCE = 8, STOP_AT = 120000;   // no new store is started after two minutes: the rest wait for the next reading
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const service = () => ({ apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json" });
async function rest(path: string, method: string, body: unknown, prefer = "return=representation") {
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { method, headers: { ...service(), prefer }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("database said " + r.status + " for " + path.split("?")[0]); const t = await r.text(); return t ? JSON.parse(t) : null;
}
const rpc = (fn: string, args: unknown) => rest("rpc/" + fn, "POST", args);
const int = (v: unknown) => (typeof v === "number" && isFinite(v) ? Math.round(v) : null);

class Stop extends Error {}   // something every later store would meet too: stop asking
async function ask(key: string, place: string) {
  const headers = { authorization: "Bearer " + key, "content-type": "application/json" };
  const res = await fetch(MONID + "/run", { method: "POST", headers, signal: AbortSignal.timeout(90000), body: JSON.stringify({ provider: "litescrape", endpoint: "/google/reviews", tag: "dunkin-reviews", maxCost: 0.001, input: { queryParams: { place_id: place, sort_by: "newestFirst", num: 100 } } }) });
  let run = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 402 || res.status === 403 || res.status === 429) throw new Stop("Monid said " + res.status);
  if (!res.ok) throw new Error("Monid said " + res.status);
  const id = run.runId;
  for (let i = 0; i < 20 && ["READY", "RUNNING"].includes(run.status); i++) { await sleep(2500); run = await (await fetch(MONID + "/runs/" + encodeURIComponent(id), { headers, signal: AbortSignal.timeout(30000) })).json(); }
  if (run.status === "BLOCKED") throw new Stop("Monid blocked the run: " + String(run.reason ?? "").slice(0, 80));
  if (run.status !== "COMPLETED") throw new Error("the run ended as " + run.status);
  const http = run.providerResponse?.httpStatus; if (http && (http < 200 || http > 299)) throw new Error("Google's page wasn't read (" + http + ")");
  if (!Array.isArray(run.output?.reviews)) throw new Error("the answer had no list of reviews");
  return { out: run.output, usd: Number(run.cost?.value ?? PRICE) || 0 };
}
/** One review in the shape gr_ingest() takes. Everything else in the answer (links to the reviewer, pictures, likes) is dropped */
export function one(r: any) {
  const d = r.response ?? {}, s = r.subratings ?? {}, x = r.extracted_snippet ?? {}, en = x.translated ?? null;
  return { id: r.review_id, stars: r.rating, body: en && x.original ? x.original : r.snippet ?? x.original ?? null, body_en: en, at: r.iso_date, edited: r.iso_date_of_last_edit ?? null, who: r.user?.name ?? null, link: r.link ?? null, photos: Array.isArray(r.images) ? r.images.length : 0,
    food: int(s.food), service: int(s.service), atmosphere: int(s.atmosphere), reply: d.snippet ?? null, reply_at: d.iso_date ?? null, reply_when: d.date ?? null };
}
export async function handle(req: Request): Promise<Response> {
  const word = req.headers.get("x-night-gate") ?? "";
  if (!word || (await rpc("night_gate_ok", { p_word: word }).catch(() => false)) !== true) return new Response("no", { status: 401 });
  const key = env("MONID_API_KEY"), now = () => new Date().toISOString();
  if (!key) { await rest("gr_runs", "POST", { status: "no key", finished_at: now(), note: "MONID_API_KEY is not in the function secrets" }, "return=minimal"); return Response.json({ ok: false, why: "no key" }); }
  const body = await req.json().catch(() => ({})), due = (await rpc("gr_due", { p_all: body?.all === true })) as { code: string; place_id: string }[];
  if (!due.length) return Response.json({ ok: true, did: "nothing", why: "no store is due" });
  const [run] = await rest("gr_runs", "POST", { status: "running", asked: due.length });
  const queue = due.slice(), t0 = Date.now(), errors: string[] = []; let got = 0, fresh = 0, replies = 0, gone = 0, usd = 0, stopped = "";
  const worker = async () => {
    for (let p = queue.shift(); p && !stopped; p = queue.shift()) {
      if (Date.now() - t0 > STOP_AT) { stopped = "time ran out"; break; }
      try {
        const { out, usd: cost } = await ask(key, p.place_id); usd += cost;
        const r = await rpc("gr_ingest", { p_code: p.code, p_reviews: out.reviews.map(one), p_rating: typeof out.place_info?.rating === "number" ? out.place_info.rating : null, p_count: int(out.place_info?.reviews), p_at: now() });
        if (!r?.ok) throw new Error(r?.why || "not saved"); got++; fresh += r.new; replies += r.new_replies; gone += r.gone; if (r.note) errors.push(p.code + ": " + r.note);
      } catch (e) {
        const why = String((e as Error).message).slice(0, 120); if (e instanceof Stop) stopped = why; errors.push(p.code + ": " + why);
        await rest("gr_places?code=eq." + encodeURIComponent(p.code), "PATCH", { last_try_at: now(), last_error: why }, "return=minimal").catch(() => null);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  const status = got === due.length ? "ok" : got ? "partly" : "failed", note = [stopped, ...errors.slice(0, 8)].filter(Boolean).join(" | ").slice(0, 900) || null;
  await rest("gr_runs?id=eq." + run.id, "PATCH", { status, finished_at: now(), got, new_reviews: fresh, new_replies: replies, gone, usd: Math.round(usd * 1e6) / 1e6, note }, "return=minimal");
  return Response.json({ ok: got > 0, status, asked: due.length, got, new: fresh, new_replies: replies, gone, usd });
}
if (!env("REVIEWS_PULL_TEST")) Deno.serve(handle);   // the test file calls handle() itself
