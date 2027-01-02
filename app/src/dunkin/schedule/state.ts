// What the Schedule page reads and the one thing it writes, kept for the visit: a store's saved week, its usual transactions and pay,
// what was clocked, and its roster. A function that isn't in the database yet, or that fails, comes back as "none" and that part of the page
// says "Not set up yet" while the rest works. Names stay in these answers and in this browser: nothing here logs or sends them anywhere else.
import * as React from "react";
import { R, db, set } from "@/dunkin/core";
import { forSave, same, tidy, type Row } from "@/dunkin/schedule";
import type { Rules } from "./draft";
import { tidyActual, tidyDemand, tidyRoster, type Actual, type Demand, type Roster, type RosterPerson, type RosterSettings } from "./model";

/** wait: asked, not back yet. none: the function isn't there or failed. no: this sign-in isn't let in */
export type Got<T> = T | "wait" | "none" | "no";
export const have = <T,>(x: Got<T> | undefined): x is T => x != null && typeof x === "object";
const tell = () => set({});

function keep<T>(fn: string, clean: (x: any) => T) {
  let m: Record<string, Got<T>> = {};
  return {
    get: (key: string): Got<T> | undefined => m[key],
    put: (key: string, v: T) => { m[key] = v; tell(); },
    drop: (key?: string) => { if (key) delete m[key]; else m = {}; },
    ask(key: string, args: Record<string, any>, busy = false) {
      if (m[key]) return; m[key] = "wait"; if (busy) R.busy++; tell();
      db.rpc(fn, args).then(({ data, error }) => { m[key] = error || !data ? "none" : (data as any).allowed === false ? "no" : clean(data); }, () => { m[key] = "none"; }).then(() => { if (busy) R.busy--; tell(); });
    },
  };
}
export type Saved = { rows: Row[]; saved: boolean; at: string | null };
export type Listed = { week: string; people: number; updated_at: string }[];
export const weeks = keep<Saved>("dunkin_schedule_get", (d) => ({ rows: tidy(d.rows), saved: !!d.saved, at: d.updated_at || null }));
export const lists = keep<Listed>("dunkin_schedule_list", (d) => (Array.isArray(d.weeks) ? d.weeks : []) as Listed);
export const demands = keep<Demand>("dunkin_schedule_demand", tidyDemand);
export const actuals = keep<Actual>("dunkin_schedule_actual", tidyActual);
export const rosters = keep<Roster>("dunkin_roster_get", tidyRoster);
/** A store's own rules for a draft, as saved; what is missing is the default */
export const ruled = keep<Partial<Rules>>("dunkin_schedule_rules_get", (d) => (d.rules && typeof d.rules === "object" ? d.rules : {}));
export const wk = (store: string, week: string) => store + "|" + week;
export const pullWeek = (store: string, week: string) => weeks.ask(wk(store, week), { p_store: store, p_week: week }, true);
export const pullList = (store: string) => lists.ask(store, { p_store: store });
export const pullDemand = (store: string, week: string) => demands.ask(wk(store, week), { p_store: store, p_week: week });
export const pullActual = (store: string, week: string) => actuals.ask(wk(store, week), { p_store: store, p_week: week });
export const pullRules = (store: string) => ruled.ask(store, { p_store: store });
/** Keep a store's rules. Words when it didn't work */
export async function saveRules(store: string, rules: Partial<Rules>): Promise<string> {
  try { const { data, error } = await db.rpc("dunkin_schedule_rules_save", { p_store: store, p_rules: rules }), d = data as any; if (error || !d || d.allowed === false || !d.saved) return "Not saved. Kept for this visit."; ruled.put(store, rules); return ""; } catch { return "Not saved. Check your connection."; }
}
export const pullRoster = (store: string) => rosters.ask(store, { p_store: store });

/** Save a store's roster and settings. The words to show when it didn't work, or nothing when it did */
export async function saveRoster(store: string, people: RosterPerson[], settings: RosterSettings): Promise<string> {
  try {
    const { data, error } = await db.rpc("dunkin_roster_save", { p_store: store, p_people: people, p_settings: settings }), d = data as any;
    if (error || !d) return "The roster can't be saved yet. It isn't set up in the database.";
    if (d.allowed === false) return "Your sign-in can't save the roster.";
    if (!d.saved) return "The roster wasn't saved" + (typeof d.why === "string" && d.why ? ": " + d.why.replace(/[_.]+/g, " ").trim() + "." : ".");
    rosters.put(store, tidyRoster({ people: Array.isArray(d.people) ? d.people : people, settings, updated_at: d.updated_at }));
    return "";
  } catch { return "Couldn't save the roster. Check your connection and try again."; }
}

// a week being built is kept on this device until it is saved, so a closed tab or a lost signal costs nothing. Signing out clears every one of them
const DRAFT = "ft-sched:", dk = (store: string, week: string) => DRAFT + store + ":" + week;
export const draftGet = (store: string, week: string): Row[] | null => { try { const t = localStorage.getItem(dk(store, week)); return t ? tidy(JSON.parse(t)) : null; } catch { return null; } };
export const draftSet = (store: string, week: string, rows: Row[] | null) => { try { if (rows) localStorage.setItem(dk(store, week), JSON.stringify(rows)); else localStorage.removeItem(dk(store, week)); } catch { /* only this visit */ } };
db.auth.onAuthStateChange((e) => { if (e !== "SIGNED_OUT") return; for (const k of [weeks, lists, demands, actuals, rosters, ruled]) k.drop(); try { for (const k of Object.keys(localStorage)) if (k.startsWith(DRAFT)) localStorage.removeItem(k); } catch { /* nothing kept */ } });

// ---- the week on screen: what is typed or dragged, every step of it kept so any of it can be undone
type Step = { rows: Row[]; t: string; tag?: string; at: number };
type Said = { t: string; n: number; can: "undo" | "redo" | "" };
type St = { rows: Row[]; past: Step[]; next: Step[]; said: Said | null };
type Act = { a: "do"; rows: Row[]; t: string; tag?: string; quiet?: boolean } | { a: "undo" } | { a: "redo" } | { a: "load"; rows: Row[] } | { a: "hush" };
function step(s: St, x: Act): St {
  const n = (s.said?.n || 0) + 1;
  if (x.a === "do") {
    if (x.rows === s.rows) return s; const top = s.past[s.past.length - 1], now = Date.now();
    // a run of the same small change (typing in one box, stepping one time) is one step to undo
    const joined = !!x.tag && !!top && top.tag === x.tag && now - top.at < 5000, past = joined ? s.past.slice(0, -1).concat([{ ...top, at: now }]) : s.past.concat([{ rows: s.rows, t: x.t, tag: x.tag, at: now }]).slice(-200);
    return { rows: x.rows, past, next: [], said: x.quiet ? s.said : { t: x.t, n, can: "undo" } };
  }
  if (x.a === "undo") { const top = s.past[s.past.length - 1]; if (!top) return s; return { rows: top.rows, past: s.past.slice(0, -1), next: s.next.concat([{ ...top, rows: s.rows }]), said: { t: "Undone: " + top.t, n, can: "redo" } }; }
  if (x.a === "redo") { const top = s.next[s.next.length - 1]; if (!top) return s; return { rows: top.rows, past: s.past.concat([{ ...top, rows: s.rows, tag: undefined }]), next: s.next.slice(0, -1), said: { t: "Done again: " + top.t, n, can: "undo" } }; }
  if (x.a === "load") return { rows: x.rows, past: [], next: [], said: null };
  return s.said ? { ...s, said: null } : s;
}
const SAVE_WHY: Record<string, string> = { store: "This store isn't on file, so the week wasn't saved.", week: "The week has to start on a Sunday, so it wasn't saved.", rows: "This week couldn't be saved as it is. It may be too long." };
export type WeekState = ReturnType<typeof useWeek>;
/** One store's week while it is open. got is what the database holds, or nothing when it couldn't be read (saving is then off) */
export function useWeek(code: string, week: string, got: Saved | null) {
  const draft0 = React.useMemo(() => draftGet(code, week), [code, week]);
  const [base, setBase] = React.useState<Row[]>(got ? got.rows : []), [at, setAt] = React.useState<string | null>(got ? got.at : null), [isSaved, setIsSaved] = React.useState(!!got?.saved);
  const [s, send] = React.useReducer(step, null, (): St => ({ rows: draft0 && !(got && same(forSave(draft0), forSave(got.rows))) ? draft0 : got ? got.rows : [], past: [], next: [], said: null }));
  const [busy, setBusy] = React.useState(false), [err, setErr] = React.useState(""), [clash, setClash] = React.useState<Saved | null>(null);
  const dirty = !same(forSave(s.rows), forSave(base));
  React.useEffect(() => { draftSet(code, week, dirty ? s.rows : null); }, [s.rows, dirty, code, week]);
  /** Any change to the week. t is what it was, in words, for the Undo line; a tag joins a run of the same small change into one step */
  const act = React.useCallback((rows: Row[] | null | undefined, t: string, tag?: string, quiet?: boolean) => { if (rows) { setErr(""); send({ a: "do", rows, t, tag, quiet }); } }, []);
  const undo = React.useCallback(() => send({ a: "undo" }), []), redo = React.useCallback(() => send({ a: "redo" }), []), hush = React.useCallback(() => send({ a: "hush" }), []);
  async function save(over = false) {
    if (busy || !got) return; setBusy(true); setErr(""); setClash(null); const out = forSave(s.rows);
    try {
      // look first: if this week was saved from somewhere else since it was opened here, ask before writing over it
      if (!over) { const now = await db.rpc("dunkin_schedule_get", { p_store: code, p_week: week }), n = now.data as any; if (!now.error && n && n.allowed !== false && (n.updated_at || null) !== at) { setClash({ rows: tidy(n.rows), saved: !!n.saved, at: n.updated_at || null }); setBusy(false); return; } }
      const { data, error } = await db.rpc("dunkin_schedule_save", { p_store: code, p_week: week, p_rows: out }), d = data as any;
      if (error || !d) setErr("Couldn't save. Your changes are kept on this device. Try again in a minute.");
      else if (d.allowed === false) setErr("Your sign-in can't save schedules yet. Your changes are kept on this device.");
      else if (!d.saved) setErr(SAVE_WHY[d.why] || "Couldn't save. Your changes are kept on this device.");
      else { weeks.put(wk(code, week), { rows: out, saved: true, at: d.updated_at || null }); lists.drop(code); setBase(out); setAt(d.updated_at || null); setIsSaved(true); draftSet(code, week, null); tell(); }
    } catch { setErr("Couldn't save. Check your connection. Your changes are kept on this device."); }
    setBusy(false);
  }
  /** Take the week that was saved from somewhere else in place of this one. It can be undone */
  const loadClash = () => { if (!clash) return; weeks.put(wk(code, week), clash); send({ a: "do", rows: clash.rows, t: "Loaded the week that was saved." }); setBase(clash.rows); setAt(clash.at); setIsSaved(clash.saved); setClash(null); };
  return { rows: s.rows, base, dirty, at, isSaved, busy, err, clash, said: s.said, canUndo: s.past.length > 0, canRedo: s.next.length > 0, canSave: !!got, act, undo, redo, hush, save, loadClash, setErr };
}
