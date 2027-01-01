// The nightly Oracle read, one step per call: a database timer calls this every few minutes in the morning, and each call either
// signs in (through site-look's relogin), or runs ONE look through site-look, or does nothing. It never touches Oracle itself:
// every request goes through site-look and its guard. The plan, the sign-in rule and the stop switch live in the database
// (orc_night.sql); this file only carries a step from the database to site-look and the answer back.
// It answers the timer at once and does the work afterwards: the database sends its calls in batches and waits for the slowest of a
// batch, so a look of a minute or two would hold up the Crunchtime read's calls (seen on the first run by hand, Jan 1, 2027).
// What came of a step is in orc_night_step and orc_night_state. After a step that went well it calls itself once for the next one, so the
// looks follow each other inside one sign-in even while the database's calls are held up; a step that failed calls nothing (the five
// quiet minutes), and the timer's next tick goes on from there. Every call asks orc_night_next, which holds all the limits.
// deno-lint-ignore no-explicit-any
const later = (work: Promise<unknown>) => { const e = (globalThis as any).EdgeRuntime; if (e && typeof e.waitUntil === "function") e.waitUntil(work); };
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const head = () => ({ apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json" });
// deno-lint-ignore no-explicit-any
const rpc = async (fn: string, args: Record<string, unknown> = {}): Promise<any> => { const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/" + fn, { method: "POST", headers: head(), body: JSON.stringify(args) }); if (!r.ok) throw new Error(fn + " said " + r.status); return await r.json().catch(() => null); };
// The secret the caller presents is checked by the service-only database function of the Crunchtime job (true or false).
// Header x-night-gate; public.night_gate_ok(p_word text) returns boolean (service only). No word is in this file and nothing is compared here.
const SECRET_HEADER = "x-night-gate", SECRET_CHECK_FUNCTION = "night_gate_ok";
// Every call to site-look carries the SAME x-night-gate header this function was called with, so site-look checks it itself with
// night_gate_ok. (The timer reaches this function through night_call, whose fixed list must hold both oracle-night and site-look.)
// deno-lint-ignore no-explicit-any
const look = async (body: unknown, secret: string): Promise<any> => { const r = await fetch(env("SUPABASE_URL") + "/functions/v1/site-look", { method: "POST", headers: { "content-type": "application/json", [SECRET_HEADER]: secret }, body: JSON.stringify(body) }); return await r.json().catch(() => ({ error: "site-look answered " + r.status })); };

// deno-lint-ignore no-explicit-any
async function step(next: any, secret: string): Promise<boolean> {   // true = it went well
  if (next.do === "sign_in") {
    const j = await look({ mode: "relogin", site: "oracle" }, secret), a = j.after ?? {};
    if (j.busy) return false;
    const ok = !j.error && a.status === "AUTHENTICATED" && a.flow_status === "SUCCESS";
    await rpc("orc_night_signed_in", { p_ok: ok, p_note: ok ? null : String(j.error ?? a.flow_status ?? a.status ?? "no answer").slice(0, 200) });
    return ok;
  }
  // one look
  const j = await look(next.body, secret);
  if (j.busy) { await rpc("orc_night_done", { p_day: next.day, p_seq: next.seq, p_ok: false, p_note: "Oracle was busy" }); return false; }
  const again = (j.did ?? {}).again ?? {}, ag = next.body.ask_again ?? {}, asked = (ag.dates ?? []).length * (ag.each_location === true ? (ag.locations ?? []).length : 1) /* one answer a store when asked store by store */, got = (again.done ?? []).length;
  const stop = String(j.stopped ?? ""), why = String(again.stopped ?? "");
  // trouble that is never retried: the site asks for a password (signed out or locked), shows a captcha, or answers something that is not 200
  const trouble = /password/i.test(stop) ? "password" : /captcha/i.test(stop) ? "captcha" : /lock/i.test(stop + " " + String(j.error ?? "")) ? "lockout"
    : why && !/out of time/.test(why) ? "unusual" : stop ? "unusual" : null;
  const ok = !j.error && !trouble && String(j.kept ?? "") === String(next.body.keep) && got >= asked && asked > 0;
  const note = j.error ? String(j.error).slice(0, 200) : trouble ? (stop || why).slice(0, 200) : "asked " + asked + " done " + got + (why ? " (" + why.slice(0, 80) + ")" : "");
  await rpc("orc_night_done", { p_day: next.day, p_seq: next.seq, p_ok: ok, p_note: note, p_trouble: trouble });
  return ok;
}
async function goOn(force: boolean, secret: string): Promise<void> {
  await new Promise((done) => setTimeout(done, 6000));
  const r = await fetch(env("SUPABASE_URL") + "/functions/v1/oracle-night", { method: "POST", headers: { "content-type": "application/json", [SECRET_HEADER]: secret }, body: JSON.stringify({ force }) }); await r.text();
}

Deno.serve(async (req) => {
  const secret = req.headers.get(SECRET_HEADER) ?? "";
  try {
    if (!secret || (await rpc(SECRET_CHECK_FUNCTION, { p_word: secret })) !== true) return new Response("no", { status: 401 });
    const body = await req.json().catch(() => ({})), next = await rpc("orc_night_next", { p_force: body.force === true });
    if (!next || next.do === "nothing" || next.do === "wait") return json(next ?? { do: "nothing" });
    later(step(next, secret).then((ok) => ok ? goOn(body.force === true, secret) : undefined).catch((e) => console.error("step failed: " + String((e as Error).message).slice(0, 200))));
    return json({ started: next.do === "sign_in" ? "sign_in" : next.name });
  } catch (e) { return json({ error: String((e as Error).message).slice(0, 300) }, 200); }
});
