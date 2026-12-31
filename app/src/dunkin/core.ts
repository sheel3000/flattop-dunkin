// Sign-in, the two database reads the pages use, and the little bit of state the shell keeps. Read-only: nothing here writes anything.
import { useSyncExternalStore } from "react";
import { createClient } from "@supabase/supabase-js";
import { host } from "@/lib/host";

const db = createClient("https://aivtwfnbawtiprbtsgma.supabase.co", "sb_publishable_jfJnn7N7ROwQ2KJCtqU4ag_K7zyGvAA");

export type StoreDay = { code: string; name: string; city: string | null; state: string | null; net: number | null; voids: number | null; void_count: number | null; comps: number | null };
export type Feed = { feed: string; works: boolean; note: string | null; fields: string[] | null };
export type Overview = { allowed: boolean; day: string | null; stores?: { all: number; active: number; states: Record<string, number> }; by_store?: StoreDay[]; feeds?: Feed[]; pulled?: string | null };
export type TabName = "items" | "labor" | "stock" | "orders";

/** What came back from the database. Nothing is made up here: a number that is not loaded stays missing */
export const R = { ready: false, user: null as { email: string } | null, over: null as Overview | null, err: "", busy: 0, tabs: {} as Record<string, any>, tabErr: {} as Record<string, string> };
type State = { page: string; sub: string; peek: string | null; dark: boolean; info: { t: string; b: string[] } | null };
const parse = () => { const m = /^#\/([a-z]+)(?:\/([^/?#]+))?/.exec(location.hash); return { page: m ? m[1] : "sales", sub: m && m[2] ? decodeURIComponent(m[2]) : "" }; };
export const S: State = { ...parse(), peek: null, dark: false, info: null };
try { S.dark = localStorage.getItem("ft-dark") === "1"; } catch { /* starts light */ }

let v = 0; const subs = new Set<() => void>();
const notify = () => { v++; subs.forEach((f) => f()); };
export const useS = () => { useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => v); return S; };
export const set = (p: Partial<State>) => { Object.assign(S, p); notify(); };
window.addEventListener("hashchange", () => { set({ ...parse(), peek: null }); document.getElementById("main")?.scrollTo(0, 0); });
export const go = (page: string, sub?: string) => { const h = "#/" + page + (sub ? "/" + encodeURIComponent(sub) : ""); if (location.hash === h) set({ peek: null }); else location.hash = h; };
export const setDark = (d: boolean) => { try { localStorage.setItem("ft-dark", d ? "1" : "0"); } catch { /* only this visit */ } set({ dark: d }); };
Object.assign(host, { go, set, dark: () => S.dark });

const forget = () => { R.over = null; R.err = ""; R.tabs = {}; R.tabErr = {}; asked = {}; };
async function load() {
  R.busy++; R.err = ""; notify();
  try { const { data, error } = await db.rpc("dunkin_overview"); if (error || !data) R.err = "Couldn't load. Try again in a minute."; else R.over = data as Overview; }
  catch { R.err = "Couldn't load. Check your connection and try again."; }
  R.busy--; notify();
}
let asked: Record<string, boolean> = {};
/** One read per section, the first time it is opened */
export function loadTab(t: TabName) {
  if (asked[t] || !R.over?.allowed) return; asked[t] = true; R.busy++; delete R.tabErr[t]; notify();
  const fail = () => { R.tabErr[t] = "Couldn't load this. Try again in a minute."; };
  db.rpc("dunkin_tab", { p_tab: t }).then(({ data, error }) => { if (error || !data) fail(); else R.tabs[t] = data; }, fail).then(() => { R.busy--; notify(); });
}
export const retryTab = (t: TabName) => { asked[t] = false; loadTab(t); };
export function boot() {
  db.auth.getSession().then(({ data }) => { const u = data.session?.user; if (u) { R.user = { email: u.email || "" }; load(); } R.ready = true; notify(); }, () => { R.ready = true; notify(); });
  // a sign-in from the confirmation link in the email arrives here
  db.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_OUT") { R.user = null; forget(); notify(); } else if (e === "SIGNED_IN" && s?.user && !R.user) { R.user = { email: s.user.email || "" }; notify(); setTimeout(load, 0); } });
}
/** The words to show when it didn't work, or nothing when it did */
export async function signIn(email: string, password: string): Promise<string> {
  const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) return "That email and password didn't work.";
  if (!R.user) { R.user = { email: data.user.email || email }; notify(); load(); } return "";
}
export async function signUp(email: string, password: string): Promise<{ ok: boolean; t: string }> {
  if (!email || password.length < 10) return { ok: false, t: "Type your email and a password of 10 or more characters, then tap this again." };
  const { error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
  return error ? { ok: false, t: "Couldn't create it. Try again in a minute." } : { ok: true, t: "Check your email for a confirmation link, then sign in here." };
}
export async function signOut() { try { await db.auth.signOut(); } catch { /* signed out here either way */ } R.user = null; forget(); set({ peek: null }); }
export const reload = () => { forget(); load(); };

// how things are written
export const money = (n: number | null | undefined) => (n == null ? "Not in" : (n < 0 ? "−$" : "$") + Math.abs(Math.round(Number(n))).toLocaleString("en-US"));
export const num = (n: number | null | undefined) => (n == null ? "Not in" : Math.round(Number(n)).toLocaleString("en-US"));
const at = (d: string) => new Date(d + "T12:00:00");
export const dayName = (d?: string | null) => (d ? at(d).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : "No day loaded yet");
export const dayShort = (d?: string | null) => (d ? at(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "No day loaded yet");
export const hour = (h: number, long = true) => (h % 12 || 12) + (long ? (h < 12 ? " AM" : " PM") : h < 12 ? "a" : "p");
/** "1 order", "2 orders" */
export const count = (n: number | null | undefined, w: string) => num(n) + " " + w + (Number(n) === 1 ? "" : "s");
export const place = (r: { city?: string | null; state?: string | null }) => [r.city, r.state].filter(Boolean).join(", ");
