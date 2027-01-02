// The words and sums behind Guests > Reviews > Google page (pages/GooglePage.tsx). The facts come from dunkin_google_page(): each store's own listing, read once a week, the coffee places Google shows within
// 3 miles of it, and the hours Google gives held against the registers. No imports that run, so app/test/googlepage.test.ts can check it. No rank: the same search gave different places minutes apart.
/** [name, stars, reviews, miles] */
export type Near = [string, number, number, number];
export type Listing = { code: string; day: string; status: string | null; phone: string | null; website: string | null; own_page: boolean; order_link: boolean; rating: number | null; reviews: number | null; last_post: string | null; near?: Near[] };
export type GP = { allowed?: boolean; none?: boolean; made_at: string; read_at: string; from: string; to: string; pages: Listing[]; /** [store, hour, weekdays, visits, sales]: selling in an hour Google calls closed */ shut: [string, number, number, number, number][]; /** [store, hour, weekdays]: Google says open, the registers hardly ever ring */ empty: [string, number, number][]; unread: string[]; /** reviews of three stars or fewer in 90 days, and how many got an answer */ low?: [number, number] };
export const only = (d: GP, keep: Set<string>): GP => ({ ...d, pages: d.pages.filter((p) => keep.has(p.code)), shut: d.shut.filter((x) => keep.has(x[0])), empty: d.empty.filter((x) => keep.has(x[0])), unread: d.unread.filter((c) => keep.has(c)) });
/** 6 is "6 to 7 AM", 11 is "11 AM to 12 PM" */
export const hour = (h: number): string => { const a = h % 24, z = (h + 1) % 24, n = (x: number) => x % 12 || 12, p = (x: number) => (x < 12 ? "AM" : "PM"); return n(a) + (p(a) === p(z) ? "" : " " + p(a)) + " to " + n(z) + " " + p(z); };
export const half = (L: number[]): number | null => { if (!L.length) return null; const a = L.slice().sort((x, y) => x - y), i = Math.floor(a.length / 2); return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2; };
/** Chain against chain: small coffee shops nearly always have more stars than any chain, so being behind them says little */
export const isRival = (x: Near): boolean => /starbucks/i.test(x[0]);
export type Star = { code: string; rating: number; reviews: number; /** the middle one, when several are near */ mid: number; gap: number; near: Near[]; /** how many of them have more stars */ above: number };
/** Each store's stars against the Starbucks near it, the furthest behind first. A store with none within 3 miles isn't in the list */
export function stars(d: GP): Star[] {
  return d.pages.flatMap((p): Star[] => { const near = p.near || [], mid = half(near.filter(isRival).map((x) => x[1])); return p.rating == null || mid == null ? [] : [{ code: p.code, rating: p.rating, reviews: p.reviews || 0, mid, gap: Math.round(10 * (p.rating - mid)) / 10, near, above: near.filter((x) => x[1] > p.rating!).length }]; }).sort((a, b) => a.gap - b.gap || a.rating - b.rating || a.code.localeCompare(b.code));
}
/** What a listing should have and doesn't */
export const missing = (p: Listing): string[] => [p.status !== "open" && "shown as " + (p.status || "unknown"), !p.website && "no website link", !p.phone && "no phone number", !p.order_link && "no order button"].filter(Boolean) as string[];
export const lacking = (d: GP) => d.pages.map((p) => ({ code: p.code, what: missing(p) })).filter((x) => x.what.length);
/** One store's own lines for its page */
export function forStore(d: GP, code: string): { t: string; s: string }[] {
  const out: { t: string; s: string }[] = []; for (const x of d.shut.filter((x) => x[0] === code)) out.push({ t: "Google has the wrong hours", s: "Closed from " + hour(x[1]) + " on Google. About " + Math.round(x[3]) + " visits are rung up then" });
  const p = d.pages.find((x) => x.code === code), m = p ? missing(p) : []; if (m.length) out.push({ t: "Something is missing on Google", s: m.join(", ").replace(/^./, (c) => c.toUpperCase()) }); if (d.unread.includes(code)) out.push({ t: "No Google page read yet", s: "Look it up on Google Maps. If it isn't there, it needs one" }); return out;
}
