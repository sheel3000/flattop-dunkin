// Settings > People: who can open the dashboard, and as what. The signed-in person's role comes from dunkin_me(); everything
// else goes through the admin-users function, which checks on its side that the caller is an owner. This file only decides
// what to show. Two roles, and they do exactly what they say: nothing here limits a person to some stores, because the
// database does not enforce that yet.
import { R, db, set } from "@/dunkin/core";

export type Role = "owner" | "member";
export type Person = { id: string; email: string; role: Role | null; added_at: string | null; created_at: string | null; last_sign_in_at: string | null; confirmed: boolean };
/** What the page says after something was done, or when it wasn't. `code` is a temporary password, shown once */
export type Msg = { ok: boolean; t: string; who?: string; after?: string; code?: string; small?: string } | null;

export const ROLES: Role[] = ["owner", "member"];
export const ROLE: Record<Role, { l: string; d: string }> = { owner: { l: "Owner", d: "Sees every store, manages people and emails" }, member: { l: "Member", d: "Sees every store" } };
/** "Owner: sees every store, manages people and emails" */
export const roleLine = (r: Role | null | undefined) => (r && ROLE[r] ? ROLE[r].l + ": " + ROLE[r].d[0].toLowerCase() + ROLE[r].d.slice(1) : "No access yet");

type Load = "wait" | "ok" | "setup" | "failed";
/** What is known about the people with access. Kept for the visit; forgotten when somebody else signs in */
export const P = { who: "", me: "wait" as Load, role: null as Role | null, meErr: "", list: "wait" as Load, people: [] as Person[], myId: "", listErr: "", msg: null as Msg };
const draw = () => set({});
/** Goes up when somebody else signs in, so an answer that arrives late for the last person is dropped */
let gen = 0, meAsked = false;
function fresh() { gen++; meAsked = false; Object.assign(P, { who: (R.user && R.user.email) || "", me: "wait", role: null, meErr: "", list: "wait", people: [], myId: "", listErr: "", msg: null }); }

/** Am I on the list, and as what. Asked once a visit */
export function loadMe(again = false) {
  if (P.who !== ((R.user && R.user.email) || "")) fresh();
  if (meAsked && !again) return; meAsked = true;
  if (P.me !== "wait") { P.me = "wait"; draw(); }
  const g = gen, down = () => { if (g !== gen) return; P.me = "failed"; P.meErr = "Couldn't check your access. Check your connection and try again."; draw(); };
  db.rpc("dunkin_me").then(({ data, error, status }) => {
    if (g !== gen) return;
    // PGRST202 / 404: the database does not have dunkin_me() yet
    if (error) { if (error.code === "PGRST202" || status === 404) { P.me = "setup"; P.meErr = ""; draw(); } else down(); return; }
    const d = (data || {}) as { allowed?: boolean; role?: string }; P.me = "ok"; P.role = d.allowed && (d.role === "owner" || d.role === "member") ? d.role : null; draw();
  }, down);
}

class Said extends Error { setup = false; }
/** One call to the admin-users function. When it says no, the words are the function's own */
export async function api(action: string, body?: Record<string, unknown>): Promise<any> {
  let res: { data: any; error: any };
  try { res = await db.functions.invoke("admin-users", { body: { action, ...(body || {}) } }); }
  catch { throw new Said("That didn't go through. Check your connection and try again."); }
  if (!res.error) return res.data;
  const ctx = res.error.context as Response | undefined;
  if (ctx && typeof ctx.json === "function") {
    let j: any = null; try { j = await ctx.json(); } catch { /* not JSON: say so below */ }
    const e = new Said((j && typeof j.error === "string" && j.error) || (ctx.status === 401 ? "Sign in again." : "That didn't work. Try again in a minute."));
    // no such function, or it answered that the database part is missing
    e.setup = (ctx.status === 404 && !(j && j.error)) || (j && j.code === "not_set_up"); throw e;
  }
  throw new Said("That didn't go through. Check your connection and try again.");
}
export function loadPeople(keep = false) {
  if (!keep) { P.list = "wait"; draw(); }
  const g = gen;
  api("list").then((d) => { if (g !== gen) return; P.people = Array.isArray(d && d.people) ? d.people : []; P.myId = (d && d.me) || ""; P.list = "ok"; P.listErr = ""; draw(); },
    (e: Said) => { if (g !== gen) return; P.list = e.setup ? "setup" : "failed"; P.listErr = e.message; draw(); });
}
export const say = (m: Msg) => { P.msg = m; draw(); };
const fail = (e: Said) => { say({ ok: false, t: e.message }); return false; };

/** 14 characters a person can read out loud: no 0 and O, no 1, l and I */
export function newPassword(): string { const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", b = new Uint32Array(14); crypto.getRandomValues(b); let o = ""; for (let i = 0; i < b.length; i++) o += a[b[i] % a.length]; return o; }
export const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
/** Where to send a new person. The address of this page, without the part after # */
export const address = () => location.host + (location.pathname === "/" ? "" : location.pathname);

export function personCreate(f: { email: string; pw: string; role: Role }): Promise<boolean> {
  const email = f.email.trim().toLowerCase(); // as it is stored
  if (!isEmail(email)) { say({ ok: false, t: "Enter the person's email address." }); return Promise.resolve(false); }
  if (f.pw.length < 10) { say({ ok: false, t: "The temporary password needs at least 10 characters." }); return Promise.resolve(false); }
  return api("create", { email, password: f.pw, role: f.role }).then(() => {
    P.msg = { ok: true, t: "Added", who: email, after: "as " + (f.role === "owner" ? "an owner" : "a member") + ". Send them " + address() + " and this temporary password yourself:", code: f.pw, small: "It won't be shown again, and Flattop doesn't email it. Ask them to change it under Settings, Account." };
    loadPeople(true); return true;
  }, fail);
}
/** role: change it, or give access to a sign-in that has none. pw: a new temporary password. rm: access and sign-in both go */
export function personSave(kind: "role" | "pw" | "rm", u: Person, v: { role: Role; pw?: string }): Promise<boolean> {
  const job = kind === "role" ? api("set_role", { user_id: u.id, role: v.role }) : kind === "pw" ? api("reset_password", { user_id: u.id, password: v.pw }) : api("remove", { user_id: u.id });
  const as = v.role === "owner" ? "an owner" : "a member";
  const done: Msg = kind === "role" ? { ok: true, t: "", who: u.email, after: u.role ? "is now " + as + "." : "now has access as " + as + "." }
    : kind === "pw" ? { ok: true, t: "New temporary password for", who: u.email, after: ". Send it to them yourself:", code: v.pw, small: "It won't be shown again. Their old password stopped working. Ask them to change this one under Settings, Account." }
    : { ok: true, t: "Removed", who: u.email, after: u.role ? ". Their access and their sign-in are gone." : ". That sign-in is gone." };
  return job.then(() => { P.msg = done; loadPeople(true); return true; }, (e: Said) => { if (kind === "rm") loadPeople(true); return fail(e); });
}
/** The signed-in person's own password. The words to show when it didn't work, or nothing when it did */
export async function changeMyPassword(pw: string): Promise<string> {
  try { const { error } = await db.auth.updateUser({ password: pw }); return error ? error.message || "That didn't save. Try again." : ""; }
  catch { return "That didn't go through. Check your connection and try again."; }
}
export async function copyText(t: string): Promise<boolean> { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } }
/** "Dec 30", with the year when it isn't this one */
export function when(iso: string | null | undefined): string { if (!iso) return ""; const d = new Date(iso); if (isNaN(d.getTime())) return ""; return d.toLocaleDateString("en-US", d.getFullYear() === new Date().getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" }); }
