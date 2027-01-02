// Each store's page on Google, and the stars of the coffee places within 3 miles of it. Once a week, into gp_pages.
// No rank is kept: on January 2, 2027 the same search from the same door gave one store #10 and then no place at all in the first 20, with shops from other states mixed in.
// Opened only by the word in the vault (header x-night-gate, asked of night_gate_ok): called through night_call(), by gp_weekly() or by hand.
// Read through Monid (litescrape /google/maps), $0.00015 a question, two a store. Only a Google place id, a point on the map and the word "coffee" are sent.
// Nothing is ever posted to Google. Google's answer also carries guests' reviews: page() and near() pick the fields they name and everything else is dropped here, unsaved and unlogged.
// Needs the function secret MONID_API_KEY. Body: { n: how many stores at most }.
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const MONID = "https://api.monid.ai/v1", PRICE = 0.00015, AT_ONCE = 8, STOP_AT = 105000, MILES = 3, ENOUGH = 20;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function rest(path: string, method: string, body: unknown, prefer = "return=representation") {
  const key = env("SUPABASE_SERVICE_ROLE_KEY"), r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { method, headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json", prefer }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("database said " + r.status + " for " + path.split("?")[0]); const t = await r.text(); return t ? JSON.parse(t) : null;
}
class Stop extends Error {}   // something every later store would meet too: stop asking
async function ask(key: string, queryParams: Record<string, unknown>) {
  const headers = { authorization: "Bearer " + key, "content-type": "application/json" };
  const res = await fetch(MONID + "/run", { method: "POST", headers, signal: AbortSignal.timeout(90000), body: JSON.stringify({ provider: "litescrape", endpoint: "/google/maps", tag: "dunkin-google-page", maxCost: 0.001, input: { queryParams: { hl: "en", gl: "us", ...queryParams } } }) });
  let run = await res.json().catch(() => ({}));
  if ([401, 402, 403, 429].includes(res.status)) throw new Stop("Monid said " + res.status);
  if (!res.ok) throw new Error("Monid said " + res.status);
  for (let i = 0; i < 20 && ["READY", "RUNNING"].includes(run.status); i++) { await sleep(2500); run = await (await fetch(MONID + "/runs/" + encodeURIComponent(run.runId), { headers, signal: AbortSignal.timeout(30000) })).json(); }
  if (run.status === "BLOCKED") throw new Stop("Monid blocked the run: " + String(run.reason ?? "").slice(0, 80));
  if (run.status !== "COMPLETED") throw new Error("the run ended as " + run.status);
  const http = run.providerResponse?.httpStatus; if (http && (http < 200 || http > 299)) throw new Error("Google's page wasn't read (" + http + ")");
  return { out: run.output ?? {}, usd: Number(run.cost?.value ?? PRICE) || 0 };
}
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
/** "5 AM–8 PM" as [5, 20], "5:30 AM–12 AM" as [5.5, 24], "Open 24 hours" as [0, 24], "Closed" as []; null when it isn't one of these. Two spells in a day: first opening to last closing */
export function span(t: unknown): number[] | null {
  const s = String(t ?? "").replace(/[\u202f\u00a0\u2009]/g, " ").trim(); if (/24 hours/i.test(s)) return [0, 24]; if (/^closed/i.test(s)) return [];
  const L = [...s.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*[–—-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/gi)]; if (!L.length) return null;
  const at = (h: string, m: string | undefined, p: string) => (Number(h) % 12) + (/pm/i.test(p) ? 12 : 0) + Number(m || 0) / 60;
  const R = L.map((x) => { const z = at(x[4], x[5], x[6]), a = at(x[1], x[2], x[3] || x[6]); return [a, z <= a ? z + 24 : z]; }); return [R[0][0], R[R.length - 1][1]];
}
const str = (v: unknown, n = 300) => (typeof v === "string" && v ? v.slice(0, n) : null), numb = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);
/** The listing's own facts. Never a review, a guest's name or a picture */
export function page(code: string, p: any) {
  const hours: Record<string, number[] | null> = {}; for (const d of Array.isArray(p.hours) ? p.hours : []) for (const [k, v] of Object.entries(d)) { const i = DAYS.indexOf(k.toLowerCase()); if (i >= 0) hours[i + 1] = span(v); }
  const posts = (Array.isArray(p.posts) ? p.posts : []).map((x: any) => Date.parse(x?.date)).filter((x: number) => isFinite(x)), web = str(p.website, 500);
  return { code, status: p.permanently_closed ? "closed" : p.temporarily_closed ? "shut for now" : p.business_status === "OPERATIONAL" ? "open" : str(p.business_status, 40), hours, phone: str(p.phone, 30), website: web ? web.split("?")[0] : null, own_page: !!web && web.includes(code), order_link: !!p.order_online_link,
    types: (Array.isArray(p.type) ? p.type : []).filter((x: unknown) => typeof x === "string").slice(0, 12), about: !!p.description, photo: !!p.thumbnail, rating: numb(p.rating), reviews: numb(p.reviews), last_post: posts.length ? new Date(Math.max(...posts)).toISOString().slice(0, 10) : null };
}
const miles = (a: number, b: number, c: number, d: number) => { const r = Math.PI / 180, h = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2; return 7918 * Math.asin(Math.sqrt(h)); };
/** The coffee places near a store, closest first: [name, stars, reviews, miles]. Within 3 miles, with 20 reviews or more, and never another Dunkin' */
export function near(lat: number, lng: number, place: string, L: any[]) {
  return L.filter((x) => x && typeof x.title === "string" && x.place_id !== place && !x.permanently_closed && !/dunkin/i.test(x.title) && numb(x.rating) != null && (numb(x.reviews) ?? 0) >= ENOUGH && numb(x.gps_coordinates?.latitude) != null && numb(x.gps_coordinates?.longitude) != null)
    .map((x) => [x.title.slice(0, 60), x.rating, x.reviews, Math.round(10 * miles(lat, lng, x.gps_coordinates.latitude, x.gps_coordinates.longitude)) / 10]).filter((x) => x[3] <= MILES).sort((a, b) => a[3] - b[3]).slice(0, 12);
}
export async function handle(req: Request): Promise<Response> {
  const word = req.headers.get("x-night-gate") ?? "";
  if (!word || (await rest("rpc/night_gate_ok", "POST", { p_word: word }).catch(() => false)) !== true) return new Response("no", { status: 401 });
  const key = env("MONID_API_KEY"); if (!key) return Response.json({ ok: false, why: "no key" });
  const body = await req.json().catch(() => ({})), due = (await rest("rpc/gp_due", "POST", { p_n: Math.min(60, Math.max(1, Number(body?.n) || 40)) })) as { code: string; place_id: string; lat: number; lng: number }[];
  if (!due.length) return Response.json({ ok: true, did: "nothing", why: "no store is due" });
  const queue = due.slice(), t0 = Date.now(), errors: string[] = []; let got = 0, usd = 0, stopped = "";
  const worker = async () => {
    for (let p = queue.shift(); p && !stopped; p = queue.shift()) {
      if (Date.now() - t0 > STOP_AT) { stopped = "time ran out"; break; }
      try {
        const one = await ask(key, { place_id: p.place_id }); usd += one.usd; if (!one.out.place_results?.title) throw new Error("the answer had no listing");
        const lat = Number(p.lat), lng = Number(p.lng), r = await ask(key, { q: "coffee", type: "search", ll: "@" + lat.toFixed(5) + "," + lng.toFixed(5) + ",14z" }); usd += r.usd; if (!Array.isArray(r.out.local_results)) throw new Error("the search had no list");
        await rest("rpc/gp_save", "POST", { p_page: { ...page(p.code, one.out.place_results), near: near(lat, lng, p.place_id, r.out.local_results) }, p_ranks: [] }); got++;
      } catch (e) { const why = String((e as Error).message).slice(0, 120); if (e instanceof Stop) stopped = why; errors.push(p.code + ": " + why); }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  const note = [stopped, ...errors.slice(0, 8)].filter(Boolean).join(" | ").slice(0, 900) || null;
  await rest("gp_runs", "POST", { asked: due.length, got, usd: Math.round(usd * 1e6) / 1e6, note }, "return=minimal").catch(() => null);
  return Response.json({ ok: got > 0, asked: due.length, got, usd, note });
}
if (!env("GOOGLE_PAGE_TEST")) Deno.serve(handle);   // the test file calls handle() itself
