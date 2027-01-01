// How the two emails look, and how numbers and days are written in them. Plain tables and inline styles, because that is
// what an inbox can show. One column, 640 wide at most, and everything fits a 360-pixel phone. The look follows the emails
// Flattop already sends for the other stores (dark ink, gray notes, thin lines, gray tiles for the big numbers).
// No color is used as a judgment: nothing is red or green.

export const APP = "https://flattop-dunkin.netlify.app";
export const NOT_IN = "Not in yet";
/** Overtime in a state where Crunchtime carries none: it will not come in later, and it is not a zero */
export const NO_FILE = "Not on file";
export const INK = "#171717", MUTE = "#666666", LINE = "#ECECEC", SOFT = "#F7F7F7";
const F = "font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

// ---------- words and numbers
export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A number that is really on file. Null, a blank and anything that is not a number are all "not on file" */
export const has = (n: unknown): n is number | string => n !== null && n !== undefined && n !== "" && Number.isFinite(Number(n));
export const num = (n: unknown): number | null => (has(n) ? Number(n) : null);
const sign = (n: number) => (n < 0 ? "\u2212" : "");
export const usd = (n: unknown) => (has(n) ? sign(Number(n)) + "$" + Math.abs(Math.round(Number(n))).toLocaleString("en-US") : NOT_IN);
export const usd2 = (n: unknown) => (has(n) ? sign(Number(n)) + "$" + Math.abs(Number(n)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : NOT_IN);
export const int = (n: unknown) => (has(n) ? Math.round(Number(n)).toLocaleString("en-US") : NOT_IN);
export const p1 = (n: unknown) => (has(n) ? Number(n).toFixed(1) + "%" : NOT_IN);
export const hrs = (n: unknown) => (has(n) ? (Math.abs(Number(n)) >= 1000 ? Math.round(Number(n)).toLocaleString("en-US") : (Math.round(Number(n) * 10) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })) : NOT_IN);
/** a over b as a percent, only when both are on file and b is more than nothing */
export const share = (a: unknown, b: unknown): number | null => (has(a) && has(b) && Number(b) > 0 ? (100 * Number(a)) / Number(b) : null);
/** how far now is from was, in percent: "+4.2%", or nothing when either side is missing */
export const change = (now: unknown, was: unknown): number | null => (has(now) && has(was) && Number(was) > 0 ? (Number(now) / Number(was) - 1) * 100 : null);
export const pct = (n: number | null) => (n == null ? NOT_IN : Math.abs(n) < 0.05 ? "0.0%" : (n > 0 ? "+" : "\u2212") + Math.abs(n).toFixed(1) + "%");
/** "up 4.2% from" / "down 4.2% from" / "level with" */
export const moved = (n: number) => (Math.abs(n) < 0.05 ? "level with" : (n > 0 ? "up " : "down ") + Math.abs(n).toFixed(1) + "% from");
export const s_ = (n: number, one: string, many = one + "s") => `${Math.round(n).toLocaleString("en-US")} ${n === 1 ? one : many}`;

const at = (d: string) => new Date(d + "T12:00:00Z");
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => at(d).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
export const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (d: unknown): d is string => typeof d === "string" && ISO.test(d) && !Number.isNaN(at(d).getTime()) && at(d).toISOString().slice(0, 10) === d;
/** "Wednesday, December 30" */
export const long = (d: string) => fmt(d, { weekday: "long", month: "long", day: "numeric" });
/** "Wed, Dec 30" */
export const short = (d: string) => fmt(d, { weekday: "short", month: "short", day: "numeric" });
/** "Dec 30" */
export const md = (d: string) => fmt(d, { month: "short", day: "numeric" });
export const year = (d: string) => d.slice(0, 4);
export const weekday = (d: string) => fmt(d, { weekday: "long" });
/** "Dec 21 to 27", "Dec 28 to Jan 3", or with the months spelled out */
export const span = (a: string, z: string, full = false) => { const m: Intl.DateTimeFormatOptions = { month: full ? "long" : "short", day: "numeric" }; return fmt(a, m) + " to " + (a.slice(0, 7) === z.slice(0, 7) ? String(Number(z.slice(8))) : fmt(z, m)); };
export const addDays = (d: string, n: number) => { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** Thanksgiving and Christmas: most stores close, so a short day is expected */
export const holiday = (d: string): string => (d.slice(5) === "12-25" ? "Christmas Day" : d.slice(5, 7) === "11" && at(d).getUTCDay() === 4 && Number(d.slice(8)) >= 22 && Number(d.slice(8)) <= 28 ? "Thanksgiving" : "");
/** "900001 - 100 Sample St" is shown as its street. The space a vendor left out after the house number is put back ("100Sample Street"), on screen only:
 *  the same rule as street() in app/src/dunkin/core.ts */
export const store = (name: unknown) => String(name ?? "").replace(/^\s*\d+\s*-\s*/, "").trim().replace(/^(\d+)([A-Z][a-z]{2,})/, "$1 $2") || "A store";
const STATE: Record<string, string> = { IL: "Illinois", IN: "Indiana", MI: "Michigan", WI: "Wisconsin", MO: "Missouri", OH: "Ohio", IA: "Iowa", KY: "Kentucky" };
/** ["IN", "MI"] is "Indiana and Michigan" */
export const states = (a: unknown) => list((Array.isArray(a) ? a : []).map((s) => STATE[s] ?? String(s)));
/** Which states overtime is counted for, when it is not all of them. The states come from the data, so one joins by itself once it has any on file */
export const otNote = (on: unknown, none: unknown) => (!states(none) ? "" : states(on) ? `Overtime is for ${states(on)} stores only. It is not on file for ${states(none)}.` : `Overtime is not on file for ${states(none)}.`);
/** "a", "a and b", "a, b and c" */
export const list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

// ---------- pieces of the page
export const T = (rows: string, st = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${st ? ` style="${st}"` : ""}>${rows}</table>`;
export const td = (h: string, st = "", attr = "") => `<td${attr ? " " + attr : ""}${st ? ` style="${st}"` : ""}>${h}</td>`;
/** a section: its title, a gray line under it saying what it is and what it is compared with, then what goes in it */
export const card = (title: string, sub: string, body: string) => `<tr><td style="padding:26px 0 0">${T(`<tr>${td(esc(title), "font-size:18px;line-height:24px;font-weight:600;padding:0 0 2px")}</tr>${sub ? `<tr>${td(sub, `color:${MUTE};padding:0 0 8px`)}</tr>` : ""}`)}${body}</td></tr>`;
export const note = (h: string, top = 8) => T(`<tr>${td(h, `color:${MUTE};font-size:13px;line-height:19px;padding:${top}px 0 0`)}</tr>`);
export const para = (h: string) => T(`<tr>${td(h, "padding:2px 0 8px")}</tr>`);
/** a sentence that says a number is missing, and why */
export const missing = (why: string) => T(`<tr>${td(`<b style="font-weight:600">${NOT_IN}.</b> ${why}`, `padding:10px 12px;background-color:${SOFT};border-radius:10px`)}</tr>`);

export type Tile = { label: string; value: string; under?: string };
/** up to three big numbers side by side. They stay side by side on a phone, in smaller type */
export function tiles(a: Tile[]) {
  const w = Math.floor(100 / a.length), gap = `<td width="8" style="width:8px;font-size:1px;line-height:1px">&nbsp;</td>`;
  const one = (t: Tile) => `<td class="tile" width="${w}%" style="padding:12px 12px;background-color:${SOFT};border-radius:10px;vertical-align:top"><div style="font-size:13px;line-height:18px;color:${MUTE}">${esc(t.label)}</div><div class="big" style="font-size:${t.value === NOT_IN || t.value === NO_FILE ? 16 : 22}px;line-height:28px;font-weight:600;white-space:nowrap">${esc(t.value)}</div>${t.under ? `<div style="font-size:13px;line-height:18px;color:${MUTE}">${t.under}</div>` : ""}</td>`;
  return T(`<tr>${a.map(one).join(gap)}</tr>`, "margin-top:8px");
}

export type Col = { h: string; /** the width in pixels of a column of numbers; the first column takes what is left */ w?: number };
/** a small table: names on the left, numbers on the right, a thin line between rows. Cells are already safe HTML */
export function rows(cols: Col[], body: string[][], cls = "") {
  const head = `<tr>${cols.map((c, i) => td(esc(c.h), `color:${MUTE};font-size:13px;line-height:18px;padding:0 0 4px ${i ? 8 : 0}px;${i ? "text-align:right;" : ""}white-space:nowrap`, i && c.w ? `width="${c.w}"` : "")).join("")}</tr>`;
  const line = (r: string[], n: number) => `<tr>${r.map((x, i) => td(x, `padding:7px 0 7px ${i ? 8 : 0}px;${n ? `border-top:1px solid ${LINE};` : ""}${i ? "text-align:right;white-space:nowrap;" : ""}vertical-align:top`)).join("")}</tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${cls ? ` class="${cls}"` : ""}>${head}${body.map(line).join("")}</table>`;
}
/** a store's street, with its city under it in gray */
/** What to say when a manager clock that never stops was taken out of labor (labor.clock from the database). Nothing when none was */
// deno-lint-ignore no-explicit-any
export const clockNote = (c: any, when: string): string => { const S = (c?.stores ?? []) as { name: string }[]; if (!S.length) return ""; const one = S.length === 1;
  return `Adjusted: ${one ? "a manager clock that never stops is" : "manager clocks that never stop are"} left out of labor at ${list(S.map((s) => esc(store(s.name))))}${Number(c.cost) > 0 ? ` (${usd(c.cost)} ${when})` : ""}. ${c.confirmed ? "Payroll said those hours are not paid." : "This is our reading, not confirmed by payroll."}`; };
/** The line under a store's name, with the clock said when it was taken out there */
export const withClock = (city: unknown, clock: unknown) => [city, clock === true ? "manager clock left out" : ""].filter(Boolean).join(", ");
export const place = (name: unknown, city: unknown) => `<b style="font-weight:600">${esc(store(name))}</b>${city ? `<div style="color:${MUTE};font-size:13px;line-height:18px">${esc(city)}</div>` : ""}`;
export const small = (h: string) => `<div style="color:${MUTE};font-size:13px;line-height:18px">${h}</div>`;

export type Part = { k: string; /** how many */ v: number; /** under the name, in gray */ s?: string; color: string };
/** one bar that is the whole, cut into its parts, with each part's number and share under it. A part that is zero keeps its line but has no piece of the bar */
export function stack(title: string, whole: number, parts: Part[]) {
  const on = parts.filter((p) => p.v > 0), all = on.reduce((t, p) => t + p.v, 0) || 1;
  const bar = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;margin:6px 0 4px"><tr>${on.map((p, i) => `<td width="${((100 * p.v) / all).toFixed(2)}%" height="18" bgcolor="${p.color}" style="height:18px;font-size:1px;line-height:1px;background-color:${p.color};${i ? "border-left:2px solid #ffffff" : ""}">&nbsp;</td>`).join("")}</tr></table>`;
  const line = (p: Part, n: number) => `<tr><td width="20" style="width:20px;padding:9px 0 0;vertical-align:top${n ? `;border-top:1px solid ${LINE}` : ""}"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="12" height="12" bgcolor="${p.color}" style="width:12px;height:12px;font-size:1px;line-height:1px;background-color:${p.color};border-radius:3px">&nbsp;</td></tr></table></td>${td(esc(p.k) + (p.s ? small(esc(p.s)) : ""), `padding:6px 0;vertical-align:top${n ? `;border-top:1px solid ${LINE}` : ""}`)}${td(`<b style="font-weight:600">${int(p.v)}</b>`, `padding:6px 0 6px 8px;text-align:right;white-space:nowrap;vertical-align:top${n ? `;border-top:1px solid ${LINE}` : ""}`, 'width="64"')}${td(p1(share(p.v, whole)), `padding:6px 0 6px 8px;text-align:right;white-space:nowrap;vertical-align:top;color:${MUTE}${n ? `;border-top:1px solid ${LINE}` : ""}`, 'width="54"')}</tr>`;
  return T(`<tr>${td(`<b style="font-weight:600">${esc(title)}</b> ${int(whole)} delivered`, "padding:14px 0 0")}</tr>`) + bar + T(parts.map(line).join(""));
}

/** Everything around the sections: the header, the first line, the button and the last note */
export function page(o: { title: string; kind: string; when: string; headline: string; sub: string; body: string; foot: string }) {
  const type = `${F}font-size:14px;line-height:20px;color:${INK};`;
  const css = `table{border-collapse:separate;border-spacing:0}td{${F}color:${INK}}.by td{font-size:13px;line-height:18px;padding:6px 0 6px 6px;border-top:1px solid ${LINE};text-align:right;vertical-align:top;white-space:nowrap}.by td.n{text-align:left;padding-left:0;white-space:normal}.by .w{color:${MUTE};font-size:12px}.by th{font-size:12px;line-height:16px;font-weight:400;color:${MUTE};text-align:right;padding:0 0 4px 6px;vertical-align:bottom;white-space:nowrap}.by th.n{text-align:left;padding-left:0}` +
    "@media only screen and (max-width:540px){.wrap{padding:16px 14px!important}.hd{font-size:20px!important;line-height:27px!important}.tile{padding:10px 8px!important}.tile .big{font-size:17px!important;line-height:24px!important}}";
  const head = T(`<tr><td width="28" style="width:28px"><img src="${APP}/icon-192.png" width="28" height="28" alt="" style="display:block;border:0;width:28px;height:28px;border-radius:7px"></td>${td(`<b style="display:block;font-weight:600">Flattop</b><span style="color:${MUTE};font-size:13px">for Dunkin' stores</span>`, "padding-left:10px;line-height:18px")}${td(`${esc(o.kind)}<br>${esc(o.when)}`, `text-align:right;color:${MUTE};font-size:13px;line-height:18px`)}</tr>`, "padding-bottom:12px");
  const button = `<tr><td style="padding:28px 0 0">${`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${INK}" style="background-color:${INK};border-radius:10px"><a href="${APP}" style="display:inline-block;padding:12px 22px;${F}font-size:15px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none">Open Flattop</a></td></tr></table>`}</td></tr>`;
  const inner = `<tr><td>${head}</td></tr><tr>${td(o.headline, "font-size:24px;line-height:31px;font-weight:600;padding:20px 0 4px", 'class="hd"')}</tr>${o.sub ? `<tr>${td(o.sub, `color:${MUTE};padding:0 0 6px`)}</tr>` : ""}${o.body}${button}<tr>${td(o.foot, `color:${MUTE};font-size:13px;line-height:19px;padding:18px 0 0`)}</tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(o.title)}</title><style>${css}</style></head><body style="margin:0;padding:0;background-color:#ffffff"><div style="display:none;max-height:0;overflow:hidden">${o.headline} ${o.sub}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" class="wrap" style="${type}padding:24px 16px"><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="${type}width:100%;max-width:640px;text-align:left">${inner}</table></td></tr></table></body></html>`;
}
export const FOOT = "You get this because email reports are switched on for your sign-in. To stop, open Emails in Flattop and switch it off.";

/** The same email as plain words, for inboxes that do not show HTML */
export function plainText(html: string) {
  return html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<title[\s\S]*?<\/title>/gi, "").replace(/<div style="display:none[\s\S]*?<\/div>/i, "").replace(/<(br|div|\/tr|\/p|\/h\d)\b[^>]*>/gi, "\n").replace(/<\/t[dh]>/gi, "  ").replace(/<\/b>/gi, " ").replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2: $1").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#\d+;/g, "")
    .replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export type Mail = { kind: "daily" | "weekly"; /** the day the daily is about, or the Sunday that ends the week; null when nothing is on file */ report_date: string | null; /** false when there is nothing on file to report, so nothing should be sent */ ready: boolean; why: string; subject: string; html: string; text: string };
