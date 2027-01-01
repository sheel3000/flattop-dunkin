// One small card for every chart and every bar. A mouse points, a finger taps or slides along, the arrow keys step: all three open the same card.
// How it works: a chart is a box with data-chart, its bars, points, boxes or rows carry data-i, and the chart says what the card reads for each (useCard, or <Tips> in a page).
// Everything else is here, once: finding the nearest bar, the highlight, where the card goes, and closing it. Moving along a chart draws only the card:
// the highlight is an attribute on the page's own elements, so no chart and no page is drawn again.
import * as React from "react";
import { Icon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export type SayRow = { k: string; v: string; /** its color on the chart */ c?: string; as?: "box" | "line" | "dash" };
export type Say = { /** the day, the store or the item */ t: string; /** one number for all of it, across from the title: the total of a stacked bar */ tv?: string; /** at most four are shown */ rows: SayRow[]; /** quiet lines under them: the change on last year or on the middle store, or a fact about the day */ s?: (string | null | undefined | false)[]; /** what the last row says when a tap on this bar opens something. A mouse click opens it at once */ open?: string };
/** x: the nearest bar or point left to right. xy: the nearest dot. hit: what is right under the pointer, for rows, boxes and segments */
export type Mode = "x" | "xy" | "hit";
type Reg = { get: (i: string) => Say | null; run?: (i: string) => void };
type How = "mouse" | "touch" | "key";
type Cur = { root: HTMLElement; el: Element; i: string; how: How; /** where the finger is, so the card does not open under it */ y?: number };

const REG = new WeakMap<Element, Reg>(), subs = new Set<() => void>();
let cur: Cur | null = null, ver = 0, spots: { root: Element; L: { el: Element; i: string; x: number; y: number }[] } | null = null;
const emit = () => { ver++; subs.forEach((f) => f()); };
const rootOf = (t: EventTarget | null) => { const r = t instanceof Element ? t.closest("[data-chart]") as HTMLElement | null : null; return r && REG.has(r) ? r : null; };
const marksIn = (root: Element) => [...root.querySelectorAll("[data-i]")].filter((m) => m.closest("[data-chart]") === root && m.getClientRects().length > 0);
const markOf = (t: EventTarget | null, root: Element) => { const m = t instanceof Element ? t.closest("[data-i]") : null; return m && m.closest("[data-chart]") === root ? m : null; };
const keyOf = (m: Element) => m.getAttribute("data-i") || "";
const paint = (root: HTMLElement, i: string | null) => { root.querySelectorAll("[data-on]").forEach((m) => m.removeAttribute("data-on")); if (i == null) { root.removeAttribute("data-hot"); return; } root.setAttribute("data-hot", ""); root.querySelectorAll('[data-i="' + CSS.escape(i) + '"]').forEach((m) => m.setAttribute("data-on", "")); };
export const closeCard = () => { spots = null; if (!cur) return; paint(cur.root, null); cur = null; emit(); };
function show(root: HTMLElement, el: Element, how: How, y?: number) { const i = keyOf(el); if (cur && cur.root === root && cur.i === i && cur.el === el && cur.how === how) return; if (!REG.get(root)?.get(i)) { if (cur?.root === root) closeCard(); return; } if (cur && cur.root !== root) paint(cur.root, null); cur = { root, el, i, how, y }; paint(root, i); emit(); }
/** Which bar or point a place on the screen belongs to */
function near(root: HTMLElement, t: EventTarget | null, x: number, y: number): Element | null {
  const mode = root.dataset.chart as Mode; if (mode === "hit") return markOf(t, root);
  if (!spots || spots.root !== root) spots = { root, L: marksIn(root).map((el) => { const r = (el.querySelector("[data-b]") || el).getBoundingClientRect(), q = mode === "x" ? el.getBoundingClientRect() : r; return { el, i: keyOf(el), x: q.left + q.width / 2, y: r.top + r.height / 2 }; }) };
  let best: Element | null = null, far = mode === "x" ? 1e9 : 46; for (const s of spots.L) { const d = mode === "x" ? Math.abs(s.x - x) : Math.hypot(s.x - x, s.y - y); if (d < far) { far = d; best = s.el; } } return best;
}
const open = (c: Cur) => { const r = REG.get(c.root), say = r?.get(c.i); if (!say?.open) return; closeCard(); if (r!.run) r!.run(c.i); else c.el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); };

let on = false;
function install() {
  if (on) return; on = true;
  let down: { root: HTMLElement | null; t: EventTarget | null; x: number; y: number; slid: boolean } | null = null, eat = 0, keys = false, kept = 0;
  const inCard = (t: EventTarget | null) => t instanceof Element && !!t.closest("[data-hover-card]"), W = window, cap = { capture: true, passive: true } as const;
  W.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") { if (e.buttons && !rootOf(e.target)) return; const root = rootOf(e.target); if (!root) { if (cur?.how === "mouse") closeCard(); return; } const m = near(root, e.target, e.clientX, e.clientY); if (m) show(root, m, "mouse"); else if (cur?.how === "mouse" && (cur.root !== root || root.dataset.chart === "xy")) closeCard(); return; }
    if (!down || !down.root || down.root.dataset.chart === "hit") return; const dx = Math.abs(e.clientX - down.x), dy = Math.abs(e.clientY - down.y); if (!down.slid && (dx < 8 || dx < dy)) return; down.slid = true; const m = near(down.root, e.target, e.clientX, e.clientY); if (m) show(down.root, m, "touch", e.clientY);
  }, cap);
  W.addEventListener("pointerdown", (e) => { keys = false; eat = 0; if (inCard(e.target)) return; if (e.pointerType === "touch") { const root = rootOf(e.target); down = { root, t: e.target, x: e.clientX, y: e.clientY, slid: false }; if (cur && cur.root !== root) closeCard(); } else if (cur && cur.how !== "mouse") closeCard(); }, cap);
  W.addEventListener("pointerup", (e) => {
    const d = down; down = null; if (e.pointerType !== "touch" || !d || !d.root || inCard(e.target)) return; if (d.slid) { eat = performance.now() + 400; return; } if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
    spots = null; const m = near(d.root, d.t, d.x, d.y); if (!m) { closeCard(); return; } const again = !!cur && cur.root === d.root && cur.i === keyOf(m), say = REG.get(d.root)?.get(keyOf(m));
    // the first tap reads a bar, the second opens what it leads to. A bar that leads nowhere closes again
    if (say?.open) { if (again) { closeCard(); return; } eat = performance.now() + 700; show(d.root, m, "touch", d.y); } else if (again) closeCard(); else { eat = performance.now() + 700; show(d.root, m, "touch", d.y); }
  }, cap);
  W.addEventListener("pointercancel", () => { down = null; if (cur?.how === "touch") closeCard(); }, cap);
  W.addEventListener("click", (e) => { // the click that follows the same tap is spent: it must not land on the card that has just opened under it
    if (eat && performance.now() < eat && e.isTrusted) { e.preventDefault(); e.stopPropagation(); } eat = 0; }, true);
  W.addEventListener("scroll", () => { spots = null; if (!cur) return; if (cur.how === "key" || performance.now() < kept) emit(); else closeCard(); }, cap);
  W.addEventListener("resize", closeCard); W.addEventListener("hashchange", closeCard); document.documentElement.addEventListener("pointerleave", () => { if (cur?.how === "mouse") closeCard(); });
  const step = (root: HTMLElement, m: Element | undefined) => { if (!m) return; kept = performance.now() + 500; if (m instanceof HTMLElement && m.matches("button, a, [tabindex]")) m.focus(); else m.scrollIntoView({ block: "nearest", inline: "nearest" }); show(root, m, "key"); };
  W.addEventListener("keydown", (e) => {
    keys = true; if (e.key === "Escape") { if (cur) { const how = cur.how; closeCard(); if (how !== "mouse") { e.preventDefault(); e.stopPropagation(); } } return; }
    const t = e.target as Element | null, root = rootOf(t); if (!root || e.altKey || e.ctrlKey || e.metaKey || (t as HTMLElement).matches("input, select, textarea")) return;
    const mode = root.dataset.chart as Mode, cols = Number(root.dataset.cols) || 0, k = e.key;
    if ((k === "Enter" || k === " ") && t === root && cur?.root === root) { e.preventDefault(); open(cur); return; }
    const by = mode === "hit" && !cols ? (k === "ArrowDown" ? 1 : k === "ArrowUp" ? -1 : 0) : k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : cols && k === "ArrowDown" ? cols : cols && k === "ArrowUp" ? -cols : 0, end = k === "Home" ? 0 : k === "End" ? -1 : null; if (!by && end == null) return;
    let L = marksIn(root).filter((m) => !m.hasAttribute("data-key")); if (mode === "xy") L = L.map((m) => ({ m, x: m.getBoundingClientRect().left })).sort((a, b) => a.x - b.x).map((q) => q.m); if (!L.length) return; e.preventDefault();
    const at = cur?.root === root ? L.findIndex((m) => keyOf(m) === cur!.i) : L.indexOf(markOf(t, root) as Element); step(root, end != null ? L[end < 0 ? L.length - 1 : 0] : at < 0 ? L[by > 0 ? 0 : L.length - 1] : L[at + by]);
  }, true);
  document.addEventListener("focusin", (e) => { if (!keys) return; const root = rootOf(e.target); if (!root) { if (cur?.how === "key") closeCard(); return; } const m = markOf(e.target, root); kept = performance.now() + 500; if (m) show(root, m, "key"); else if (e.target === root && cur?.root !== root) { const L = marksIn(root), s = root.querySelector("[data-picked]"); const f = s || (root.dataset.chart === "x" ? L[L.length - 1] : L[0]); if (f) show(root, f, "key"); } });
  document.addEventListener("focusout", (e) => { if (cur?.how === "key" && !(e.relatedTarget instanceof Node && cur.root.contains(e.relatedTarget))) closeCard(); });
}

/** Gives a chart its card. Put what it returns on the chart's outer box, and data-i on each bar, point, box or row. Inside those, data-b marks what steps back when another one is picked */
export function useCard(ref: React.RefObject<HTMLElement | null>, get: Reg["get"], run?: Reg["run"]) {
  React.useLayoutEffect(() => { const e = ref.current; if (!e) return; REG.set(e, { get, run }); if (cur?.root === e) { const m = cur.el.isConnected && keyOf(cur.el) === cur.i ? cur.el : e.querySelector('[data-i="' + CSS.escape(cur.i) + '"]'); if (!m || !get(cur.i)) closeCard(); else { spots = null; cur = { ...cur, el: m }; paint(e, cur.i); emit(); } } });
  React.useEffect(() => { const e = ref.current; return () => { if (cur && cur.root === e) closeCard(); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
}
/** The same for bars a page draws itself: <Tips get={(i) => ({ t, rows })}> around them, data-i on each */
export function Tips({ as: C = "div", mode = "hit", get, run, children, ...p }: { as?: any; mode?: Mode; get: Reg["get"]; run?: Reg["run"]; children: React.ReactNode } & Omit<React.HTMLAttributes<HTMLElement>, "children">) {
  const ref = React.useRef<HTMLElement>(null); useCard(ref, get, run);
  return <C ref={ref} data-chart={mode} {...p}>{children}</C>;
}

const GAP = 10, EDGE = 8, box = (L: Element[]) => { const R = L.map((e) => e.getBoundingClientRect()).filter((r) => r.width || r.height); return R.length ? { l: Math.min(...R.map((r) => r.left)), r: Math.max(...R.map((r) => r.right)), t: Math.min(...R.map((r) => r.top)), b: Math.max(...R.map((r) => r.bottom)) } : null; };
/** Above the bar where there is room, else beside it, else under it. Never on it, never past the edge of the screen. On a line, beside the guide */
function spot(c: Cur, w: number, h: number): [number, number] {
  const B = [...c.el.querySelectorAll("[data-b], [data-v]")], row = c.el.hasAttribute("data-bar-row"), a = (row || !B.length ? null : box(B)) || box([c.el])!, vw = document.documentElement.clientWidth, vh = window.innerHeight, fit = (v: number, hi: number) => Math.max(EDGE, Math.min(hi - EDGE, v));
  const end = row && B.length ? box([B[0]]) : null, mid = end ? (end.l + end.r) / 2 : (a.l + a.r) / 2, x = fit(mid - w / 2, vw - w), y = fit((a.t + a.b) / 2 - h / 2, vh - h), line = c.el.hasAttribute("data-pt"), top = c.how === "touch" && !row && !line && c.y != null ? Math.min(a.t, c.y - 16) : a.t;
  const up: [number, number] | null = top - GAP - h >= EDGE ? [x, top - GAP - h] : null, under: [number, number] | null = a.b + GAP + h <= vh - EDGE ? [x, a.b + GAP] : null, right: [number, number] | null = a.r + GAP + 4 + w <= vw - EDGE ? [a.r + GAP + 4, y] : null, left: [number, number] | null = a.l - GAP - 4 - w >= EDGE ? [a.l - GAP - 4 - w, y] : null;
  return (line ? right || left || up || under : row ? up || under : up || right || left || under) || [x, a.t > vh - a.b ? EDGE : vh - h - EDGE];
}
/** The card itself. Once, next to the app */
export function HoverCard() {
  React.useEffect(install, []); React.useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ver);
  const ref = React.useRef<HTMLDivElement>(null), c = cur, say = c ? REG.get(c.root)?.get(c.i) || null : null, tap = !!c && c.how === "touch" && !!say?.open;
  React.useLayoutEffect(() => { const e = ref.current; if (!e || !c) return; const [x, y] = spot(c, e.offsetWidth, e.offsetHeight); e.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)"; e.style.visibility = "visible"; });
  if (!c || !say) return null;
  const quiet = (say.s || []).filter((x): x is string => !!x).slice(0, 2);
  return <div ref={ref} data-hover-card role={c.how === "key" ? "status" : "tooltip"} className={cn("fixed left-0 top-0 z-[200] w-max min-w-[148px] max-w-[min(300px,calc(100vw-16px))] select-none overflow-hidden rounded-[12px] border text-[13px] leading-snug", tap ? "pointer-events-auto" : "pointer-events-none")} style={{ visibility: "hidden" }}>
    <div className="px-3 py-2.5"><p className="flex items-baseline justify-between gap-4 font-medium text-foreground"><span className="min-w-0 [overflow-wrap:anywhere]">{say.t}</span>{say.tv ? <b className="shrink-0 font-semibold tabular-nums">{say.tv}</b> : null}</p>
      {say.rows.length ? <dl className="mt-1.5 flex flex-col gap-1">{say.rows.slice(0, 4).map((r) => <div key={r.k} className="flex items-baseline gap-2">{r.c ? <i aria-hidden="true" className={cn("shrink-0 self-center", r.as === "line" || r.as === "dash" ? "w-3 border-t-2" : "size-2.5 rounded-[3px]", r.as === "dash" && "border-dashed")} style={r.as === "line" || r.as === "dash" ? { borderColor: r.c } : { background: r.c }} /> : null}<dt data-soft className="min-w-0 flex-1">{r.k}</dt><dd className="max-w-[62%] text-right font-semibold tabular-nums text-foreground">{r.v}</dd></div>)}</dl> : null}
      {quiet.map((q) => <p key={q} data-soft className="mt-1.5 tabular-nums">{q}</p>)}</div>
    {tap ? <button type="button" onClick={() => open(c)} className="flex h-11 w-full items-center justify-between gap-3 border-t border-[color:var(--hc-line)] px-3 text-left text-[14px] font-medium text-foreground active:bg-accent">{say.open}<Icon name="chevron-right" size={16} /></button> : null}</div>;
}

// ---- words the cards share
/** "Mon, Dec 28: 1,713 checks" and "Mon, Dec 28, 46 stores" are a title and a fact about it */
export const cut = (t0: string): [string, string | null] => { const t = t0.includes(": ") ? t0 : t0.replace(/, (?=\d[\d,]* (?:stores?|days|reviews?) ?(?:compared)?$)/, ": "), i = t.indexOf(": "); return i < 0 ? [t, null] : [t.slice(0, i), t.slice(i + 2, i + 3).toUpperCase() + t.slice(i + 3)]; };
const against = (n: string) => (/^the .*line$/i.test(n) ? "" : /^middle store/i.test(n) ? "the middle store" : /^week before/i.test(n) ? "the week before" : /^\d/.test(n) ? n.replace(/,.*$/, "") : n.charAt(0).toLowerCase() + n.slice(1));
/** One number held against another, in a few words: "+4.2% on last year", "0.9 pts under the 28% line". Percents move in points */
export function change(a: number | null | undefined, b: number | null | undefined, name: string, pct: boolean): string | null {
  if (a == null || b == null || (!pct && !(b > 0))) return null; const d = pct ? a - b : (a / b - 1) * 100, n = Math.abs(d).toFixed(1) + (pct ? " pts" : "%"), to = against(name);
  if (!to) return Math.abs(d) < 0.05 ? "On " + name.charAt(0).toLowerCase() + name.slice(1) : n + (d > 0 ? " over " : " under ") + name.charAt(0).toLowerCase() + name.slice(1);
  return Math.abs(d) < 0.05 ? "Level with " + to : (d > 0 ? "+" : "\u2212") + n + (/middle|expected|usual|rung|named|picked/i.test(to) ? " against " : " on ") + to;
}
/** Is this line something to hold another one against: last year, the week before, the middle store, a target line */
const REF = /before$|last year|^middle store|line$|usual/i;
/** The line to read and the line to hold it against, when a chart has such a pair and nothing else in between */
export function pairOf<T extends { n: string; thin?: boolean }>(on: T[]): [T, T] | null {
  const a = on.filter((s) => !REF.test(s.n)), b = on.filter((s) => REF.test(s.n)), y = (s: T) => Number((/^(\d{4})\b/.exec(s.n) || [])[1]);
  return b.length && (a.length === 1 || a[0] === on[0]) && (a.length < 2 || on[0] !== b[0]) && a[0] ? [a[0], b[0]] : on.length === 2 && y(on[1]) === y(on[0]) - 1 ? [on[0], on[1]] : null;
}
/** A number written the way another one is: like("$1,204", 5000) is "$5,000" */
export function like(t: string, n: number): string { const m = /^([^\d]*)([\d,.]+)([KM]?)(.*)$/.exec(t); if (!m) return String(Math.round(n)); const d = m[3] ? 0 : (m[2].split(".")[1] || "").length; return m[1].replace(/[+\u2212-]/g, "") + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) + (/^ ?[a-z%]/i.test(m[4]) ? m[4] : ""); }
/** A part's share of the whole, to a tenth everywhere */
export const shareOf = (v: number, all: number) => (all > 0 ? (v > 0 && v / all < 0.0005 ? "<0.1%" : ((100 * v) / all).toFixed(1) + "%") : "–");
/** Where a row stands in its list, and against the middle one */
export function standing(v: number | null, L: (number | null)[], /** " on this list" when the list may be cut short */ word = ""): string | null { const V = L.filter((x): x is number => x != null).sort((a, b) => b - a); if (v == null || V.length < 5) return null; const at = V.findIndex((x) => x <= v) + 1; return "No. " + at + " of " + V.length + word; }
