// Charts drawn with the Ingot chart kit (its bar finish, grid, tip card and tints). They take data, fill
// their container at real pixel sizes, and answer to a tap as well as a hover.
import * as React from "react";
import { Bar, ChartDefs, TipCard, useChartIds } from "@/components/ui/chart-kit";
import { BLUE, GRAY, GREEN, ORANGE } from "@/lib/palette";
import { cn } from "@/lib/utils";

export function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = React.useRef<HTMLDivElement>(null), [w, setW] = React.useState(0);
  React.useLayoutEffect(() => { const e = ref.current; if (!e) return; const f = () => setW(e.clientWidth); f(); const o = new ResizeObserver(f); o.observe(e); return () => o.disconnect(); }, []);
  return [ref, w];
}
export const nice = (max: number) => { const p = Math.pow(10, Math.floor(Math.log10(max || 1))), n = max / p; return (n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 5 ? 5 : n <= 8 ? 8 : 10) * p; };
type Fmt = (v: number) => string;
const axis = { fill: "var(--fu-axis)" }, ink = { fill: "var(--fu-ink)" };

/** Bars you can pick. mark is a small line for last year or the target */
/** A tap keeps a chart's label open until the next tap somewhere else */
function useAway(ref: React.RefObject<HTMLDivElement | null>, open: boolean, close: () => void) {
  React.useEffect(() => { if (!open) return; const off = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); }; document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off); }, [open]);
}
export type Col = { l: string; l2?: string; /** the second line in red or green */ l2c?: string; /** full date and full number for the label that opens on a tap */ t?: string; f?: string; mf?: string; v: number; mark?: number | null; bad?: boolean; soft?: boolean };
/** What runs over a limit, inside a bar: the same red as its number, let down so it sits next to the blue */
const wash = (c: string, p: number) => "color-mix(in srgb, " + c + " " + p + "%, var(--card))";
/** Dashes that start and end flush with the bar, whatever its width */
const dash = (w: number) => { const gap = w < 16 ? 2.5 : 3.5, k = Math.max(2, Math.round((w + gap) / (w < 16 ? 7 : 9.5))); return (w - gap * (k - 1)) / k + " " + gap; };
export const OVER_WASH = wash(ORANGE, 40);
export function Columns({ data, fmt, height = 210, sel, onSel, max, name = "Value", markName, color = BLUE, values = true, split }: { /** the part past the mark is a soft red cap on the same bar */ split?: boolean; data: Col[]; fmt: Fmt; height?: number; sel?: number; onSel?: (i: number) => void; max?: number; name?: string; markName?: string; color?: string; values?: boolean }) {
  const [ref, W] = useWidth(), ids = useChartIds(), clip = "c" + React.useId().replace(/[^a-z0-9]/gi, ""), [hov, setHov] = React.useState<number | null>(null);
  useAway(ref, hov != null, () => setHov(null));
  // a finger can slide from bar to bar
  const slide = (e: React.PointerEvent) => { if (onSel || e.pointerType === "mouse") return; if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); setHov(Math.max(0, Math.min(data.length - 1, Math.floor(((e.clientX - r.left) / r.width) * data.length)))); };
  const n = data.length, top = 26, foot = data.some((d) => d.l2) ? 42 : 26, H = height - top - foot, slot = W / Math.max(1, n), w = Math.min(54, slot * (n > 20 ? 0.66 : 0.7));
  const M = max ?? Math.max(1, ...data.map((d) => Math.max(d.v, d.mark || 0))) * 1.04, on = hov ?? sel ?? null, longest = Math.max(1, ...data.map((d) => (d.v ? fmt(d.v).length : 0))), /* a number sits inside the shadow only when every one of them fits the bar */ inside = longest * 7.8 + 2 <= w, show = values && slot >= Math.min(38, 4 + 7.6 * Math.max(1, ...data.map((d) => (d.v ? fmt(d.v).length : 0)))), every = Math.ceil(n / Math.max(1, Math.floor(W / (6 + 6.9 * Math.max(2, ...data.map((d) => d.l.length))))));
  return (
    <div ref={ref} className="relative w-full touch-pan-y select-none [-webkit-touch-callout:none]" style={{ height }}>
      {W ? <svg width={W} height={height} role="img" onPointerDown={slide} onPointerMove={slide} onPointerCancel={() => setHov(null)} aria-label={name + ": " + data.map((d) => d.l + " " + fmt(d.v)).join(", ")} onMouseLeave={() => setHov(null)}>
        <ChartDefs ids={ids} colors={{ a: color, b: ORANGE }} />
        <line x1={0} x2={W} y1={top + H + 0.5} y2={top + H + 0.5} style={{ stroke: "var(--fu-grid-base)" }} />
        {data.map((d, i) => {
          const h = Math.max(d.v > 0 ? 3 : 0, (d.v / M) * H), x = i * slot + (slot - w) / 2, strong = on === i || (sel == null && hov == null && !d.soft), my = d.mark ? top + H - (d.mark / M) * H : 0, y = top + H - h, past = !!split && !!d.mark && (my - y >= 2.5 || (!!d.bad && my > y)), cap = Math.max(4, my - y), line = past ? y + cap : my;
          return (
            <g key={i} className={onSel ? "cursor-pointer" : undefined} onMouseEnter={() => setHov(i)} onClick={() => { setHov(onSel ? null : i); onSel?.(i); }}>
              <rect x={i * slot} y={0} width={slot} height={height} fill="transparent" />
              {on === i ? <rect x={i * slot + 1} y={top - 22} width={slot - 2} height={H + 22} rx={8} style={{ fill: "var(--fu-band)" }} opacity={0.035} /> : null}
              {/* short of its mark: a quiet bar fills the gap, so the distance reads as an amount and not as empty space */}
              {d.mark && top + H - h - my > 3 ? <rect data-short x={x} y={my} width={w} height={top + H - my} rx={Math.min(8, w / 3)} style={{ fill: "var(--fu-short)" }} /> : null}
              {split && h > 0 ? <><clipPath id={clip + i}><rect x={x} y={y} width={w} height={h} rx={Math.min(8, w / 3, h / 2)} /></clipPath><g clipPath={"url(#" + clip + i + ")"}><rect x={x} y={y} width={w} height={h} style={{ fill: wash(color, strong ? 58 : 27) }} />{past ? <rect data-over x={x} y={y} width={w} height={cap} style={{ fill: wash(ORANGE, strong ? 46 : 32) }} /> : null}</g></>
                : <Bar x={x} y={top + H - h} w={w} h={h} r={Math.min(8, w / 3)} color={d.bad && !split ? ORANGE : color} ids={ids} gradKey={d.bad ? "b" : "a"} tint={!strong} hatch={!!d.soft} />}
              {d.mark ? <line data-mark x1={x} x2={x + w} y1={line} y2={line} style={{ stroke: "var(--fu-ink)" }} strokeWidth={2} strokeDasharray={dash(w)} /> : null}
              {show ? <text x={x + w / 2} y={(inside && d.mark && top + H - h - my >= 25 ? top + H - h : Math.min(top + H - h, my || 1e9)) - 8} textAnchor="middle" fontSize="13" fontWeight={on === i ? 600 : 500} style={split && d.bad ? { fill: "var(--fu-negative-text)" } : on === i ? ink : { fill: "var(--fu-body)" }}>{d.v ? fmt(d.v) : ""}</text> : null}
              {i % every === 0 || i === n - 1 ? <text x={x + w / 2 - 3.6 * d.l.length < 0 ? 0 : x + w / 2 + 3.6 * d.l.length > W ? W : x + w / 2} y={top + H + 18} textAnchor={x + w / 2 - 3.6 * d.l.length < 0 ? "start" : x + w / 2 + 3.6 * d.l.length > W ? "end" : "middle"} fontSize="13" style={on === i ? ink : axis}>{i === n - 1 && every > 1 && (n - 1) % every ? "" : d.l}</text> : null}
              {d.l2 && slot >= 30 ? <text x={x + w / 2} y={top + H + 34} textAnchor="middle" fontSize="13" fontWeight={d.l2c ? 500 : undefined} style={d.l2c ? { fill: d.l2c } : axis}>{d.l2}</text> : null}
            </g>
          );
        })}
      </svg> : null}
      {hov != null && data[hov] && (markName || !show || data[hov].t) ? <TipCard className="pointer-events-none absolute z-10 w-max" style={hov < n / 2 ? { top: 0, left: Math.min((hov + 1) * slot + 4, Math.max(0, W - 184)) } : { top: 0, right: Math.min((n - hov) * slot + 4, Math.max(0, W - 184)) }} title={data[hov].t || (data[hov].l + " " + (data[hov].l2 || "")).trim()} rows={[{ label: name, value: data[hov].f || fmt(data[hov].v), color: data[hov].bad ? ORANGE : color }, ...(data[hov].mark && markName ? [{ label: markName, value: data[hov].mf || fmt(data[hov].mark!), color: "var(--fu-ink)" }] : [])]} /> : null}
    </div>
  );
}
export { BLUE, GRAY, GREEN, ORANGE };
