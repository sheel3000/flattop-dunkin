// Everything the app puts on screen passes through here, so no typographic odds and ends reach the reader, wherever a sentence was written:
// no middle dots, curly quotes, long dashes, ellipsis characters or star glyphs. Plain commas, straight quotes and words.
import * as R from "react/jsx-runtime";
export const Fragment = R.Fragment;
const ODD = /[·•★…“”‘’—–×→]/;
export const plain = (t: string) => (!ODD.test(t) ? t : t.replace(/\s*·\s*/g, ", ").replace(/ ★/g, " stars").replace(/★/g, "").replace(/(\d)\s?–\s?(\d)/g, "$1 to $2").replace(/\s+[—–]\s+/g, ", ").replace(/[—–]/g, "-").replace(/…/g, "...").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/ × /g, " x ").replace(/×/g, "x").replace(/\s*→\s*/g, " to ").replace(/^• ?/gm, "- "));
const WORDS = ["title", "placeholder", "aria-label", "alt"], text = (c: any): any => (typeof c === "string" ? plain(c) : Array.isArray(c) ? (c.some((x) => typeof x === "string" && ODD.test(x)) ? c.map((x) => (typeof x === "string" ? plain(x) : x)) : c) : c);
/** Only real elements: a component still gets its text untouched, so code that reads it keeps working */
function fix(type: any, p: any) {
  if (typeof type !== "string" || !p) return p; let q = p; const c = text(p.children); if (c !== p.children) q = { ...q, children: c };
  for (const k of WORDS) if (typeof p[k] === "string" && ODD.test(p[k])) q = { ...q, [k]: plain(p[k]) };
  return q;
}
export const jsx = (t: any, p: any, k?: any) => R.jsx(t, fix(t, p), k);
export const jsxs = (t: any, p: any, k?: any) => R.jsxs(t, fix(t, p), k);
