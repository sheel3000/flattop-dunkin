// The schedule sheet's own arithmetic, with nothing from the rest of the app in it so it can be checked on its own:
// reading one cell of shift text, reading a sheet pasted from a spreadsheet, who is on in each hour, each person's week,
// and a store's usual transactions and sales for a weekday. Names pass through here and go nowhere else: nothing is logged or sent.

/** One person on the sheet: the name as typed and seven cells as typed, Sunday to Saturday */
export type Row = { n: string; c: string[] };
/** Minutes from midnight of the day the shift starts. e is past 1440 when it ends the next morning */
export type Shift = { s: number; e: number; note?: string };
export type Cell = {
  /** empty: nothing typed. off: OFF, a dash and the like. work: every part was read. bad: some part was not read */
  kind: "empty" | "off" | "work" | "bad";
  shifts: Shift[];
  /** the parts that could not be read, as typed */
  bad: string[];
  /** what to do about it, in words */
  why?: string;
  /** a shift longer than 16 hours: read, but worth a second look */
  long?: boolean;
};

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], DAY3 = DAYS.map((d) => d.slice(0, 3));
export const blankRow = (): Row => ({ n: "", c: ["", "", "", "", "", "", ""] });
/** Whatever came back from the database or a draft, as clean rows: a name and exactly seven cells of text */
export const tidy = (x: unknown): Row[] => (Array.isArray(x) ? x.filter((r) => r && typeof r === "object").map((r: any) => ({ n: typeof r.n === "string" ? r.n : "", c: Array.from({ length: 7 }, (_, i) => (Array.isArray(r.c) && typeof r.c[i] === "string" ? r.c[i] : "")) })) : []);
export const same = (a: Row[], b: Row[]) => a.length === b.length && a.every((r, i) => r.n === b[i].n && r.c.every((x, j) => x === b[i].c[j]));
/** What gets saved: names and cells trimmed, lines with nothing on them left out */
export const forSave = (rows: Row[]): Row[] => rows.map((r) => ({ n: r.n.trim(), c: r.c.map((x) => x.trim()) })).filter((r) => r.n || r.c.some(Boolean));

// ---- one cell
const NOT_IN = /^(off|x|n\/?a|r\/?o|req(uest(ed)?)?\.? ?off|day ?off|vac(ation)?|pto|sick|closed)$/;
// a time: "noon", "630", "6", "6:30", "6.30", each with or without am or pm (a, am, a.m., p, pm, p.m.)
const TIME = String.raw`(?:(noon|midnight|mid)|(\d{3,4})|(\d{1,2})(?:[:.](\d{2}))?)\s*(?:(a|p)\.?(?:m\.?)?(?![a-z]))?`;
const RANGE = new RegExp(TIME + String.raw`\s*(?:-+|to|til|till|until|thru|through)\s*` + TIME, "g");
type Tm = { h: number; m: number; mer: "a" | "p" | null; /** written the 24-hour way: 0600, 14:00 */ h24: boolean; word: string | null };
function tm(g: (string | undefined)[]): Tm | null {
  const [word, run, hh, mm, mer] = g;
  if (word) return { h: word === "noon" ? 12 : 0, m: 0, mer: word === "noon" ? "p" : "a", h24: false, word };
  let h: number, m: number, h24 = false;
  if (run) { h = Number(run.slice(0, -2)); m = Number(run.slice(-2)); h24 = run.length === 4 && !mer; } else { h = Number(hh); m = mm ? Number(mm) : 0; h24 = !mer && !!mm && (hh || "").length === 2 && (hh || "")[0] === "0"; }
  if (m > 59) return null;
  if (mer) return h >= 1 && h <= 12 ? { h, m, mer: mer as "a" | "p", h24: false, word: null } : null;
  if (h > 24 || (h === 24 && m)) return null;
  return { h, m, mer: null, h24: h24 || h > 12 || h === 0, word: null };
}
const mins = (t: Tm, mer: "a" | "p" | null) => (mer ? ((t.h % 12) + (mer === "p" ? 12 : 0)) * 60 + t.m : t.h * 60 + t.m);
/** Start and end in minutes, or the reason it can't be read. A time with no am or pm takes it from the other one, unless that would run the shift backwards */
function span(a: Tm, b: Tm): Shift | string {
  let s: number, e: number;
  if (a.mer && b.mer) { s = mins(a, a.mer); e = mins(b, b.mer); }
  else if (a.mer || b.mer) {
    const has = (a.mer ? a : b), not = a.mer ? b : a, known = mins(has, has.mer);
    let other: number;
    if (not.h24 || not.h > 12 || not.h === 0) other = mins(not, null);
    else { const sameM = mins(not, has.mer), flip = mins(not, has.mer === "a" ? "p" : "a"); other = (a.mer ? sameM > known : sameM < known) ? sameM : flip; }
    s = a.mer ? known : other; e = a.mer ? other : known;
  } else if (a.h24 || b.h24) { s = mins(a, null); e = mins(b, null); }
  else return "Add am or pm";
  s %= 1440; e %= 1440;
  if (b.word === "midnight" || b.word === "mid" || (!b.mer && b.h === 24)) e = 1440;
  if (e === s) return "Starts and ends at the same time";
  if (e < s) e += 1440;
  return { s, e };
}
/** Read one cell. "6am-11am", "4:30am-11am", "1-7pm", "7pm-5am", two shifts split by a comma or a slash, OFF, a dash or nothing. Whatever can't be read is kept and named, never dropped */
export function readCell(text: string): Cell {
  const raw = (text || "").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim();
  if (!raw) return { kind: "empty", shifts: [], bad: [] };
  const low = raw.toLowerCase();
  if (/^[-_.\s]+$/.test(low) || NOT_IN.test(low)) return { kind: "off", shifts: [], bad: [] };
  const shifts: Shift[] = [], bad: string[] = []; let why = "";
  for (const part0 of raw.split(/[,;/&+\n]|\band\b/i)) {
    const part = part0.trim(), p = part.toLowerCase(); if (!p || /^[-_.\s]+$/.test(p) || NOT_IN.test(p)) continue;
    let rest = p, any = false; RANGE.lastIndex = 0;
    for (const m of p.matchAll(RANGE)) {
      const a = tm(m.slice(1, 6)), b = tm(m.slice(6, 11)), r = a && b ? span(a, b) : "Not a time of day";
      if (typeof r === "string") { why ||= r; continue; }
      any = true; rest = rest.replace(m[0], " "); shifts.push(r);
    }
    rest = rest.replace(/[()\[\]:.]/g, " ").replace(/\s+/g, " ").trim();
    if (!any) bad.push(part);
    else if (/\d/.test(rest)) bad.push(rest);
    else if (rest) shifts[shifts.length - 1].note = rest.slice(0, 60);
  }
  if (bad.length) return { kind: "bad", shifts, bad, why: why || "Can't read this" };
  if (!shifts.length) return { kind: "off", shifts, bad };
  return { kind: "work", shifts, bad, long: shifts.some((x) => x.e - x.s > 960) || undefined };
}
/** "6a", "4:30p", and "12a" for midnight */
export const clock = (min: number, long = false) => { const m = ((min % 1440) + 1440) % 1440, h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + (mm ? ":" + String(mm).padStart(2, "0") : "") + (long ? (h < 12 ? " AM" : " PM") : h < 12 ? "a" : "p"); };
export const hoursOf = (x: Shift) => (x.e - x.s) / 60;
/** "6.5" and "8" */
export const h1 = (n: number) => String(Math.round(n * 10) / 10);
/** "1 hour", "6.5 hours" */
export const hw = (n: number) => h1(n) + (Math.round(n * 10) === 10 ? " hour" : " hours");
/** What a cell was read as: "4:30a to 11a, 6.5 hrs", or "7p to 5a next day, 10 hrs" */
export const said = (c: Cell) => c.shifts.map((x) => clock(x.s) + " to " + clock(x.e) + (x.e > 1440 ? " next day" : "") + ", " + h1(hoursOf(x)) + (hoursOf(x) === 1 ? " hr" : " hrs")).join(" and ");

// ---- a sheet pasted from a spreadsheet
const isDay = (x: string) => { const m = /^(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)(?![a-z])/.exec(x.trim().toLowerCase()); return m ? ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(m[1].slice(0, 3)) : -1; };
const dateIn = (x: string): [number, number] | null => { const m = /(?:^|[^\d:])(\d{1,2})\s*[-/]\s*(\d{1,2})(?:\s*[-/]\s*\d{2,4})?\s*$/.exec(x.trim()); return m && Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) >= 1 && Number(m[2]) <= 31 ? [Number(m[1]), Number(m[2])] : null; };
/** A row of dates only: three or more of the day columns hold a month and day and nothing else, each the day after the one before. A row of shifts typed without am or pm never passes */
function dateRow(g: string[], col: number[]) {
  const ds = col.map((j) => (j >= 0 && g[j] && !/[a-z]/i.test(g[j]) ? dateIn(g[j]) : null)); let n = 0;
  for (let i = 0; i < 7; i++) { const a = ds[i]; if (!a) continue; n++; const b = ds[i + 1]; if (b && !((b[0] === a[0] && b[1] === a[1] + 1) || (b[1] === 1 && b[0] === (a[0] % 12) + 1))) return false; }
  return n >= 3;
}
export type Pasted = { rows: Row[]; /** a heading row with the days was found and used to place the columns */ header: boolean; /** the month and day written over Sunday, when the heading has dates */ sunday: [number, number] | null };
/** Rows copied out of a spreadsheet: tabs between cells, one person a line, first cell the name. A heading row with the days is used when it is there and isn't needed */
export function readPaste(text: string): Pasted {
  const lines = (text || "").replace(/\r\n?/g, "\n").split("\n").filter((l) => l.trim()), tabs = lines.some((l) => l.includes("\t"));
  const grid = lines.map((l) => (tabs ? l.split("\t") : l.split(/\s{2,}|\|/)).map((x) => x.trim()));
  let at = -1, col: number[] = [], sunday: [number, number] | null = null;
  // the heading: the first of the top rows with three or more day names in it
  for (let i = 0; i < Math.min(grid.length, 6) && at < 0; i++) if (grid[i].filter((x) => isDay(x) >= 0).length >= 3) at = i;
  let from = 0, nameAt = 0;
  if (at >= 0) {
    col = Array(7).fill(-1); grid[at].forEach((x, j) => { const d = isDay(x); if (d >= 0 && col[d] < 0) col[d] = j; });
    const first = Math.min(...col.filter((j) => j >= 0)); nameAt = first > 0 ? 0 : -1; from = at + 1;
    // dates sit in the heading itself ("Sunday 1-3") or in a row of their own just under or over it
    const inHead = col[0] >= 0 ? dateIn((grid[at][col[0]] || "").replace(/^[a-z]+\.?,?\s*/i, "")) : null, under = grid[at + 1], over = at > 0 ? grid[at - 1] : undefined;
    if (under && dateRow(under, col)) from = at + 2;
    sunday = inHead || (col[0] >= 0 ? (under && dateRow(under, col) ? dateIn(under[col[0]] || "") : over && dateRow(over, col) ? dateIn(over[col[0]] || "") : null) : null);
  } else col = [1, 2, 3, 4, 5, 6, 7];
  const rows: Row[] = [];
  for (const g of grid.slice(from)) {
    const n = nameAt >= 0 ? g[nameAt] || "" : "", c = col.map((j) => (j >= 0 ? g[j] || "" : ""));
    if (!n && !c.some(Boolean)) continue;
    rows.push({ n, c });
  }
  return { rows, header: at >= 0, sunday };
}

// ---- the week added up
export type Person = { i: number; hours: number; days: number; shifts: number; over40: boolean; /** "Mon ends 10p, Tue starts 5a: 7 hours between" */ notes: string[]; unread: number };
export type Week = {
  cells: Cell[][];
  /** people on in each hour of each day, a half hour counting as half: on[day][hour] */
  on: number[][];
  /** hours worked inside each calendar day, so an overnight shift is split at midnight */
  worked: number[];
  /** hours by the column they are written in, as the sheet adds them */
  written: number[];
  /** people with a shift starting that day */
  heads: number[];
  people: Person[];
  hours: number; shifts: number; unread: number;
  /** hours of Saturday's overnight shifts that fall on the next Sunday, and of last Saturday's that fall on this Sunday */
  out: number; carried: number; overnight: boolean;
};
const key = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ");
/** Everything the page shows about the week, from the rows as typed. before is last week's sheet: its Saturday overnight shifts reach into this Sunday */
export function addUp(rows: Row[], before: Row[] = []): Week {
  const on = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]), worked = Array(7).fill(0) as number[], written = Array(7).fill(0) as number[], heads = Array(7).fill(0) as number[];
  let out = 0, carried = 0, overnight = false, shifts = 0, unread = 0, hours = 0;
  const put = (abs0: number, abs1: number) => { for (let t = abs0; t < abs1; ) { const d = Math.floor(t / 1440), h = Math.floor((t % 1440) / 60), end = Math.min(abs1, d * 1440 + (h + 1) * 60), part = (end - t) / 60; if (d >= 0 && d < 7) { on[d][h] += part; worked[d] += part; } else if (d >= 7) out += part; t = end; } };
  const cells = rows.map((r) => r.c.map(readCell));
  const was = new Map<string, Shift[]>(); for (const r of before) { const c = readCell(r.c[6] || ""); for (const x of c.shifts) if (x.e > 1440) { put(0, x.e - 1440); carried += (x.e - 1440) / 60; overnight = true; } if (c.shifts.length && key(r.n)) was.set(key(r.n), c.shifts); }
  const people: Person[] = rows.map((r, i) => {
    let hrs = 0, days = 0, n = 0, bad = 0; const list: { d: number; a: number; z: number }[] = [], notes: string[] = [];
    cells[i].forEach((c, d) => { if (c.kind === "bad") bad++; if (c.shifts.length) { days++; heads[d]++; } for (const x of c.shifts) { n++; hrs += hoursOf(x); written[d] += hoursOf(x); put(d * 1440 + x.s, d * 1440 + x.e); if (x.e > 1440) overnight = true; list.push({ d, a: d * 1440 + x.s, z: d * 1440 + x.e }); } });
    list.sort((p, q) => p.a - q.a);
    const prev = was.get(key(r.n)); if (prev && list.length && list[0].d === 0) { const z = Math.max(...prev.map((x) => x.e)) - 1440, gap = list[0].a - z; if (gap < 600) notes.push(gap < 0 ? "Last Saturday's shift runs into Sunday's" : "Last Sat ends " + clock(z, true) + ", Sun starts " + clock(list[0].a, true) + ": " + hw(gap / 60) + " between"); }
    for (let j = 1; j < list.length; j++) { const p = list[j - 1], q = list[j], gap = q.a - p.z; if (gap < 0) notes.push(DAY3[p.d] + (q.d === p.d ? ": two shifts overlap" : " and " + DAY3[q.d] + ": shifts overlap")); else if (q.d !== p.d && gap < 600) notes.push(DAY3[p.d] + " ends " + clock(p.z, true) + ", " + DAY3[q.d] + " starts " + clock(q.a, true) + ": " + hw(gap / 60) + " between"); }
    shifts += n; unread += bad; hours += hrs;
    return { i, hours: hrs, days, shifts: n, over40: hrs > 40, notes, unread: bad };
  });
  return { cells, on, worked, written, heads, people, hours, shifts, unread, out, carried, overnight };
}

// ---- the store's usual for each weekday
/** Rows of [store, day, hour, transactions, dollars], as the database gives them */
export type HourRow = [string, string, number, number, number];
export type Usual = { /** the days averaged, oldest first */ days: string[]; /** holidays left out because an ordinary day is on file */ left: string[]; tx: number[]; amt: number[]; txDay: number; amtDay: number };
const utc = (d: string) => new Date(d + "T12:00:00Z");
/** The few days that never look like their weekday */
export function holiday(d: string): string | null {
  const x = utc(d), m = x.getUTCMonth() + 1, n = x.getUTCDate();
  if (m === 12 && n === 25) return "Christmas Day"; if (m === 12 && n === 24) return "Christmas Eve"; if (m === 1 && n === 1) return "New Year's Day"; if (m === 7 && n === 4) return "July 4";
  if (m === 11 && x.getUTCDay() === 4 && n >= 22 && n <= 28) return "Thanksgiving";
  return null;
}
/** For each weekday, Sunday first: the average transactions and sales in each hour over the same weekdays on file, at most the latest `most` of them. A holiday is left out when an ordinary day is there to use. Nothing on file for a weekday gives null */
export function usual(rows: HourRow[], most = 8): (Usual | null)[] {
  const by: Record<string, { tx: number[]; amt: number[] }> = {};
  for (const r of rows) { const h = Number(r[2]); if (!(h >= 0 && h < 24)) continue; const x = (by[r[1]] ||= { tx: Array(24).fill(0), amt: Array(24).fill(0) }); x.tx[h] += Number(r[3]) || 0; x.amt[h] += Number(r[4]) || 0; }
  const all = Object.keys(by).sort();
  return DAYS.map((_, w) => {
    const mine = all.filter((d) => utc(d).getUTCDay() === w); if (!mine.length) return null;
    const plain = mine.filter((d) => !holiday(d)), use = (plain.length ? plain : mine).slice(-most), left = plain.length ? mine.filter((d) => holiday(d)) : [];
    const tx = Array(24).fill(0) as number[], amt = Array(24).fill(0) as number[];
    for (const d of use) for (let h = 0; h < 24; h++) { tx[h] += by[d].tx[h] / use.length; amt[h] += by[d].amt[h] / use.length; }
    return { days: use, left, tx, amt, txDay: tx.reduce((a, b) => a + b, 0), amtDay: amt.reduce((a, b) => a + b, 0) };
  });
}
export type Stand = { d: number; h: number; /** the last hour of a run with no one on */ h2?: number; on: number; tx: number; each: number | null };
/** Transactions for each person on, hour by hour, held against this store's own usual for the week (all its usual transactions over all its scheduled hours):
 *  the hours at twice that or more, the hours at half of it or less with two or more people on (one person is the fewest a store can run on), and the hours with customers and nobody on.
 *  No targets: it is the store compared with itself */
export function standOut(on: number[][], u: (Usual | null)[]): { typical: number | null; hours: number; high: Stand[]; low: Stand[]; none: Stand[] } {
  const all: Stand[] = [], none: Stand[] = []; let tx = 0, ppl = 0;
  for (let d = 0; d < 7; d++) { const x = u[d]; if (!x) continue;
    for (let h = 0; h < 24; h++) { const p = on[d][h], t = x.tx[h];
      if (p >= 0.5) { all.push({ d, h, on: p, tx: t, each: t / p }); tx += t; ppl += p; }
      else if (p === 0 && t >= 1) { const last = none[none.length - 1]; if (last && last.d === d && (last.h2 ?? last.h) === h - 1) { last.h2 = h; last.tx += t; } else none.push({ d, h, on: 0, tx: t, each: null }); } } }
  const typical = ppl > 0 ? tx / ppl : null;
  if (typical == null || typical <= 0 || all.length < 6) return { typical, hours: all.length, high: [], low: [], none };
  return { typical, hours: all.length, high: all.filter((a) => a.each! >= typical * 2).sort((p, q) => q.each! - p.each!), low: all.filter((a) => a.each! <= typical / 2 && a.on >= 2).sort((p, q) => p.each! - q.each! || q.on - p.on), none };
}

// ---- weeks, Sunday to Saturday
export const addDays = (d: string, n: number) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const sunday = (d: string) => addDays(d, -utc(d).getUTCDay());
export const weekOf = (sun: string) => Array.from({ length: 7 }, (_, i) => addDays(sun, i));
/** "1-3" for January 3, the way the sheet writes its dates */
export const sheetDate = (d: string) => Number(d.slice(5, 7)) + "-" + Number(d.slice(8));
/** The Sunday within ten weeks of `near` that falls on this month and day: where a pasted sheet's dates say it belongs. Nothing when there isn't one */
export function sundayFor(md: [number, number], near: string): string | null {
  const y = Number(near.slice(0, 4)); let best: string | null = null, gap = Infinity;
  for (const yy of [y - 1, y, y + 1]) { const d = yy + "-" + String(md[0]).padStart(2, "0") + "-" + String(md[1]).padStart(2, "0"), x = utc(d); if (isNaN(x.getTime()) || x.getUTCMonth() + 1 !== md[0] || x.getUTCDay() !== 0) continue; const g = Math.abs(x.getTime() - utc(near).getTime()); if (g < gap) { gap = g; best = d; } }
  return gap <= 70 * 864e5 ? best : null;
}
