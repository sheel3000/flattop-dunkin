// Who can open Flattop for Dunkin': list people, add a person, change a role, give a new temporary password, remove a person.
// Every call must carry a signed-in person's token, and that person must be an owner in public.members.
// Two roles, and nothing else: owner (sees every store, manages people and emails) and member (sees every store).
// Never logs or echoes an email address or a password.
//
// The database client is handed in, so the test (core_test.ts) can swap in a fake one with made-up people.

export const ORIGIN = "https://flattop-dunkin.netlify.app";
export const ROLES = ["owner", "member"];

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

type Account = { id: string; email?: string | null; created_at?: string | null; last_sign_in_at?: string | null; email_confirmed_at?: string | null };
type Row = { user_id: string; role: string; added_at?: string | null; added_by?: string | null };
type Err = { message?: string; status?: number; code?: string } | null;
/** The few calls this function makes on the Supabase client */
export type Svc = {
  auth: {
    getUser(token: string): Promise<{ data: { user: { id: string } | null } | null; error?: Err }>;
    admin: {
      listUsers(p: { page: number; perPage: number }): Promise<{ data: { users: Account[] } | null; error: Err }>;
      getUserById(id: string): Promise<{ data: { user: Account | null } | null; error: Err }>;
      createUser(a: { email: string; password: string; email_confirm: boolean }): Promise<{ data: { user: Account | null } | null; error: Err }>;
      updateUserById(id: string, a: { password: string }): Promise<{ data?: unknown; error: Err }>;
      deleteUser(id: string): Promise<{ data?: unknown; error: Err }>;
    };
  };
  // deno-lint-ignore no-explicit-any
  from(table: string): any;
};

const isEmail = (s: unknown): s is string => typeof s === "string" && s.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const badPassword = (p: unknown): string => (typeof p !== "string" || p.length < 10 ? "The temporary password needs at least 10 characters." : p.length > 72 ? "The temporary password can be at most 72 characters." : "");
const gone = (e: Err) => !!e && (e.status === 404 || /not found/i.test(e.message ?? ""));
const ONE_OWNER = "There has to be at least one owner.";
const lastOwner = (e: Err) => !!e && /at least one owner/i.test(e.message ?? "");

/** What went wrong, with anything that looks like an email address taken out, and the password if one was sent */
export function scrub(e: unknown, secret?: unknown): string {
  // deno-lint-ignore no-explicit-any
  let t = String((e as any)?.message ?? e ?? "").slice(0, 400);
  if (typeof secret === "string" && secret) t = t.split(secret).join("(password)");
  return t.replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, "(email)").slice(0, 200) || "That didn't work.";
}

export async function handle(req: Request, svc: Svc): Promise<Response> {
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return out(405, { error: "POST only." });

  // Who is asking. No token, or one that is no longer good: 401.
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return out(401, { error: "Sign in again." });
  let me: { id: string } | null = null;
  try { me = (await svc.auth.getUser(token)).data?.user ?? null; } catch { me = null; }
  if (!me || !isUuid(me.id)) return out(401, { error: "Sign in again." });

  // They must be an owner. A member, or a sign-in that was never added: 403.
  const mine = await svc.from("members").select("user_id, role").eq("user_id", me.id).maybeSingle();
  // 42703 / 42P01: the role column or the table is not there, so the People migration has not been applied
  if (mine.error) return /^42(703|P01)$/.test(mine.error.code ?? "") ? out(503, { error: "People isn't set up yet.", code: "not_set_up" }) : out(500, { error: "Couldn't check your access. Try again in a minute." });
  if (!mine.data || mine.data.role !== "owner") return out(403, { error: "Only an owner can manage people." });

  // deno-lint-ignore no-explicit-any
  let b: any = null;
  try { b = await req.json(); } catch { b = null; }
  if (!b || typeof b !== "object" || Array.isArray(b)) b = {};
  const action = typeof b.action === "string" ? b.action : "";
  const owners = async (): Promise<number> => {
    const { data, error } = await svc.from("members").select("user_id, role").eq("role", "owner");
    if (error) throw error;
    return (data ?? []).length;
  };
  const rowOf = async (id: string): Promise<Row | null> => {
    const { data, error } = await svc.from("members").select("user_id, role").eq("user_id", id).maybeSingle();
    if (error) throw error;
    return data ?? null;
  };

  try {
    if (action === "list") {
      const users: Account[] = [];
      for (let page = 1; page <= 25; page++) {
        const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 200 });
        if (error) throw error;
        const got = data?.users ?? [];
        users.push(...got);
        if (got.length < 200) break;
      }
      const { data: rows, error } = await svc.from("members").select("user_id, role, added_at, added_by");
      if (error) throw error;
      const by = new Map<string, Row>(((rows ?? []) as Row[]).map((r) => [r.user_id, r]));
      const rank = (r: string | null) => (r === "owner" ? 0 : r === "member" ? 1 : 2);
      const people = users.map((u) => {
        const r = by.get(u.id);
        return { id: u.id, email: u.email ?? "", role: r ? r.role : null, added_at: r ? r.added_at ?? null : null, created_at: u.created_at ?? null, last_sign_in_at: u.last_sign_in_at ?? null, confirmed: !!u.email_confirmed_at };
      }).sort((x, y) => rank(x.role) - rank(y.role) || x.email.localeCompare(y.email));
      return out(200, { me: me.id, people });
    }

    if (action === "create") {
      const email = String(b.email ?? "").trim().toLowerCase();
      if (!isEmail(email)) return out(400, { error: "Enter a valid email address." });
      const pw = badPassword(b.password);
      if (pw) return out(400, { error: pw });
      if (!ROLES.includes(b.role)) return out(400, { error: "Choose Owner or Member." });
      const made = await svc.auth.admin.createUser({ email, password: b.password, email_confirm: true });
      const id = made.data?.user?.id;
      if (made.error || !id) {
        if (/already|registered|exists/i.test(made.error?.message ?? "")) return out(400, { error: "That email already has a sign-in. Find it in the list and give it access there." });
        return out(400, { error: "Couldn't make the sign-in: " + scrub(made.error, b.password) });
      }
      const ins = await svc.from("members").insert({ user_id: id, role: b.role, added_by: me.id });
      if (ins.error) {
        // no half-made people: take the new sign-in back out
        const undo = await svc.auth.admin.deleteUser(id);
        return out(500, { error: undo.error ? "Couldn't save their access. A sign-in with no access was left behind: remove it from the list, then try again." : "Couldn't save their access, so no sign-in was made. Try again." });
      }
      return out(200, { ok: true, id });
    }

    if (action !== "set_role" && action !== "reset_password" && action !== "remove") return out(400, { error: "Unknown action." });
    if (!isUuid(b.user_id)) return out(400, { error: "Missing person." });
    const id: string = b.user_id, self = id === me.id;

    if (action === "set_role") {
      if (!ROLES.includes(b.role)) return out(400, { error: "Choose Owner or Member." });
      if (self && b.role !== "owner") return out(400, { error: "You can't lower your own access." });
      const row = await rowOf(id);
      if (row) {
        if (row.role === b.role) return out(200, { ok: true });
        if (row.role === "owner" && b.role !== "owner" && (await owners()) <= 1) return out(400, { error: ONE_OWNER });
        const up = await svc.from("members").update({ role: b.role }).eq("user_id", id);
        if (up.error) { if (lastOwner(up.error)) return out(400, { error: ONE_OWNER }); throw up.error; }
        return out(200, { ok: true });
      }
      // a sign-in the person made themselves, with no access yet: this is how an owner lets them in
      const acct = await svc.auth.admin.getUserById(id);
      if (acct.error || !acct.data?.user) return out(404, { error: "That person isn't here anymore. Reload the list." });
      const ins = await svc.from("members").insert({ user_id: id, role: b.role, added_by: me.id });
      if (ins.error) throw ins.error;
      return out(200, { ok: true });
    }

    if (action === "reset_password") {
      const pw = badPassword(b.password);
      if (pw) return out(400, { error: pw });
      // an owner who mistypes or loses a password set here would be locked out, so their own goes through Account
      if (self) return out(400, { error: "Change your own password under Account." });
      const up = await svc.auth.admin.updateUserById(id, { password: b.password });
      if (up.error) { if (gone(up.error)) return out(404, { error: "That person isn't here anymore. Reload the list." }); return out(400, { error: "Couldn't set the password: " + scrub(up.error, b.password) }); }
      return out(200, { ok: true });
    }

    // remove: access first (it ends right away), then the sign-in itself
    if (self) return out(400, { error: "You can't remove yourself." });
    const row = await rowOf(id);
    if (row && row.role === "owner" && (await owners()) <= 1) return out(400, { error: ONE_OWNER });
    if (row) {
      const del = await svc.from("members").delete().eq("user_id", id);
      if (del.error) { if (lastOwner(del.error)) return out(400, { error: ONE_OWNER }); throw del.error; }
    }
    const gone1 = await svc.auth.admin.deleteUser(id);
    if (gone1.error && !gone(gone1.error)) return out(500, { error: row ? "Their access is removed, but the sign-in couldn't be deleted. Tap Remove again." : "The sign-in couldn't be deleted. Try again." });
    if (gone1.error && !row) return out(404, { error: "That person isn't here anymore. Reload the list." });
    return out(200, { ok: true });
  } catch (e) {
    const msg = scrub(e, b.password);
    console.error("admin-users", action || "(none)", "failed:", msg);
    return out(500, { error: msg });
  }
}
