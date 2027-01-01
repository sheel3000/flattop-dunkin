// Nothing here leaves the machine: every address is answered by this file, with made-up reviews. Run: deno test --allow-env supabase/functions/reviews-pull/index.test.ts
Deno.env.set("REVIEWS_PULL_TEST", "1"); const { handle, one } = await import("./index.ts");
const is = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + " expected " + JSON.stringify(b) + ", got " + JSON.stringify(a)); };
Deno.env.set("SUPABASE_URL", "https://db.test"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "made-up");
type Call = { url: string; method: string; body: any }; let calls: Call[] = [], monid: (n: number) => Response = () => Response.json({}), due = ["A", "B", "C"];
globalThis.fetch = (async (u: string, o: RequestInit = {}) => {
  const c = { url: String(u), method: o.method || "GET", body: o.body ? JSON.parse(String(o.body)) : null }; calls.push(c);
  if (c.url.startsWith("https://api.monid.ai/")) return monid(calls.filter((x) => x.url.includes("monid")).length);
  if (c.url.endsWith("night_gate_ok")) return Response.json(c.body.p_word === "right"); if (c.url.endsWith("gr_due")) return Response.json(due.map((x) => ({ code: x, place_id: "place-" + x })));
  if (c.url.endsWith("gr_ingest")) return Response.json({ ok: true, new: 1, new_replies: 0, gone: 0 }); if (c.url.endsWith("/gr_runs") && c.method === "POST") return Response.json([{ id: 7 }]); return new Response(null, { status: 204 });
}) as typeof fetch;
const good = () => Response.json({ status: "COMPLETED", cost: { value: 0.00015 }, output: { place_info: { rating: 3.6, reviews: 12 }, reviews: [{ review_id: "r", rating: 2, iso_date: "2026-12-01T00:00:00Z", snippet: "made up", user: { name: "Guest", contributor_id: "9" }, images: [1, 2] }] } });
const go = (w = "right") => { calls = []; return handle(new Request("https://x.test", { method: "POST", headers: { "x-night-gate": w }, body: "{}" })); }, last = () => calls.filter((c) => c.url.includes("gr_runs")).pop()!.body, asked = () => calls.filter((c) => c.url.includes("monid")).length;
Deno.test("a wrong word gets nothing", async () => { is((await go("wrong")).status, 401); is(calls.length, 1); });
Deno.test("no key: one line in the log, nothing read", async () => { Deno.env.delete("MONID_API_KEY"); is(await (await go()).json(), { ok: false, why: "no key" }); is(asked(), 0); is(last().status, "no key"); });
Deno.test("a good reading", async () => { Deno.env.set("MONID_API_KEY", "made-up"); monid = good; const j = await (await go()).json(); is([j.status, j.got, j.new], ["ok", 3, 3]); is(last().status, "ok"); const sent = calls.find((c) => c.url.endsWith("gr_ingest"))!.body; is([sent.p_rating, sent.p_count, sent.p_reviews[0].photos], [3.6, 12, 2]); is(JSON.stringify(sent).includes("contributor"), false); const q = calls.find((c) => c.url.includes("monid"))!.body; is(Object.keys(q.input.queryParams), ["place_id", "sort_by", "num"], "only the place goes out"); });
Deno.test("one store fails, the rest go on", async () => { monid = (n) => (n === 1 ? Response.json({ status: "COMPLETED", providerResponse: { httpStatus: 503 } }) : good()); const j = await (await go()).json(); is([j.status, j.got], ["partly", 2]); });
Deno.test("no money or too many: stop asking", async () => { due = Array.from({ length: 30 }, (_, i) => "S" + i); monid = () => new Response("{}", { status: 402 }); const j = await (await go()).json(); is(j.status, "failed"); is(asked() <= 8, true, "only the ones already under way"); });
Deno.test("a translated review keeps both", () => { const r = one({ review_id: "x", rating: 1, snippet: "hola", extracted_snippet: { original: "hola", translated: "hello" } }); is([r.body, r.body_en], ["hola", "hello"]); });
