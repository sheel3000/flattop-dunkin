// The pictures on Find money that the shared charts don't draw: stores as dots (on two axes, or on a map), stacked columns, and two prices side by side.
// Blue is what is being pointed at, gray is everything else. Nothing here is judged, so nothing is red.
import * as React from "react";
import { nice, useWidth } from "@/components/charts";
import { TipCard, soft } from "@/components/ui/chart-kit";
import { Icon } from "@/components/ui/icons";
import { BLUE } from "@/lib/palette";

const axis = { fill: "var(--fu-axis)" }, ink = { fill: "var(--fu-ink)" };
export type Dot = { id: string; n: string; x: number; y: number; /** pointed at */ on?: boolean; /** its own color */ color?: string; r?: number };
export type Rule = { a: [number, number]; z: [number, number]; dash?: boolean };
/** Stores as dots. A tap (or the arrow keys) picks the nearest one and says what it is under the picture. map: the two axes are miles on the ground, drawn to one scale and with no numbers */
export function Dots({ pts, h = 320, fx, fy, xl, yl, rules, zero, at, x0, x1, y0, y1, sel, onSel, say, onOpen, map, label }: { pts: Dot[]; h?: number; fx?: (v: number) => string; fy?: (v: number) => string; /** what the axes are, in a few words */ xl?: string; yl?: string; rules?: Rule[]; zero?: boolean; /** a line across the picture at this x, with a word on it */ at?: { x: number; t: string }; x0?: number; x1?: number; y0?: number; y1?: number; sel: string; onSel: (id: string) => void; /** the line under the picture for the picked store */ say: (id: string) => React.ReactNode; onOpen?: (id: string) => void; map?: boolean; label: string }) {
  const [ref, W] = useWidth(), L = map ? 12 : 50, R = 12, T = map ? 12 : 26, B = map ? 12 : 44, iw = Math.max(10, W - L - R), ih = h - T - B;
  const xs = pts.map((p) => p.x).concat((rules || []).flatMap((r) => [r.a[0], r.z[0]])), ys = pts.map((p) => p.y).concat((rules || []).flatMap((r) => [r.a[1], r.z[1]]));
  let ax = x0 ?? Math.min(...xs), zx = x1 ?? Math.max(...xs), ay = y0 ?? Math.min(...ys), zy = y1 ?? Math.max(...ys);
  if (map) { const s = Math.max((zx - ax) / iw, (zy - ay) / ih) || 1, cx = (ax + zx) / 2, cy = (ay + zy) / 2; ax = cx - (s * iw) / 2; zx = cx + (s * iw) / 2; ay = cy - (s * ih) / 2; zy = cy + (s * ih) / 2; }
  const ticks = (a: number, z: number, n: number) => { const s = nice((z - a) / n), o: number[] = []; for (let t = Math.ceil(a / s - 1e-9) * s; t <= z + s / 1e6; t += s) o.push(Math.abs(t) < s / 1e6 ? 0 : t); return o; };
  const X = (v: number) => L + ((v - ax) / (zx - ax || 1)) * iw, Y = (v: number) => T + ih - ((v - ay) / (zy - ay || 1)) * ih, cur = pts.find((p) => p.id === sel), order = pts.slice().sort((a, b) => Number(!!a.on) - Number(!!b.on) || Number(a.id === sel) - Number(b.id === sel));
  const pick = (e: React.MouseEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; let best = "", far = 44; for (const p of pts) { const d = Math.hypot(X(p.x) - mx, Y(p.y) - my) - (p.on ? 4 : 0); if (d < far) { far = d; best = p.id; } } if (best) onSel(best); };
  const key = (e: React.KeyboardEvent) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); const o = pts.slice().sort((a, b) => a.x - b.x), i = o.findIndex((p) => p.id === sel); onSel(o[(i + d + o.length) % o.length].id); };
  // the picked store's name sits beside its dot, on whichever side has room
  const nm = cur ? cur.n : "", nw = nm.length * 7.2 + 8, left = cur ? X(cur.x) + 12 + nw > W : false;
  return <div><div ref={ref} style={{ height: h }}>{W && pts.length ? <svg width={W} height={h} role="img" aria-label={label} tabIndex={0} onKeyDown={key} onClick={pick} className="cursor-pointer rounded-md outline-none focus-visible:outline-2">
    {map ? null : <>{ticks(ay, zy, 4).map((v) => <g key={"y" + v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} style={{ stroke: zero && v === 0 ? "var(--fu-axis)" : "var(--fu-grid)" }} strokeDasharray={zero && v === 0 ? undefined : "3 3"} /><text x={L - 8} y={Y(v) + 4} textAnchor="end" fontSize="13" style={axis}>{fy ? fy(v) : v}</text></g>)}
      {ticks(ax, zx, W < 500 ? 4 : 7).map((v) => <text key={"x" + v} x={X(v)} y={T + ih + 18} textAnchor={X(v) > W - 20 ? "end" : "middle"} fontSize="13" style={axis}>{fx ? fx(v) : v}</text>)}
      <text x={L} y={13} fontSize="13" style={axis}>{yl}</text><text x={W - R} y={h - 6} textAnchor="end" fontSize="13" style={axis}>{xl}</text></>}
    {at ? <g><line x1={X(at.x)} x2={X(at.x)} y1={T} y2={T + ih} style={{ stroke: "var(--fu-line-strong)" }} strokeDasharray="2 4" /><text x={X(at.x) + 6} y={T + 12} fontSize="13" style={axis}>{at.t}</text></g> : null}
    {(rules || []).map((r, i) => <line key={i} x1={X(r.a[0])} y1={Y(r.a[1])} x2={X(r.z[0])} y2={Y(r.z[1])} style={{ stroke: "var(--fu-ink)" }} strokeWidth={2} strokeDasharray={r.dash ? "5 5" : undefined} strokeLinecap="round" />)}
    {order.map((p) => { const on = p.id === sel, r = p.r || (p.on ? 6.5 : 5); return <circle key={p.id} data-dot cx={X(p.x)} cy={Y(p.y)} r={on ? r + 2 : r} fill={p.color || (p.on ? BLUE : "var(--fu-axis)")} fillOpacity={p.color || p.on ? 0.92 : 0.5} style={{ stroke: on ? "var(--fu-ink)" : "var(--fu-surface)" }} strokeWidth={on ? 2 : 1} />; })}
    {cur ? <text x={left ? X(cur.x) - 12 : X(cur.x) + 12} y={Math.max(14, Y(cur.y) + 4)} textAnchor={left ? "end" : "start"} fontSize="13" fontWeight={600} style={{ ...ink, paintOrder: "stroke", stroke: "var(--fu-surface)", strokeWidth: 4, strokeLinejoin: "round" }}>{nm}</text> : null}
  </svg> : null}</div>
    {cur ? <button type="button" disabled={!onOpen} onClick={() => onOpen?.(cur.id)} className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-[12px] bg-fu-track px-3 py-2 text-left enabled:hover:bg-fu-selected"><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{cur.n}</b><span className="block text-[14px] leading-snug text-muted-foreground">{say(cur.id)}</span></span>{onOpen ? <Icon name="chevron-right" size={18} className="shrink-0 text-fu-faint" /> : null}</button> : null}</div>;
}

export type Part = { k: string; l: string; color: string };
export const GRAYS = ["var(--fu-axis)", "color-mix(in srgb, var(--fu-axis) 55%, var(--card))", "color-mix(in srgb, var(--fu-axis) 28%, var(--card))"], PALE = soft(BLUE, 0.5);
/** Columns built from parts, the first part at the bottom. A tap or a hover opens what each part is */
export function Stack({ data, parts, fmt, exact = fmt, h = 240, note }: { data: { l: string; t: string; v: Record<string, number>; /** more lines in the label that opens */ more?: [string, string][] }[]; parts: Part[]; fmt: (v: number) => string; /** how a number reads in the label that opens */ exact?: (v: number) => string; h?: number; note: string }) {
  const [ref, W] = useWidth(), [at, setAt] = React.useState<number | null>(null), L = 48, T = 10, B = 26, ih = h - T - B, n = data.length, sum = (d: (typeof data)[0]) => parts.reduce((t, p) => t + Math.max(0, d.v[p.k] || 0), 0), step = nice(Math.max(1, ...data.map(sum)) / 3.2), top = Math.ceil(Math.max(1, ...data.map(sum)) / step) * step, slot = Math.max(1, (W - L) / n), w = Math.min(46, slot * 0.72), Y = (v: number) => T + ih - (v / top) * ih;
  const move = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - L) / slot); setAt(i >= 0 && i < n ? i : null); }, longest = Math.max(1, ...data.map((d) => d.l.length)), every = Math.ceil((longest * 7.4 + 10) / slot);
  React.useEffect(() => { if (at == null) return; const off = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setAt(null); }; document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off); }, [at == null]);
  return <div ref={ref} className="relative w-full touch-pan-y select-none" style={{ height: h }}>{W ? <svg width={W} height={h} role="img" aria-label={note} onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); }}>
    {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={L} x2={W} y1={Y(v)} y2={Y(v)} style={{ stroke: v ? "var(--fu-grid)" : "var(--fu-grid-base)" }} strokeDasharray={v ? "3 3" : undefined} /><text x={L - 8} y={Y(v) + 4} textAnchor="end" fontSize="13" style={axis}>{fmt(v)}</text></g>)}
    {data.map((d, i) => { let y = 0; const x = L + i * slot + (slot - w) / 2; return <g key={d.t} opacity={at == null || at === i ? 1 : 0.55}>{parts.map((p) => { const v = Math.max(0, d.v[p.k] || 0); if (!v) return null; y += v; return <rect key={p.k} x={x} y={Y(y)} width={w} height={Math.max(0.5, Y(y - v) - Y(y) - (slot > 12 ? 1 : 0))} rx={Math.min(3, w / 4)} style={{ fill: p.color }} />; })}{i % every === 0 ? <text x={Math.min(W - longest * 3.4, Math.max(L + longest * 3.2, x + w / 2))} y={h - 7} textAnchor="middle" fontSize="13" style={at === i ? ink : axis}>{d.l}</text> : null}</g>; })}
  </svg> : null}
    {at != null && data[at] ? <TipCard className="pointer-events-none absolute z-10 w-max max-w-[260px]" style={at < n / 2 ? { top: 0, left: Math.min(L + (at + 1) * slot + 4, Math.max(0, W - 230)) } : { top: 0, right: Math.min((n - at) * slot + 4, Math.max(0, W - 230)) }} title={data[at].t} rows={parts.slice().reverse().filter((p) => data[at].v[p.k]).map((p) => ({ label: p.l, value: exact(data[at].v[p.k]), color: p.color })).concat((data[at].more || []).map(([label, value]) => ({ label, value, color: "transparent" })))} /> : null}</div>;
}

/** Two numbers for each row on one track: this store's in blue, the others' in gray */
export function Pair({ rows, fmt }: { rows: { k: string; a: number; b: number; r: string }[]; fmt: (v: number) => string }) {
  const hi = Math.max(0.01, ...rows.flatMap((r) => [r.a, r.b])), P = (v: number) => (v / hi) * 100 + "%";
  return <ul className="flex flex-col gap-3">{rows.map((r) => <li key={r.k}><span className="flex items-baseline justify-between gap-3 text-[15px]"><span className="min-w-0 font-medium text-foreground [overflow-wrap:anywhere]">{r.k}</span><span className="shrink-0 tabular-nums text-muted-foreground"><b className="font-medium text-foreground">{fmt(r.a)}</b> against {fmt(r.b)}</span></span>
    <span className="relative mt-2 block h-3 pl-0 pr-3" aria-hidden="true"><span className="relative block h-full"><i className="absolute inset-x-0 top-[5px] h-[2px] rounded-full bg-fu-track-soft" /><i className="absolute top-[5px] h-[2px] bg-fu-axis" style={{ left: P(Math.min(r.a, r.b)), width: (Math.abs(r.a - r.b) / hi) * 100 + "%" }} /><i className="absolute size-3 rounded-full bg-fu-axis" style={{ left: P(r.b) }} /><i className="absolute size-3 rounded-full" style={{ left: P(r.a), background: BLUE }} /></span></span></li>)}</ul>;
}
