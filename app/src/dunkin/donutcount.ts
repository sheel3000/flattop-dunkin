// Donuts > Count the case: the shapes of the answers, the draft a phone keeps, how a photo's result or a typed list is read, and the sums. Nothing that draws.
// Two counts a day: 'open' is what is in the case in the morning, 'close' is what is left at the end, before it is thrown out. Checked by app/test/donutcount.test.ts.
// The shape a photo count arrives in is written down in docs/closing_count.md: change both together.

export type Grp = "Donuts" | "Munchkins";
export type Moment = "open" | "close";
/** A kind on the list. came: on the day's delivery. kept: kept from the night before. usual: what comes on a usual such weekday. photo: the photo counter's id for it */
export type Kind = { code: string; product: string; fancy?: boolean; came?: number | null; kept?: number | null; usual?: number | null; photo: string };
export type Saved = { left: number | null; out: number | null; kept: number | null; given: number | null; /** code: [left, kept, given] */ kinds: Record<string, [number, number | null, number | null]> | null; names: Record<string, string> | null; whole: boolean; source: string; saves: number; at: string; me: boolean; note: string | null };
export type Check = { started: number | null; started_from: string | null; pieces_left: number; pieces_out: number | null; thrown: number | null; kept: number | null; given: number | null; sold: number | null; rung: number | null; apart: number | null; near: number; agree: boolean | null; delivered: number | null; kept_before: number | null; left_cost: number | null };
/** code, name, started with, left, sold, sold out, sure */
export type Sold = [string, string, number | null, number | null, number | null, boolean, boolean];
/** day, group, left, out, delivered, rung up */
export type Night = [string, Grp, number, number | null, number | null, number | null];
export type Photo = { id: number; counts: Record<string, number>; corrected: boolean; at: string };
export type Form = { allowed: boolean; tonight: string; first: string; stores: string[]; store?: string; day?: string; basis?: "delivered" | "usual" | "none"; kinds?: Kind[]; more?: Kind[]; kept?: Record<string, [string | null, number]> | null; came?: Record<Grp, number> | null; rung?: Record<Grp, number> | null; usual?: Partial<Record<Grp, { came: number; gap: number | null; days: number }>> | null;
  counts?: Partial<Record<Moment, Partial<Record<Grp, Saved>>>> | null; check?: Partial<Record<Grp, Check>> | null; sold?: Sold[] | null; /** the last hour a flavor was picked at the register */ last?: Record<string, number> | null; photo?: Partial<Record<Moment, Photo>> | null; nights?: Night[] };

/** The two that are one number: all donuts together, and Munchkins */
export const ALL = "*donuts", MUNCH = "*munchkins";
/** Donuts a photo saw that could be more than one kind on the list: both long johns are one thing to the counter */
export type Split = { id: string; n: number; codes: string[] };
/** What becomes of what is left: thrown out, some kept or given away, or nobody knows yet. "" until it is asked */
export type Fate = "" | "out" | "some" | "skip";
export type Draft = { v: 2; mode: "kinds" | "one"; n: Record<string, number>; fate: Fate; kept: Record<string, number>; given: Record<string, number>; out: Partial<Record<Grp, number>>; note: string; /** kinds added to the list */ more: Kind[]; photo?: { n: Record<string, number>; fixed: boolean; id?: number; splits: Split[] };
  /** the name this save goes by once it was sent, and what was asked. Gone when a number changes, so a changed count is never taken for one already in */ id?: string; ask?: string[]; /** sent, and not known to be in */ waiting?: boolean };
export const fresh = (mode: "kinds" | "one" = "kinds"): Draft => ({ v: 2, mode, n: {}, fate: "", kept: {}, given: {}, out: {}, note: "", more: [] });
/** A change to a draft: whatever was sent before is no longer this count */
export const edit = (d: Draft, x: Partial<Draft>): Draft => ({ ...d, ...x, id: undefined, ask: undefined, waiting: false });

/** The night belongs to the day it started on: until 4 AM in Chicago it is still yesterday's close */
export const night = (now = new Date()): string => new Date(now.getTime() - 4 * 3600000).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
/** From 4 AM until noon a phone opens on the morning count */
export const momentNow = (now = new Date()): Moment => { const h = Number(now.toLocaleString("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" })); return h >= 4 && h < 12 ? "open" : "close"; };

// ---- the draft
export const listOf = (f: Pick<Form, "kinds"> | null, d: Draft): Kind[] => { const K = f?.kinds || []; return K.concat(d.more.filter((m) => !K.some((k) => k.code === m.code))); };
/** What has to be answered, in the order it is asked */
export const asked = (kinds: Kind[], d: Draft): string[] => (d.mode === "one" || !kinds.length ? [ALL] : kinds.map((k) => k.code)).concat(MUNCH);
export const blank = (ask: string[], d: Draft) => ask.filter((c) => d.n[c] == null);
/** The next one still to fill after this one, going round. "" when everything is answered */
export function after(ask: string[], d: Draft, at: string): string { const i = ask.indexOf(at), L = ask.slice(i + 1).concat(ask.slice(0, i + 1)); return L.find((c) => d.n[c] == null) || ""; }
export const openSplits = (d: Draft, ask?: string[]): Split[] => (d.photo?.splits || []).filter((s) => (!ask || s.codes.some((c) => ask.includes(c))) && s.codes.some((c) => d.n[c] == null));
/** One number in, or taken out with null. Of donuts the photo couldn't tell apart, the last kind left gets what the others don't account for */
export function put(d: Draft, code: string, v: number | null): Draft {
  const n = { ...d.n }; if (v == null) delete n[code]; else n[code] = Math.max(0, Math.min(5000, Math.round(v)));
  if (v != null) for (const s of openSplits(d)) if (s.codes.includes(code)) { const left = s.codes.filter((c) => n[c] == null); if (left.length === 1) n[left[0]] = Math.max(0, s.n - s.codes.reduce((t, c) => t + (n[c] || 0), 0)); }
  return edit(d, { n });
}
/** What should be there in the morning: the delivery and what was kept. Null when the delivery isn't on file */
export function expected(f: Form | null, c: string, K: Kind[]): number | null {
  if (!f || f.basis !== "delivered") return null; const kept = (g: string) => Object.entries(f.kept || {}).reduce((t, [k, v]) => t + (g === MUNCH ? (k === MUNCH ? v[1] : 0) : k === MUNCH ? 0 : v[1]), 0);
  if (c === MUNCH) return f.came ? f.came.Munchkins + kept(MUNCH) : null; if (c === ALL) return f.came ? f.came.Donuts + kept(ALL) : null;
  const k = K.find((x) => x.code === c); return k && (k.came != null || k.kept != null) ? (k.came || 0) + (k.kept || 0) : null;
}
/** Everything still empty at once. At close: none left, except Munchkins and donuts the photo saw and nobody has split yet. In the morning: as delivered */
export function rest(d: Draft, ask: string[], want?: (c: string) => number | null): Draft { const held = new Set(openSplits(d, ask).flatMap((s) => s.codes)), n = { ...d.n }; for (const c of blank(ask, d)) if (!held.has(c)) { if (want) { const e = want(c); if (e != null) n[c] = e; } else if (c !== MUNCH) n[c] = 0; } return edit(d, { n }); }
export const donuts = (ask: string[], d: Draft) => ask.filter((c) => c !== MUNCH).reduce((t, c) => t + (d.n[c] || 0), 0);
export const total = (ask: string[], d: Draft) => ask.reduce((t, c) => t + (d.n[c] || 0), 0);
export const empty = (d: Draft) => !Object.keys(d.n).length && !Object.keys(d.out).length && !d.note;
/** The kinds where more is kept and given away than was left */
export const tooMany = (ask: string[], d: Draft) => (d.fate === "some" ? ask.filter((c) => (d.kept[c] || 0) + (d.given[c] || 0) > (d.n[c] || 0)) : []);
/** hand, photo (every number as the photo had it) or photo_corrected */
export function source(d: Draft): "hand" | "photo" | "photo_corrected" { const p = d.photo; if (!p || d.mode === "one" || (!Object.keys(p.n).length && !p.splits.length)) return "hand"; return p.fixed || Object.entries(p.n).some(([c, v]) => d.n[c] !== v) || p.splits.some((s) => s.codes.reduce((t, c) => t + (d.n[c] || 0), 0) !== s.n) ? "photo_corrected" : "photo"; }
/** What dunkin_donut_count_save is sent */
export function send(d: Draft, ask: string[], store: string, day: string, moment: Moment, id: string, sure = false): Record<string, unknown> {
  const close = moment === "close", told = close && (d.fate === "out" || d.fate === "some" || !total(ask, d)), line = (c: string) => ({ left: d.n[c], ...(told ? { kept: d.fate === "some" ? d.kept[c] || 0 : 0, given: d.fate === "some" ? d.given[c] || 0 : 0 } : {}) }), o = (g: Grp) => (!close || d.out[g] == null ? {} : { out: d.out[g] }), src = source(d);
  return { id, store, day, moment, source: src, ...(src !== "hand" && d.photo?.id ? { photo_id: d.photo.id } : {}), ...(d.note.trim() ? { note: d.note.trim().slice(0, 300) } : {}), ...(sure ? { sure: true } : {}),
    donuts: { ...(ask.includes(ALL) ? line(ALL) : { kinds: ask.filter((c) => c !== MUNCH).map((code) => ({ code, ...line(code) })) }), ...o("Donuts") }, munchkins: { ...line(MUNCH), ...o("Munchkins") } };
}
/** A count that is in, as a draft to change */
export function reopen(f: Form, moment: Moment): Draft {
  const C = f.counts?.[moment], D = C?.Donuts, M = C?.Munchkins, d = fresh(D && !D.kinds ? "one" : "kinds"), K = f.kinds || [], take = (c: string, l: number | null, k: number | null, g: number | null) => { if (l != null) d.n[c] = l; if (k) d.kept[c] = k; if (g) d.given[c] = g; };
  if (D?.kinds) { for (const [c, [l, k, g]] of Object.entries(D.kinds)) take(c, l, k, g); d.more = Object.keys(D.kinds).filter((c) => !K.some((k) => k.code === c)).map((c) => (f.more || []).find((m) => m.code === c) || { code: c, product: D.names?.[c] || "Another kind", photo: "other" }); } else if (D) take(ALL, D.left, D.kept, D.given);
  if (M) take(MUNCH, M.left, M.kept, M.given); if (D?.out != null) d.out.Donuts = D.out; if (M?.out != null) d.out.Munchkins = M.out; d.note = D?.note || M?.note || "";
  if (moment === "close") d.fate = D?.kept == null && M?.kept == null ? "skip" : Object.keys(d.kept).length || Object.keys(d.given).length ? "some" : "out"; return d;
}
/** Quick numbers for the pad. At close: small ones for a kind, dozens for all donuts together, tens for Munchkins. In the morning: what should be there, and a little either side */
export function quick(code: string, came?: number | null, want?: number | null): number[] {
  if (want != null && want > 0) { const by = code === MUNCH ? [0, -120, -60, -25, -10, 10, 25, 60, 120] : [0, -12, -6, -3, -2, -1, 1, 2, 3, 6, 12], L = Array.from(new Set([0, ...by.map((x) => want + x)])).filter((x) => x >= 0).sort((a, b) => a - b); return L.slice(0, 12); }
  return code === MUNCH ? [0, 10, 20, 30, 40, 50, 75, 100, 150, 200, 300, 400] : code === ALL ? [0, 12, 24, 36, 48, 60, 72, 96, 120, 144, 180, 240] : came != null && came <= 12 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] : [0, 1, 2, 3, 4, 6, 8, 10, 12, 18, 24, 36];
}
/** The check on the truck: kinds that were not as delivered in the morning, and by how many */
export function truck(f: Form): { name: string; n: number }[] { const D = f.counts?.open?.Donuts, M = f.counts?.open?.Munchkins, o: { name: string; n: number }[] = []; if (D?.kinds) { const K = f.kinds || []; for (const k of K) { const e = expected(f, k.code, K), n = D.kinds[k.code]?.[0] ?? 0; if (e != null && n !== e) o.push({ name: k.product, n: n - e }); else if (e == null && n) o.push({ name: k.product, n }); } } else if (D?.left != null) { const e = expected(f, ALL, []); if (e != null && e !== D.left) o.push({ name: "Donuts", n: D.left - e }); }
  if (M?.left != null) { const e = expected(f, MUNCH, []); if (e != null && e !== M.left) o.push({ name: "Munchkins", n: M.left - e }); } return o.sort((a, b) => a.n - b.n); }

// ---- a photo's result, or a list off paper
/** The photo counter's ids (brain.js there), and every name one goes by */
export const PHOTO: Record<string, string[]> = { glazed: ["Glazed"], choc_frosted: ["Chocolate frosted"], choc_sprinkles: ["Chocolate with sprinkles"], straw_sprinkles: ["Strawberry with sprinkles"], straw: ["Strawberry frosted"], vanilla_sprinkles: ["Vanilla with sprinkles"], vanilla: ["Vanilla frosted"], boston: ["Boston Kreme", "Boston Creme", "Boston Cream"], jelly: ["Jelly"], creme: ["Bavarian or Vanilla Creme", "Bavarian Kreme", "Vanilla Creme"], old_fashioned: ["Old fashioned"], glazed_choc: ["Glazed chocolate"], double_choc: ["Double chocolate"], powdered: ["Powdered"], cinnamon: ["Cinnamon or sugared", "Cinnamon"], cruller: ["French cruller", "Cruller"], blueberry: ["Glazed blueberry", "Blueberry"], coffee_roll: ["Coffee roll"], fritter: ["Apple fritter", "Fritter"], crumb: ["Butternut, crumb, coconut"], maple: ["Maple frosted"], bar: ["Long john or éclair", "Long john", "Eclair"], other: ["Seasonal or other", "Another kind"], munchkin: ["Munchkin"] };
export const photoName = (id: string) => (PHOTO[id] || [id])[0];
const known = (k: string) => Object.prototype.hasOwnProperty.call(PHOTO, k), plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().replace(/s\b/g, ""), IDS = new Map(Object.entries(PHOTO).flatMap(([id, N]) => N.map((n) => [plain(n), id] as const)));
const whole = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 5000;
export type Read = { /** by the counter's id */ counts: Record<string, number>; /** by the kitchen's own code */ codes: Record<string, number>; fixed: boolean; /** lines that couldn't be read */ bad: string[]; /** it is the counter's order for tomorrow, not a count */ order?: boolean };
const adder = (r: Read, kinds: Kind[]) => { const byName = new Map(kinds.map((k) => [plain(k.product), k.code])); return (name: string, n: unknown) => { const p = plain(name), c = byName.get(p), id = IDS.get(p) || (known(name) ? name : ""); if (!whole(n) || (!c && !id)) return false; if (c) r.codes[c] = (r.codes[c] || 0) + n; else r.counts[id!] = (r.counts[id!] || 0) + n; return true; }; };
/** Named counts from a photo that is waiting: keys are the kitchen's product names or the counter's ids */
export function named(counts: Record<string, number>, fixed: boolean, kinds: Kind[]): Read { const r: Read = { counts: {}, codes: {}, fixed, bad: [] }, add = adder(r, kinds); for (const [k, v] of Object.entries(counts)) if (!add(k, v)) r.bad.push(k); return r; }
/** Reads what was typed or pasted: lines such as "12 Glazed" and "Glazed 12", the counter's list copied off its page, or the written-down shape */
export function read(text: string, kinds: Kind[] = []): Read {
  const r: Read = { counts: {}, codes: {}, fixed: false, bad: [] }, t = text.trim(), add = adder(r, kinds); if (!t) return r;
  if (t[0] === "{") { try { const j = JSON.parse(t), q = named(j && typeof j.counts === "object" && j.counts ? j.counts : j, j?.corrected === true, kinds); return q; } catch { r.bad.push("That isn't a whole result."); } return r; }
  let name = ""; const drop = () => { if (name) r.bad.push(name); name = ""; };
  for (const raw of t.split(/\r?\n|;/)) {
    const s = raw.replace(/\$\s?[\d.,]+/g, " ").replace(/[−–+]/g, " ").replace(/\s+/g, " ").trim(); if (!s || /^-+$/.test(s)) continue;
    if (/\border \d+\b/i.test(s)) { r.order = true; continue; }
    if (/^(by variety|donuts? left|cost of what'?s left|what'?s left.*|\d+ donuts? left)$/i.test(s) || /^add a /i.test(s)) continue;
    let m = /^(\d{1,4})$/.exec(s); if (m) { if (name) { if (!add(name, Number(m[1]))) r.bad.push(name + " " + m[1]); name = ""; } continue; }
    m = /^(\d{1,4})\s*(?:[x×]\s+)?[.:)-]?\s*(\D.*)$/i.exec(s); if (m && add(m[2], Number(m[1]))) { drop(); continue; }
    m = /^(\D.*?)[\s:=,x×-]+(\d{1,4})$/i.exec(s); if (m && add(m[1], Number(m[2]))) { drop(); continue; }
    drop(); if (/\d/.test(s)) r.bad.push(s.slice(0, 60)); else name = s.slice(0, 60);
  }
  drop(); if (r.order) { r.counts = {}; r.codes = {}; } return r;
}
export const readAny = (r: Read) => Object.keys(r.counts).length + Object.keys(r.codes).length > 0;
/** Read counts onto the list. One match fills in; two wait for a person to split them; none goes under a kind other stores take, or "Another kind" */
export function photoIn(d: Draft, r: Pick<Read, "counts" | "codes" | "fixed">, kinds: Kind[], more: Kind[] = [], photo?: number | true): Draft {
  const o: Draft = edit(d, { mode: "kinds", n: { ...d.n }, more: d.more.slice() }), got: Record<string, number> = {}, splits: Split[] = [], listed = () => listOf({ kinds }, o); let odd = 0;
  for (const [c, n] of Object.entries(r.codes)) { got[c] = n; const m = more.find((x) => x.code === c); if (!listed().some((x) => x.code === c) && m) o.more.push(m); }
  for (const [k, n] of Object.entries(r.counts)) { if (k === "munchkin") { got[MUNCH] = n; continue; } const hit = listed().filter((x) => x.photo === k && x.code !== "other" && r.codes[x.code] == null);
    if (k !== "other" && hit.length === 1) got[hit[0].code] = (got[hit[0].code] || 0) + n; else if (k !== "other" && hit.length > 1) { if (n) { splits.push({ id: k, n, codes: hit.map((x) => x.code) }); for (const x of hit) delete o.n[x.code]; } else for (const x of hit) got[x.code] = got[x.code] || 0; }
    else { const m = k === "other" ? [] : more.filter((x) => x.photo === k); if (m.length === 1) { o.more.push(m[0]); got[m[0].code] = n; } else odd += n; } }
  if (odd) { if (!listed().some((x) => x.code === "other")) o.more.push({ code: "other", product: "Another kind", photo: "other" }); got.other = odd; }
  Object.assign(o.n, got); if (photo || splits.length) o.photo = { n: photo ? got : {}, fixed: r.fixed, splits, ...(typeof photo === "number" ? { id: photo } : {}) }; return o;
}

// ---- what the counts say
/** "The count and the register agree within 14 donuts (3%)." Null until both are in */
export function agreeLine(g: Grp, c: Check | undefined): { ok: boolean; t: string } | null {
  if (!c || c.agree == null || c.apart == null || c.sold == null) return null; const n = Math.abs(c.apart), w = g === "Donuts" ? (n === 1 ? "donut" : "donuts") : n === 1 ? "Munchkin" : "Munchkins", p = c.started ? " (" + Math.round((100 * n) / c.started) + "%)" : "";
  return c.agree ? { ok: true, t: n ? "The count and the register agree within " + n + " " + w + p + "." : "The count and the register agree." } : { ok: false, t: "The count says " + n + " " + w + p + (c.apart > 0 ? " more were sold than the register rang up." : " fewer were sold than the register rang up.") };
}
/** store, day, group, left, out, delivered, rung up, source, saves, started, started from, sold, agrees, thrown out, kept, given, cost of what was left, kinds sold out */
export type CRow = [string, string, Grp, number, number | null, number | null, number | null, string, number, number | null, string | null, number | null, boolean | null, number | null, number | null, number | null, number | null, number | null];
/** store, product, nights, sold (sure nights), sure nights, left, started with, nights sold out */
export type KRow = [string, string, number, number | null, number, number | null, number | null, number];
export type View = { allowed: boolean; tonight: string; from: string; stores: string[]; rows: CRow[]; opens: [string, string][]; kinds: KRow[] };
/** What wasn't sold, as the register gap would have it: left at close, and what went out during the day */
export const real = (r: CRow) => Number(r[3]) + Number(r[4] || 0);
/** Delivered minus rung up, never below zero. Null where one of the two isn't on file */
export const gapOf = (r: CRow): number | null => (r[5] == null || r[6] == null ? null : Math.max(0, Number(r[5]) - Number(r[6])));
const back = (d: string, n: number) => new Date(new Date(d + "T12:00:00Z").getTime() - n * 864e5).toISOString().slice(0, 10), dow = (d: string) => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7;
/** Nights in a row up to tonight; until tonight is counted, up to last night */
export function inRow(days: Iterable<string>, tonight: string): number { const D = new Set(days); let d = D.has(tonight) ? tonight : back(tonight, 1), n = 0; while (D.has(d)) { n++; d = back(d, 1); } return n; }
export type Sum = { /** nights with a count */ n: number; left: number; /** dollars at the kitchen's price, on nights with one */ cost: number; /** nights that also have the delivery and the register */ both: number; /** on those nights: what the register gap said, and what was really not sold */ gap: number; real: number; /** of the nights held against the register, how many agree */ held: number; agree: number };
export function sum(rows: CRow[]): Sum { const o: Sum = { n: 0, left: 0, cost: 0, both: 0, gap: 0, real: 0, held: 0, agree: 0 }; for (const r of rows) { o.n++; o.left += Number(r[3]); o.cost += Number(r[16] || 0); const g = gapOf(r); if (g != null) { o.both++; o.gap += g; o.real += real(r); } if (r[12] != null) { o.held++; if (r[12]) o.agree++; } } return o; }
/** The share of the register gap that was really there, in percent. Null without a night to compare */
export const share = (s: Sum): number | null => (s.both && s.gap > 0 ? (100 * s.real) / s.gap : null);
export type SRow = { code: string; row: number; nights: number; last: string; all: Sum; /** Monday first */ week: Sum[] };
export function byStore(rows: CRow[], g: Grp, tonight: string): SRow[] {
  const by = new Map<string, CRow[]>(); for (const r of rows) by.set(r[0], (by.get(r[0]) || []).concat([r]));
  return [...by].map(([code, L]) => { const days = new Set(L.map((r) => r[1])), G = L.filter((r) => r[2] === g); return { code, row: inRow(days, tonight), nights: days.size, last: [...days].sort().pop()!, all: sum(G), week: Array.from({ length: 7 }, (_, i) => sum(G.filter((r) => dow(r[1]) === i))) }; }).sort((a, b) => b.row - a.row || b.nights - a.nights || a.code.localeCompare(b.code));
}
/** Kinds over the stores in view: sold a night on nights that agree with the register, left a night, and how often a kind ran out */
export type KSum = { name: string; nights: number; sure: number; sold: number | null; left: number; outs: number };
export function byKind(rows: KRow[]): KSum[] { const m = new Map<string, { nights: number; sure: number; sold: number; left: number; outs: number }>(); for (const r of rows) { const x = m.get(r[1]) || { nights: 0, sure: 0, sold: 0, left: 0, outs: 0 }; x.nights += r[2]; x.sold += Number(r[3] || 0); x.sure += r[4]; x.left += Number(r[5] || 0); x.outs += r[7]; m.set(r[1], x); } return [...m].filter(([, x]) => x.nights).map(([name, x]) => ({ name, nights: x.nights, sure: x.sure, sold: x.sure ? x.sold / x.sure : null, left: x.left / x.nights, outs: x.outs })); }

// ---- the pilot
export type Why = "out" | "most" | "big" | "small" | "middle";
export type Choice = { code: string; why: Why; came: number; share: number; match?: string; match_came?: number; match_share?: number };
export type PStore = { code: string; match: string; came: number; share: number; match_came: number; match_share: number };
export type Cand = { code: string; came: number | null; share: number | null; changed: number | null; night: boolean; ok: boolean };
export type Part = "before" | "count" | "order";
/** store, part, days with both numbers, delivered, rung up, cost of the gap, donut and Munchkin sales, all sales, visits */
export type PRow = [string, Part, number, number, number, number, number | null, number | null, number | null];
/** store, part, nights counted, left, cost of it, kinds sold out, nights counted by kind */
export type NRow = [string, Part, number, number | null, number | null, number | null, number];
export type Rule = { left_down: number; sold_out_up: number; sales_slack: number; nights: number };
export type Pilot = { allowed: boolean; owner: boolean; tonight: string; rule: Rule; picks?: Choice[]; start?: string; stores?: Cand[]; pilot?: { id: number; start: string; order_from: string; to: string; rule: Rule; started_at: string; ended_at: string | null; why: string | null; stores: PStore[] }; rows?: PRow[]; counts?: NRow[] };
/** A day on average over some stores in one part: each store's own average, added up. Null when one of them has no day on file there */
export type Avg = { left: number; cost: number; sales: number | null; net: number | null; visits: number | null };
export function avg(rows: PRow[], codes: string[], part: Part): Avg | null {
  const L = codes.map((c) => rows.find((r) => r[0] === c && r[1] === part && r[2] > 0)); if (!codes.length || L.some((r) => !r)) return null; const s = (i: number) => (L.some((r) => r![i] == null) ? null : L.reduce((t, r) => t + Number(r![i]) / r![2], 0));
  return { left: L.reduce((t, r) => t + (r![3] - r![4]) / r![2], 0), cost: s(5)!, sales: s(6), net: s(7), visits: s(8) };
}
const pct = (now: number | null | undefined, was: number | null | undefined) => (now == null || was == null || was <= 0 ? null : (100 * now) / was - 100);
/** The change at the pilot stores after the matched stores' own change is taken out, in percent */
export const beyond = (p: number | null, m: number | null) => (p == null || m == null || m <= -100 ? null : 100 * ((100 + p) / (100 + m)) - 100);
export type Line = { k: "nights" | "left" | "out" | "sales"; ok: boolean | null; /** pilot stores, matched stores, and the one after the other, in percent */ p: number | null; m: number | null; v: number | null };
export type Verdict = { /** wait: not started ordering. early: ordering, not over. yes, no: over. thin: over, but not enough counted or on file */ is: "wait" | "early" | "yes" | "no" | "thin"; lines: Line[] };
/** The rule that was written down when the pilot started, applied to what is on file */
export function verdict(d: Pilot): Verdict {
  const P = d.pilot!, R = P.rule, rows = d.rows || [], C = d.counts || [], pc = P.stores.map((s) => s.code), mc = P.stores.map((s) => s.match), of = (codes: string[], part: Part) => avg(rows, codes, part), pb = of(pc, "before"), po = of(pc, "order"), mb = of(mc, "before"), mo = of(mc, "order");
  const gone = (a: string, z: string) => Math.max(0, Math.round((new Date(z + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 864e5)), end = P.ended_at && P.ended_at.slice(0, 10) < P.to ? P.ended_at.slice(0, 10) : P.to, upto = d.tonight < end ? d.tonight : end, nights = gone(P.start, upto) + (d.tonight > end ? 1 : 0), got = C.reduce((t, r) => t + r[2], 0), nv = nights ? (100 * got) / (nights * pc.length) : null;
  const outs = (part: Part) => { const L = C.filter((r) => r[1] === part && r[6] > 0), n = L.reduce((t, r) => t + r[6], 0); return n ? L.reduce((t, r) => t + Number(r[5] || 0), 0) / n : null; }, oc = outs("count"), oo = outs("order"), lp = pct(po?.left, pb?.left), lm = pct(mo?.left, mb?.left), lv = beyond(lp, lm), sp = pct(po?.sales, pb?.sales), sm = pct(mo?.sales, mb?.sales), sv = beyond(sp, sm);
  const lines: Line[] = [{ k: "nights", ok: nv == null ? null : nv >= R.nights, p: nv, m: null, v: nv }, { k: "left", ok: lv == null ? null : lv <= -R.left_down, p: lp, m: lm, v: lv }, { k: "out", ok: oc == null || oo == null ? null : oo <= oc + R.sold_out_up + 1e-9, p: oo, m: oc, v: oc == null || oo == null ? null : oo - oc }, { k: "sales", ok: sv == null ? null : sv >= -R.sales_slack, p: sp, m: sm, v: sv }];
  const over = d.tonight > P.to || !!P.ended_at; return { is: d.tonight < P.order_from && !P.ended_at ? "wait" : !over ? "early" : lines.some((l) => l.ok == null) || !lines[0].ok ? "thin" : lines.every((l) => l.ok) ? "yes" : "no", lines };
}
