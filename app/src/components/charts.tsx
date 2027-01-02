// Flattop's charts, drawn with Ingot's chart kit (its bar finish, grid and tints). All of them take data, fill their container at real pixel sizes,
// and open the one shared card (hover.tsx) on a hover, a tap, a slide or the arrow keys. Which numbers stand on a chart without touching it: "Labels on charts" in the README.
import * as React from "react";
import { Bar, ChartDefs, mix, soft, useChartIds } from "@/components/ui/chart-kit";
import { change, cut, pairOf, shareOf, useCard, type Say, type SayRow } from "@/components/hover";
import { BLUE, GRAY, GREEN, ORANGE } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { host } from "@/lib/host";

export function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = React.useRef<HTMLDivElement>(null), [w, setW] = React.useState(0);
  React.useLayoutEffect(() => { const e = ref.current; if (!e) return; const f = () => setW(e.clientWidth); f(); const o = new ResizeObserver(f); o.observe(e); return () => o.disconnect(); }, []);
  return [ref, w];
}
export const nice = (max: number) => { const p = Math.pow(10, Math.floor(Math.log10(max || 1))), n = max / p; return (n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 5 ? 5 : n <= 8 ? 8 : 10) * p; };
type Fmt = (v: number) => string;
const axis = { fill: "var(--fu-axis)" }, ink = { fill: "var(--fu-ink)" };

let PEN: CanvasRenderingContext2D | null = null;
/** How wide words are on a chart, in pixels */
export function wideOf(t: string, px = 13, weight = 500) { PEN = PEN || document.createElement("canvas").getContext("2d"); if (!PEN) return t.length * px * 0.58; PEN.font = weight + " " + px + "px " + getComputedStyle(document.body).fontFamily; return PEN.measureText(t).width; }
/** Words over bars and lines keep a thin edge in the card's own color, so a line behind them doesn't cross them out */
const halo = { paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 3, strokeLinejoin: "round" } as const;
/** The one rule for which numbers stand on a chart: all of them when there are 8 or fewer and each has the room, else the picked one (or the latest), the highest and the lowest. The rest are in the card */
export function labelled(v: (number | null)[], fits: boolean, pick: number | null, skip?: (i: number) => boolean, /** off for the hours of a day, where the lowest is only the quiet of the night */ low = true): number[] {
  const L = v.map((x, i) => ({ x, i })).filter((q): q is { x: number; i: number } => q.x != null && q.x !== 0); if (v.length <= 8 && fits) return L.map((q) => q.i);
  const fair = L.filter((q) => !skip?.(q.i)), hi = fair.reduce<{ x: number; i: number } | null>((a, q) => (!a || q.x > a.x ? q : a), null), lo = fair.reduce<{ x: number; i: number } | null>((a, q) => (!a || q.x < a.x ? q : a), null);
  return [...new Set([pick, hi?.i, low ? lo?.i : null].filter((i): i is number => i != null && L.some((q) => q.i === i)))];
}
export type Col = { l: string; l2?: string; /** the second line in red or green */ l2c?: string; /** full date and full number for the card. What follows ": " is a fact about the day and goes on its own line */ t?: string; f?: string; mf?: string; v: number; mark?: number | null; bad?: boolean; soft?: boolean; /** the fact in t already gives the change, so the card works out no second one */ told?: boolean };
/** A line across the whole chart with its name on it: what is usual, the middle store, a limit */
export type Usual = { v: number; n: string };
/** Names a chart had no room for, under it, so no line is ever left without one */
const Under = ({ L }: { L: { n: string; c: string; as?: "dash" | "line" | "box" }[] }) => (L.length ? <div data-under className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted-foreground">{L.map((q) => <span key={q.n} className="inline-flex items-center gap-1.5"><i aria-hidden="true" className={q.as === "box" ? "h-3 w-4 rounded-[3px]" : cn("w-4 border-t-2", q.as === "dash" && "border-dashed")} style={q.as === "box" ? { background: q.c } : { borderColor: q.c }} />{q.n}</span>)}</div> : null);
/** What runs over a limit, inside a bar: the same red as its number, let down so it sits next to the blue */
const wash = (c: string, p: number) => "color-mix(in srgb, " + c + " " + p + "%, var(--card))";
/** Dashes that start and end flush with the bar, whatever its width */
const dash = (w: number) => { const gap = w < 16 ? 2.5 : 3.5, k = Math.max(2, Math.round((w + gap) / (w < 16 ? 7 : 9.5))); return (w - gap * (k - 1)) / k + " " + gap; };
export const OVER_WASH = wash(ORANGE, 40);
const bare = (t: string) => t.replace(/\u25BE ?/g, "").replace(/\s+/g, " ").trim();
/** Bars from zero. mark is a small dashed line for last year or the target. With onSel a bar opens something: a click does it at once, a tap shows the card first */
export function Columns({ data, fmt, height = 210, sel, onSel, max, name = "Value", markName, color = BLUE, split, latest = true, opens = "Open", usual }: { /** one dashed line across every bar, with its name on the chart: { v: 4880, n: "Usual Friday" }. For a different number on each bar use mark */ usual?: Usual; /** the part past the mark is a soft red cap on the same bar */ split?: boolean; data: Col[]; fmt: Fmt; height?: number; sel?: number; onSel?: (i: number) => void; max?: number; name?: string; markName?: string; color?: string; /** no longer needed: the numbers on the bars follow one rule (labelled) */ values?: boolean; /** the last bar is the newest, so its number stands on it. Off for the hours of a day */ latest?: boolean; /** what the card's last row says on a phone when a bar opens something */ opens?: string }) {
  const [ref, W] = useWidth(), ids = useChartIds(), clip = "c" + React.useId().replace(/[^a-z0-9]/gi, "");
  const n = data.length, top = 26, foot = data.some((d) => d.l2) ? 42 : 26, H = height - top - foot, slot = W / Math.max(1, n), w = Math.min(54, slot * (n > 20 ? 0.66 : 0.7));
  const M = max ?? Math.max(1, usual?.v || 0, ...data.map((d) => Math.max(d.v, d.mark || 0))) * 1.04, picked = sel != null && sel >= 0 && sel < n ? sel : null, every = Math.ceil(n / Math.max(1, Math.floor(W / (6 + 6.9 * Math.max(2, ...data.map((d) => d.l.length))))));
  useCard(ref, (k): Say | null => { const d = data[Number(k)]; if (!d) return null; const [t, fact] = cut(d.t || (d.l + " " + (d.l2 || "")).trim()), v = d.f || fmt(d.v), said = /\d/.test(v), pct = /%$/.test(v);
    return { t: bare(t), rows: [said && { k: name, v, c: d.bad ? ORANGE : color }, !!d.mark && !!markName && { k: markName, v: d.mf || fmt(d.mark), c: "var(--fu-ink)", as: "dash" }, !!usual && { k: usual.n, v: fmt(usual.v), c: "var(--fu-normal)", as: "dash" }].filter(Boolean) as SayRow[], s: [said ? null : v, fact, said && !d.soft && !d.told && markName ? change(d.v, d.mark, markName, pct) : said && !d.soft && !d.told && usual ? change(d.v, usual.v, usual.n, pct) : null], open: onSel ? opens : undefined }; }, onSel ? (k) => onSel(Number(k)) : undefined);
  // where each bar and its number stand. A number wider than its bar's own space goes above the bars it reaches over
  const Yv = (v: number) => top + H - (v / M) * H, tops = data.map((d) => { const y = d.v > 0 ? Math.min(Yv(d.v), top + H - 3) : top + H, my = d.mark ? Yv(d.mark) : 1e9; return my - y > -25 && my < y ? my : y; }), high = data.map((d, i) => Math.min(tops[i], d.mark ? Yv(d.mark) : 1e9)), says = data.map((d) => (d.v ? fmt(d.v) : "")), wides = W ? says.map((t) => (t ? wideOf(t) + 2 : 0)) : [], fits = wides.every((x) => x <= slot - 2);
  const spots: { i: number; x: number; y: number; /** the number stands over taller neighbors: a thin line leads down to its own bar */ lead: number | null }[] = [], taken: [number, number, number, number][] = [];
  if (W) for (const i of labelled(data.map((d) => d.v), fits, picked ?? (latest ? n - 1 : null), (q) => !!data[q].soft, latest)) { const tw = wides[i] + 2, x = Math.max(tw / 2, Math.min(W - tw / 2, (i + 0.5) * slot)), a = Math.max(0, Math.floor((x - tw / 2) / slot)), z = Math.min(n - 1, Math.floor((x + tw / 2 - 0.01) / slot)); let y = tops[i]; if (tw > slot) for (let q = a; q <= z; q++) y = Math.min(y, high[q]); y = Math.max(13, y - 7); const b: [number, number, number, number] = [x - tw / 2 - 3, y - 13, x + tw / 2 + 3, y + 3]; if (!(fits && n <= 8) && taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue; taken.push(b); spots.push({ i, x, y, lead: tops[i] - y > 14 ? tops[i] - 2 : null }); }
  // the line across keeps its name on the chart, at whichever end touches no number. With no room it goes under the chart
  const uy = usual ? Yv(usual.v) : 0, ut = usual ? usual.n + " " + fmt(usual.v) : "", uw = usual && W ? wideOf(ut) + 4 : 0, ux = usual && W ? [0, W - uw, (W - uw) / 2].flatMap((x) => [[x, uy - 6], [x, uy + 16]]).find(([x, y]) => x >= 0 && y > 11 && y < top + H - 2 && /* over empty space only, never on a bar */ data.every((_, i) => { const bx = i * slot + (slot - w) / 2; return bx > x + uw || bx + w < x || high[i] > y + 3; }) && !taken.some((t) => x < t[2] && x + uw > t[0] && y - 12 < t[3] && y + 3 > t[1])) : undefined;
  // names under the bars: every nth, and always the picked one
  const named = (i: number) => (i === picked ? true : i % every === 0 && (picked == null || Math.abs(i - picked) >= every));
  return (
    <><div ref={ref} data-chart="x" tabIndex={0} role="group" aria-label={name + ", " + n + " bars. Arrow keys read them one by one"} className="relative w-full select-none [-webkit-touch-callout:none]" style={{ height }}>
      {W ? <svg width={W} height={height} role="img" aria-label={name + ": " + data.map((d) => d.l + " " + fmt(d.v)).join(", ")}>
        <ChartDefs ids={ids} colors={{ a: color, b: ORANGE }} />
        {data.map((d, i) => {
          const h = Math.max(d.v > 0 ? 3 : 0, (d.v / M) * H), x = i * slot + (slot - w) / 2, strong = picked === i || (picked == null && !d.soft), my = d.mark ? top + H - (d.mark / M) * H : 0, y = top + H - h, past = !!split && !!d.mark && (my - y >= 2.5 || (!!d.bad && my > y)), cap = Math.max(4, my - y), line = past ? y + cap : my, tx = x + w / 2, hw = wideOf(d.l, 13, picked === i ? 600 : 400) / 2 + 0.5;
          return (
            <g key={i} data-i={i} data-picked={picked === i || undefined} className={onSel ? "cursor-pointer" : undefined} onClick={onSel ? () => onSel(i) : undefined}>
              <rect x={i * slot} y={0} width={slot} height={height} fill="transparent" />
              <g data-b>{/* short of its mark: a quiet bar fills the gap, so the distance reads as an amount and not as empty space */}
              {d.mark && top + H - h - my > 3 ? <rect data-short x={x} y={my} width={w} height={top + H - my} rx={Math.min(8, w / 3)} style={{ fill: "var(--fu-short)" }} /> : null}
              {split && h > 0 ? <><clipPath id={clip + i}><rect x={x} y={y} width={w} height={h} rx={Math.min(8, w / 3, h / 2)} /></clipPath><g clipPath={"url(#" + clip + i + ")"}><rect x={x} y={y} width={w} height={h} style={{ fill: wash(color, strong ? 58 : 27) }} />{past ? <rect data-over x={x} y={y} width={w} height={cap} style={{ fill: wash(ORANGE, strong ? 46 : 32) }} /> : null}</g></>
                : <Bar x={x} y={top + H - h} w={w} h={h} r={Math.min(8, w / 3)} color={d.bad && !split ? ORANGE : color} ids={ids} gradKey={d.bad ? "b" : "a"} tint={!strong} hatch={!!d.soft} />}
              {d.mark ? <line data-mark x1={x} x2={x + w} y1={line} y2={line} style={{ stroke: "var(--fu-ink)" }} strokeWidth={2} strokeDasharray={dash(w)} /> : null}</g>
              {named(i) ? <text x={tx - hw < 0 ? 0 : tx + hw > W ? W : tx} y={top + H + 18} textAnchor={tx - hw < 0 ? "start" : tx + hw > W ? "end" : "middle"} fontSize="13" fontWeight={picked === i ? 600 : undefined} style={picked === i ? ink : axis}>{d.l}</text> : null}
              {d.l2 && slot >= 30 ? <text x={tx} y={top + H + 34} textAnchor="middle" fontSize="13" fontWeight={d.l2c ? 500 : picked === i ? 600 : undefined} style={d.l2c ? { fill: d.l2c } : picked === i ? ink : axis}>{d.l2}</text> : null}
            </g>
          );
        })}
        <line x1={0} x2={W} y1={top + H + 0.5} y2={top + H + 0.5} style={{ stroke: "var(--fu-grid-base)" }} />
        {usual ? <g data-usual style={{ pointerEvents: "none" }}><line x1={0} x2={W} y1={uy} y2={uy} style={{ stroke: "var(--fu-normal)" }} strokeWidth={1.5} strokeDasharray="5 4" />{ux ? <text x={ux[0] + 2} y={ux[1]} fontSize="13" fontWeight={500} style={{ ...halo, fill: "var(--fu-body)" }}>{ut}</text> : null}</g> : null}
        <g style={{ pointerEvents: "none" }}>{spots.map(({ i, lead, y }) => (lead == null ? null : <line key={"to" + i} x1={(i + 0.5) * slot} x2={(i + 0.5) * slot} y1={y + 4} y2={lead} style={{ stroke: "var(--fu-axis)" }} />))}{spots.map(({ i, x, y }) => <text key={i} data-v x={x} y={y} textAnchor="middle" fontSize="13" fontWeight={picked === i ? 600 : 500} style={{ ...halo, ...(split && data[i].bad ? { fill: "var(--fu-negative-text)" } : picked === i ? ink : { fill: "var(--fu-body)" }) }}>{says[i]}</text>)}</g>
      </svg> : null}
    </div>{usual && W && !ux ? <Under L={[{ n: ut, c: "var(--fu-normal)", as: "dash" }]} /> : null}</>
  );
}

export type Series = { n: string; v: (number | null)[]; color?: string; dash?: boolean; area?: boolean; thin?: boolean };
/** Lines. A guide stands on the point being read. band: a shaded range. One series says its latest, highest and lowest number on the line itself.
 *  area fills down to zero, and only when the scale reaches zero: a filled shape over a cut scale would make a small move look large */
export function Trend({ series, labels, fmt, height = 230, band, min, max, onPick, zero, marks, titles, exact = fmt, names, opens = "Open", latest = true, named, usual, span }: { /** the name of each line at its end, and of the shaded range inside it, so the chart needs no legend. What has no room goes under it */ named?: boolean; /** one dashed line across, with its name on it: { v: 24, n: "Usual" } */ usual?: Usual; /** a stretch of the chart to point at, with a few words on top: { a: 9, z: 12, t: "Snow days" } */ span?: { a: number; z: number; t: string }; /** the last point is the newest, so its number stands on it. Off for the hours of a day */ latest?: boolean; /** which points get a name under the line, when it should not be every nth */ names?: number[]; /** how numbers read in the card, when the axis rounds them */ exact?: Fmt; series: Series[]; labels: string[]; /** the longer name of each point, for the card. What follows ": " goes on its own line */ titles?: string[]; fmt: Fmt; height?: number; band?: { n: string; lo: number[]; hi: number[] }; min?: number; max?: number; onPick?: (i: number) => void; zero?: boolean; marks?: { i: number; t: string }[]; /** what the card's last row says on a phone when a point opens something */ opens?: string }) {
  const [ref, W] = useWidth(), ids = useChartIds();
  const L = 56, R = 10, T = 14, B = 28, IW = Math.max(10, W - L - R), IH = height - T - B, n = labels.length;
  const all = series.flatMap((s) => s.v.filter((v): v is number => v != null)).concat(band ? band.lo.concat(band.hi) : [], usual ? [usual.v] : []), hi0 = max ?? Math.max(...all), lo0 = min ?? Math.min(zero ? 0 : 1e12, ...all);
  const loR = min ?? (lo0 >= 0 && lo0 < hi0 * 0.55 ? 0 : lo0 - (hi0 - lo0) * 0.1), step = nice((hi0 - loR) / 3.4), lo = min ?? Math.floor(loR / step) * step, hi = max ?? Math.ceil((hi0 + (hi0 - lo) * 0.02) / step) * step, ticks: number[] = []; for (let t = Math.ceil(lo / step) * step; t <= hi + step / 1e6; t += step) ticks.push(Math.abs(t) < step / 1e6 ? 0 : t);
  const X = (i: number) => L + (n < 2 ? 0 : (i / (n - 1)) * IW), Y = (v: number) => T + IH - ((v - lo) / (hi - lo || 1)) * IH, floor = lo <= 0 && hi >= 0 ? Y(0) : null;
  const path = (v: (number | null)[]) => { let o = "", pen = false; v.forEach((y, i) => { if (y == null) { pen = false; return; } o += (pen ? "L" : "M") + X(i).toFixed(1) + " " + Y(y).toFixed(1) + " "; pen = true; }); return o; };
  const lastOf = (v: (number | null)[]) => { let i = v.length - 1; while (i >= 0 && v[i] == null) i--; return i; };
  const at = (e: React.MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - L) / IW) * (n - 1)))); };
  const every = Math.ceil(n / Math.max(1, Math.floor(IW / Math.max(64, 14 + 7.4 * Math.max(...labels.map((l) => l.length), 1))))), col = (s: Series) => s.color || BLUE, dots = n > 2 && IW / n >= 14, tick = (v: number) => fmt(v).replace(/(\d)\.0+(?=\D|$)/, "$1");
  useCard(ref, (k): Say | null => { const i = Number(k); if (!labels[i] && !titles?.[i]) return null; const [t, fact] = cut((titles && titles[i]) || labels[i]), on = series.filter((s) => s.v[i] != null), two = pairOf(on);
    return { t: bare(t), rows: on.map((s): SayRow => ({ k: s.n, v: exact(s.v[i] as number), c: col(s), as: s.dash ? "dash" : "line" })).concat(band && band.lo[i] != null ? [{ k: band.n, v: exact(band.lo[i]) + " to " + exact(band.hi[i]), c: "var(--fu-line-strong)" }] : [], usual ? [{ k: usual.n, v: exact(usual.v), c: "var(--fu-normal)", as: "dash" }] : []), s: [on.length ? null : "Not on file", fact, two ? change(two[0].v[i], two[1].v[i], two[1].n, /%$/.test(exact(two[0].v[i] as number))) : usual && on.length === 1 ? change(on[0].v[i], usual.v, usual.n, /%$/.test(exact(on[0].v[i] as number))) : null], open: onPick ? opens : undefined }; }, onPick ? (k) => onPick(Number(k)) : undefined);
  // numbers on the line: the latest of each line that stands alone, and for a single line its highest and lowest. None is drawn where it would touch a line, a name or another number
  const said: { x: number; y: number; t: string; a: "start" | "middle" | "end"; b: boolean; /** a short piece of the line the words belong to, drawn in front of them */ c?: string; dash?: boolean }[] = [], under: { n: string; c: string; as?: "dash" | "line" | "box" }[] = [], on0 = series.filter((s) => s.v.some((v) => v != null));
  if (W) { const main = series.filter((s) => !s.thin && !s.dash && s.v.some((v) => v != null)), one = main.length === 1, loose: Series[] = [], put: [number, number, number, number][] = (marks || []).filter((m) => m.t).map((m) => [X(m.i), T - 2, X(m.i) + 8 + wideOf(m.t), T + 14]), /* a name drawn with its number, tried around each of these points */ write = (t: string, at: [number, number][], b = false, line = true, own?: { c: string; dash?: boolean }, who?: Series) => { const w = wideOf(t, 13, b ? 600 : 500) + 4 + (own ? 20 : 0); for (const g of line ? [0, 12] : [0]) for (const [px, py] of at) for (const y of line ? [py - 9 - g, py + 19 + g] : [py + 4]) { const x = Math.max(L + w / 2, Math.min(W - w / 2, px)), q: [number, number, number, number] = [x - w / 2, y - 12, x + w / 2, y + 2]; if (q[1] < -1 || q[3] > T + IH - 2 || put.some((o) => q[0] < o[2] + 4 && q[2] > o[0] - 4 && q[1] < o[3] && q[3] > o[1]) || near(q) || (who && !mine(q, who))) continue; put.push(q); said.push(own ? { x: x - w / 2 + 2, y, t, a: "start", b, ...own } : { x, y, t, a: "middle", b }); return true; } return false; },
      /* a name belongs to the line it is nearest to: where another line comes as close, it isn't written there */ far = (s: Series, b: number[]) => { let m = Infinity; s.v.forEach((v, i) => { const z = s.v[i + 1]; if (v == null) return; for (let f = 0; f <= (z == null ? 0 : 1); f += 0.1) { const x = X(i) + (z == null ? 0 : (X(i + 1) - X(i)) * f), y = Y(v) + (z == null ? 0 : (Y(z) - Y(v)) * f); m = Math.min(m, Math.hypot(Math.max(0, b[0] - x, x - b[2]), Math.max(0, b[1] - y, y - b[3]))); } }); return m; }, mine = (b: number[], s: Series) => { const d = far(s, b); return series.every((o) => o === s || far(o, b) > d + 4); },
      near = (b: number[]) => series.some((s) => s.v.some((v, i) => { if (v == null) return false; const x = X(i), y = Y(v), q = s.v[i + 1], z = q == null ? null : [X(i + 1), Y(q)], inside = (px: number, py: number) => px > b[0] && px < b[2] && py > b[1] && py < b[3]; if (inside(x, y)) return true; if (z) for (let f = 0.1; f < 1; f += 0.1) if (inside(x + (z[0] - x) * f, y + (z[1] - y) * f)) return true; return false; }));
    if (span) put.push([X(span.a), T - 2, X(span.a) + 8 + wideOf(span.t), T + 14]);
    for (const s of main.slice(0, 3)) { const e = lastOf(s.v), V = s.v.map((v, i) => ({ v, i })).filter((q): q is { v: number; i: number } => q.v != null), top = V.reduce((a, q) => (q.v > a.v ? q : a)), low = V.reduce((a, q) => (q.v < a.v ? q : a)), want = ([latest && [e, s.v[e] !== low.v], one && V.length > 2 && [top.i, true], one && V.length > 2 && latest && [low.i, false]] as (false | [number, boolean])[]).filter((q): q is [number, boolean] => !!q);
      /* two lines that end close together: the higher one is named above, the lower one below, and never the other way round */ const ends = one ? [] : main.filter((q) => q !== s && Math.abs(lastOf(q.v) - e) < 2).map((q) => Y(q.v[lastOf(q.v)] as number)), ye = Y(s.v[e] as number), tight = ends.some((y) => Math.abs(y - ye) < 46); if (tight && want[0]?.[0] === e) want[0] = [e, ends.every((y) => ye <= y)];
      want.forEach(([i, up], k) => { if (k && want.slice(0, k).some((q) => q[0] === i)) return; const t0 = exact === fmt ? fmt(s.v[i] as number) : short(exact(s.v[i] as number), fmt(s.v[i] as number)), tag = !!named && k === 0 && latest && on0.length + (usual ? 1 : 0) + (band ? 1 : 0) > 1; if (tag) { if (write(s.n + " " + t0, [[X(i), Y(s.v[i] as number)]], true, true, { c: col(s) }, s)) return; loose.push(s); } const t = t0, w = wideOf(t, 13, 600) + 4, y0 = Y(s.v[i] as number), x = Math.max(L + w / 2, Math.min(W - w / 2, X(i)));
        for (const u of tight && k === 0 ? [up] : [up, !up]) for (const g of [0, 12]) { const y = u ? y0 - 9 - g : y0 + 19 + g, b: [number, number, number, number] = [x - w / 2, y - 12, x + w / 2, y + 2]; if (b[1] < -1 || b[3] > T + IH - 2 || put.some((q) => b[0] < q[2] + 4 && b[2] > q[0] - 4 && b[1] < q[3] && b[3] > q[1]) || near(b)) continue; put.push(b); said.push({ x, y, t, a: "middle", b: latest && k === 0 }); return; } }); }
    if (named) { const seen = new Set(latest ? main.slice(0, 3) : []);
      for (const s of on0) if (loose.includes(s) || (!seen.has(s) && on0.length > 1)) { const P = s.v.map((v, i) => [i, v] as const).filter((q): q is readonly [number, number] => q[1] != null), pick = [1, 0.8, 0.6, 0.4, 0.2, 0].map((f) => P[Math.round(f * (P.length - 1))]); if (!write(s.n, pick.map(([i, v]) => [X(i), Y(v)]), false, true, { c: col(s), dash: s.dash }, s)) under.push({ n: s.n, c: col(s), as: s.dash ? "dash" : "line" }); }
      if (band) { const C = labels.map((_, i) => i).filter((i) => band.lo[i] != null && Y(band.lo[i]) - Y(band.hi[i]) >= 18).sort((a, b) => Math.abs(a - n * 0.3) - Math.abs(b - n * 0.3)); if (!write(band.n, C.flatMap((i): [number, number][] => { const a = Y(band.hi[i]), z = Y(band.lo[i]); return [[X(i), (a + z) / 2], [X(i), a + 10], [X(i), z - 8]]; }), false, false)) under.push({ n: band.n, c: "var(--fu-line)", as: "box" }); } }
    if (usual) { const t = usual.n + " " + fmt(usual.v); if (!write(t, [0, 1, 0.5, 0.25, 0.75].map((f) => [L + f * IW, Y(usual.v)]))) under.push({ n: t, c: "var(--fu-normal)", as: "dash" }); } }
  return (
    <><div ref={ref} data-chart="x" tabIndex={0} role="group" aria-label={series.map((s) => s.n).join(" and ") + ", " + n + " points. Arrow keys read them one by one"} className="relative w-full select-none [-webkit-touch-callout:none]" style={{ height }}>
      {W ? <svg width={W} height={height} role="img" aria-label={series.map((s) => s.n).join(" and ")} className={cn(onPick && "cursor-pointer")} onClick={onPick ? (e) => onPick(at(e)) : undefined}>
        <ChartDefs ids={ids} colors={Object.fromEntries(series.map((s, i) => ["k" + i, col(s)] as [string, string]).filter((q) => q[1][0] === "#"))} />
        {span ? <g data-span><rect x={Math.max(L, X(span.a) - IW / Math.max(1, n - 1) / 2)} y={T} width={Math.min(W - R, X(span.z) + IW / Math.max(1, n - 1) / 2) - Math.max(L, X(span.a) - IW / Math.max(1, n - 1) / 2)} height={IH} rx={6} style={{ fill: "var(--fu-blue)" }} opacity={0.09} /></g> : null}
        {ticks.map((v, k) => { return <g key={k}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} style={{ stroke: v === 0 ? "var(--fu-grid-base)" : "var(--fu-grid)" }} strokeDasharray={v === 0 ? undefined : "3 3"} /><text x={L - 8} y={Y(v) + 4} textAnchor="end" fontSize="13" style={axis}>{tick(v)}</text></g>; })}
        {band ? <path d={"M" + band.hi.map((v, i) => X(i).toFixed(1) + " " + Y(v).toFixed(1)).join(" L") + " L" + band.lo.map((v, i) => [X(i), Y(v)]).reverse().map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L") + " Z"} style={{ fill: "var(--fu-line)" }} opacity={0.7} /> : null}
        {(marks || []).map((m) => <g key={m.i}><line x1={X(m.i)} x2={X(m.i)} y1={T} y2={T + IH} style={{ stroke: "var(--fu-line-strong)" }} strokeDasharray="2 4" /><text x={X(m.i) + 5} y={T + 10} fontSize="13" style={axis}>{m.t}</text></g>)}
        {usual ? <line data-usual x1={L} x2={W - R} y1={Y(usual.v)} y2={Y(usual.v)} style={{ stroke: "var(--fu-normal)" }} strokeWidth={1.5} strokeDasharray="5 4" /> : null}
        {span ? <text x={Math.min(X(span.a) + 5, W - wideOf(span.t) - 2)} y={T + 11} fontSize="13" fontWeight={500} style={{ ...halo, fill: "var(--fu-body)" }}>{span.t}</text> : null}
        {series.map((s, i) => { const e = lastOf(s.v), f = s.v.findIndex((v) => v != null); return e < 0 ? null : <g key={s.n}>
          {s.area && floor != null ? <path d={path(s.v) + "L" + X(e) + " " + floor + " L" + X(f) + " " + floor + " Z"} fill={"url(#" + ids.area("k" + i) + ")"} /> : null}
          <path d={path(s.v)} fill="none" stroke={col(s)} strokeWidth={s.thin ? 1.5 : 2.4} strokeDasharray={s.dash ? "5 5" : undefined} strokeLinejoin="round" strokeLinecap="round" />
          {dots && !s.dash && !s.thin ? s.v.map((v, j) => (v == null || j === e ? null : <circle key={j} cx={X(j)} cy={Y(v)} r={2.6} fill={col(s)} />)) : null}
          {!s.dash && !s.thin ? <circle cx={X(e)} cy={Y(s.v[e] as number)} r={4.5} style={{ fill: "var(--fu-surface)" }} stroke={col(s)} strokeWidth={2.4} /> : null}
          {/* a point with nothing on either side has no line to show it: it gets a dot */ s.v.map((v, j) => (v != null && s.v[j - 1] == null && s.v[j + 1] == null && (s.dash || s.thin || (!dots && j !== e)) ? <circle key={"lone" + j} data-lone cx={X(j)} cy={Y(v)} r={2.6} fill={col(s)} /> : null))}</g>; })}
        {labels.map((l, i) => ((names ? names.includes(i) : i % every === 0) ? <text key={i} x={X(i)} y={height - 8} textAnchor={i === 0 ? "start" : X(i) > W - 40 ? "end" : "middle"} fontSize="13" style={axis}>{l}</text> : null))}
        {said.map((q) => (q.c ? <line key={"own" + q.x + q.t} x1={q.x} x2={q.x + 14} y1={q.y - 4.5} y2={q.y - 4.5} style={{ stroke: q.c }} strokeWidth={2.4} strokeDasharray={q.dash ? "4 3" : undefined} /> : null))}
        {said.map((q) => <text key={q.x + q.t} data-v x={q.c ? q.x + 20 : q.x} y={q.y} textAnchor={q.a} fontSize="13" fontWeight={q.b ? 600 : 500} style={{ ...halo, fill: q.b ? "var(--fu-ink)" : "var(--fu-body)" }}>{q.t}</text>)}
        {/* one guide and its dots for each point, drawn once and shown when it is read */}
        {labels.map((_, i) => <g key={i} data-i={i} data-pt={i}><line x1={X(i)} x2={X(i)} y1={T} y2={T + IH} style={{ stroke: "var(--fu-axis)" }} />{series.map((s) => (s.v[i] == null ? null : <circle key={s.n} data-b cx={X(i)} cy={Y(s.v[i] as number)} r={5} style={{ fill: "var(--fu-surface)" }} stroke={col(s)} strokeWidth={2.6} />))}</g>)}
      </svg> : null}
    </div><Under L={under} /></>
  );
}
/** The number on a line: the exact one where it is short enough to stand there, else the axis's own rounded form */
const short = (x: string, f: string) => (x.length <= 6 ? x : f);

/** A heat map's own words, as the card's title, rows and quiet line */
function words(tip: string, title: string, name: string, color?: string): Say {
  const at = tip.indexOf(": "), t = at < 0 ? title : tip.slice(0, at), rest = at < 0 ? tip : tip.slice(at + 2), rows: SayRow[] = [], s: string[] = [], up = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  for (const p of rest.split(", ")) { const m = /^([+\u2212-]?\$?[\d,.]+[%KM]?)(?: (.+))?$/.exec(p.trim()), v = m && m[2] ? /^(.*?) ?against (.+)$/.exec(m[2]) : null; if (!m) { if (p.trim()) s.push(up(p.trim())); } else if (v) { rows.push({ k: up(v[1] || "This one"), v: m[1] }, { k: "Against", v: v[2] }); } else rows.push({ k: m[2] ? up(m[2]) : name === "Value" && /^[+\u2212-]/.test(m[1]) ? "Change" : name, v: m[1] }); }
  if (rows[0] && color) rows[0].c = color; return { t: bare(t), rows, s };
}
/** Loopo's heatmap. t runs from -1 (blue) to 1 (orange); 0 is quiet */
export function Heat({ rows, cols, cell, onPick, sel, head: head0 = 104, h = 38, min, short, top, calm, name = "Value", opens = "Open" }: { /** the narrowest a box may get before the grid scrolls sideways, in pixels */ min?: number; /** what the number in a box is, for the card */ name?: string; /** what the card's last row says on a phone when a box opens something */ opens?: string; rows: { k: string; l: string; sub?: string }[]; cols: string[]; cell: (r: number, c: number) => { t: number; s?: string; /** a second, quieter number under it */ s2?: string; /** in words: "Mon, Dec 28: 1,713 checks, $5,204" becomes the card's title and its rows */ tip?: string; plain?: boolean; /** a total: it opens nothing even when the boxes do */ flat?: boolean; /** a quiet number, for something that is not a fair comparison */ dim?: boolean }; /** el is the cell that was tapped, for a card that floats above it */ onPick?: (r: number, c: number, el?: HTMLElement) => void; sel?: [number, number] | null; head?: number; h?: number; short?: boolean; /** quieter colors, for a grid that is mostly filled */ calm?: boolean; /** column names above the rows, for a long list */ top?: boolean }) {
  const [ref, W] = useWidth(), tight = W > 0 && W < 520, head = W > 0 && W < 320 ? Math.min(head0, 76) : tight ? Math.min(head0, 92) : head0, /* names above stay in view while a long list scrolls */ stay = !!top && (!tight || cols.length < 7);
  useCard(ref, (k): Say | null => { const [i, j] = k.split("|").map(Number), r = rows[i], c = cols[j]; if (!r || c == null) return null; const x = cell(i, j); return { ...words(x.tip || x.s || "", bare(r.l + ", " + c), name, x.plain || !x.t ? undefined : x.t > 0 ? ORANGE : BLUE), open: onPick && !x.flat ? opens : undefined }; });
  return (
    <div ref={ref} data-chart="hit" data-cols={cols.length} tabIndex={0} role="group" aria-label={rows.length + " rows by " + cols.length + " columns. Arrow keys read the boxes one by one"} className={cn("-mx-1 px-1 pb-1", stay ? "" : "no-bar overflow-x-auto")}>
      <div className="grid gap-1" style={{ gridTemplateColumns: head + "px repeat(" + cols.length + ", minmax(" + (min ? min : short ? 14 : W > 0 && W < 320 ? 26 : tight ? 30 : 40) + "px, 1fr))", gap: tight ? 3 : 4 }}>
        {top ? <><span className={cn(stay && "sticky top-0 z-[3] bg-card")} />{cols.map((c, j) => <span key={j} className={cn(stay && "sticky top-0 z-[2] -mx-[3px] bg-card pt-1.5", "flex items-end justify-center whitespace-pre-line pb-1 text-center leading-tight text-muted-foreground", tight ? "text-[12px]" : "text-[13px]")}>{c}</span>)}</> : null}
        {rows.map((r, i) => <React.Fragment key={r.k}>
          <div className="sticky left-0 z-[1] flex min-w-0 items-center bg-card pr-2 text-[14px] font-medium text-fu-body" style={{ height: h }}>{r.sub && h >= 40 ? <span className="min-w-0 max-sm:text-[13px]"><span className="block truncate leading-tight">{r.l}</span><span className="block truncate font-normal leading-tight tabular-nums text-muted-foreground">{r.sub}</span></span> : <span className={h >= 42 && W < 320 ? "line-clamp-3 text-[12px] leading-[1.15]" : h >= 34 ? "line-clamp-2 leading-[1.15] max-sm:text-[13px]" : "truncate"}>{r.l}</span>}</div>
          {cols.map((c, j) => { const x = cell(i, j), a = Math.min(1, Math.abs(x.t)), base = x.t > 0 ? ORANGE : BLUE, on = sel && sel[0] === i && sel[1] === j; return (
            <button key={j} type="button" data-i={i + "|" + j} data-cell tabIndex={-1} aria-label={r.l + ", " + c.replace("\n", " ") + (x.tip ? ": " + x.tip : "")} onClick={(e) => onPick?.(i, j, e.currentTarget)} className={cn("flex items-center justify-center rounded-[7px] font-medium tabular-nums", tight && top ? (W < 312 ? "text-[12px]" : "text-[12px]") : "text-[13px]", on && "ring-2 ring-foreground")}
              style={{ height: h, color: x.dim ? "var(--fu-axis)" : !calm && a > (host.dark() ? 0.86 : 0.5) ? "#17110f" : "var(--fu-ink)", background: x.plain ? "transparent" : a < 0.06 ? "var(--fu-track-soft)" : soft(base, 1 - a * (calm ? 0.52 : 0.9)) }}>{tight && short ? "" : x.s2 ? <span className="flex flex-col leading-[1.15]"><span>{x.s}</span><span className="text-[12px] font-normal opacity-75">{x.s2}</span></span> : x.s}</button>); })}
        </React.Fragment>)}
        {top ? null : <><span />{cols.map((c, j) => <span key={j} className="flex justify-center overflow-visible whitespace-nowrap pt-1 text-center text-[13px] text-fu-axis">{short && (tight ? j % 4 : j % 2) ? "" : c}</span>)}</>}
      </div>
    </div>
  );
}

/** What a heatmap's colours mean, from the worst to the best */
export const Scale = ({ lo = "Down", hi = "Up", flip }: { lo?: string; hi?: string; /** blue on the left, orange on the right */ flip?: boolean }) => <span className="inline-flex items-center gap-2 text-[14px] text-muted-foreground">{lo}<span className="flex gap-[3px]" aria-hidden="true">{[0.9, 0.6, 0.3, 0, -0.3, -0.6, -0.9].map((x) => (flip ? -x : x)).map((t) => <i key={t} className="h-3 w-4 rounded-[3px]" style={{ background: t ? soft(t > 0 ? ORANGE : BLUE, 1 - Math.abs(t) * 0.9) : "var(--fu-track-soft)" }} />)}</span>{hi}</span>;
/** Boxes that fill the space: the size is the money, the color is how much it moved (blue up, orange down) */
export type Box = { id: string; n: string; v: number; ch: number | null; f: string; cf: string };
function squares(L: { v: number }[], W: number, H: number) {
  const out: { x: number; y: number; w: number; h: number }[] = [], sum = L.reduce((t, a) => t + a.v, 0), A = L.map((a) => (a.v / sum) * W * H); let i = 0, x = 0, y = 0, w = W, h = H;
  while (i < A.length) {
    const side = Math.min(w, h), worst = (n: number) => { const r = A.slice(i, i + n), s = r.reduce((t, a) => t + a, 0); return Math.max(...r.map((a) => Math.max((side * side * a) / (s * s), (s * s) / (side * side * a)))); };
    let n = 1; while (i + n < A.length && worst(n + 1) <= worst(n)) n++;
    const s = A.slice(i, i + n).reduce((t, a) => t + a, 0), d = s / side; let at = 0;
    for (let q = i; q < i + n; q++) { const l = A[q] / d; out.push(w >= h ? { x, y: y + at, w: d, h: l } : { x: x + at, y, w: l, h: d }); at += l; }
    if (w >= h) { x += d; w -= d; } else { y += d; h -= d; } i += n;
  }
  return out;
}
/** How many lines a name takes at this width, or 99 when one of its words is wider than the box */
function linesOf(t: string, px: number, w: number) {
  PEN = PEN || document.createElement("canvas").getContext("2d"); if (!PEN) return Math.ceil((t.length * px * 0.58) / w);
  PEN.font = "500 " + px + "px " + getComputedStyle(document.body).fontFamily; const len = (x: string) => PEN!.measureText(x).width * 1.04; let n = 1, at = 0; const sp = len(" ");
  for (const word of t.split(/\s+/)) { const l = len(word); if (l > w) return 99; if (at && at + sp + l > w) { n++; at = l; } else at += (at ? sp : 0) + l; } return n;
}
const isBig = (w: number, h: number) => w > 128 && h > 104, BIGP = 12, SMALLP = 8;
const holds = (b: Box, w: number, h: number) => { const big = isBig(w, h), pad = big ? BIGP : SMALLP, iw = w - pad * 2, n = linesOf(b.n, big ? 15 : 13, iw); return n < 4 && linesOf(b.f, big ? 21 : 14, iw) === 1 && linesOf(b.cf, big ? 14 : 13, iw) === 1 && n * (big ? 19 : 16.5) + (big ? 46 : 35) + 4 + pad * 2 <= h; };
/** Every name, amount and change is readable in full. What is too small for its own box goes in even tiles underneath */
export function HeatBoxes({ rows, sel, onPick, height = 520, full = 15 }: { rows: Box[]; sel?: string; onPick: (id: string) => void; height?: number; /** the change, in percent, that gets the strongest color */ full?: number }) {
  const [ref, W] = useWidth(), L = rows.slice().sort((a, b) => b.v - a.v), key = L.map((b) => b.id + b.f + b.cf).join("|");
  const P = React.useMemo(() => { if (!W) return []; for (let n = L.length; n > 1; n--) { const q = squares(L.slice(0, n), W, height); if (q.every((p, i) => holds(L[i], p.w - 4, p.h - 4))) return q; } return squares(L.slice(0, 1), W, height); }, [key, W, height]);
  const paint = (b: Box) => { const t = b.ch == null ? 0 : Math.max(-1, Math.min(1, b.ch / full)), a = Math.abs(t); return { color: a > (host.dark() ? 0.86 : 0.5) ? "#17110f" : "var(--fu-ink)", background: a < 0.04 ? "var(--fu-track)" : soft(t < 0 ? ORANGE : BLUE, 1 - a * 0.9) }; };
  const props = (b: Box) => ({ type: "button" as const, "aria-pressed": sel === b.id, "aria-label": b.n + ", " + b.f + ", " + b.cf, onClick: () => onPick(b.id) }), look = "rounded-lg text-left transition-[filter] hover:brightness-[0.97]", rest = L.slice(P.length), across = W < 520 ? 2 : W < 760 ? 3 : 4, spare = rest.length % across ? across - (rest.length % across) + 1 : 1;
  return <div><div ref={ref} className="relative" style={{ height }}>{P.map((p, i) => { const b = L[i], w = p.w - 4, h = p.h - 4, big = isBig(w, h);
    return <button key={b.id} {...props(b)} className={cn("absolute flex flex-col justify-between overflow-hidden leading-tight", look, sel === b.id && "ring-2 ring-foreground")} style={{ left: p.x + 2, top: p.y + 2, width: w, height: h, padding: big ? BIGP : SMALLP, ...paint(b) }}>
      <span className={cn("font-medium", big ? "text-[15px]" : "text-[13px]")}>{b.n}</span><span className="tabular-nums"><b className={cn("block font-medium", big ? "text-[21px] tracking-[-0.02em]" : "text-[14px]")}>{b.f}</b><span className={cn("block", big ? "text-[14px]" : "text-[13px]")}>{b.cf}</span></span></button>; })}</div>
    {W && rest.length ? <div className="mt-1 grid gap-1 px-0.5" style={{ gridTemplateColumns: "repeat(" + across + ", minmax(0, 1fr))" }}>{rest.map((b, i) => <button key={b.id} {...props(b)} data-tile className={cn("flex min-h-[74px] flex-col justify-between gap-2 px-3 py-2.5 text-[14px] leading-snug", look, sel === b.id && "ring-2 ring-foreground")} style={{ ...paint(b), gridColumn: i === rest.length - 1 ? "span " + spare : undefined }}><span className="font-medium [overflow-wrap:anywhere]">{b.n}</span><span className="flex items-baseline justify-between gap-2 tabular-nums"><b className="text-[15px] font-medium">{b.f}</b><span>{b.cf}</span></span></button>)}</div> : null}</div>;
}
/** Stores as bubbles: right is growing, up is costing too much. A tap opens the store */
export type Pt = { id: string; n: string; x: number; y: number; r: number; bad: boolean };
export function Bubbles({ pts, onPick, height = 320, fx, fy, xl, yl, sel, was, tip, onClear, plain, xn = "On last year", yn = "Labor", rn, fr, opens = "Show this store" }: { yn?: string; /** what the size of a dot is, and how it reads */ rn?: string; fr?: Fmt; opens?: string; /** no tinted corner: nothing is judged */ plain?: boolean; /** what the left-to-right number is called in the label that opens */ xn?: string; /** a card about the picked store, floating next to its dot */ tip?: React.ReactNode; /** a tap on empty space */ onClear?: () => void; pts: Pt[]; onPick: (id: string) => void; height?: number; fx: Fmt; fy: Fmt; xl: [string, string]; yl: [string, string]; /** the store a card beside the chart is showing. With it, a tap picks the nearest dot */ sel?: string; /** where that store was before */ was?: { x: number; y: number } | null }) {
  const [ref, W] = useWidth(), P = 24, held = sel != null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x0 = Math.min(-2, ...xs) * 1.12, x1 = Math.max(2, ...xs) * 1.12, y0 = Math.min(-1, ...ys) * 1.35, y1 = Math.max(1, ...ys) * 1.15, mx = x1 - x0, my = y1 - y0, mr = Math.max(...pts.map((p) => p.r));
  const X = (v: number) => P + ((v - x0) / mx) * (W - 2 * P), Y = (v: number) => P + ((y1 - v) / my) * (height - 2 * P), R = (v: number) => 7 + Math.sqrt(v / mr) * (W < 500 ? 10 : 15), now = pts.find((p) => p.id === sel);
  // a name goes above, below or beside its dot, wherever it touches no other dot or name. The picked store always has its name
  type B = [number, number, number, number]; const hit = (a: B, b: B) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], taken: B[] = [[X(0) + 2, 0, X(0) + 128, 22], [X(0) + 2, height - 22, X(0) + 132, height]], put: Record<string, B> = {};
  if (W) pts.slice().sort((a, b) => Number(b.id === sel) - Number(a.id === sel) || Number(b.bad) - Number(a.bad) || Math.abs(b.x / mx) + Math.abs(b.y / my) - Math.abs(a.x / mx) - Math.abs(a.y / my)).forEach((p) => { const w = p.n.length * 7.2 + 4, cx = X(p.x), cy = Y(p.y), r = R(p.r) + 3, L = Math.min(W - w, Math.max(0, cx - w / 2)), at: B[] = [[L, cy - r - 17, L + w, cy - r], [L, cy + r, L + w, cy + r + 17], [cx + r + 2, cy - 9, cx + r + 2 + w, cy + 9], [cx - r - 2 - w, cy - 9, cx - r - 2, cy + 9]];
    const ok = at.find((b) => b[0] >= 0 && b[2] <= W && b[1] >= 0 && b[3] <= height && !taken.some((t) => hit(b, t)) && !pts.some((q) => q !== p && hit(b, [X(q.x) - R(q.r), Y(q.y) - R(q.r), X(q.x) + R(q.r), Y(q.y) + R(q.r)]))) || (p.id === sel ? at[0] : null); if (ok) { put[p.id] = ok; taken.push(ok); } });
  useCard(ref, (k): Say | null => { const p = pts.find((q) => q.id === k); return p ? { t: p.n, rows: ([{ k: xn, v: fx(p.x), c: p.bad ? ORANGE : BLUE }, { k: yn, v: fy(p.y) }] as SayRow[]).concat(rn && fr ? [{ k: rn, v: fr(p.r) }] : []), open: p.id === sel ? undefined : opens } : null; }, onPick);
  const near = (e: React.MouseEvent<SVGSVGElement>) => { if (!held) return; const b = e.currentTarget.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; let best: Pt | null = null, far = 46; pts.forEach((p) => { const d = Math.hypot(X(p.x) - mx, Y(p.y) - my); if (d < far) { far = d; best = p; } }); if (best) onPick((best as Pt).id); else onClear?.(); };
  const inX = (v: number) => Math.max(6, Math.min(W - 6, v)), inY = (v: number) => Math.max(6, Math.min(height - 6, v));
  return (
    <div><div ref={ref} data-chart="xy" tabIndex={0} role="group" aria-label={pts.length + " stores. Left and right arrows read them one by one"} className="relative w-full select-none" style={{ height }}>
      {W ? <svg width={W} height={height} role="group" aria-label="Stores by growth and labor" onClick={near}>
        {plain ? null : <rect x={0} y={0} width={X(0)} height={Y(0)} rx={14} style={{ fill: "var(--fu-negative-soft)" }} opacity={0.75} />}
        <line x1={X(0)} x2={X(0)} y1={0} y2={height} style={{ stroke: "var(--fu-grid-base)" }} /><line x1={0} x2={W} y1={Y(0)} y2={Y(0)} style={{ stroke: "var(--fu-grid-base)" }} />
        <text x={X(0) + 8} y={15} fontSize="13" style={axis}>{yl[1]}</text><text x={X(0) + 8} y={height - 6} fontSize="13" style={axis}>{yl[0]}</text>
        {now && was ? <g style={{ pointerEvents: "none" }}><line x1={inX(X(was.x))} y1={inY(Y(was.y))} x2={X(now.x)} y2={Y(now.y)} style={ink} stroke="currentColor" strokeWidth={1.5} strokeDasharray="2 4" strokeLinecap="round" /><circle cx={inX(X(was.x))} cy={inY(Y(was.y))} r={5} style={{ fill: "var(--fu-surface)", stroke: "var(--fu-ink)" }} strokeWidth={1.5} /></g> : null}
        {pts.slice().sort((a, b) => Number(a.id === sel) - Number(b.id === sel) || b.r - a.r).map((p) => { const c = p.bad ? ORANGE : BLUE, on = held && sel === p.id, b = put[p.id]; return (
          <g key={p.id} data-i={p.id} data-picked={on || undefined} aria-label={p.n + ", sales " + fx(p.x) + ", labor " + fy(p.y)} className="cursor-pointer" onClick={held ? undefined : () => onPick(p.id)}>
            <circle cx={X(p.x)} cy={Y(p.y)} r={Math.max(18, R(p.r))} fill="transparent" />
            <circle data-b cx={X(p.x)} cy={Y(p.y)} r={R(p.r) + (on ? 2 : 0)} fill={c} fillOpacity={on ? 1 : p.bad ? 0.72 : 0.38} style={{ stroke: on && held ? "var(--fu-ink)" : mix(c, 0.15, "#000000") }} strokeWidth={on && held ? 2 : 1} strokeOpacity={on && held ? 1 : 0.5} />
            {b ? <text x={(b[0] + b[2]) / 2} y={b[1] + 13} textAnchor="middle" fontSize="13" fontWeight={on ? 600 : 500} style={{ ...ink, paintOrder: "stroke", stroke: "var(--fu-surface)", strokeWidth: 3 }}>{p.n}</text> : null}
          </g>); })}
      </svg> : null}
      {tip && now && W ? (() => { const cy = Y(now.y), r = R(now.r) + 12, w = Math.min(W, 300), H = 156, below = cy + r + H <= height + 26; return <div data-tip className="absolute z-10 rounded-xl border border-border shadow-[0_10px_28px_-8px_rgb(13_13_18/0.22)] backdrop-blur-md" style={{ width: w, left: Math.max(0, Math.min(W - w, X(now.x) - w / 2)), background: "color-mix(in srgb, var(--card) 78%, transparent)", ...(below ? { top: cy + r } : { bottom: height - cy + r }) }}>{tip}</div>; })() : null}
    </div><div className="mt-1.5 flex justify-between text-[13px] text-fu-axis"><span>{xl[0]}</span><span>{xl[1]}</span></div></div>
  );
}

/** Sales, each cost and what is left, all standing on the same floor so heights compare */
export function Waterfall({ total, steps, left, fmt, sel, onSel, height = 280 }: { total: number; steps: { l: string; v: number }[]; left: number; fmt: Fmt; sel: string; onSel: (k: string) => void; height?: number }) {
  const [ref, W0] = useWidth(), ids = useChartIds(), n = steps.length + 2, W = Math.max(W0, n * 62), T = 24, B = 30, H = height - T - B, slot = W / n, w = slot * 0.72, Y = (v: number) => T + H - (v / total) * H;
  const bars = [{ l: "Sales", v: total, k: "end" }, ...steps.slice().sort((a, b) => b.v - a.v).map((s) => ({ l: s.l, v: s.v, k: "cost" })), { l: "Store profit", v: Math.max(0, left), raw: left, k: "left" }] as { l: string; v: number; raw?: number; k: string }[];
  if (W0 && W0 < 560) return (
    <div ref={ref} className="flex w-full flex-col">{bars.map((b) => { const on = sel === b.l, c = b.k === "left" ? GREEN : BLUE; return (
      <button key={b.l} type="button" onClick={() => onSel(b.l)} className={cn("grid h-9 grid-cols-[92px_58px_minmax(0,1fr)] items-center gap-2 rounded-sm px-1 text-left", on && "bg-fu-selected")}><span className={cn("truncate text-[15px]", on || b.k !== "cost" ? "font-medium text-foreground" : "text-fu-body")}>{b.l.replace("Delivery fees", "Delivery")}</span><span className="text-right text-[15px] font-medium tabular-nums text-foreground">{fmt(b.v)}</span><span className="relative h-5"><i className="absolute inset-y-0 rounded-[5px]" style={{ left: 0, width: Math.max(1, (b.v / total) * 100) + "%", background: !on ? soft(c, 0.62) : c }} /></span></button>); })}</div>);
  return (
    <div ref={ref} className="no-bar w-full overflow-x-auto">{W0 ? <svg width={W} height={height} role="group" aria-label="Sales to store profit">
      <ChartDefs ids={ids} colors={{ a: BLUE, g: GREEN, o: ORANGE }} />
      <line x1={0} x2={W} y1={T + H + 0.5} y2={T + H + 0.5} style={{ stroke: "var(--fu-grid-base)" }} />
      {bars.map((b, i) => { const x = i * slot + (slot - w) / 2, on = sel === b.l; return (
        <g key={b.l} role="button" tabIndex={0} aria-label={b.l + " " + fmt(b.v)} className="cursor-pointer outline-none" onClick={() => onSel(b.l)} onKeyDown={(e) => { if (e.key === "Enter") onSel(b.l); }}>
          <rect x={i * slot} y={0} width={slot} height={height} rx={10} style={{ fill: "var(--fu-band)" }} opacity={on ? 0.045 : 0} />
          <Bar x={x} y={Math.min(Y(b.v), T + H - 3)} w={w} h={Math.max(3, T + H - Y(b.v))} r={6} color={b.k === "left" ? GREEN : BLUE} ids={ids} gradKey={b.k === "left" ? "g" : "a"} tint={!on} />
          <text x={x + w / 2} y={Math.min(Y(b.v), T + H - 3) - 7} textAnchor="middle" fontSize="13" fontWeight={on || b.k !== "cost" ? 600 : 500} style={ink}>{fmt(b.raw ?? b.v)}</text>
          <text x={x + w / 2} y={height - 9} textAnchor="middle" fontSize="13" style={on ? ink : axis}>{b.l.replace("Delivery fees", "Delivery")}</text>
        </g>); })}
    </svg> : null}</div>
  );
}

/** Area is dollars; orange is falling */
/** The number, with its bar under it growing left or right from the middle. Blue is fine, orange needs a look */
export function Diverge({ v, max, bad, t, tip }: { v: number; max: number; bad: boolean; t: string; tip?: string }) {
  const c = bad ? ORANGE : BLUE, w = Math.max(3, (Math.min(Math.abs(v), max) / max) * 50);
  return <span title={tip} className="ml-auto flex w-[92px] flex-col items-stretch gap-1.5"><span className={cn("text-right font-medium leading-none tabular-nums", bad ? "text-fu-negative-text" : "text-foreground")}>{t}</span><span className="relative block h-2"><i className="absolute -inset-y-[2px] left-1/2 w-px bg-fu-line-strong" /><i className="absolute inset-y-0 rounded-[4px]" style={{ width: w + "%", [v < 0 ? "right" : "left"]: "50%", background: c }} /></span></span>;
}
/** One bar a day, up or down from a line in the middle */
export function DayBars({ v, max, bad, tips, h = 44 }: { v: (number | null)[]; max: number; bad: (v: number) => boolean; tips?: string[]; h?: number }) {
  return <span className="relative flex w-full gap-[3px]" style={{ height: h }}><i className="absolute inset-x-0 top-1/2 h-px bg-fu-line-strong" />
    {v.map((x, i) => <span key={i} title={tips?.[i]} className="relative flex-1">{x == null ? null : <i className="absolute inset-x-0 rounded-[3px]" style={{ height: Math.max(4, (Math.min(Math.abs(x), max) / max) * 50) + "%", [x < 0 ? "top" : "bottom"]: "50%", background: bad(x) ? ORANGE : BLUE }} />}</span>)}</span>;
}
/** Rows of label, number and one bar underneath */
export function BarRows({ rows, onPick, sel }: { rows: { k: string; v: number; t: string; right?: React.ReactNode; color?: string }[]; onPick?: (k: string) => void; sel?: string }) {
  const M = Math.max(1, ...rows.map((r) => r.v));
  return <div className="flex flex-1 flex-col justify-around">{rows.map((r) => { const inner = <><span className="mb-2 flex min-h-6 items-center gap-2 text-[15px]"><span className="flex-1 truncate font-medium text-foreground">{r.k}</span><b className="font-medium tabular-nums text-foreground">{r.t}</b>{r.right}</span><span className="block h-2.5 rounded-full bg-fu-track-soft"><i className="block h-full rounded-full transition-[width] duration-300" style={{ width: (r.v / M) * 100 + "%", background: r.color || BLUE }} /></span></>, c = "-mx-2 block rounded-md px-2 py-2.5 text-left";
    return onPick ? <button key={r.k} type="button" aria-pressed={sel === r.k} onClick={() => onPick(r.k)} className={cn(c, "hover:bg-accent", sel === r.k && "bg-fu-selected")}>{inner}</button> : <div key={r.k} className={c}>{inner}</div>; })}</div>;
}

/** Rows that lean left or right of a center line */
/** quiet: gray bars and plain numbers, for a change that is shown but that nobody is asked to act on */
export function Lean({ rows, fmt, onPick, sel, badWhen = "neg", w = 118, tol = 0, max = 10, ends, quiet }: { ends?: boolean; quiet?: boolean; rows: { id: string; n: string; v: number }[]; fmt: Fmt; onPick?: (id: string) => void; sel?: string; badWhen?: "neg" | "pos"; w?: number; tol?: number; max?: number }) {
  const [all, setAll] = React.useState(false), M = Math.max(...rows.map((r) => Math.abs(r.v)), 0.0001), fold = rows.length > max + 2 && !all, list = fold ? (ends ? rows.slice(0, Math.ceil(max / 2)).concat(rows.slice(-Math.floor(max / 2))) : rows.slice(0, max)) : rows;
  return (
    <div className="flex flex-col">
      {list.map((r) => { const bad = !quiet && (badWhen === "neg" ? r.v < -tol : r.v > tol), c = quiet ? "var(--fu-allowed)" : bad ? ORANGE : BLUE, k = (Math.abs(r.v) / M) * 50; return (
        <button key={r.id} type="button" onClick={() => onPick?.(r.id)} className={cn("grid min-h-10 items-center gap-3 rounded-sm px-2 text-left transition-colors hover:bg-accent", sel === r.id && "bg-fu-selected")} style={{ gridTemplateColumns: w + "px 74px minmax(0,1fr)" }}><span className="truncate text-[15px] font-medium text-foreground">{r.n}</span><span className={cn("text-right text-[15px] font-medium tabular-nums", bad ? "text-fu-negative-text" : "text-foreground")}>{fmt(r.v)}</span><span className="relative h-4"><i className="absolute inset-y-[-6px] left-1/2 w-px bg-fu-line-strong" /><i className="absolute inset-y-0 rounded-[5px]" style={{ width: Math.max(0.8, k) + "%", [r.v < 0 ? "right" : "left"]: "50%", background: c }} /></span></button>); })}
      {rows.length > max + 2 ? <button type="button" onClick={() => setAll(!all)} className="mt-1 h-10 self-start rounded-sm px-2 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + rows.length}</button> : null}
    </div>
  );
}

/** Value against a limit: the dark line is the limit, orange is what went past it */
export function Bullet({ v, lim, max, h = 12, color = BLUE, over: ov = true, tol = 0, className }: { v: number; lim: number; max?: number; h?: number; color?: string; over?: boolean; tol?: number; className?: string }) {
  const over = ov && v > lim * (1 + tol), M = max ?? Math.max(v, lim) * 1.12, a = Math.min(v, over ? lim : v);
  return (
    <span className={cn("relative block w-full rounded-full", className)} style={{ height: h, background: "var(--fu-track-soft)" }}>
      <Short to={(lim / M) * 100} />
      <i className="absolute inset-y-0 left-0 rounded-l-full transition-[width] duration-300" style={{ width: (a / M) * 100 + "%", borderRadius: v > lim && over ? undefined : 99, background: v > lim && over ? wash(color, 58) : color }} />
      {over && v > lim ? <i className="absolute inset-y-0 rounded-r-full transition-[width,left] duration-300" style={{ left: (lim / M) * 100 + "%", width: ((v - lim) / M) * 100 + "%", background: wash(ORANGE, 62) }} /> : null}
      <Mark at={(lim / M) * 100} />
    </span>
  );
}
/** What a sideways bar is held against. The shadow runs from the start to the line, so the line always ends something */
export const Short = ({ to }: { to: number }) => <i className="absolute inset-y-0 left-0 rounded-l-full" style={{ width: Math.min(100, to) + "%", background: "var(--fu-short)" }} />;
export const Mark = ({ at }: { at: number }) => <i className="absolute inset-y-0 w-[2.5px] bg-foreground" style={{ left: "calc(" + Math.min(100, at) + "% - 1.25px)" }} />;
/** Loopo's tick strip */
export function Ticks({ v, n = 28, color = BLUE, h = 14 }: { v: number; n?: number; color?: string; h?: number }) {
  const on = Math.round(Math.max(0, Math.min(1, v)) * n);
  return <span className="flex w-full gap-[2px]" style={{ height: h }} aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className="min-w-0 flex-1 rounded-full" style={{ background: i < on ? color : "var(--fu-track)" }} />)}</span>;
}
/** Part of a whole, in blocks */
export function Blocks({ v, n = 28, color = BLUE, h = 14 }: { v: number; n?: number; color?: string; h?: number }) {
  const on = v > 0 ? Math.max(1, Math.round(Math.min(1, v) * n)) : 0;
  return <span className="flex w-full gap-[3px]" style={{ height: h }} aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className="min-w-0 flex-1 rounded-[3px]" style={{ background: i < on ? color : "var(--fu-track)" }} />)}</span>;
}
/** A number past its limit, read left to right: gray is what was allowed, a thin line where that ends, orange is what went over. Say both in words beside it */
export function Over({ v, lim, n = 28, h = 12 }: { v: number; lim: number; n?: number; h?: number }) {
  const M = Math.max(v, lim, 1e-6), a = Math.round((Math.min(v, lim) / M) * n), over = v > lim, b = over ? Math.max(1, Math.min(n - 1, a)) : a, out = h > 10 ? 4 : 3;
  return <span className="flex w-full items-center gap-[2px]" style={{ height: h }} aria-hidden="true">{Array.from({ length: n }, (_, i) => <React.Fragment key={i}>{over && i === b ? <i data-normal className="w-[2px] shrink-0 rounded-full" style={{ height: h + out * 2, background: "var(--fu-normal)" }} /> : null}<i className="h-full min-w-0 flex-1 rounded-[2.5px]" style={{ background: i < b ? "var(--fu-allowed)" : over ? wash(ORANGE, 72) : "var(--fu-short)" }} /></React.Fragment>)}</span>;
}
/** A bar held against a typical one, read left to right: the typical number in gray under its line, then what it really was, in black, at the end */
export function Versus({ v, typ, vs, ts, tol = 0, h = 8 }: { v: number; typ: number; /** as written */ vs: string; ts: string; tol?: number; h?: number }) {
  const max = Math.max(v, typ) * 1.15, at = (typ / max) * 100;
  return <span className="block"><Bullet v={v} lim={typ} max={max} tol={tol} h={h} /><span className="relative mt-1.5 block h-5 text-[14px] leading-5 tabular-nums"><span className="absolute whitespace-nowrap text-muted-foreground" style={{ right: "min(max(" + (100 - at) + "%, " + (vs.length * 8 + 12) + "px), calc(100% - " + Math.ceil((ts.length + 8) * 7.1) + "px))" }}>typical {ts}</span><b className="absolute right-0 text-[15px] font-medium text-foreground">{vs}</b></span></span>;
}
/** Where the line inside Over falls, from 0 to 100, so its label can stand under it */
export const overAt = (v: number, lim: number, n = 28) => (v > lim ? (Math.max(1, Math.min(n - 1, Math.round((lim / Math.max(v, 1e-6)) * n))) / n) * 100 : 100);
/** A place in a small group: one block each, the best on the left */
export function Place({ at, of, bad }: { at: number; of: number; bad?: boolean }) {
  return <span className="flex w-full gap-[3px]" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} data-here={i === at - 1 || undefined} className="h-2.5 min-w-0 flex-1 rounded-[3px]" style={{ background: i === at - 1 ? (bad ? ORANGE : BLUE) : "var(--fu-short)" }} />)}</span>;
}
export function Spark({ v, color = BLUE, w = 96, h = 30, area = true, fluid }: { v: number[]; color?: string; w?: number; h?: number; area?: boolean; fluid?: boolean }) {
  const lo = Math.min(...v), hi = Math.max(...v), P = v.map((y, i) => [(i / (v.length - 1)) * w, h - 3 - ((y - lo) / (hi - lo || 1)) * (h - 6)]), d = P.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" "), id = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  return <svg viewBox={"0 0 " + w + " " + h} width={fluid ? "100%" : w} height={h} preserveAspectRatio="none" aria-hidden="true" className="block shrink-0 overflow-visible"><defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".1" /><stop offset="1" stopColor={color} stopOpacity=".1" /></linearGradient></defs>{area ? <path d={d + " L" + w + " " + h + " L0 " + h + " Z"} fill={"url(#" + id + ")"} /> : null}<path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />{P.length > 1 ? <path data-last d={"M" + P[P.length - 1][0].toFixed(1) + " " + P[P.length - 1][1].toFixed(1) + "h0.01"} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null}</svg>;
}
/** One dot per store on a line, the typical store marked, outliers in orange */
export function Dots({ pts, typical, fmt, onPick, hot, tl = "Typical" }: { tl?: string; pts: { id: string; n: string; v: number }[]; typical: number; fmt: Fmt; onPick?: (id: string) => void; hot: (v: number) => boolean }) {
  const [ref, W] = useWidth(), [h, setH] = React.useState<string | null>(null), lo0 = Math.min(...pts.map((p) => p.v)), hi0 = Math.max(...pts.map((p) => p.v)), pad = (hi0 - lo0) * 0.08 || 1, lo = lo0 - pad, hi = hi0 + pad, X = (v: number) => 12 + ((v - lo) / (hi - lo)) * (W - 24), cur = pts.find((p) => p.id === h), tops = pts.filter((p) => hot(p.v)).sort((a, b) => b.v - a.v)[0];
  return (
    <div ref={ref} className="relative h-[76px] w-full">
      {W ? <svg width={W} height={76} role="group" aria-label="Stores on this cost">
        <rect x={0} y={30} width={W} height={18} rx={9} style={{ fill: "var(--fu-track-soft)" }} />
        <line x1={X(typical)} x2={X(typical)} y1={22} y2={56} style={{ stroke: "var(--fu-ink)" }} strokeWidth={2.5} strokeLinecap="round" />
        <text x={X(typical) < 50 ? 0 : X(typical) > W - 50 ? W : X(typical)} y={72} textAnchor={X(typical) < 50 ? "start" : X(typical) > W - 50 ? "end" : "middle"} fontSize="13" style={axis}>{tl} {fmt(typical)}</text>
        {pts.map((p) => { const b = hot(p.v), c = b ? ORANGE : BLUE; return <circle key={p.id} cx={X(p.v)} cy={39} r={h === p.id ? 9 : b ? 7.5 : 6} fill={c} fillOpacity={b ? 0.9 : 0.4} stroke="#fff" strokeWidth={1} className="cursor-pointer" onMouseEnter={() => setH(p.id)} onMouseLeave={() => setH(null)} onClick={() => onPick?.(p.id)}><title>{p.n + " " + fmt(p.v)}</title></circle>; })}
        {(cur || tops) ? <text x={X((cur || tops).v)} y={18} textAnchor={X((cur || tops).v) > W - 80 ? "end" : X((cur || tops).v) < 80 ? "start" : "middle"} fontSize="13" fontWeight={500} style={ink}>{(cur || tops).n} {fmt((cur || tops).v)}</text> : null}
      </svg> : null}
    </div>
  );
}
export function Gauge({ v, max, label, big, bad, size = 200 }: { v: number; max: number; label: string; big: string; bad?: boolean; size?: number }) {
  const R = 78, L = Math.PI * R, f = Math.max(0, Math.min(1, v / max)), c = bad ? ORANGE : BLUE;
  return <svg viewBox="0 0 190 112" width="100%" style={{ maxWidth: size }} className="mx-auto block" role="img" aria-label={label + " " + big}><path d="M17 98 A78 78 0 0 1 173 98" fill="none" style={{ stroke: "var(--fu-track)" }} strokeWidth="15" strokeLinecap="round" /><path d="M17 98 A78 78 0 0 1 173 98" fill="none" stroke={c} strokeWidth="15" strokeLinecap="round" strokeDasharray={f * L + " " + L} className="transition-[stroke-dasharray] duration-300" /><text x="95" y="82" textAnchor="middle" fontSize="30" fontWeight="500" style={ink}>{big}</text><text x="95" y="104" textAnchor="middle" fontSize="13" style={axis}>{label}</text></svg>;
}
/** Parts of one whole, tap to pick */
export function Split({ parts, sel, onSel, h = 26 }: { parts: { k: string; v: number; color: string; floor?: number }[]; sel?: string; onSel?: (k: string) => void; h?: number }) {
  const t = parts.reduce((a, p) => a + p.v, 0) || 1;
  return <div className="flex w-full gap-[3px]" style={{ height: h }}>{parts.map((p) => <button key={p.k} type="button" aria-label={p.k} aria-pressed={sel === p.k} onClick={() => onSel?.(p.k)} className={cn("min-w-0 rounded-[7px] transition-[opacity,transform]", sel && sel !== p.k && "opacity-35")} style={{ flexGrow: p.v / t, flexBasis: p.floor || 0, background: p.color[0] === "#" ? p.color : p.color }} />)}</div>;
}
/** Parts of a whole, on Loopo's ring: each part's share first, its dollars and its change beside it. Point at a part, or at its row, to read it */
export type Slice = { k: string; v: number; color: string; chg?: React.ReactNode };
export function Ring({ parts, fmt, total: name, vs, valueL = "Sales", exact }: { /** the dollars beside each part in full, and its share to a tenth, where there is room for them */ exact?: Fmt; /** what the dollars are called */ valueL?: string; parts: Slice[]; fmt: Fmt; total: string; /** what the change on the right is held against */ vs?: string }) {
  const ref = React.useRef<HTMLDivElement>(null), sum = parts.reduce((t, p) => t + p.v, 0) || 1, R = 68, T = 20, cap = (Math.asin(T / 2 / R) * 180) / Math.PI + 1.4, has = parts.some((p) => p.chg), grid = has ? "grid-cols-[10px_minmax(0,1fr)_48px_48px_auto]" : exact ? "grid-cols-[10px_minmax(0,1fr)_48px_72px]" : "grid-cols-[10px_minmax(0,1fr)_48px_60px]"; let at = -90;
  useCard(ref, (k): Say | null => { const p = parts.find((q) => q.k === k); return p ? { t: p.k, rows: [{ k: valueL, v: (exact || fmt)(p.v), c: p.color }, { k: "Share", v: shareOf(p.v, sum) }, { k: "Of all " + name, v: (exact || fmt)(sum) }] } : null; });
  const arcs = parts.map((p) => { const w = (p.v / sum) * 360, one = parts.length === 1, a = at + (one ? 0 : Math.min(cap, w / 2 - 0.05)), b = at + w - (one ? 0.01 : Math.min(cap, w / 2 - 0.05)); at += w; const q = (d: number) => { const r = (d * Math.PI) / 180; return (90 + R * Math.cos(r)).toFixed(2) + " " + (90 + R * Math.sin(r)).toFixed(2); }; return { p, small: w < cap * 2, d: "M" + q(a) + " A" + R + " " + R + " 0 " + (b - a > 180 ? 1 : 0) + " 1 " + q(b) }; });
  return <div ref={ref} data-chart="hit" tabIndex={0} role="group" aria-label={name + " in " + parts.length + " parts"} className="flex flex-1 flex-col justify-evenly gap-4"><svg viewBox="0 0 180 180" className="mx-auto w-[186px]" role="img" aria-label={name + " " + fmt(sum) + ": " + parts.map((p) => p.k + " " + shareOf(p.v, sum)).join(", ")}><circle cx="90" cy="90" r={R} fill="none" style={{ stroke: "var(--fu-track-soft)" }} strokeWidth={T} />{arcs.map(({ p, d, small }) => <path key={p.k} data-i={p.k} data-b d={d} fill="none" stroke={p.color} strokeWidth={small ? T * 0.62 : T} strokeLinecap="round" />)}
      <text x="90" y="90" textAnchor="middle" fontSize="30" fontWeight="500" letterSpacing="-0.6" style={ink}>{fmt(sum)}</text><text x="90" y="109" textAnchor="middle" fontSize="13" style={axis}>{name}</text></svg>
    <div className="-mx-2"><p aria-hidden="true" className={cn("grid gap-2.5 px-2 pb-1 text-right text-[13px] text-muted-foreground", grid)}><i /><i /><span>Share</span><span>{valueL}</span>{has ? <span className="w-[74px] whitespace-nowrap">{vs}</span> : null}</p><ul className="flex flex-col">{parts.map((p) => <li key={p.k} data-i={p.k} data-key data-bar-row className={cn(grid, "grid items-center gap-2.5 rounded-md px-2 py-1.5 text-[15px] data-[on]:bg-fu-sunken")}><i className="size-2.5 rounded-[3px]" style={{ background: p.color }} /><span className="truncate text-foreground">{p.k}</span><b className="text-right font-medium tabular-nums text-foreground">{shareOf(p.v, sum)}</b><span className="text-right text-[14px] tabular-nums text-muted-foreground">{(exact || fmt)(p.v)}</span>{has ? <span className="flex w-[74px] justify-end">{p.chg}</span> : null}</li>)}</ul></div></div>;
}
export { BLUE, GRAY, GREEN, ORANGE };
