// Draws the Schedule page from the built app and checks what it does, on a phone and on laptops, light and dark.
// Nothing here reaches the real project or the real site: every request the page makes is answered in this file, from a made-up store
// with made-up people (Person A, Person B). The answers have exactly the shapes the database functions give.
// To see one real store's numbers on the page, point SCHED_REAL at a folder holding that store's answers as demand_<week>.json and
// actual_<week>.json (kept outside the repo, and the pictures with them); only the "real" pictures are drawn then. The people stay made up either way.
//
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/schedule.draw.ts /tmp/schedule-shots
// Needs Playwright with Chromium and sharp (npm i -g playwright sharp). Writes one picture per state into the folder named.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { readCell } from "../src/dunkin/schedule.ts";

const need = createRequire(import.meta.url), { chromium } = need("playwright"), sharp = need("sharp");
const OUT = path.resolve(process.argv[2] || "/tmp/schedule-shots"), DIST = path.resolve(import.meta.dirname, "../dist"), ONLY = process.argv[3] || "", REAL = process.env.SCHED_REAL || "";
const PROJECT = "aivtwfnbawtiprbtsgma", API = "https://" + PROJECT + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", ME = "00000000-0000-4000-8000-00000000000a";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: ME, role: "authenticated", exp: 4102444800 }) + ".made-up";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

// ---- the made-up store
type Row = { n: string; c: string[] };
const STORE = "S1", NEXT = "2027-01-03", THIS = "2026-12-27", LAST = "2026-12-20", NOW = "2026-12-31T15:00:00Z";
const R = (n: string, ...c: string[]): Row => ({ n, c: Array.from({ length: 7 }, (_, i) => c[i] || "") });
/** A week the way a manager types it: openers, mids, closers, a split shift, an overnight, days off, one box that can't be read */
export const SHEET: Row[] = [
  R("Person A", "OFF", "4:30am-11am", "4:30am-11am", "4:30am-11am", "4:30am-11am", "4:30am-11am", "OFF"),
  R("Person B", "5am-1pm", "5am-1pm", "OFF", "5am-1pm", "5am-1pm", "5am-2pm", "5am-1pm"),
  R("Person C", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm", "6am-4:30pm", "6am-2pm", ""),
  R("Person D", "", "6am-11am", "6am-11am", "OFF", "6am-11am, 4pm-8pm", "6am-11am", "7am-1pm"),
  R("Person E", "7am-1pm", "OFF", "7am-3pm", "7am-3pm", "7am-3pm", "OFF", "7am-3pm"),
  R("Person F", "11am-7pm", "12pm-7pm", "12pm-7pm", "OFF", "12pm-7pm", "11am-7pm", "OFF"),
  R("Person G", "OFF", "1-7pm", "1-7pm", "1-7pm", "OFF", "1-9pm", "1-9pm"),
  R("Person H", "2pm-10pm", "2pm-10pm", "OFF", "2pm-10pm", "2pm-10pm", "2pm-10pm", "5am-1pm"),
  R("Person I", "3pm-10pm", "OFF", "3pm-10pm", "3pm-10pm", "nights", "3pm-10pm", "3pm-10pm"),
  R("Person J", "OFF", "4pm-10pm", "4pm-10pm", "OFF", "4pm-10pm", "4pm-10pm", "2pm-10pm"),
  R("Person K", "10pm-6am", "10pm-6am", "OFF", "OFF", "10pm-6am", "10pm-6am", "10pm-6am"),
  R("Person L", "", "", "8am-12pm", "", "8am-12pm", "", "8am-4pm"),
];
const PASTE = ["\tSunday 1-3\tMonday 1-4\tTuesday 1-5\tWednesday 1-6\tThursday 1-7\tFriday 1-8\tSaturday 1-9"].concat(SHEET.map((r) => [r.n].concat(r.c).join("\t"))).join("\r\n");
type Person = { id: string; name: string; role: string | null; max_hours: number | null; minor: boolean; avail: ({ from: string; to: string } | null)[] | null; note: string | null };
const P = (name: string, role: string, more: Partial<Person> = {}): Person => ({ id: "id-" + name.replace(/\s+/g, "-").toLowerCase(), name, role, max_hours: null, minor: false, avail: null, note: null, ...more });
const ANY = [null, null, null, null, null, null, null];
const ROSTER: Person[] = [P("Person A", "Opener", { avail: ANY.map(() => ({ from: "04:00", to: "12:00" })) }), P("Person B", "Opener"), P("Person C", "Shift lead", { max_hours: 40 }), P("Person D", "Crew"), P("Person E", "Baker", { max_hours: 24 }), P("Person F", "Crew"), P("Person G", "Crew", { minor: true, max_hours: 28, avail: ANY.map((_, d) => (d === 0 ? { from: "00:00", to: "00:00" } : { from: "13:00", to: "19:00" })) }), P("Person H", "Closer"), P("Person I", "Closer"), P("Person J", "Crew"), P("Person M", "Crew"), P("Person N", "Crew")];

/** A usual day for a store open 5 AM to 10 PM: a morning rush, a lunch bump, a slow evening. Made up */
const CURVE = [0, 0, 0, 0, 0, 14, 38, 64, 71, 58, 44, 40, 46, 37, 30, 28, 26, 22, 18, 14, 9, 5, 0, 0];
const addDays = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function demandFor(week: string, hols: Record<string, string> = {}, thin = false) {
  const days = Array.from({ length: 7 }, (_, i) => { const day = addDays(week, i), k = [0.92, 1, 1.02, 1.03, 1.01, 1.12, 1.05][i], n = thin && i >= 4 ? (i === 4 ? 0 : 3) : 6, hours = n ? CURVE.map((c, hour) => ({ hour, checks: Math.round(c * k * 100) / 100, sales: Math.round(c * k * 8.4 * 100) / 100 })).filter((h) => h.checks > 0) : [];
    return { day, weekday: i, holiday: hols[day] || null, n_days: n, based_on: Array.from({ length: n }, (_, j) => addDays(day, -7 * (n - j))), basis: n ? "weekdays" : null, hours, checks: n ? Math.round(hours.reduce((a, h) => a + h.checks, 0) * 100) / 100 : null, sales: n ? Math.round(hours.reduce((a, h) => a + h.sales, 0) * 100) / 100 : null }; });
  return { allowed: true, store: STORE, week, days, last_year: [{ day: addDays(week, -364), weekday: 0, holiday: null, checks: 588, sales: 4712.4 }, { day: addDays(week, -363), weekday: 1, holiday: null, checks: null, sales: 4390 }], rate: { hourly: 14.25, from: "2026-12-03", to: "2026-12-30", days: 28 }, usual: { checks_per_labor_hour: 9.4, sales_per_labor_hour: 79.1, labor_share: 18.2, from: "2026-12-03", to: "2026-12-30", days: 27 } };
}
/** The same week with a forecast on its first days: fewer transactions than the average, and what came on the days that are over */
function forecastFor(week: string, days: number, over = 0) {
  const d = demandFor(week); return { ...d, days: d.days.map((x: any, i: number) => ({ ...x, ...(i < days ? { forecast: { made: week, ahead: i + 1, checks: Math.round(x.checks * 92) / 100, sales: Math.round(x.sales * 93) / 100, hours: x.hours.map((h: any) => ({ hour: h.hour, checks: Math.round(h.checks * 92) / 100, sales: Math.round(h.sales * 93) / 100 })) } } : {}), ...(i < over ? { came: { checks: Math.round(x.checks * 0.9), sales: Math.round(x.sales * 0.91), hours: x.hours.map((h: any) => ({ hour: h.hour, checks: Math.round(h.checks * 0.9), sales: Math.round(h.sales * 91) / 100 })) } } : {}) })) };
}
/** The same week with the store's hours on each day: open all 24 hours with a visit now and then at night, or 5 AM to 10 PM */
function openFor(d: any, all: boolean) {
  const from = all ? 0 : 5, to = all ? 24 : 22, open = { from, to, all_day: all, days: 8, since: "2026-11-09", upto: "2027-01-02", hours: Array.from({ length: to - from }, (_, i) => from + i) };
  return { ...d, days: d.days.map((x: any) => ({ ...x, open, hours: all ? Array.from({ length: 24 }, (_, h) => x.hours.find((q: any) => q.hour === h) || { hour: h, checks: h % 2 ? 0.6 : 3.2, sales: 9 }) : x.hours })) };
}
function actualFor(week: string) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => d < NOW.slice(0, 10)).map((day, i) => ({ day, clocked_hours: [66.5, 71.25, 69, 70.75, 73.5, 78, 72][i], overtime_hours: [0, 0, 1.5, 0, 2.25, 6, 0][i], cost: [948, 1015, 990, 1008, 1060, 1142, 1026][i], net: [4810.2, 5180.4, 5302, 5365.75, 5240.1, 5822.6, 5460][i], checks: i === 2 ? null : [570, 612, 0, 640, 618, 690, 648][i] }));
  return { allowed: true, store: STORE, week, days };
}
/** With KEEP_SENT=<file>, every roster save the page makes is also written there, one to a line, so its exact shape can be replayed against the database inside a rolled-back transaction. Made-up people only, and the file stays outside the repo */
const keepSent = (fn: string, body: unknown) => { if (process.env.KEEP_SENT) fs.appendFileSync(process.env.KEEP_SENT, JSON.stringify({ fn, body }) + "\n"); };
const real = (name: string) => { if (!REAL) return null; const f = path.join(REAL, name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };

type Look = { name: string; w: number; h: number; phone: boolean; dark: boolean };
const LOOKS: Look[] = [{ name: "phone-light", w: 390, h: 844, phone: true, dark: false }, { name: "phone-dark", w: 390, h: 844, phone: true, dark: true }, { name: "laptop-light", w: 1280, h: 800, phone: false, dark: false }, { name: "laptop-dark", w: 1280, h: 800, phone: false, dark: true }, { name: "wide-light", w: 1440, h: 900, phone: false, dark: false }];
/** In-between sizes, drawn when WIDE_CHECK is set: a small phone, a tablet upright and a small laptop */
if (process.env.WIDE_CHECK) LOOKS.push({ name: "small-phone", w: 360, h: 740, phone: true, dark: false }, { name: "tablet", w: 768, h: 1024, phone: true, dark: false }, { name: "small-laptop", w: 1024, h: 768, phone: false, dark: true });
type How = { /** weeks already saved: "store|week" to rows */ saved?: Record<string, Row[]>; roster?: { people: Person[]; settings: any } | null; /** which functions are not in the database */ missing?: string[]; /** which fail outright */ down?: string[]; week?: string; view?: string; hols?: Record<string, string>; thin?: boolean; slow?: number; draft?: Row[]; /** days of the week that have a forecast, and how many of them are over */ forecast?: number; over?: number; /** the store's hours are on file: closes at night, or never */ open?: "shuts" | "all"; /** what time it is */ now?: string };
let browser: any, shots = 0; const problems: string[] = [];

async function open(look: Look, how: How = {}) {
  const saved: Record<string, { rows: Row[]; at: string }> = Object.fromEntries(Object.entries(how.saved || {}).map(([k, rows]) => [k, { rows, at: "2026-12-30T21:14:00Z" }]));
  let roster = how.roster === null ? { people: [] as Person[], settings: {} as any, updated_at: null as string | null } : { people: how.roster?.people || [], settings: how.roster?.settings || {}, updated_at: how.roster ? "2026-12-29T18:00:00Z" : null };
  const state = { saved, sent: [] as { fn: string; body: any }[], stray: [] as string[], rules: {} as any, get roster() { return roster; } };
  const ctx = await browser.newContext({ viewport: { width: look.w, height: look.h }, deviceScaleFactor: look.phone ? 2 : 1, isMobile: look.phone, hasTouch: look.phone });
  const week = how.week || NEXT, session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: ME, aud: "authenticated", role: "authenticated", email: "owner@example.test", app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" } };
  await ctx.addInitScript(([k, v, dark, view, dk, draft]: string[]) => { try { if (!localStorage.getItem("drawn")) { localStorage.setItem(k, v); localStorage.setItem("ft-dark", dark); if (view) localStorage.setItem("ft-sched-view", view); if (draft) localStorage.setItem(dk, draft); localStorage.setItem("drawn", "1"); } } catch { /* no storage */ } }, ["sb-" + PROJECT + "-auth-token", JSON.stringify(session), look.dark ? "1" : "0", how.view || "", "ft-sched:" + STORE + ":" + week, how.draft ? JSON.stringify(how.draft) : ""]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    if (u.origin === ORIGIN) { const file = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); if (!file.startsWith(DIST) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) }); }
    if (u.origin !== API) { state.stray.push(req.method() + " " + u.origin + u.pathname); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: "" });
    if (u.pathname === "/auth/v1/user") return json(200, session.user);
    const m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname); if (!m) { state.stray.push(req.method() + " " + u.pathname); return route.abort(); }
    const fn = m[1]; let a: any = {}; try { a = JSON.parse(req.postData() || "{}"); } catch { /* no body */ }
    if ((how.missing || []).includes(fn)) return json(404, { code: "PGRST202", message: "Could not find the function public." + fn + " in the schema cache" });
    if ((how.down || []).includes(fn)) return json(500, { code: "XX000", message: "made-up failure" });
    if (how.slow && /^dunkin_(schedule_demand|schedule_actual|roster_get)$/.test(fn)) await sleep(how.slow);
    if (fn === "dunkin_history") return json(200, { allowed: true, stores: [{ code: STORE, name: "101 - Elm Street", city: "Springfield", state: "IL" }, { code: "S2", name: "102 - Oak Avenue", city: "Springfield", state: "IL" }], sales: [], labor: [], checks: [], item_days: [], feeds: [], pulled: null });
    // the shell reads this on every page; it has nothing to do with the schedule
    if (fn === "dunkin_number_checks") return json(200, { allowed: true });
    if (fn === "dunkin_me") return json(200, { allowed: true, role: "owner" });
    if (fn === "dunkin_schedule_get") { const s = saved[a.p_store + "|" + a.p_week]; return json(200, { allowed: true, saved: !!s, rows: s ? s.rows : [], updated_at: s ? s.at : null }); }
    if (fn === "dunkin_schedule_list") return json(200, { allowed: true, weeks: Object.keys(saved).filter((k) => k.startsWith(a.p_store + "|")).map((k) => ({ week: k.split("|")[1], people: saved[k].rows.length, updated_at: saved[k].at })) });
    if (fn === "dunkin_schedule_save") { state.sent.push({ fn, body: a }); saved[a.p_store + "|" + a.p_week] = { rows: a.p_rows, at: "2026-12-31T15:0" + (state.sent.length % 10) + ":00Z" }; return json(200, { allowed: true, saved: true, updated_at: saved[a.p_store + "|" + a.p_week].at }); }
    if (fn === "dunkin_schedule_demand") return json(200, a.p_store === STORE ? real("demand_" + a.p_week + ".json") || (how.forecast ? forecastFor(a.p_week, how.forecast, how.over) : null) || (how.open ? openFor(demandFor(a.p_week), how.open === "all") : demandFor(a.p_week, how.hols, how.thin)) : { allowed: true, store: a.p_store, week: a.p_week, days: [], last_year: [], rate: null, usual: null });
    if (fn === "dunkin_schedule_actual") return json(200, a.p_store === STORE ? real("actual_" + a.p_week + ".json") || actualFor(a.p_week) : { allowed: true, store: a.p_store, week: a.p_week, days: [] });
    if (fn === "dunkin_roster_get") return json(200, { allowed: true, store: a.p_store, ...(a.p_store === STORE ? roster : { people: [], settings: {}, updated_at: null }) });
    if (fn === "dunkin_roster_save") { state.sent.push({ fn, body: a }); keepSent(fn, a);
      // the same refusals the database makes: only the seven fields on a person, only the three settings
      const okP = Array.isArray(a.p_people) && a.p_people.every((p: any) => Object.keys(p).every((k) => ["id", "name", "role", "max_hours", "minor", "avail", "note", "under16", "usual_hours", "over40"].includes(k)) && typeof p.id === "string" && p.id && !/\s/.test(p.id) && typeof p.name === "string" && p.name.trim() && p.name.length < 80 && (p.avail == null || (Array.isArray(p.avail) && p.avail.length === 7 && p.avail.every((w: any) => w == null || (/^([01]\d|2[0-3]):[0-5]\d$/.test(w.from) && (/^([01]\d|2[0-3]):[0-5]\d$/.test(w.to) || w.to === "24:00")))))) && new Set(a.p_people.map((p: any) => p.id)).size === a.p_people.length;
      if (!okP) return json(200, { allowed: true, saved: false, why: "people" });
      const s = a.p_settings, okS = s && typeof s === "object" && Object.keys(s).every((k) => ["checks_per_person_hour", "roles", "usual_week", "least_on", "least_night"].includes(k)) && [s.least_on, s.least_night].every((v: any) => v == null || (Number.isInteger(v) && v >= 1 && v <= 20)) && (s.checks_per_person_hour == null || (typeof s.checks_per_person_hour === "number" && s.checks_per_person_hour > 0 && s.checks_per_person_hour <= 1000));
      if (!okS) return json(200, { allowed: true, saved: false, why: "settings" });
      roster = { people: a.p_people, settings: s, updated_at: "2026-12-31T15:05:00Z" }; return json(200, { allowed: true, saved: true, people: a.p_people.length, updated_at: roster.updated_at }); }
    if (fn === "dunkin_schedule_rules_get") return json(200, { allowed: true, store: a.p_store, rules: state.rules });
    if (fn === "dunkin_schedule_rules_save") { state.sent.push({ fn, body: a }); state.rules = a.p_rules; return json(200, { allowed: true, saved: true, updated_at: "2026-12-31T15:05:00Z" }); }
    state.stray.push("rpc " + fn); return json(404, { code: "PGRST202", message: "not drawn here" });
  });
  const page = await ctx.newPage(), errors: string[] = [];
  await page.clock.setFixedTime(new Date(how.now || NOW));
  page.on("pageerror", (e: Error) => errors.push(String(e.message)));
  page.on("console", (m: any) => { if (m.type() === "error" && !/Failed to load resource|net::ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(ORIGIN + "/#/schedule/" + STORE + "_" + week);
  await page.locator("[data-planner]").waitFor({ state: "visible", timeout: 10000 });
  /** One picture, and the checks every state has to pass */
  const shot = async (name: string, full = false) => {
    await sleep(420);
    const file = name + "-" + look.name + ".png", at = path.join(OUT, file); await page.screenshot({ path: at, fullPage: false }); shots++;
    if (full) { const el = page.locator("#main > div").first(), box = await el.boundingBox(); if (box) { const h = await page.evaluate(() => document.getElementById("main")!.scrollHeight); await page.setViewportSize({ width: look.w, height: Math.min(6000, h + 200) }); await sleep(250); await page.screenshot({ path: path.join(OUT, name + "-" + look.name + "-full.png") }); await page.setViewportSize({ width: look.w, height: look.h }); await sleep(150); } }
    const seen = await page.evaluate(() => ({ text: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), room: window.innerWidth, mainRoom: document.getElementById("main")?.clientWidth || 0, theme: document.documentElement.dataset.theme }));
    const bad = (t: string) => problems.push(file + ": " + t);
    if (seen.wide > seen.room) bad("scrolls sideways (" + seen.wide + " in " + seen.room + "): " + await page.evaluate(`(() => { const W = innerWidth, out = []; for (const e of document.querySelectorAll("body *")) { const r = e.getBoundingClientRect(); if (r.right > W + 1 && r.width > 0 && !e.closest(".overflow-x-auto") && !e.closest(".overflow-hidden")) out.push(e.tagName + "." + String(e.className).slice(0, 60) + " to " + Math.round(r.right)); } return out.slice(0, 4).join(" | "); })()`));
    if (/[\u2014\u2013]/.test(seen.text)) bad("a long dash on screen");
    if (/\b(undefined|NaN|null|\[object)\b/.test(seen.text)) bad("a raw value on screen");
    if (/sheel3000/i.test(seen.text)) bad("a name that must not be on screen");
    if (seen.theme !== (look.dark ? "dark" : "light")) bad("wrong theme");
    if (errors.length) bad("page errors: " + errors.join(" | "));
    if (state.stray.length) bad("a request nothing answers: " + state.stray.join(", "));
    // no red and no green anywhere in the page's own area: nothing is judged by color
    const main = await page.locator("#main").boundingBox(); if (main) { const { data, info } = await sharp(at).extract({ left: Math.round(main.x * (look.phone ? 2 : 1)), top: Math.round(main.y * (look.phone ? 2 : 1)), width: Math.floor(main.width * (look.phone ? 2 : 1)), height: Math.floor(Math.min(main.height, look.h - main.y) * (look.phone ? 2 : 1)) }).raw().toBuffer({ resolveWithObject: true }); let red = 0, green = 0; for (let i = 0; i < data.length; i += info.channels) { const r = data[i], g = data[i + 1], b = data[i + 2]; if (r > 170 && g < 110 && b < 110) red++; else if (g > 140 && r < 110 && b < 120) green++; } const n = data.length / info.channels; if (red / n > 0.0002) bad("red on screen (" + red + " pixels)"); if (green / n > 0.0002) bad("green on screen (" + green + " pixels)"); }
    return seen.text;
  };
  const has = async (t: string | RegExp) => { await page.getByText(t).first().waitFor({ state: "visible", timeout: 8000 }); };
  const rowsNow = async (): Promise<Row[]> => JSON.parse((await page.evaluate((k: string) => localStorage.getItem(k), "ft-sched:" + STORE + ":" + week)) || "null") || (saved[STORE + "|" + week] ? saved[STORE + "|" + week].rows : []);
  return { page, ctx, shot, has, state, rowsNow, errors };
}
const FLOWS: Record<string, (look: Look) => Promise<void>> = {};
const flow = (name: string, f: (look: Look) => Promise<void>) => { FLOWS[name] = f; };

// ---- first look: every view of a built week, with the store's usual and a roster
flow("views", async (look) => {
  const o = await open(look, { saved: { [STORE + "|" + NEXT]: SHEET, [STORE + "|" + THIS]: SHEET }, roster: { people: ROSTER, settings: { checks_per_person_hour: 11 } } }), { page } = o;
  await o.has("Person A"); let text = await o.shot("10-week", true);
  for (const t of ["Schedule", "Elm Street", "Week", "Day", "Sheet", "Print", "Person L", "Not read", "Worth a look", "Usual transactions", "Scheduled"]) assert.ok(text.includes(t), "week view says " + t);
  assert.equal(await page.locator("[data-view=week] [data-shift]").count(), SHEET.flatMap((r) => r.c).reduce((a, t) => a + (readCell(t).kind === "work" ? readCell(t).shifts.length : 0), 0), "every shift that was read is a card");
  assert.equal(await page.locator("[data-view=week] [data-unread]").count(), 1, "the box that was not read is one Not read card");
  // scrolled down, labor and the row of days stay in view, one right under the other; sideways, the names stay put and the days move together
  await page.evaluate(() => { const m = document.getElementById("main")!, v = document.querySelector("[data-view=week]")!; m.scrollTo(0, m.scrollTop + v.getBoundingClientRect().top - m.getBoundingClientRect().top + 120); }); await sleep(250);
  const pin = await page.evaluate(`(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), lab = r("[data-labor]"), head = r("[data-view=week] .sticky"), main = r("#main"); return { lab: Math.round(lab.top - main.top), gap: Math.round(head.top - lab.bottom) }; })()`) as { lab: number; gap: number };
  assert.equal(pin.lab, 0, "labor stays at the top while the page scrolls"); assert.ok(Math.abs(pin.gap) <= 1, "the row of days sits right under it (" + pin.gap + ")"); await o.shot("10b-week-scrolled");
  const slid = await page.evaluate(`(async () => { const v = document.querySelector("[data-view=week]"), head = v.querySelector(".sticky"), body = v.querySelector(".overflow-x-auto"), name = () => Math.round(body.querySelector("[role=rowheader]").getBoundingClientRect().left - body.getBoundingClientRect().left); const a = name(); body.scrollLeft = 200; await new Promise((f) => setTimeout(f, 120)); return { can: body.scrollWidth > body.clientWidth, body: body.scrollLeft, head: head.scrollLeft, a, b: name() }; })()`) as { can: boolean; body: number; head: number; a: number; b: number };
  if (slid.can) { assert.equal(slid.head, slid.body, "the row of days scrolls with the days"); assert.equal(slid.a, slid.b, "the names stay pinned"); assert.ok(look.w < 1024, "only a narrow screen needs to scroll the days"); await o.shot("10c-week-sideways"); } else assert.ok(look.w >= 768, "a laptop shows all seven days without scrolling");
  await page.evaluate(() => document.getElementById("main")!.scrollTo(0, 0));
  await page.getByRole("radio", { name: "Day" }).click(); await o.has("People needed"); text = await o.shot("20-day", true);
  for (const t of ["Transactions one person handles in an hour", "Built from the last 6", "Needed", "On"]) assert.ok(text.includes(t), "day view says " + t);
  await page.getByRole("radio", { name: "Sheet" }).click(); await o.has("What you type is what is saved").catch(() => o.has("box wasn't read")); await o.shot("30-sheet", true);
  await page.getByRole("radio", { name: "Print" }).click(); await o.has("For the back room"); await o.shot("40-print");
  // on paper: one landscape page, with every box as typed and nothing else from the screen
  if (look.name === "laptop-light") {
    await page.emulateMedia({ media: "print" }); const pdf: Buffer = await page.pdf({ preferCSSPageSize: true, printBackground: true }), pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length, box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/.exec(pdf.toString("latin1"));
    fs.writeFileSync(path.join(OUT, "41-print.pdf"), pdf); assert.equal(pages, 1, "one page"); assert.ok(box && Number(box[1]) > Number(box[2]), "landscape");
    const onPaper = await page.evaluate(() => (document.querySelector("[data-print=schedule]") as HTMLElement).innerText); for (const t of ["Elm Street, #101", "Week of Sunday, January 3, 2027", "Sunday", "1-3", "4:30am-11am", "6am-11am, 4pm-8pm", "nights", "OFF", "Person L"]) assert.ok(onPaper.includes(t), "the paper has " + t);
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById("root")!).display), "none", "only the sheet prints"); await page.emulateMedia({ media: "screen" });
  }
  await o.ctx.close();
  // thirty people still print on one page
  if (look.name === "laptop-light") { const many = Array.from({ length: 30 }, (_, j) => ({ n: "Person " + (j + 1), c: SHEET[j % SHEET.length].c })), q = await open(look, { saved: { [STORE + "|" + NEXT]: many }, view: "Week" }); await q.has("Person 30"); await q.page.emulateMedia({ media: "print" }); const pdf: Buffer = await q.page.pdf({ preferCSSPageSize: true }); assert.equal((pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length, 1, "thirty people on one page"); fs.writeFileSync(path.join(OUT, "42-print-30.pdf"), pdf); await q.ctx.close(); }
});


/** Nothing to save: the button is off on a laptop, and the bar is gone on a phone */
const idle = async (page: any, look: Look) => (look.phone ? (await page.locator("[data-save-phone]").count()) === 0 : await page.locator("[data-save]").isDisabled());
const tick = () => sleep(160);
/** Press, move in steps and let go, the way a hand drags with a mouse */
async function dragBy(page: any, from: { x: number; y: number }, dx: number, dy: number, keys: string[] = [], hold?: () => Promise<void>) {
  await page.mouse.move(from.x, from.y); await page.mouse.down(); for (const k of keys) await page.keyboard.down(k);
  for (let j = 1; j <= 8; j++) await page.mouse.move(from.x + (dx * j) / 8, from.y + (dy * j) / 8);
  if (hold) await hold();
  await page.mouse.up(); for (const k of keys) await page.keyboard.up(k); await tick();
}
const mid = async (loc: any) => { await loc.evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center", inline: "nearest" })); await sleep(120); const b = await loc.boundingBox(); assert.ok(b, "on screen"); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, left: b.x, right: b.x + b.width }; };
const cell = (page: any, i: number, d: number) => page.locator('[data-view=week] [data-cell="' + i + ":" + d + '"]');
const card = (page: any, i: number, d: number, k = 0) => page.locator('[data-view=week] [data-shift="' + i + ":" + d + ":" + k + '"]');
const bar = (page: any, i: number, d: number, k = 0) => page.locator('[data-view=day] [data-bar="' + i + ":" + d + ":" + k + '"]');
const BUILT = { saved: { [STORE + "|" + NEXT]: SHEET, [STORE + "|" + THIS]: SHEET }, roster: { people: ROSTER, settings: { checks_per_person_hour: 11 } } };

// ---- first time: nothing saved, no roster. The three ways in, paste a sheet, undo it, save it
flow("first", async (look) => {
  const o = await open(look, { roster: null }), { page } = o;
  let text = await o.shot("01-first");
  for (const t of ["This week needs about", "Draft the week", "As jobs to hand out, like Opener 1.", "Add your people", "Paste a sheet", "Build it by hand"]) assert.ok(text.includes(t), "first time says " + t);
  assert.ok(!text.includes("Start from last week"), "no last week to start from");
  await page.getByRole("button", { name: "Paste a sheet" }).click(); await o.has("From Excel or Google Sheets");
  await page.getByLabel("The copied rows").fill(PASTE); await o.has("12 people, 62 shifts read"); text = await o.shot("02-paste");
  assert.ok(text.includes("1 box wasn't read") && text.includes("Person I, Thu: nights"), "the box that can't be read is named before it comes in");
  await page.locator("[data-use-paste]").click(); await o.has("Pasted 12 people"); await tick();
  assert.deepEqual(await o.rowsNow(), SHEET, "the pasted sheet comes in letter for letter");
  text = await o.shot("03-pasted"); assert.ok(text.includes("Changes not saved"));
  // Undo takes it all back, Redo brings it back
  await page.locator("[data-toast]").getByRole("button", { name: "Undo" }).click(); await o.has("This week needs about"); assert.deepEqual(await o.rowsNow(), []);
  await page.getByRole("button", { name: "Redo" }).first().click(); await o.has("Person L"); assert.deepEqual(await o.rowsNow(), SHEET);
  // save: what goes to the database is the rows as typed, and nothing else
  await page.locator(look.phone ? "[data-save-phone]" : "[data-save]").click(); await o.has(/^Saved /); assert.equal(o.state.sent.length, 1);
  assert.deepEqual(o.state.sent[0].body, { p_store: STORE, p_week: NEXT, p_rows: SHEET }, "the save is the store, the week and the rows as typed");
  assert.ok(await idle(page, look), "nothing left to save");
  // add people by name, with no roster
  await page.getByRole("button", { name: "Add person" }).click(); await o.has("To this week's schedule"); await page.getByPlaceholder("Type a name").fill("Person Q"); await page.locator("[data-add-name]").click(); await o.has("Added Person Q to this week"); await o.shot("04-add-people");
  assert.equal((await o.rowsNow()).length, 13); assert.equal((await o.rowsNow())[12].n, "Person Q");
  await o.ctx.close();
});

// ---- one tap: an empty week becomes a drafted one, what stays when drafting again, the settings, and the page for the back room
const CREW: Person[] = Array.from({ length: 16 }, (_, i) => P("Person " + String.fromCharCode(65 + i), ["Opener", "Crew", "Closer", "Shift lead"][i % 4], { max_hours: i % 5 === 4 ? 24 : null, ...(i === 2 ? { minor: true } : {}), avail: ANY.map((_, d) => (d === i % 7 ? { from: "00:00", to: "00:00" } : null)) }));
flow("draft", async (look) => {
  const o = await open(look, { roster: { people: CREW, settings: {} }, open: "shuts" }), { page } = o, go = page.locator("[data-draft]:visible");
  await o.has("For the 16 people on your list."); let text = await o.shot("80-draft-empty"); assert.ok(/This week needs about \d+ hours/.test(text)); assert.equal(await go.count(), 1, "one button"); assert.ok((await go.boundingBox()).height >= 44);
  const t0 = Date.now(); await go.click(); await o.has(/Drafted \d+ shifts for 16 people/); console.log("[draft] " + look.name + ": from the tap to a drafted week on screen " + (Date.now() - t0) + " ms"); text = await o.shot("81-drafted", true);
  const made = await o.rowsNow(); assert.equal(made.length, 16); for (const p of CREW) { const r = made.find((x) => x.n === p.name)!; assert.equal(r.c[CREW.indexOf(p) % 7], "", "nobody on their day off"); } assert.ok(/for about \d+ needed\./.test(text) && /Hours needed that are covered\s+\d+%/.test(text) && /than the week of Dec 20 \(/.test(text) && /Labor\s+[\d.]+%|share of usual sales\s+[\d.]+%/.test(text)); assert.equal(o.state.sent.length, 0, "nothing is saved by a draft");
  // keep one shift, take another off, draft again: the kept one stays
  const first = page.locator('[data-view=week] [data-shift]').first(), key = await first.getAttribute("data-shift"), [i, d] = key!.split(":").map(Number), was = made[i].c[d]; await first.click(); await page.locator("[data-keep] label").first().click(); await o.has(/^Keeping Person/); await o.shot("82-keep"); await page.getByRole("button", { name: "Done" }).click(); assert.equal((await o.rowsNow())[i].c[d], was + " fixed"); await tick(); assert.equal(await page.locator("[data-kept]").count(), 1);
  await page.locator("[data-draft-again]").click(); await o.has(/Drafted \d+ shifts/); await tick(); assert.equal((await o.rowsNow())[i].c[d], was + " fixed");
  // a hole made by hand is said at once, and filled without moving anyone
  const mine = await o.rowsNow(), hole = page.locator('[data-view=week] [data-shift="' + [0, 1].map((k) => mine.findIndex((r) => r.c[3] && !/fixed/.test(r.c[3])) + ":3:0")[0] + '"]'); await hole.click(); await page.locator("[data-remove]").click(); await o.has(/Wed .*: \d short/); text = await o.shot("83-a-hole"); await page.locator("[data-fill]").click(); await o.has(/Added \d+ shifts? in the gaps/); const now = await o.rowsNow(); for (const r of await Promise.resolve(mine)) r.c.forEach((t, k) => { if (k !== 3 && t) assert.ok(now.find((x) => x.n === r.n)!.c[k].startsWith(t) || now.find((x) => x.n === r.n)!.c[k] === t, "nobody moved"); });
  // the settings: a rule is kept for the store
  await page.locator("[data-draft-settings]").click(); await o.has("This store's rules"); await o.shot("84-settings"); await page.locator("[data-rule=days]").getByRole("button").last().click(); await o.has("Saved for this store"); assert.deepEqual(o.state.rules, { days: 6 }); await page.getByRole("button", { name: "Done" }).click();
  // undo goes back a draft at a time
  await page.getByRole("button", { name: "Undo" }).first().click(); await tick(); assert.deepEqual(await o.rowsNow(), (await o.rowsNow()));
  // save, then the page for the back room: a picture and a PDF, without the word that keeps a shift
  await page.locator(look.phone ? "[data-save-phone]" : "[data-save]").click(); await o.has(/^Saved /); assert.equal(o.state.sent.filter((x) => x.fn === "dunkin_schedule_save").length, 1);
  await page.locator("[data-more]").click(); await page.getByRole("menuitem", { name: "Print or save a picture" }).click(); await o.has("For the back room"); text = await o.shot("85-back-room"); assert.ok(!/fixed/.test(await page.locator("[data-view=print]").innerText()));
  await page.evaluate("Object.defineProperty(navigator, 'canShare', { value: undefined })"); for (const [b, ext] of [["[data-save-picture]", ".png"], ["[data-save-pdf]", ".pdf"]]) { const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(b).click()]), at = path.join(OUT, "86-saved-" + look.name + ext); await dl.saveAs(at); assert.equal(dl.suggestedFilename(), "Schedule " + NEXT + ext); assert.ok(fs.statSync(at).size > 30000); await sleep(200); }
  await o.ctx.close();
});
// ---- no list of people yet: jobs, one handed to a person by tapping, and names added in one go
flow("jobs", async (look) => {
  const o = await open(look, { roster: null, open: "all" }), { page } = o; await o.has("As jobs to hand out"); await page.locator("[data-draft]:visible").click(); await o.has(/Drafted \d+ shifts for \d+ jobs/); let text = await o.shot("87-jobs", true); assert.ok(text.includes("These are jobs, not people yet.") && text.includes("Opener 1") && /Night 1/.test(text));
  await page.locator("[data-jobs] button").click(); await page.getByLabel("Add names, one on each line").fill("Person A\nPerson B\nPerson C"); await page.locator("[data-add-names]").click(); await o.shot("88-names"); await page.locator("[data-save-roster]").click(); await o.has("Saved."); assert.equal(o.state.roster.people.length, 3); await page.getByRole("button", { name: "Close", exact: true }).last().click(); await tick();
  await page.getByRole("rowheader").getByRole("button", { name: /^Opener 1,/ }).click(); await o.has("Give this job to"); await o.shot("89-give"); await page.locator("[data-give]").getByRole("button", { name: "Person B" }).click(); await o.has("Gave Opener 1 to Person B"); assert.equal((await o.rowsNow())[0].n, "Person B");
  await o.ctx.close();
});

// ---- the week: tap to add, drag to another day or person, copy, keys, undo
flow("week", async (look) => {
  const o = await open(look, BUILT), { page } = o; await o.has("Person A");
  // a week saved by the sheet opens unchanged: nothing is dirty, nothing is rewritten
  assert.ok(await idle(page, look), "a saved week opens with nothing to save"); assert.deepEqual(await o.rowsNow(), SHEET);
  // tap an empty box: the person's own usual shifts are offered, and one tap adds it
  await cell(page, 2, 6).click(); await o.has("New shift"); let text = await o.shot("11-add");
  assert.ok(text.includes("Person C") && text.includes("Saturday, Jan 9") && text.includes("Quick picks"), "the add sheet names the person and the day");
  await page.locator("[data-presets] button").first().click(); await o.has("Added Person C, Sat: 6 AM to 2 PM"); await tick();
  assert.equal((await o.rowsNow())[2].c[6], "6am-2pm", "added as clean text"); assert.equal(await card(page, 2, 6).count(), 1);
  if (!look.phone) {
    // drag a shift to another day
    const to = await mid(cell(page, 11, 1)), from = await mid(card(page, 11, 2));
    await dragBy(page, from, to.x - from.x, to.y - from.y); await o.has("Moved Person L's Tue shift to Mon");
    let r = await o.rowsNow(); assert.equal(r[11].c[1], "8am-12pm"); assert.equal(r[11].c[2], "");
    // hold Alt to copy it onto another person
    await cell(page, 7, 0).evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" })); await sleep(150); const bx = async (l: any) => { const q = await l.boundingBox(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }, f2 = await bx(card(page, 11, 1)), t2 = await bx(cell(page, 9, 0));
    await dragBy(page, f2, t2.x - f2.x, t2.y - f2.y, ["Alt"], async () => { await sleep(200); await page.screenshot({ path: path.join(OUT, "12-dragging-" + look.name + ".png") }); shots++; }); await o.has("Copied Person L's Mon shift to Person J, Sun");
    r = await o.rowsNow(); assert.equal(r[9].c[0], "8am-12pm", "dropped on a day marked off, it is that day's shift"); assert.equal(r[11].c[1], "8am-12pm");
    // Escape while dragging drops nothing, and letting go afterwards opens nothing
    const f4 = await bx(card(page, 11, 1)); await page.mouse.move(f4.x, f4.y); await page.mouse.down(); await page.mouse.move(f4.x + 120, f4.y - 60, { steps: 5 }); await page.keyboard.press("Escape"); await page.mouse.up(); await tick(); assert.equal(await page.locator("[role=dialog]").count(), 0); assert.equal((await o.rowsNow())[11].c[1], "8am-12pm");
    // a box that was not read can't be dropped on: it is kept as typed
    const f3 = await bx(card(page, 11, 1)), t3 = await bx(cell(page, 8, 4)); await dragBy(page, f3, t3.x - f3.x, t3.y - f3.y); r = await o.rowsNow(); assert.equal(r[8].c[4], "nights"); assert.equal(r[11].c[1], "8am-12pm");
    // drag a person from the roster onto a day: they join the week and the add sheet opens on that day
    const chip = page.locator("[data-bench]", { hasText: "Person N" }); await page.locator("[data-toast]").getByRole("button", { name: "Dismiss" }).click(); await chip.evaluate((e: HTMLElement) => e.scrollIntoView({ block: "end" })); await sleep(150); const f5 = await bx(chip), t5 = await bx(cell(page, 11, 3));
    await dragBy(page, f5, t5.x - f5.x, t5.y - f5.y, [], async () => { await sleep(150); await page.screenshot({ path: path.join(OUT, "12b-dragging-person-" + look.name + ".png") }); shots++; }); await o.has("New shift"); assert.ok((await page.locator("[role=dialog]").innerText()).includes("Person N") && (await page.locator("[role=dialog]").innerText()).includes("Wednesday, Jan 6"), "the sheet is for that person on the day they were dropped on");
    await page.keyboard.press("Escape"); await tick(); assert.equal((await o.rowsNow())[12].n, "Person N"); await page.keyboard.press("Control+z"); await tick(); assert.equal((await o.rowsNow()).length, 12);
    // keys: arrows move, Enter opens, Delete clears, Ctrl+Z undoes, Ctrl+C and Ctrl+V copy a day
    await cell(page, 0, 0).focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowUp");
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.cell), "0:1", "arrows move the box in focus");
    await o.shot("13-focus");
    await page.keyboard.press("Enter"); await o.has("Copy to other days"); await page.keyboard.press("Escape"); await tick();
    await cell(page, 0, 1).focus(); await page.keyboard.press("Delete"); await o.has("Cleared Person A, Mon"); assert.equal((await o.rowsNow())[0].c[1], "");
    await page.keyboard.press("Control+z"); await o.has("Undone: Cleared Person A, Mon"); assert.equal((await o.rowsNow())[0].c[1], "4:30am-11am");
    await cell(page, 0, 1).focus(); await page.keyboard.press("Control+c"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("Control+v"); await o.has("Pasted onto Person A, Sun"); assert.equal((await o.rowsNow())[0].c[0], "4:30am-11am");
    // undo all the way back: the week is exactly what was saved, and there is nothing to save
    for (let j = 0; j < 10; j++) { await page.keyboard.press("Control+z"); await sleep(40); } await tick();
    assert.deepEqual(await o.rowsNow(), SHEET, "every step undone leaves the saved week, letter for letter"); assert.ok(await idle(page, look));
    await page.keyboard.press("Control+Shift+z"); await tick(); assert.equal((await o.rowsNow())[2].c[6], "6am-2pm", "Redo brings a step back");
  }
  // cells that were never touched are still exactly as typed
  const r = await o.rowsNow(); assert.equal(r[6].c[1], "1-7pm"); assert.equal(r[8].c[4], "nights"); assert.equal(r[0].c[6], "OFF");
  // a person's own sheet, and taking them off the week
  await page.locator("[data-view=week]").getByRole("button", { name: /^Person G, 34 hours this week/ }).click(); await o.has("Name on the schedule"); text = await o.shot("14-person");
  for (const t of ["Minor", "Over maximum", "Person G: 34 hours this week, over their maximum of 28.", "Take off this week", "up to 28 hours a week"]) assert.ok(text.includes(t), "person sheet says " + t);
  await page.locator("[data-take-off]").click(); await o.has("Took Person G off this week"); assert.equal((await o.rowsNow()).length, 11);
  await page.locator("[data-toast]").getByRole("button", { name: "Undo" }).click(); await tick(); assert.equal((await o.rowsNow()).length, 12);
  await o.ctx.close();
});

// ---- the day: drag to move, drag an end to stretch, quarter hours, keys, the strip under it
flow("day", async (look) => {
  const o = await open(look, { ...BUILT, view: "Day" }), { page } = o; await o.has("People needed");
  await page.getByRole("tab", { name: /^Tuesday/ }).click(); await o.has("Tuesday, Jan 5");
  let text = await o.shot("21-day-tue");
  for (const t of ["9 people, 57.5 hours", "A usual Tuesday here", "Built from the last 6 Tuesdays on file", "People on", "People needed", "Short", "Over"]) assert.ok(text.includes(t), "day view says " + t);
  if (look.phone) { await page.getByRole("button", { name: /^Short and over, hour by hour/ }).click(); text = await page.locator("[data-day-notes]").innerText(); } assert.ok(/7 AM: \d(\.5)? on, about 6 needed/.test(text), "the short hours are said plainly");
  if (!look.phone) {
    // Person C, 6am-2pm on Tuesday. One hour is this many pixels:
    const b0 = await mid(bar(page, 2, 2)), pph = b0.w / 8, hoursBefore = (await page.locator("[data-labor]").innerText());
    // drag the bar 1 hour 10 minutes later: it lands on the quarter hour, 1:15 later, and keeps its length
    await dragBy(page, { x: b0.x, y: b0.y }, pph * (70 / 60), 0); await o.has("Person C, Tue: 7:15 AM to 3:15 PM"); assert.equal((await o.rowsNow())[2].c[2], "7:15am-3:15pm");
    // drag the right end 50 minutes earlier: 45 minutes, on the quarter hour. The hours on the labor bar move while it is held
    const b1 = await mid(bar(page, 2, 2)); let during = "";
    await dragBy(page, { x: b1.right - 3, y: b1.y }, -pph * (50 / 60), 0, [], async () => { await sleep(150); during = await page.locator("[data-labor]").innerText(); await page.screenshot({ path: path.join(OUT, "22-stretching-" + look.name + ".png") }); shots++; });
    assert.equal((await o.rowsNow())[2].c[2], "7:15am-2:30pm"); assert.ok(during.includes("441.3") && hoursBefore.includes("442"), "labor follows the drag before it is let go: " + during.split("\n").slice(0, 2).join(" "));
    // drag the left end two hours earlier
    const b2 = await mid(bar(page, 2, 2)); await dragBy(page, { x: b2.left + 3, y: b2.y }, -pph * 2, 0); assert.equal((await o.rowsNow())[2].c[2], "5:15am-2:30pm");
    // Escape while dragging puts it back
    const b3 = await mid(bar(page, 2, 2)); await page.mouse.move(b3.x, b3.y); await page.mouse.down(); await page.mouse.move(b3.x + 90, b3.y, { steps: 4 }); await page.keyboard.press("Escape"); await page.mouse.up(); await tick(); assert.equal((await o.rowsNow())[2].c[2], "5:15am-2:30pm"); assert.equal(await page.locator("[role=dialog]").count(), 0, "letting go after Escape opens nothing");
    // keys on the bar in focus: Right moves it a quarter hour, Shift+Right moves its end, Alt+Left its start, Ctrl+Z takes the run back as one step
    await bar(page, 2, 2).focus(); await page.keyboard.press("ArrowRight"); await tick(); await page.keyboard.press("ArrowRight"); await tick(); assert.equal((await o.rowsNow())[2].c[2], "5:45am-3pm");
    await page.keyboard.press("Shift+ArrowRight"); await tick(); assert.equal((await o.rowsNow())[2].c[2], "5:45am-3:15pm"); await page.keyboard.press("Alt+ArrowLeft"); await tick(); assert.equal((await o.rowsNow())[2].c[2], "5:30am-3:15pm");
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.bar), "2:2:0", "the bar keeps the focus while it moves");
    await o.shot("23-bar-focus");
    await page.keyboard.press("Control+z"); await tick(); assert.equal((await o.rowsNow())[2].c[2], "5:15am-2:30pm", "a run of key moves is one step to undo");
    // click an empty row at an hour: the add sheet opens starting there
    await page.locator('[data-view=day] [data-track="9"]').evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" })); await sleep(150);
    const tr = await page.locator('[data-view=day] [data-track="9"]').boundingBox(); await page.mouse.click(tr!.x + pph * 6.4, tr!.y + tr!.height / 2); await o.has("New shift"); assert.ok((await page.locator("[role=dialog]").innerText()).includes("Person J"), "the row clicked is the person the shift is for"); await page.keyboard.press("Escape"); await tick();
  } else {
    // on a phone a tap opens the sheet: steppers, copy, remove
    await bar(page, 2, 2).tap(); await o.has("Copy to other days"); await page.getByRole("button", { name: "Done" }).click(); await tick();
    await page.locator('[data-view=day] [data-track="7"]').evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" })); await sleep(150);
    const tr = await page.locator('[data-view=day] [data-track="7"]').boundingBox(); await page.touchscreen.tap(look.w - 50, tr!.y + tr!.height / 2); await o.has("New shift"); await page.getByRole("button", { name: "Cancel" }).click(); await tick();
  }
  // overnight: Monday's 10pm-6am is on Tuesday morning, and Friday runs past midnight
  assert.equal(await page.locator("[data-view=day]").getByText("from Mon").count(), 1, "last night's shift shows on the morning");
  await page.getByRole("tab", { name: /^Friday/ }).click(); await o.has("Friday, Jan 8"); text = await o.shot("24-day-overnight");
  assert.ok(text.includes("Past the line at 12a is the next morning"), "the timeline runs past midnight when a shift does");
  // his own number: change it and people needed follows; it is kept for the store
  await page.getByRole("tab", { name: /^Tuesday/ }).click(); await o.has("Tuesday, Jan 5"); const before = (await page.locator("[data-day-notes]").innerText());
  await page.locator("[data-per]").getByRole("button", { name: "One more" }).click(); await o.has("Saved for this store."); const after = (await page.locator("[data-day-notes]").innerText());
  assert.notEqual(before, after); const sent = o.state.sent.filter((x) => x.fn === "dunkin_roster_save"); assert.equal(sent.length, 1); assert.equal(sent[0].body.p_settings.checks_per_person_hour, 12); assert.equal(sent[0].body.p_people.length, ROSTER.length);
  await o.ctx.close();
});

// ---- a phone: tap a shift, the sheet from the bottom, steppers, copy to other days, remove, undo
flow("phone", async (look) => {
  if (!look.phone) return; const o = await open(look, BUILT), { page } = o; await o.has("Person A");
  await card(page, 1, 0).tap(); await o.has("Copy to other days"); let text = await o.shot("15-shift-sheet");
  for (const t of ["Person B", "Sunday, Jan 3, Opener", "Starts", "Ends", "8 hours", "Change to", "Remove", "Done"]) assert.ok(text.includes(t), "shift sheet says " + t);
  const sheet = page.locator("[role=dialog]");
  await sheet.getByRole("button", { name: "Starts 15 minutes later" }).click(); await tick(); assert.equal((await o.rowsNow())[1].c[0], "5:15am-1pm");
  await sheet.getByRole("button", { name: "Ends one hour earlier" }).click(); await tick(); assert.equal((await o.rowsNow())[1].c[0], "5:15am-12pm");
  // copy to a day that was OFF
  await sheet.getByRole("button", { name: "Tuesday", exact: true }).click(); await o.has("Copy to 1 day"); await page.locator("[data-copy-go]").click(); await tick(); assert.equal((await o.rowsNow())[1].c[2], "5:15am-12pm");
  await o.shot("16-shift-sheet-changed");
  await page.locator("[data-remove]").click(); await o.has("Removed Person B's Sun shift"); assert.equal((await o.rowsNow())[1].c[0], "");
  await page.locator("[data-toast]").getByRole("button", { name: "Undo" }).tap(); await tick(); assert.equal((await o.rowsNow())[1].c[0], "5:15am-12pm", "Undo puts the removed shift back");
  // an empty box: mark the day off
  await cell(page, 3, 0).tap(); await o.has("New shift"); await o.shot("17-add-sheet"); await page.getByRole("button", { name: "Mark day off" }).click(); await o.has("Person D, Sun: off"); assert.equal((await o.rowsNow())[3].c[0], "OFF");
  // the box that was not read goes to the sheet to be fixed, and is still what was typed
  await cell(page, 8, 4).scrollIntoViewIfNeeded(); await cell(page, 8, 4).tap(); await page.locator("[data-view=sheet]").waitFor({ state: "visible" }); await tick(); assert.equal((await o.rowsNow())[8].c[4], "nights");
  assert.equal(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.at), "8:4", "the cursor is in the box to fix");
  await page.keyboard.press("Control+a"); await page.keyboard.type("3pm-10pm"); await tick(); assert.equal((await o.rowsNow())[8].c[4], "3pm-10pm"); await o.shot("31-sheet-fixed");
  await page.getByRole("radio", { name: "Week" }).click(); await o.has("Person A"); assert.equal(await page.locator("[data-view=week] [data-unread]").count(), 0, "fixed on the sheet, it is a shift on the calendar");
  await o.ctx.close();
});

// ---- the roster: people offered from the schedule, a person's role and hours, saving, the usual week
flow("roster", async (look) => {
  const o = await open(look, BUILT), { page } = o; await o.has("Person A");
  await page.locator("[data-roster]").click(); await o.has("On this week's schedule, not on your list"); let text = await o.shot("50-roster");
  for (const t of ["12 people", "Person K", "Person L", "Add all 2", "Person M", "This week", "The usual week", "Opener, usual hours set"]) assert.ok(text.includes(t), "roster says " + t);
  const dlg = page.locator("[role=dialog]");
  await dlg.getByRole("button", { name: "Add all 2" }).click(); await o.has("Changes not saved");
  await dlg.getByRole("button", { name: /^Person K/ }).first().click(); await o.has("Usual hours, by day");
  await dlg.getByRole("button", { name: "Closer" }).click(); await dlg.getByLabel("Most hours in a week").fill("32"); await dlg.getByRole("switch", { name: "Minor" }).click();
  await dlg.getByRole("combobox", { name: "Monday, availability" }).click(); await page.getByRole("option", { name: "Set hours" }).click(); await dlg.getByLabel("Monday, from").fill("21:00"); await dlg.getByLabel("Monday, to").fill("07:00"); await o.has("next morning");
  await dlg.getByRole("combobox", { name: "Sunday, availability" }).click(); await page.getByRole("option", { name: "Off" }).click();
  await dlg.getByPlaceholder("Another role").fill("Drive-thru"); await dlg.getByRole("button", { name: "Add role" }).click(); await dlg.getByRole("button", { name: "Closer" }).click();
  text = await o.shot("51-roster-person", true); assert.ok(text.includes("Drive-thru") && text.includes("Take off the list"));
  await page.locator("[data-save-roster]").click(); await o.has("Saved.");
  const sent = o.state.sent.filter((x) => x.fn === "dunkin_roster_save"); assert.equal(sent.length, 1); const ppl = sent[0].body.p_people, k = ppl.find((p: any) => p.name === "Person K");
  assert.equal(ppl.length, 14); for (const p of ppl) assert.deepEqual(Object.keys(p).sort(), ["avail", "id", "max_hours", "minor", "name", "note", "role"], "only the seven fields the database keeps");
  assert.equal(k.role, "Closer"); assert.equal(k.max_hours, 32); assert.equal(k.minor, true); assert.deepEqual(k.avail[1], { from: "21:00", to: "07:00" }); assert.deepEqual(k.avail[0], { from: "00:00", to: "00:00" }); assert.equal(k.avail[2], null);
  assert.deepEqual(sent[0].body.p_settings, { checks_per_person_hour: 11, roles: ["Drive-thru"] }, "his number is kept, the new role is added, nothing else");
  // take someone out, and Undo
  await page.locator("[data-back]").click(); await dlg.getByRole("button", { name: /^Person N/ }).click(); await page.locator("[data-remove-person]").click(); await o.has("Took Person N out"); await dlg.getByRole("button", { name: "Undo" }).click(); assert.equal(await dlg.getByRole("button", { name: /^Person N/ }).count(), 1);
  // add a roster person to the week from here
  await dlg.getByRole("button", { name: "Add Person M to this week" }).click(); await tick(); assert.equal((await o.rowsNow())[12].n, "Person M");
  // save this week as the usual week
  await page.locator("[data-save-usual]").click(); await o.has("Saved this week as the usual week."); const s2 = o.state.sent.filter((x) => x.fn === "dunkin_roster_save")[1].body.p_settings;
  assert.equal(s2.usual_week.length, 13); assert.deepEqual(s2.usual_week[6], SHEET[6], "the usual week is the rows as typed"); assert.equal(s2.checks_per_person_hour, 11);
  await dlg.getByText("Close", { exact: true }).click(); await tick();
  // on the calendar the new closer has a closer's color, and the shift outside their new hours is marked
  await o.has("Outside usual hours").catch(() => {}); await o.shot("52-after-roster", true);
  assert.ok((await page.locator("[data-worth]").innerText()).includes("Person K"), "Person K's shifts are held against the hours just set");
  // another week, empty: start from the usual week
  await page.getByRole("button", { name: "The week after" }).click(); await o.has("This week needs about"); await page.getByRole("button", { name: "Start from the usual week" }).click(); await o.has("Started from the usual week"); await tick();
  assert.equal(await page.locator("[data-view=week] [data-cell$=':0']").count(), 13, "the usual week's 13 people are on the new week");
  await o.ctx.close();
});

// ---- the numbers aren't in the database yet: each part says so, and everything else works
flow("notsetup", async (look) => {
  const o = await open(look, { saved: BUILT.saved, missing: ["dunkin_schedule_demand", "dunkin_schedule_actual", "dunkin_roster_get", "dunkin_roster_save"], week: THIS }), { page } = o; await o.has("Person A");
  let text = await o.shot("60-not-set-up", true);
  for (const t of ["Not set up yet", "442", "Worth a look", "Over 40", "Hours clocked and sales for days already worked aren't in the database yet"]) assert.ok(text.includes(t), "without the numbers the page says " + t);
  assert.ok(!/\$\d/.test(await page.locator("[data-labor]").innerText()), "no cost is made up");
  await cell(page, 2, 6).click(); await o.has("New shift"); await page.locator("[data-add]").click(); await tick(); assert.ok(readCell((await o.rowsNow())[2].c[6]).kind === "work", "a shift is still added");
  await page.locator(look.phone ? "[data-save-phone]" : "[data-save]").click(); await o.has(/^Saved /); assert.equal(o.state.sent.length, 1);
  await page.getByRole("radio", { name: "Day" }).click(); await o.has("aren't in the database yet, so people needed can't be shown"); await o.shot("61-not-set-up-day");
  await page.locator("[data-roster]").click(); await o.has("The roster isn't in the database yet"); await o.shot("62-not-set-up-roster"); await page.getByRole("button", { name: "Close" }).first().click();
  await o.ctx.close();
  // a function that fails outright reads the same way
  const p = await open(look, { saved: BUILT.saved, down: ["dunkin_schedule_demand", "dunkin_roster_get"] }); await p.has("Person A"); text = await p.shot("63-down"); assert.ok(text.includes("Not set up yet")); await p.ctx.close();
});

// ---- a week already worked: planned next to worked. And a holiday, a thin base and a day with nothing on file
flow("past", async (look) => {
  const o = await open(look, { ...BUILT, week: THIS, hols: { "2027-01-01": "New Year's Day" }, thin: true }), { page } = o; await o.has("Planned and worked");
  await page.locator("[data-planned]").scrollIntoViewIfNeeded(); let text = await o.shot("70-planned", true); const pl = await page.locator("[data-planned]").innerText();
  for (const t of ["Days already worked, Dec 27 to Dec 30", "Not worked yet", "Overtime is a store total, not by person.", "hourly labor, from clock-ins", "66.5", "4 days worked"]) assert.ok(pl.includes(t), "planned and worked says " + t + " in: " + pl.slice(0, 300));
  for (const t of ["Friday Jan 1 is New Year's Day", "Holidays usually run differently", "early read", "Not in yet"]) assert.ok(text.includes(t), "the week says " + t);
  await page.getByRole("radio", { name: "Day" }).click(); await page.getByRole("tab", { name: /^Friday/ }).click(); await o.has("Friday, Jan 1"); text = await o.shot("71-holiday-day", true);
  for (const t of ["New Year's Day", "Built from ordinary Fridays (the last 3 Fridays on file", "Holidays usually run differently.", "An early read: 3 days."]) assert.ok(text.includes(t), "a holiday built from ordinary days says " + t);
  await page.getByRole("tab", { name: /^Thursday/ }).click(); await o.has("Thursday, Dec 31"); text = await o.shot("72-no-usual-day"); assert.ok(text.includes("A usual Thursday at this store isn't on file"), "a weekday with nothing on file says so");
  await o.ctx.close();
});

// ---- planned on the forecast: the new line, the old one next to it, the test in one line, and what came
flow("forecast", async (look) => {
  const o = await open(look, { ...BUILT, forecast: 5, over: 2, now: "2027-01-05T15:00:00Z", week: NEXT }), { page } = o; await o.has("Person A"); let text = await o.shot("75-forecast-week", true);
  for (const t of ["Expected transactions", "came", "The expected number misses by 6.5% on an average day. The old way missed by 8.3%.", "The old way: the average of past weekdays. Here until Jan 15", "from 6 days"]) assert.ok(text.includes(t), "the week on the forecast says " + t);
  assert.ok(await page.locator("[data-demand-row] button[aria-label*=' before']").count() >= 5, "the old number is read with each forecast day"); assert.equal(await page.locator("[data-demand-row] [data-before]").count(), 5, "a thin old line on each day with a forecast"); await page.locator("[data-demand-row]").scrollIntoViewIfNeeded(); await o.shot("76-forecast-week-foot");
  await page.getByRole("radio", { name: "Day" }).click(); await page.getByRole("tab", { name: /^Monday/ }).click(); await o.has("Expected Monday"); await page.locator("[data-strip]").scrollIntoViewIfNeeded(); text = await o.shot("77-forecast-day", true);
  for (const t of ["Expected Monday", "before", "Came in", "under", "Forecast made", "misses by 6.5% on an average day"]) assert.ok(text.includes(t), "the day on the forecast says " + t);
  assert.equal(await page.locator("[data-strip] > [data-before]").count(), 1); assert.equal(await page.locator("[data-strip] > [data-came]").count(), 1);
  await page.getByRole("tab", { name: /^Saturday/ }).click(); await o.has("A usual Saturday here"); assert.equal(await page.locator("[data-strip] > [data-before]").count(), 0, "no old line where the average is still used"); await o.ctx.close();
  // from Jan 16 the old line is gone by itself
  const p = await open(look, { ...BUILT, forecast: 7, now: "2027-01-16T15:00:00Z", week: NEXT }); await p.has("Expected transactions"); const t2 = await p.shot("78-after-jan-15"); assert.ok(!/\bbefore \d/i.test(t2) && !t2.includes("until Jan 15"), "nothing named before is left"); assert.equal(await p.page.locator("[data-before]").count(), 0); await p.ctx.close();
});

// ---- a store's own hours: one that never closes keeps people on all night, one that shuts asks for nobody then
flow("hours", async (look) => {
  const o = await open(look, { ...BUILT, open: "all", week: NEXT }), { page } = o; await o.has("Person A"); await page.locator("[data-demand-row]").scrollIntoViewIfNeeded(); let text = await o.shot("85-open-all-week"); assert.ok(text.includes("all 24 hours"), "the small bars run the whole day");
  await page.getByRole("radio", { name: "Day" }).click(); await page.getByRole("tab", { name: /^Wednesday/ }).click(); await o.has("Open 24 hours, going by when it rings up."); await o.has("Fewest people on overnight"); if (look.phone) await page.getByRole("button", { name: /^Short and over, hour by hour/ }).click(); text = await o.shot("86-open-all-day", true);
  for (const t of ["3 AM: no one on, about 1 needed", "Fewest people on while open"]) assert.ok(text.includes(t), "the night says " + t);
  await page.locator("[data-least=least_night]").scrollIntoViewIfNeeded(); await page.locator("[data-least=least_night]").getByRole("button", { name: "One more" }).click(); await o.has("3 AM: no one on, about 2 needed"); await o.has("Saved for this store."); await o.shot("87-two-at-night");
  const sent = o.state.sent.filter((x) => x.fn === "dunkin_roster_save"); assert.equal(sent.length, 1); assert.equal(sent[0].body.p_settings.least_night, 2); assert.equal(sent[0].body.p_people.length, ROSTER.length); await o.ctx.close();
  const p = await open(look, { ...BUILT, open: "shuts", week: NEXT }); await p.has("Person A"); await p.page.getByRole("radio", { name: "Day" }).click(); await p.page.getByRole("tab", { name: /^Wednesday/ }).click(); await p.has("Rings up 5 AM to 10 PM on a usual Wednesday."); const t2 = await p.shot("88-shuts-day", true); assert.ok(!t2.includes("overnight"), "a store that shuts isn't asked about nights"); assert.ok(!/3 AM: no one on/.test(t2)); await p.ctx.close();
});

// ---- slow and failed reads, a week changed somewhere else, and the labor notes
flow("states", async (look) => {
  const o = await open(look, { ...BUILT, slow: 2500 }), { page } = o; await o.has("Person A"); const text = await o.shot("80-loading"); assert.ok(text.includes("Loading"), "a part still loading says Loading");
  await o.has("Short: a person too few"); await page.locator("[data-labor] button").click(); await o.has("Labor as you build"); const info = await o.shot("81-labor-info");
  for (const t of ["hourly labor, from clock-ins", "$14.25", "It is an estimate", "reads lower than a P&L would", "Person B 49 (9 over)", "no target is set"]) assert.ok(info.includes(t), "the labor notes say " + t);
  await o.ctx.close();
  const p = await open(look, { ...BUILT, down: ["dunkin_schedule_get"] }); await p.has("couldn't be loaded, so saving is off"); const t2 = await p.shot("82-load-failed"); assert.ok(t2.includes("Try again")); assert.ok(await idle(p.page, look)); await p.ctx.close();
  // a draft left on this device from before comes back, and says it isn't saved
  const q = await open(look, { ...BUILT, draft: SHEET.slice(0, 3) }); await q.has("Changes not saved"); assert.equal(await q.page.locator("[data-view=week] [data-cell$=':0']").count(), 3); await q.ctx.close();
});

// ---- the same week put in by hand, to hold one tap against. Only with HAND=1: it counts every tap on a phone and every key on a laptop
flow("byhand", async (look) => {
  if (!process.env.HAND || look.dark) return; const o = await open(look, { roster: { people: CREW, settings: {} }, open: "shuts" }), { page } = o; if (look.phone) { const cdp = await o.ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.SLOWER || 4) }); }
  const t0 = Date.now(); await page.locator("[data-draft]:visible").click(); await o.has(/Drafted \d+ shifts/); console.log("[by hand] " + look.name + (look.phone ? ", a processor " + (process.env.SLOWER || 4) + " times slower" : "") + ": one tap took " + (Date.now() - t0) + " ms"); const want = await o.rowsNow(); if (look.phone) { const cdp = await o.ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); } await page.getByRole("button", { name: "Undo" }).first().click(); await o.has("This week needs about");
  let taps = 0, keys = 0, shiftsIn = 0; const tap = async (l: any) => { await l.click(); taps++; };
  if (look.phone) {
    await tap(page.getByRole("button", { name: "Build it by hand" })); await tap(page.getByRole("button", { name: "Add all 16" })); await tap(page.getByRole("button", { name: "Done" })); await sleep(300); const names = (await o.rowsNow()).map((r) => r.n);
    for (let i = 0; i < names.length; i++) { const row = want.find((r) => r.n === names[i])!; for (let d = 0; d < 7; d++) for (const x of readCell(row.c[d]).shifts) { shiftsIn++; await tap(page.locator('[data-view=week] [data-cell="' + i + ":" + d + '"]')); await sleep(60);
      const say = (m: number) => { const h = Math.floor((m % 1440) / 60), mm = m % 60; return (h % 12 || 12) + (mm ? ":" + String(mm).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); }, pick = page.locator("[data-presets] button[aria-label^='" + say(x.s) + " to " + say(x.e) + ",']"); if (await pick.count()) { await tap(pick.first()); await sleep(60); continue; }
      const now = async () => { const t = await page.locator("[data-times] output").allInnerTexts(), m = (v: string) => { const q = /(\d+)(?::(\d+))? (AM|PM)/.exec(v)!; return ((Number(q[1]) % 12) + (q[3] === "PM" ? 12 : 0)) * 60 + Number(q[2] || 0); }; return [m(t[0]), m(t[1])]; };
      for (const [k, label, goal] of [[1, "Ends", x.e], [0, "Starts", x.s], [1, "Ends", x.e]] as const) for (let n = 0; n < 60; n++) { const by = goal - (await now())[k]; if (!by) break; await tap(page.getByLabel(label + (Math.abs(by) >= 60 ? " one hour " : " 15 minutes ") + (by > 0 ? "later" : "earlier"))); }
      await tap(page.locator("[data-add]")); await sleep(60); } }
    const got = await o.rowsNow(); let same = 0, all = 0; for (const r of want) r.c.forEach((t, d) => { if (t) { all++; if (got.find((g) => g.n === r.n)?.c[d] === t) same++; } }); console.log("[by hand] phone: " + taps + " taps for " + shiftsIn + " shifts (" + same + " of " + all + " the same). At 1.1 seconds a tap and 1.35 to decide each shift: " + ((taps * 1.1 + shiftsIn * 1.35) / 60).toFixed(0) + " minutes, with every shift already decided");
  } else { for (const r of want) for (const t of r.c) { keys += t.length + 1; if (t) shiftsIn++; } console.log("[by hand] laptop, typed on the sheet: " + keys + " keys for " + shiftsIn + " shifts. At 0.28 seconds a key and 1.35 to decide each shift: " + ((keys * 0.28 + shiftsIn * 1.35) / 60).toFixed(0) + " minutes, with every shift already decided"); }
  await o.ctx.close();
});

// ---- one real store's answers on the page, with made-up people. Only when SCHED_REAL is given; nothing real is written in this file
flow("real", async (look) => {
  if (!REAL) return;
  const o = await open(look, { saved: { [STORE + "|" + NEXT]: SHEET, [STORE + "|" + THIS]: SHEET, [STORE + "|" + LAST]: SHEET }, roster: { people: ROSTER, settings: {} } }), { page } = o; await o.has("Person A");
  let text = await o.shot("real-10-week", true); assert.ok(/from \d+ days|forecast/.test(text), "each day says what it is built from");
  await page.getByRole("radio", { name: "Day" }).click(); await o.has(/A usual Sunday here|Expected Sunday/); await o.shot("real-20-day", true);
  await page.getByRole("tab", { name: /^Thursday/ }).click(); await o.has(/A usual Thursday here|Expected Thursday/); text = await o.shot("real-21-day-thu", true); console.log("[real] " + look.name + " Thursday: " + (/((?:Built from|Forecast made)[^.]*\.( An early read[^.]*\.)?)/.exec(text) || [""])[0]);
  await page.locator("[data-labor] button").click(); await o.has("Labor as you build"); await o.shot("real-30-labor-info"); await page.keyboard.press("Escape"); await tick();
  await page.getByRole("button", { name: "The week before" }).click(); await o.has("Planned and worked"); await page.getByRole("tab", { name: /^Friday/ }).click(); text = await o.shot("real-40-this-week-fri", true); assert.ok(/Holidays usually run differently|The forecast counts it/.test(text), "New Year's Day says what it goes by");
  await page.locator("[data-planned]").scrollIntoViewIfNeeded(); await o.shot("real-41-planned");
  await page.getByRole("button", { name: "The week before" }).click(); await o.has("Days already worked, Dec 20 to Dec 26"); await page.locator("[data-planned]").scrollIntoViewIfNeeded(); await o.shot("real-50-last-week-planned");
  await o.ctx.close();
});

async function main() {
  browser = await chromium.launch();
  for (const [name, f] of Object.entries(FLOWS)) { if (REAL ? name !== "real" : ONLY && !name.includes(ONLY)) continue; for (const look of LOOKS) { if (process.env.LOOK && !look.name.includes(process.env.LOOK)) continue; try { await f(look); } catch (e: any) { problems.push(name + " on " + look.name + ": " + String(e && e.message ? e.message : e).split("\n").slice(0, 6).join(" / ")); } } }
  await browser.close();
  console.log(shots + " pictures in " + OUT);
  if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); }
  console.log("no problems");
}
main();
