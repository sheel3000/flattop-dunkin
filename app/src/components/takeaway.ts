// The sentence a card opens with, worked out from the same rows the card draws, and only when the gap is clear. Each one hands back null when there is nothing to say,
// and <Card title say> then shows its plain label as before. Nothing here knows why a number moved: it says what the rows show and stops.
// Pure, so app/test/takeaway.test.ts can run it. What counts as clear: 1 point for percents, 5% of the larger number for everything else (gap changes either).
export type Row = { /** how it reads in the sentence: "Sunday", "Dearborn St" */ k: string; v: number | null | undefined };
export type Clear = { /** the numbers are percents, so gaps are in points */ pct?: boolean; /** how far apart counts as clear: points with pct, else a share (0.05 is 5%) */ gap?: number };
const E = 1e-9, real = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);
/** Is a far enough from b to say so */
export const clear = (a: number | null | undefined, b: number | null | undefined, o: Clear = {}): boolean => real(a) && real(b) && a !== b && Math.abs(a - b) + E >= (o.pct ? o.gap ?? 1 : (o.gap ?? 0.05) * Math.max(Math.abs(a), Math.abs(b)));

/** The row that stands clear of all the others, or null: a near tie, one row, or a row missing (it could have been the one). onFile lets it speak anyway and says so: "Labor ran highest on Sunday, of the 6 days on file" */
export function lead(rows: Row[], say: (top: { k: string; v: number }, next: { k: string; v: number }) => string, o: Clear & { end?: "high" | "low"; /** what the rows are, when some may be missing: "days", "stores" */ onFile?: string } = {}): string | null {
  const L = rows.filter((r): r is { k: string; v: number } => real(r.v)), gone = rows.length - L.length; if (L.length < 2 || (gone && !o.onFile)) return null;
  const [a, b] = L.slice().sort((x, y) => (o.end === "low" ? x.v - y.v : y.v - x.v)); if (!clear(a.v, b.v, o)) return null;
  return say(a, b) + (gone ? ", of the " + L.length + " " + o.onFile + " on file" : "");
}
/** One number against another: moved(now, was, (up) => "Sales are " + (up ? "up" : "down") + " on last year"). null when they are close or one is missing */
export const moved = (now: number | null | undefined, was: number | null | undefined, say: (up: boolean) => string, o: Clear = {}): string | null => (clear(now, was, o) ? say((now as number) > (was as number)) : null);
/** How many rows are past a line: past(stores, 28, (n, of) => n + " of " + of + " stores are over 28%"). Counts only what is on file. null when none are, or there is only one row */
export function past(rows: Row[], line: number | null | undefined, say: (n: number, of: number) => string, side: "over" | "under" = "over"): string | null {
  const L = rows.filter((r) => real(r.v)) as { v: number }[], n = real(line) ? L.filter((r) => (side === "over" ? r.v > line + E : r.v < line - E)).length : 0; return L.length < 2 || !n ? null : say(n, L.length);
}
/** When a few rows make up most of it: few(stores, (n, of) => n + " of " + of + " stores make up half of it"). Only for amounts that add up. null when any row is below zero or missing, or when half of it takes more than a quarter of the rows */
export function few(rows: Row[], say: (n: number, of: number) => string, half = 0.5): string | null {
  if (rows.length < 4 || rows.some((r) => !real(r.v) || r.v < 0)) return null; const V = rows.map((r) => r.v as number).sort((a, b) => b - a), all = V.reduce((t, v) => t + v, 0); if (!(all > 0)) return null;
  let t = 0, n = 0; while (t + E < all * half) t += V[n++]; return n <= rows.length / 4 ? say(n, rows.length) : null;
}
