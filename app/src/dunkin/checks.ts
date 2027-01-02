// The morning check in words: which lines come first, what a page's tag says, and since when. From dunkin_number_checks(). No imports that run, so app/test/checks.test.ts reads it as it is.
/** ok: green. note: small, nothing to do. wait: not in yet. off: red, and the pages named show "Being checked" */
export type State = "ok" | "note" | "wait" | "off";
export type Line = { k: string; state: State; says: string; /** the first morning in a row it was off */ since: string | null; /** "home" is every screen of Home, "home/food" only that one */ pages: string[] };
export type Checks = { allowed: boolean; morning?: string | null; made_at?: string | null; /** it is past 8:45 and this morning's hasn't run */ late?: boolean; lines?: Line[]; mornings?: { day: string; of: number; off: [string, string][] }[] };
const ORDER: State[] = ["off", "note", "wait", "ok"];
/** Trouble first, then what is small, then what isn't in, then what is right. Inside each, the order they were asked in */
export const inOrder = (L: Line[]): Line[] => L.map((x, i) => ({ x, i })).sort((a, b) => ORDER.indexOf(a.x.state) - ORDER.indexOf(b.x.state) || a.i - b.i).map((q) => q.x);
/** The lines that are off and that this screen leans on. Data shows them all already */
export const leans = (L: Line[] | undefined, page: string, sub: string): Line[] => (page === "data" ? [] : (L || []).filter((x) => x.state === "off" && x.pages.some((p) => p === page || p === page + "/" + sub)));
/** The word at the top of the card */
export function verdict(d: Checks): { t: string; bad: boolean } { const L = d.lines || [], off = L.filter((x) => x.state === "off").length, wait = L.filter((x) => x.state === "wait").length; return d.late ? { t: "Late", bad: true } : off ? { t: off + " to look at", bad: true } : { t: wait ? "Good so far" : "All good", bad: false }; }
/** "1401Illinois Route 59" is how the vendor writes it: the space after the house number is put back for the screen only */
export const spaced = (s: string): string => s.replace(/(^|[ :,])(\d+)([A-Z][a-z]{2,})/g, "$1$2 $3");
