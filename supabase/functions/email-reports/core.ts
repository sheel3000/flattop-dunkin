// Email reports for Flattop for Dunkin': the Emails page's switches, the previews, and sending through Resend.
// Every call must carry a signed-in person's token, and that person must be in public.members. Owners (members.role = 'owner')
// can also flip the master switch, switch other people on or off, and send now.
//
// The safety switches, in the order they are checked:
//   1. No RESEND_API_KEY in this project's secrets: nothing can be sent at all, and every send answers NO_KEY.
//   2. The master switch (email_settings.sending_on) is off until an owner turns it on: "send_now" refuses while it is off.
//   3. Each person's own switch (email_prefs.reports) is off until they, or an owner, turn it on.
//   4. Nobody gets the same report twice: one "sent" row per person, kind and report date in email_log, checked before
//      sending, held by a unique index, and the same words are given to Resend as the idempotency key.
// A test goes to the caller's own address and nowhere else. That address comes from their token, on the server. No address is
// ever taken from what the page sends, and none is written to email_log or to the function's logs.
// Nothing here runs on a timer: see docs/email_schedule.md.
//
// The database client, the secret and the network call are handed in, so the test (core_test.ts) can swap in fakes.
import { dailyEmail } from "./daily.ts";
import { weeklyEmail } from "./weekly.ts";
import { isDay, type Mail } from "./look.ts";

export const ORIGIN = "https://flattop-dunkin.netlify.app";
export const NO_KEY = "Email isn't connected yet. Add RESEND_API_KEY under Edge Functions > Secrets in Supabase.";
export const RESEND = "https://api.resend.com/emails";
const OWNER_ONLY = ["set_pref_for", "set_sending", "send_now"];
const KINDS = ["daily", "weekly"];
const MAX_PEOPLE = 200, TESTS = 5, TEST_MINUTES = 10;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

type Err = { message?: string; status?: number; code?: string } | null;
type Person = { id: string; email?: string | null };
/** The few calls this function makes on the Supabase client */
export type Svc = {
  auth: {
    getUser(token: string): Promise<{ data: { user: Person | null } | null; error?: Err }>;
    admin: { getUserById(id: string): Promise<{ data: { user: Person | null } | null; error: Err }> };
  };
  // deno-lint-ignore no-explicit-any
  from(table: string): any;
  // deno-lint-ignore no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: any; error: Err }>;
};
export type Deps = { svc: Svc; /** the Resend key, or nothing when it has not been added */ key: () => string | undefined; /** the network call; the real fetch unless a test hands in its own */ send?: typeof fetch; now?: () => Date };
type Settings = { sending_on: boolean; from_name: string; from_email: string; reply_to: string | null };

class Fail extends Error { constructor(msg: string, public status = 400, public code?: string) { super(msg); } }
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const notSetUp = (e: Err) => !!e && /^(42P01|42703|42883|PGRST20[25])$/.test(e.code ?? "");
/** What went wrong, with anything that looks like an email address taken out */
export function scrub(e: unknown): string {
  // deno-lint-ignore no-explicit-any
  const t = String((e as any)?.message ?? e ?? "").slice(0, 400);
  return t.replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, "(email)").slice(0, 200) || "That didn't work.";
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return out(405, { error: "POST only." });
  try { return out(200, await act(req, deps)); }
  catch (e) {
    if (e instanceof Fail) return out(e.status, e.code ? { error: e.message, code: e.code } : { error: e.message });
    console.error("email-reports", scrub(e));
    return out(500, { error: "Something went wrong. Try again in a minute." });
  }
}

async function act(req: Request, { svc, key, send = fetch, now = () => new Date() }: Deps): Promise<unknown> {
  // ---- who is asking. No token, or one that is no longer good: 401
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new Fail("Sign in again.", 401);
  let me: Person | null = null;
  try { me = (await svc.auth.getUser(token)).data?.user ?? null; } catch { me = null; }
  if (!me || !isUuid(me.id)) throw new Fail("Sign in again.", 401);
  const uid = me.id;

  // ---- they must be in members. A sign-in that was never added: 403
  const mine = await svc.from("members").select("user_id, role").eq("user_id", uid).maybeSingle();
  if (mine.error) throw new Fail("Couldn't check your access. Try again in a minute.", 500);
  if (!mine.data) throw new Fail("Your sign-in hasn't been added to Flattop for Dunkin' yet.", 403);
  const owner = mine.data.role === "owner";

  // deno-lint-ignore no-explicit-any
  let b: any = null;
  try { b = await req.json(); } catch { b = null; }
  if (!b || typeof b !== "object" || Array.isArray(b)) b = {};
  const action = typeof b.action === "string" ? b.action : "";
  if (OWNER_ONLY.includes(action) && !owner) throw new Fail("Only an owner can do that.", 403);

  const set = await svc.from("email_settings").select("sending_on, from_name, from_email, reply_to").eq("id", 1).maybeSingle();
  if (set.error || !set.data) throw notSetUp(set.error) || !set.error ? new Fail("Email reports aren't set up in the database yet.", 503, "not_set_up") : new Fail("Couldn't read the email settings. Try again in a minute.", 500);
  const st = set.data as Settings, apiKey = (key() ?? "").trim(), configured = !!apiKey;

  // ---- the pieces
  const kindOf = (): "daily" | "weekly" => { if (!KINDS.includes(b.kind)) throw new Fail("Choose the daily or the weekly report."); return b.kind; };
  /** Read the numbers and draw the email, here on the server. A date is optional: without one it is the latest complete day, or the last full week */
  const draw = async (kind: "daily" | "weekly"): Promise<Mail> => {
    if (b.date != null && b.date !== "" && !isDay(b.date)) throw new Fail("That date isn't one we can read.");
    const date = isDay(b.date) ? b.date : null;
    const r = kind === "daily" ? await svc.rpc("email_daily_data", date ? { p_day: date } : {}) : await svc.rpc("email_weekly_data", date ? { p_end: date } : {});
    if (r.error || !r.data) throw notSetUp(r.error) ? new Fail("Email reports aren't set up in the database yet.", 503, "not_set_up") : new Fail("The report's numbers couldn't be read. Try again in a minute.", 500);
    // The daily also carries Oracle's closing read for the same day ("Yesterday at the counter"). It is an extra: a database that
    // doesn't have the function yet, or a read that fails, leaves that block out and the rest of the email is unchanged.
    if (kind === "daily" && r.data.on_file && isDay(r.data.day)) {
      try { const c = await svc.rpc("email_counter_data", { p_day: r.data.day }); if (!c.error && c.data && typeof c.data === "object") r.data = { ...r.data, counter: c.data }; } catch { /* left out */ }
    }
    return kind === "daily" ? dailyEmail(r.data) : weeklyEmail(r.data);
  };
  /** One email to one address through Resend. Throws with the reason, never with the address */
  const mail = async (to: string, subject: string, m: Mail, idem: string | null): Promise<string> => {
    const body: Record<string, unknown> = { from: `${st.from_name} <${st.from_email}>`, to: [to], subject, html: m.html, text: m.text, ...(st.reply_to ? { reply_to: st.reply_to } : {}) };
    const r = await send(RESEND, { method: "POST", headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json", ...(idem ? { "Idempotency-Key": idem } : {}) }, body: JSON.stringify(body) });
    // deno-lint-ignore no-explicit-any
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Fail(`The mail service refused it (${r.status}): ${scrub(j?.message ?? j?.name ?? "no reason given")}`, 502);
    return String(j?.id ?? "");
  };
  const log = async (row: Record<string, unknown>) => { const { error } = await svc.from("email_log").insert(row); if (error && !/duplicate key/i.test(error.message ?? "")) console.error("email_log", scrub(error)); };
  const addressOf = async (id: string): Promise<string> => { try { return String((await svc.auth.admin.getUserById(id)).data?.user?.email ?? "").trim(); } catch { return ""; } };
  /** Members only: someone who was removed keeps no say here, whatever their old switch says */
  const roster = async () => {
    const [m, p] = await Promise.all([svc.from("members").select("user_id, role"), svc.from("email_prefs").select("user_id, reports")]);
    if (m.error || p.error) throw new Fail("Couldn't read who gets the emails. Try again in a minute.", 500);
    // deno-lint-ignore no-explicit-any
    const on = new Set<string>(((p.data ?? []) as any[]).filter((x) => x.reports === true).map((x) => x.user_id));
    // deno-lint-ignore no-explicit-any
    return ((m.data ?? []) as any[]).slice(0, MAX_PEOPLE).map((x) => ({ user_id: String(x.user_id), role: String(x.role ?? "member"), reports: on.has(x.user_id) }));
  };
  const savePref = async (id: string, on: boolean) => {
    const { error } = await svc.from("email_prefs").upsert({ user_id: id, reports: on, updated_at: now().toISOString(), updated_by: uid });
    if (error) throw new Fail("Couldn't save that. Try again in a minute.", 500);
  };

  // ---- what the Emails page shows
  if (action === "state") {
    const pref = await svc.from("email_prefs").select("reports").eq("user_id", uid).maybeSingle();
    const base = { configured, sending_on: st.sending_on === true, me: { reports: pref.data?.reports === true, owner } };
    if (!owner) return base;
    const people = await roster();
    const recent = await svc.from("email_log").select("id, user_id, kind, report_date, subject, test, status, error, created_at").order("created_at", { ascending: false }).limit(30);
    const named = await Promise.all(people.map(async (p) => ({ ...p, email: await addressOf(p.user_id), me: p.user_id === uid })));
    return { ...base, from: `${st.from_name} <${st.from_email}>`, reply_to: st.reply_to, opted_in: people.filter((p) => p.reports).length, people: named, log: recent.data ?? [] };
  }

  // ---- the email as it would be sent. Needs no secret and sends nothing
  if (action === "preview") {
    const m = await draw(kindOf());
    return { kind: m.kind, report_date: m.report_date, ready: m.ready, why: m.why, subject: m.subject, html: m.html };
  }

  if (action === "set_pref") {
    if (typeof b.on !== "boolean") throw new Fail("Say on or off.");
    await savePref(uid, b.on);
    return { ok: true, reports: b.on };
  }
  if (action === "set_pref_for") {
    if (!isUuid(b.user_id) || typeof b.on !== "boolean") throw new Fail("Say who, and on or off.");
    const them = await svc.from("members").select("user_id").eq("user_id", b.user_id).maybeSingle();
    if (them.error) throw new Fail("Couldn't check that person. Try again in a minute.", 500);
    if (!them.data) throw new Fail("That person isn't on Flattop for Dunkin'.", 404);
    await savePref(b.user_id, b.on);
    return { ok: true, user_id: b.user_id, reports: b.on };
  }
  if (action === "set_sending") {
    if (typeof b.on !== "boolean") throw new Fail("Say on or off.");
    if (b.on && !configured) throw new Fail(NO_KEY, 409, "no_key");
    const { error } = await svc.from("email_settings").update({ sending_on: b.on, updated_at: now().toISOString(), updated_by: uid }).eq("id", 1);
    if (error) throw new Fail("Couldn't save that. Try again in a minute.", 500);
    return { ok: true, sending_on: b.on };
  }

  // ---- a test: the email on screen, to the caller's own address and nowhere else. Works while the master switch is off
  if (action === "test") {
    const kind = kindOf();
    if (!configured) throw new Fail(NO_KEY, 409, "no_key");
    const to = String(me.email ?? "").trim();
    if (!to) throw new Fail("Your sign-in has no email address.");
    const since = new Date(now().getTime() - TEST_MINUTES * 60000).toISOString();
    const had = await svc.from("email_log").select("id").eq("user_id", uid).eq("test", true).gte("created_at", since).limit(TESTS + 1);
    if ((had.data ?? []).length >= TESTS) throw new Fail(`That's ${TESTS} tests in ${TEST_MINUTES} minutes. Try again a little later.`, 429);
    const m = await draw(kind);
    if (!m.ready || !m.report_date) throw new Fail("There is nothing to send yet. " + m.why, 409);
    const subject = m.subject + " (test)", row = { user_id: uid, kind, report_date: m.report_date, subject, test: true };
    try { const id = await mail(to, subject, m, null); await log({ ...row, status: "sent", provider_id: id }); return { ok: true, kind, report_date: m.report_date }; }
    catch (e) { await log({ ...row, status: "failed", error: scrub(e) }); throw e; }
  }

  // ---- send now: the report to everyone switched on who doesn't have it yet. dry: work it out and send nothing
  if (action === "send_now") {
    const kind = kindOf(), dry = b.dry === true;
    if (!dry && !configured) throw new Fail(NO_KEY, 409, "no_key");
    if (!dry && st.sending_on !== true) throw new Fail("Sending is off. Turn it on first.", 409, "sending_off");
    const m = await draw(kind);
    if (!m.ready || !m.report_date) throw new Fail("There is nothing to send yet. " + m.why, 409);
    const want = (await roster()).filter((p) => p.reports);
    const done = await svc.from("email_log").select("user_id").eq("kind", kind).eq("report_date", m.report_date).eq("status", "sent").eq("test", false);
    if (done.error) throw new Fail("Couldn't check who already has it, so nothing was sent.", 500);
    // deno-lint-ignore no-explicit-any
    const has = new Set<string>(((done.data ?? []) as any[]).map((x) => x.user_id)), due = want.filter((p) => !has.has(p.user_id)), already = want.length - due.length;
    const sum = { kind, report_date: m.report_date, subject: m.subject, opted_in: want.length, already };
    if (dry) return { ...sum, dry: true, would_send: due.length, configured, sending_on: st.sending_on === true };
    let sent = 0, failed = 0;
    for (const p of due) {
      const row = { user_id: p.user_id, kind, report_date: m.report_date, subject: m.subject, test: false };
      try {
        const to = await addressOf(p.user_id);
        if (!to) throw new Fail("That sign-in has no email address.");
        const id = await mail(to, m.subject, m, `flattop-dunkin-${kind}-${m.report_date}-${p.user_id}`);
        await log({ ...row, status: "sent", provider_id: id }); sent++;
      } catch (e) { await log({ ...row, status: "failed", error: scrub(e) }); failed++; }
    }
    return { ...sum, sent, failed };
  }

  throw new Fail("Unknown action.");
}
