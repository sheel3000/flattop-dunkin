// Draws the Schedule page from the built app and checks what it does, on a phone and on laptops, light and dark.
// Nothing here reaches the real project or the real site: every request the page makes is answered in this file, from a made-up store
// with made-up people (Person A, Person B). The answers have exactly the shapes the database functions give.
// To draw against real store numbers instead, point SCHED_REAL at a folder holding demand.json and actual.json (kept outside the repo);
// the people stay made up either way.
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
function actualFor(week: string) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => d < NOW.slice(0, 10)).map((day, i) => ({ day, clocked_hours: [66.5, 71.25, 69, 70.75, 73.5, 78, 72][i], overtime_hours: [0, 0, 1.5, 0, 2.25, 6, 0][i], cost: [948, 1015, 990, 1008, 1060, 1142, 1026][i], net: [4810.2, 5180.4, 5302, 5365.75, 5240.1, 5822.6, 5460][i], checks: i === 2 ? null : [570, 612, 0, 640, 618, 690, 648][i] }));
  return { allowed: true, store: STORE, week, days };
}
const real = (name: string) => { if (!REAL) return null; const f = path.join(REAL, name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };

type Look = { name: string; w: number; h: number; phone: boolean; dark: boolean };
const LOOKS: Look[] = [{ name: "phone-light", w: 390, h: 844, phone: true, dark: false }, { name: "phone-dark", w: 390, h: 844, phone: true, dark: true }, { name: "laptop-light", w: 1280, h: 800, phone: false, dark: false }, { name: "laptop-dark", w: 1280, h: 800, phone: false, dark: true }, { name: "wide-light", w: 1440, h: 900, phone: false, dark: false }];
type How = { /** weeks already saved: "store|week" to rows */ saved?: Record<string, Row[]>; roster?: { people: Person[]; settings: any } | null; /** which functions are not in the database */ missing?: string[]; /** which fail outright */ down?: string[]; week?: string; view?: string; hols?: Record<string, string>; thin?: boolean; slow?: number; draft?: Row[] };
let browser: any, shots = 0; const problems: string[] = [];

async function open(look: Look, how: How = {}) {
  const saved: Record<string, { rows: Row[]; at: string }> = Object.fromEntries(Object.entries(how.saved || {}).map(([k, rows]) => [k, { rows, at: "2026-12-30T21:14:00Z" }]));
  let roster = how.roster === null ? { people: [] as Person[], settings: {} as any, updated_at: null as string | null } : { people: how.roster?.people || [], settings: how.roster?.settings || {}, updated_at: how.roster ? "2026-12-29T18:00:00Z" : null };
  const state = { saved, sent: [] as { fn: string; body: any }[], stray: [] as string[], get roster() { return roster; } };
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
    if (fn === "dunkin_me") return json(200, { allowed: true, role: "owner" });
    if (fn === "dunkin_schedule_get") { const s = saved[a.p_store + "|" + a.p_week]; return json(200, { allowed: true, saved: !!s, rows: s ? s.rows : [], updated_at: s ? s.at : null }); }
    if (fn === "dunkin_schedule_list") return json(200, { allowed: true, weeks: Object.keys(saved).filter((k) => k.startsWith(a.p_store + "|")).map((k) => ({ week: k.split("|")[1], people: saved[k].rows.length, updated_at: saved[k].at })) });
    if (fn === "dunkin_schedule_save") { state.sent.push({ fn, body: a }); saved[a.p_store + "|" + a.p_week] = { rows: a.p_rows, at: "2026-12-31T15:0" + (state.sent.length % 10) + ":00Z" }; return json(200, { allowed: true, saved: true, updated_at: saved[a.p_store + "|" + a.p_week].at }); }
    if (fn === "dunkin_schedule_demand") return json(200, a.p_store === STORE ? real("demand.json") || demandFor(a.p_week, how.hols, how.thin) : { allowed: true, store: a.p_store, week: a.p_week, days: [], last_year: [], rate: null, usual: null });
    if (fn === "dunkin_schedule_actual") return json(200, a.p_store === STORE ? (a.p_week < NOW.slice(0, 10) && real("actual.json")) || actualFor(a.p_week) : { allowed: true, store: a.p_store, week: a.p_week, days: [] });
    if (fn === "dunkin_roster_get") return json(200, { allowed: true, store: a.p_store, ...(a.p_store === STORE ? roster : { people: [], settings: {}, updated_at: null }) });
    if (fn === "dunkin_roster_save") { state.sent.push({ fn, body: a });
      // the same refusals the database makes: only the seven fields on a person, only the three settings
      const okP = Array.isArray(a.p_people) && a.p_people.every((p: any) => Object.keys(p).every((k) => ["id", "name", "role", "max_hours", "minor", "avail", "note"].includes(k)) && typeof p.id === "string" && p.id && !/\s/.test(p.id) && typeof p.name === "string" && p.name.trim() && p.name.length < 80 && (p.avail == null || (Array.isArray(p.avail) && p.avail.length === 7 && p.avail.every((w: any) => w == null || (/^([01]\d|2[0-3]):[0-5]\d$/.test(w.from) && (/^([01]\d|2[0-3]):[0-5]\d$/.test(w.to) || w.to === "24:00")))))) && new Set(a.p_people.map((p: any) => p.id)).size === a.p_people.length;
      if (!okP) return json(200, { allowed: true, saved: false, why: "people" });
      const s = a.p_settings, okS = s && typeof s === "object" && Object.keys(s).every((k) => ["checks_per_person_hour", "roles", "usual_week"].includes(k)) && (s.checks_per_person_hour == null || (typeof s.checks_per_person_hour === "number" && s.checks_per_person_hour > 0 && s.checks_per_person_hour <= 1000));
      if (!okS) return json(200, { allowed: true, saved: false, why: "settings" });
      roster = { people: a.p_people, settings: s, updated_at: "2026-12-31T15:05:00Z" }; return json(200, { allowed: true, saved: true, people: a.p_people.length, updated_at: roster.updated_at }); }
    state.stray.push("rpc " + fn); return json(404, { code: "PGRST202", message: "not drawn here" });
  });
  const page = await ctx.newPage(), errors: string[] = [];
  await page.clock.setFixedTime(new Date(NOW));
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
    if (seen.wide > seen.room) bad("scrolls sideways (" + seen.wide + " in " + seen.room + ")");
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
  await page.getByRole("radio", { name: "Day" }).click(); await o.has("Thin hours"); text = await o.shot("20-day", true);
  for (const t of ["Transactions one person handles in an hour", "Built from the last 6", "Needed", "On"]) assert.ok(text.includes(t), "day view says " + t);
  await page.getByRole("radio", { name: "Sheet" }).click(); await o.has("What you type is what is saved").catch(() => o.has("box wasn't read")); await o.shot("30-sheet", true);
  await page.getByRole("radio", { name: "Print" }).click(); await o.has("One landscape page"); await o.shot("40-print");
  await o.ctx.close();
});

async function main() {
  browser = await chromium.launch();
  for (const [name, f] of Object.entries(FLOWS)) { if (ONLY && !name.includes(ONLY)) continue; for (const look of LOOKS) { if (process.env.LOOK && !look.name.includes(process.env.LOOK)) continue; try { await f(look); } catch (e: any) { problems.push(name + " on " + look.name + ": " + String(e && e.message ? e.message : e).split("\n").slice(0, 6).join(" / ")); } } }
  await browser.close();
  console.log(shots + " pictures in " + OUT);
  if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); }
  console.log("no problems");
}
main();
