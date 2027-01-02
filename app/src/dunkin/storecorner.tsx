// Stores > Compare: which stores are losing sales while labor takes more. Every store is a dot, a line across and a line down stand at the middle store,
// and the stores with weaker sales and higher labor than the middle one are drawn solid and listed beside the picture. Shown, not judged: the lines are the middle store, not a target.
import * as React from "react";
import { BLUE, useWidth, wideOf } from "@/components/charts";
import { change, useCard, type Say } from "@/components/hover";
import { H, chg, money, set } from "@/dunkin/core";
import { None, SortTable, type TC } from "@/dunkin/parts";

export type Dot = { id: string; n: string; /** sales change, in percent */ x: number; /** labor, share of sales */ y: number; /** sales in dollars */ r: number };
const mid = (v: number[]) => { const a = v.slice().sort((p, q) => p - q), m = (a.length - 1) / 2; return a.length ? (a[Math.floor(m)] + a[Math.ceil(m)]) / 2 : 0; };
const p1 = (v: number) => v.toFixed(1) + "%";
/** The stores in the corner: sales moved less than at the middle store, and labor took more */
export const cornerOf = (pts: Dot[], /** the other corner: sales held up better, and labor took less */ best = false) => { const mx = mid(pts.map((p) => p.x)), my = mid(pts.map((p) => p.y)); return { mx, my, L: pts.filter((p) => (best ? p.x > mx + 1e-9 && p.y < my - 1e-9 : p.x < mx - 1e-9 && p.y > my + 1e-9)) }; };
/** Every nth step between two numbers, about n of them */
const steps = (lo: number, hi: number, n: number) => { const raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), s = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw) || raw, out: number[] = []; for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(Math.round(v * 1000) / 1000); return out; };
/** The range most stores sit in, a little wider. A store far outside it is drawn at the edge, so one odd store can't squeeze the rest together */
const range = (v: number[]): [number, number] => { const a = v.slice().sort((p, q) => p - q), q = (t: number) => a[Math.round((a.length - 1) * t)], w = Math.max(1, q(0.75) - q(0.25)), lo = Math.max(a[0], q(0.25) - 3 * w), hi = Math.min(a[a.length - 1], q(0.75) + 3 * w), pad = (hi - lo) * 0.06 || 1; return [lo - pad, hi + pad]; };

export function Corner({ pts, xn, sel, onPick, best }: { best?: boolean; pts: Dot[]; /** "On the 7 days before" */ xn: string; sel: string; onPick: (id: string) => void }) {
  const [ref, W] = useWidth(), { mx, my, L } = cornerOf(pts, best), on = new Set(L.map((p) => p.id)), phone = W < 560, hgt = phone ? 330 : 560, T = 22, B = 26, left = 40, [x0, x1] = range(pts.map((p) => p.x)), [y0, y1] = range(pts.map((p) => p.y)), cl = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)), X = (v: number) => left + ((cl(v, x0, x1) - x0) / (x1 - x0)) * (W - left - 6), Y = (v: number) => T + ((y1 - cl(v, y0, y1)) / (y1 - y0)) * (hgt - T - B), past = pts.filter((p) => p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1).length;
  useCard(ref, (k): Say | null => { const p = pts.find((q) => q.id === k); return p ? { t: p.n, tv: money(p.r), rows: [{ k: xn, v: chg(p.x), c: on.has(p.id) ? BLUE : "var(--fu-axis)" }, { k: "Labor of net sales", v: p1(p.y) }, { k: "Middle store", v: chg(mx) + ", " + p1(my), c: "var(--fu-ink)", as: "line" }], s: [change(p.y, my, "Middle store", true)], open: p.id === sel ? undefined : "Show this store" } : null; }, onPick);
  const now = pts.find((p) => p.id === sel), tx = "Middle store " + chg(mx), ty = "Middle store " + p1(my), wx = W ? wideOf(tx, 13) : 0, nw = now && W ? wideOf(now.n, 13, 600) : 0, nx = now ? cl(X(now.x) - nw / 2, left + 2, W - nw - 2) : 0, side = "text-[13px] leading-snug";
  return <div><div className="mb-1 flex justify-between gap-3 pl-10"><span className={side + (best ? " text-muted-foreground" : " font-medium text-foreground")}>Weaker sales,<br />higher labor</span><span className={side + " text-right text-muted-foreground"}>Stronger sales,<br />higher labor</span></div>
    <div ref={ref} data-chart="xy" tabIndex={0} role="group" aria-label={pts.length + " stores by " + xn.toLowerCase() + " and labor. " + L.length + (best ? " have stronger sales and lower labor" : " have weaker sales and higher labor") + " than the middle store. Left and right arrows read them one by one"} className="relative w-full select-none" style={{ height: hgt }}>{W ? <svg width={W} height={hgt} className="block overflow-visible">
      <rect x={best ? X(mx) : left} y={best ? Y(my) : T} width={Math.max(0, best ? W - X(mx) : X(mx) - left)} height={Math.max(0, best ? hgt - B - Y(my) : Y(my) - T)} rx={8} style={{ fill: "var(--fu-track)" }} />
      {steps(y0, y1, 5).map((v) => <g key={"y" + v}><line x1={left} x2={W} y1={Y(v)} y2={Y(v)} style={{ stroke: "var(--fu-grid)" }} /><text x={left - 7} y={Y(v) + 4.5} textAnchor="end" fontSize="13" style={{ fill: "var(--fu-axis)" }}>{v.toFixed(0)}%</text></g>)}
      {steps(x0, x1, phone ? 4 : 7).map((v) => <text key={"x" + v} x={X(v)} y={hgt - 7} textAnchor={X(v) > W - 20 ? "end" : "middle"} fontSize="13" style={{ fill: "var(--fu-axis)" }}>{(v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(0)}%</text>)}
      {pts.slice().sort((a, b) => Number(on.has(a.id)) - Number(on.has(b.id)) || Number(a.id === sel) - Number(b.id === sel)).map((p) => { const hot = on.has(p.id), me = p.id === sel; return <g key={p.id} data-i={p.id} data-picked={me || undefined} className="cursor-pointer" onClick={() => onPick(p.id)}><circle cx={X(p.x)} cy={Y(p.y)} r={12} fill="transparent" /><circle data-b cx={X(p.x)} cy={Y(p.y)} r={me ? 7 : 4.5} style={{ fill: hot ? BLUE : "var(--fu-axis)", stroke: me ? "var(--fu-ink)" : "var(--card)" }} fillOpacity={hot || me ? 1 : 0.55} strokeWidth={me ? 2.5 : 1} /></g>; })}
      <g style={{ pointerEvents: "none" }}><line x1={X(mx)} x2={X(mx)} y1={T - 4} y2={hgt - B} style={{ stroke: "var(--fu-ink)" }} strokeWidth={1.5} /><line x1={left} x2={W} y1={Y(my)} y2={Y(my)} style={{ stroke: "var(--fu-ink)" }} strokeWidth={1.5} />
        <text x={cl(X(mx) - wx / 2, left, W - wx)} y={12} fontSize="13" style={{ fill: "var(--fu-body)" }}>{tx}</text><text x={W - 2} y={Y(my) - 6} textAnchor="end" fontSize="13" style={{ fill: "var(--fu-body)", paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 4 }}>{ty}</text>
        {now ? <text x={nx} y={Y(now.y) - 12 < T + 8 ? Y(now.y) + 22 : Y(now.y) - 12} fontSize="13" fontWeight={600} style={{ fill: "var(--fu-ink)", paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 4 }}>{now.n}</text> : null}</g></svg> : null}</div>
    <p className="mt-0.5 text-center text-[13px] text-muted-foreground">Sales, {xn.replace(/^O/, "o")}</p><div className="mt-1 flex justify-between gap-3 pl-10"><span className={side + " text-muted-foreground"}>Weaker sales,<br />lower labor</span><span className={side + " text-right" + (best ? " font-medium text-foreground" : " text-muted-foreground")}>Stronger sales,<br />lower labor</span></div>
    {past ? <p className="mt-2 text-[13px] text-muted-foreground">{past === 1 ? "1 store sits" : past + " stores sit"} past the edge of the chart and {past === 1 ? "is" : "are"} drawn on it</p> : null}</div>;
}
/** The stores in the corner, as rows. Tap a heading to sort, a store to open it */
export function CornerList({ pts, xn, best }: { pts: Dot[]; xn: string; best?: boolean }) {
  const { L } = cornerOf(pts, best), C: TC<Dot>[] = [{ k: "x", l: "Sales, " + xn.replace(/^O/, "o"), s: "Sales change", get: (p) => p.x, fmt: (v) => chg(v), text: (v) => chg(v), phone: true }, { k: "y", l: "Labor", get: (p) => p.y, fmt: p1, text: p1, phone: true, bar: true }];
  return L.length ? <SortTable rows={L} cols={C} id={(p) => p.id} name={(p) => p.n} sub={(p) => [H.by[p.id]?.city, H.by[p.id]?.state].filter(Boolean).join(", ")} nameL="Store" first="x" up={!best} show={innerWidth < 640 ? 5 : 8} word="stores" onPick={(p) => set({ peek: p.id })} /> : <None icon="check" t="No store is in that corner" />;
}

export const SIDES = ["Needs a look", "Doing best"];
/** The whole card: the list to act on first on a phone, with the picture under it, and the picture beside it on a laptop */
export function CornerBody({ pts, xn, side, sel, onPick }: { pts: Dot[]; xn: string; side: string; sel: string; onPick: (id: string) => void }) {
  const best = side === SIDES[1];
  return <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"><div className="min-w-0 lg:order-2"><h3 className="mb-2 text-[15px] font-medium text-foreground">{best ? "Stronger sales, lower labor" : "Weaker sales, higher labor"}</h3><div className="-mx-4 sm:-mx-5 lg:mx-0"><CornerList key={side} pts={pts} xn={xn} best={best} /></div></div><Corner pts={pts} xn={xn} sel={sel} onPick={onPick} best={best} /></div>;
}
