import * as React from "react";
/**
 * Ingot chart kit — the bar "finish" every chart shares:
 * flat colour, optional 45° hatch for tint / forecast bars.
 */
import { useId } from "react";

import { cn } from "@/lib/utils";

export function mix(hex: string, amount: number, to = "#ffffff") {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex);
  const b = p(to);
  return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, "0")).join("");
}

/** Soft tint of a colour as CSS: fades toward --fu-mix (white in light mode, the card in dark), so pale
 *  tracks and tint bars stay pale-on-light and dim-on-dark. Same result as mix(hex, amount) in light mode. */
export function soft(hex: string, amount: number) {
  return "color-mix(in srgb, " + hex + ", var(--fu-mix, #ffffff) " + Math.round(amount * 1000) / 10 + "%)";
}

export function useChartIds() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return { grad: (k: string) => "g" + id + k, hatch: "h" + id, shadow: "s" + id, area: (k: string) => "a" + id + k };
}
export type ChartIds = ReturnType<typeof useChartIds>;

export function ChartDefs({ ids, colors }: { ids: ChartIds; colors: Record<string, string> }) {
  return (
    <defs>
      {Object.entries(colors).map(([k, c]) => (
        <linearGradient key={k} id={ids.grad(k)} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={c} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
      ))}
      {Object.entries(colors).map(([k, c]) => (
        <linearGradient key={"a" + k} id={ids.area(k)} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={c} stopOpacity="0.1" />
          <stop offset="1" stopColor={c} stopOpacity="0.1" />
        </linearGradient>
      ))}
      <pattern id={ids.hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="1.3" height="5" style={{ fill: "var(--fu-mix, #fff)" }} opacity="0.6" />
      </pattern>
      <filter id={ids.shadow} x="-20%" y="-20%" width="140%" height="160%">
        <feDropShadow dx="0" dy="1" stdDeviation="0.7" floodColor="#0d0d12" floodOpacity="0.09" />
      </filter>
    </defs>
  );
}

export interface BarProps {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
  color: string;
  ids: ChartIds;
  gradKey: string;
  tint?: boolean;
  hatch?: boolean;
  opacity?: number;
}

/** One bar, in one flat colour: strong, or a tint of it. */
export function Bar({ x, y, w, h, r = 4, color, ids, gradKey, tint, hatch, opacity = 1 }: BarProps) {
  if (h <= 0 || w <= 0) return null;
  const rr = Math.min(r, w / 2, h / 2);
  return (
    <g opacity={opacity}>
      <rect data-tint={tint || undefined} x={x} y={y} width={w} height={h} rx={rr} style={{ fill: tint ? soft(color, 0.56) : color, "--full": color } as React.CSSProperties} />
      {hatch && <rect x={x} y={y} width={w} height={h} rx={rr} fill={"url(#" + ids.hatch + ")"} />}
    </g>
  );
}

export function GridLines({ width, height, rows, left = 0 }: { width: number; height: number; rows: number; left?: number }) {
  return (
    <g>
      {Array.from({ length: rows + 1 }, (_, i) => {
        const y = (height / rows) * i;
        const base = i === rows;
        return <line key={i} x1={left} x2={width} y1={y} y2={y} style={{ stroke: base ? "var(--fu-grid-base)" : "var(--fu-grid)" }} strokeDasharray={base ? undefined : "3 3"} />;
      })}
    </g>
  );
}
