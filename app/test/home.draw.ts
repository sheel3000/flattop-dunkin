// Draws Home and the store page from the built app and checks what they show, on a phone and a laptop, light and dark.
// Nothing here reaches the real project or the real site: every request the page makes is answered in this file, from a
// folder of saved answers, one JSON file for each database function. No answers are kept in this repo. Point it at a folder
// you trust (answers read from the project by a member, kept outside the repo) or at made-up ones in the same shapes.
//
// The folder holds: dunkin_history.json, dunkin_me.json, dunkin_worth.json, donuts.json (dunkin_worth_more),
// dunkin_food_months.json, dunkin_food_stores.json and dunkin_food_<store>.json, dunkin_prices.json and
// dunkin_prices_<store>.json, kitchen.json (dunkin_orc_kitchen), dunkin_orc_store_months.json (every store; a store's page gets
// its own rows), dunkin_labor_time.json (labor over time, one answer for every stretch), dunkin_years_months_<store>.json (Crunchtime's months for a store's page) and dunkin_orc_month_order_type.json.
// A missing file reads as "did not load".
// It also checks the order of the reads: the short list first, the bills only on the screens that show them, and never two heavy reads (HEAVY, below) at once.
//
// With SAY=1 it also prints what each store page says under "Month by month" (real figures: keep that output out of the repo).
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/home.draw.ts <answers folder> <pictures folder> [store code ...]
// Needs Playwright with Chromium (npm i -g playwright). Writes one picture per state into the pictures folder.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/home-answers"), OUT = path.resolve(process.argv[3] || "/tmp/home-shots"), STORES = process.argv.slice(4), DIST = path.resolve(import.meta.dirname, "../dist");
const PROJECT = "aivtwfnbawtiprbtsgma", API = "https://" + PROJECT + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (name: string) => { const f = path.join(ANS, name + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };

/** Is the all-store food read switched on in the app (FOOD_ALL in worth.ts)? While it is off, the pages must say "Food cost is being prepared" and make no all-store food request */
const FOOD_ALL = !/export const FOOD_ALL = false/.test(fs.readFileSync(path.resolve(import.meta.dirname, "../src/dunkin/worth.ts"), "utf8")), PREP = "Food cost is being prepared";
const allFood = (asked: string[]) => asked.filter((a) => a.startsWith("dunkin_food") && !a.endsWith(":store"));
/** The heavy reads: the ones these pages ask that took more than about 0.2 seconds on the project (timed Jan 1, 2027: vendor prices 0.6 to 6.7 s, a store's
 *  Oracle months up to 2.3, labor over time 1, labor signs 0.65, the short list 0.25), plus food and the long lists, which are heavy for every store. A page may have
 *  one of these on its way at a time. The rest are answers kept ready or a few rows, all under 0.2 s here (insights, questions, reviews, one store's donut orders, kitchen times,
 *  Crunchtime months and order types), and may come in next to one. */
const HEAVY = ["dunkin_worth", "dunkin_worth_more", "dunkin_food", "dunkin_prices", "dunkin_labor_time", "dunkin_labor_signs", "dunkin_orc_store_months"];
type Look = { name: string; w: number; h: number; phone: boolean; dark: boolean };
const LOOKS: Look[] = [{ name: "phone-light", w: 390, h: 844, phone: true, dark: false }, { name: "phone-dark", w: 390, h: 844, phone: true, dark: true }, { name: "laptop-light", w: 1280, h: 800, phone: false, dark: false }, { name: "laptop-dark", w: 1280, h: 800, phone: false, dark: true }];
const problems: string[] = []; let shots = 0, browser: any;

/** Which saved answer a question gets. The day in the question picks a dated file when there is one (worth_1220.json) */
function answer(fn: string, body: any): unknown {
  const tag = body && body.p_day ? "_" + String(body.p_day).slice(5).replace("-", "") : "";
  if (fn === "dunkin_worth") return read("worth" + tag) || read("dunkin_worth");
  if (fn === "dunkin_worth_more") return body?.p_what === "donuts" ? read("donuts") : read("prices" + tag) || read("prices");
  if (fn === "dunkin_prices") return body?.p_store ? read("dunkin_prices_" + body.p_store) : read("dunkin_prices");
  if (fn === "dunkin_orc_kitchen") return read("kitchen");
  if (fn === "dunkin_food") return body?.p_store ? read("dunkin_food_" + body.p_store) : read("dunkin_food_" + body?.p_what) || read("dunkin_food");
  // Oracle's store months: the one saved answer holds every store; a store's own question gets only its rows, as the function gives it
  if (fn === "dunkin_orc_store_months") { const a = read(fn) as any; return a && body?.p_code ? { ...a, store: body.p_code, rows: (a.rows || []).filter((r: any[]) => r[0] === body.p_code) } : a; }
  // weather and holidays: weather_<first day>.json for every store, _<store> for one, _some for a state. No file: the pages show no weather
  if (fn === "dunkin_weather") return read("weather_" + body?.p_from + (!body?.p_codes ? "" : body.p_codes.length === 1 ? "_" + body.p_codes[0] : "_some"));
  if (fn === "dunkin_orc_month") return read("dunkin_orc_month_" + body?.p_kind);
  // Crunchtime's months for a store's page: dunkin_years_months_<store>.json
  if (fn === "dunkin_use") return read("dunkin_use" + (body?.p_store ? "_" + body.p_store : "")) || { allowed: true, none: true };   // no saved answer: the card is left out
  if (fn === "dunkin_years") return read("dunkin_years_" + body?.p_what + (body?.p_store ? "_" + body.p_store : ""));
  // manager clocks taken out of labor. No file: none
  if (fn === "dunkin_labor_clock") return read(fn) || { allowed: true, stores: [], days: [], group: null, question: null };
  // questions to ask: how many are open for Home, the whole list for a store's page. No file: none on file
  if (fn === "dunkin_questions") { const a = read(fn) as any, n = (x: string) => (a?.rows || []).filter((q: any) => !q.away && q.state === x).length; return body?.p_what === "count" ? { allowed: true, open: n("open"), asked: n("asked"), answered: n("answered") } : a || { allowed: true, rows: [], labor: {}, from: null, to: null }; }
  return (body?.p_what && read(fn + "_" + body.p_what + (body.p_store ? "_" + body.p_store : ""))) || read(fn);   // a question with parts has one file for each: dunkin_insights_list.json, dunkin_streaks_card.json
}
async function open(look: Look, hash: string) {
  const stray: string[] = [], errors: string[] = [], asked: string[] = []; const now: string[] = [], pairs = new Set<string>();
  const ctx = await browser.newContext({ viewport: { width: look.w, height: look.h }, deviceScaleFactor: look.phone ? 2 : 1, isMobile: look.phone, hasTouch: look.phone });
  const session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([key, v, dark]: string[]) => { try { if (!localStorage.getItem("drawn")) { localStorage.setItem(key, v); localStorage.setItem("ft-dark", dark); localStorage.setItem("drawn", "1"); } } catch { /* no storage */ } }, ["sb-" + PROJECT + "-auth-token", JSON.stringify(session), look.dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    if (u.origin === ORIGIN) {
      const file = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname);
      if (!file.startsWith(DIST) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
    }
    if (u.origin !== API) { stray.push(req.method() + " " + u.origin + u.pathname); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: "" });
    if (u.pathname.startsWith("/rest/v1/rpc/")) { let body: any = {}; try { body = JSON.parse(req.postData() || "{}"); } catch { /* no body */ } const fn = u.pathname.slice(13); /* the app's own first read (dunkin_history) is not counted: it is there before any page */ asked.push(fn + (body.p_what ? ":" + body.p_what : "") + (body.p_store ? ":store" : "")); if (HEAVY.includes(fn)) { if (now.length) pairs.add(now.concat(fn).join(" + ")); now.push(fn); } if (fn !== "dunkin_history") await sleep(180); if (HEAVY.includes(fn)) now.splice(now.indexOf(fn), 1); const a = answer(fn, body); return a == null ? json(404, { message: "not in the answers folder" }) : json(200, a); }
    if (u.pathname === "/auth/v1/user") return json(200, session.user);
    if (u.pathname === "/auth/v1/logout") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" }, body: "" });
    stray.push(req.method() + " " + u.pathname); return route.abort();
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e: Error) => errors.push(String(e.message)));
  page.on("console", (m: any) => { if (m.type() === "error" && !/Failed to load resource|net::ERR_FAILED|404/.test(m.text())) errors.push(m.text()); });
  await page.goto(ORIGIN + "/" + hash);
  /** One picture of the whole page, and the checks every state has to pass */
  const shot = async (name: string) => {
    await sleep(500);
    // the page scrolls inside #main: make the window as tall as what is in it, so the picture holds all of it
    const tall = await page.evaluate(() => { const m = document.getElementById("main"); return m ? m.scrollHeight + 140 : document.documentElement.scrollHeight; });
    await page.setViewportSize({ width: look.w, height: Math.min(12000, Math.max(look.h, tall)) }); await sleep(250);
    const file = name + "-" + look.name + ".png"; await page.screenshot({ path: path.join(OUT, file), fullPage: false }); shots++;
    const seen = await page.evaluate(() => { const past: string[] = [], W = window.innerWidth; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !(e.closest("[data-radix-scroll-area-viewport],.overflow-x-auto,.no-bar"))) past.push(e.tagName.toLowerCase() + "." + String((e as HTMLElement).className).slice(0, 40) + " +" + Math.round(r.right - W)); }); return { text: document.body.innerText, html: document.documentElement.outerHTML, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), room: W, theme: document.documentElement.dataset.theme, past: past.slice(0, 4) }; });
    await page.setViewportSize({ width: look.w, height: look.h });
    const bad = (t: string) => problems.push(file + ": " + t);
    if (seen.wide > seen.room) bad("scrolls sideways (" + seen.wide + " in " + seen.room + ")");
    if (seen.past.length) bad("runs past the right edge: " + seen.past.join(", "));
    if (/[\u2014\u2013]/.test(seen.text)) bad("a long dash on screen: " + (/.{0,30}[\u2014\u2013].{0,30}/.exec(seen.text) || [""])[0]);
    if (/\b(undefined|NaN|null|Infinity|\[object)\b/.test(seen.text)) bad("a raw value on screen: " + (/.{0,40}\b(undefined|NaN|null|Infinity|\[object)\b.{0,30}/.exec(seen.text) || [""])[0]);
    if (/sheel3000/i.test(seen.html)) bad("the repo owner's handle is in the page");
    if (/@[a-z0-9-]+\.(com|net|org)/i.test(seen.text.replace("person.a@example.test", ""))) bad("an email address on screen");
    if (seen.theme !== (look.dark ? "dark" : "light")) bad("wrong theme");
    if (errors.length) bad("page errors: " + errors.slice(0, 3).join(" | "));
    if (stray.length) bad("a request nothing answers: " + stray.slice(0, 3).join(", "));
    return seen.text;
  };
  const has = async (t: string | RegExp, ms = 12000) => { await page.getByText(t).first().waitFor({ state: "visible", timeout: ms }); };
  /** What is behind a card's "i": opened, read and closed again */
  const about = async (name: string | RegExp) => { await page.getByRole("button", { name: typeof name === "string" ? "About " + name : name }).first().click(); const box = page.locator("[data-info]"); await box.waitFor({ state: "visible", timeout: 5000 }); const t = await box.innerText(); await page.keyboard.press("Escape"); await box.waitFor({ state: "hidden", timeout: 5000 }); return t; };
  return { page, ctx, shot, has, about, asked, together: () => [...pairs] };
}
/** Food cost is what was bought, and the page says why: Crunchtime's weekly "counts" are book quantities, so nothing worked out from them is shown */
const BOOK = "Crunchtime's weekly counts are its own book quantities, not shelf counts, so food cost here is what was bought.";
/** No "used" food cost anywhere, whether the answer still carries it or hands it back empty */
const noUsed = (text: string, file: string) => { const m = /.{0,30}(Used first|Used, food|Used, |food and paper used|used more than 28%|after the stock counts|Bought, not used|two counts|stock counts).{0,30}/.exec(text); if (m) problems.push(file + ": still speaks of food used or of stock counts: " + m[0].replace(/\s+/g, " ")); };
const want = (text: string, file: string, all: (string | RegExp)[]) => { for (const t of all) if (!(typeof t === "string" ? text.includes(t) : t.test(text))) problems.push(file + ": missing on screen: " + t); };

async function run(look: Look) {
  // Home opens when the address names no page
  let o = await open(look, ""); await o.has("What changed"); await o.has("Stores that moved most"); await o.has(/Food cost, |Food cost/); await sleep(1200);
  let t = await o.shot("01-home");
  // the home screen reads the short list, then donuts, then the food months: never food by store or vendor prices, and never two heavy ones at once
  if (o.asked.some((a) => a.startsWith("dunkin_prices") || a === "dunkin_food:stores" || a === "dunkin_food:all")) problems.push("home " + look.name + ": read the bills before the list was opened: " + o.asked.join(", "));
  if (o.asked.indexOf("dunkin_worth") < 0 || (FOOD_ALL && o.asked.indexOf("dunkin_worth") > o.asked.indexOf("dunkin_food:months"))) problems.push("home " + look.name + ": the short list was not read first: " + o.asked.join(", "));
  if (!FOOD_ALL && allFood(o.asked).length) problems.push("home " + look.name + ": asked for all-store food while it is switched off: " + allFood(o.asked).join(", "));
  if (o.together().length) problems.push("home " + look.name + ": heavy reads at once: " + o.together().join("; "));
  want(t, "home " + look.name, ["Home", "What changed", "Worth a look", "Stores that moved most", "The same weekdays a year ago", FOOD_ALL ? "What was bought" : PREP]); noUsed(t, "home " + look.name);
  // the long text is one tap away, behind each card's "i"
  want(await o.about("What changed"), "home, about what changed " + look.name, ["on both sides", "364 days back"]); want(await o.about("Worth a look"), "home, about worth a look " + look.name, ["Not in this short list", "An upper limit is never called waste"]); if (FOOD_ALL) { const f = await o.about(/^About Food cost/); want(f, "home, about food " + look.name, [BOOK, "28%"]); noUsed(f, "home, about food " + look.name); }
  // a row opens to its math
  const first = o.page.locator("[data-look] button[aria-expanded]").first(); if (await first.count()) { await first.click(); await o.has("How this is worked out"); t = await o.shot("02-home-row-open"); want(t, "row " + look.name, ["How this is worked out"]); }
  await o.ctx.close();
  o = await open(look, "#/home/worth"); await o.has(/worth a look|Worth a look/); await o.has("Vendor prices stepped up"); await sleep(600); t = await o.shot("03-worth");
  if (!FOOD_ALL && allFood(o.asked).length) problems.push("worth " + look.name + ": asked for all-store food while it is switched off: " + allFood(o.asked).join(", "));
  // vendor prices are asked a part at a time, as the Prices page asks: never the heavy "all", and in this order
  { const pa = o.asked.filter((a) => a.startsWith("dunkin_prices")); if (pa.includes("dunkin_prices:all") || pa.join(",") !== "dunkin_prices:steps,dunkin_prices:basket,dunkin_prices:lists") problems.push("worth " + look.name + ": vendor prices were not asked as steps, basket, lists: " + pa.join(", ")); }
  if (o.together().length) problems.push("worth " + look.name + ": heavy reads at once: " + o.together().join("; ")); want(t, "worth " + look.name, [/Most dollars|most dollars|a week across the rows|Nothing over/]); noUsed(t, "worth " + look.name); await o.ctx.close();
  o = await open(look, "#/home/ranks"); await o.has("Every store, ranked"); await sleep(800); t = await o.shot("04-ranks"); want(t, "ranks " + look.name, ["Every store, ranked", "Middle store"]);
  for (const b of ["Labor share", "Overtime hours", "Food bought"]) { await o.page.getByRole("button", { name: b, exact: true }).first().click(); await sleep(b === "Food bought" ? 900 : 250); const rt = await o.shot("05-ranks-" + b.toLowerCase().replace(/ /g, "-")); if (b === "Food bought") { want(rt, "food rank " + look.name, FOOD_ALL ? ["Food bought"] : [PREP]); noUsed(rt, "food rank " + look.name); if (FOOD_ALL) want(await o.about("Every store, ranked"), "food rank, about " + look.name, [BOOK]); } }
  if (!FOOD_ALL && allFood(o.asked).length) problems.push("ranks " + look.name + ": asked for all-store food while it is switched off: " + allFood(o.asked).join(", "));
  await o.ctx.close();
  o = await open(look, "#/home/food"); await o.has(FOOD_ALL ? /By store|Not in yet/ : PREP); await sleep(600); t = await o.shot("06-food"); want(t, "food " + look.name, FOOD_ALL ? ["28%", "What was bought", /On food alone\s+\d+ of \d+/, /With paper counted\s+\d+ of \d+/] : [PREP]); noUsed(t, "food " + look.name); if (FOOD_ALL) { want(await o.about(/^About Food cost/), "food, about " + look.name, [BOOK]); want(await o.about("Stores over the line"), "food, about the line " + look.name, [/stores in view bought more than 28% of sales in food alone, and \d+ with paper counted/, "The owner has not yet said"]); }
  if (!FOOD_ALL && allFood(o.asked).length) problems.push("food " + look.name + ": asked for all-store food while it is switched off: " + allFood(o.asked).join(", "));
  await o.ctx.close();
  // one state, and a day further back: the same pages on fewer stores and on another day's answer
  o = await open(look, ""); await o.has("What changed"); await sleep(600);
  const view = o.page.getByRole("combobox", { name: "View as" }); if (await view.count()) { await view.click(); const opt = o.page.getByRole("option").nth(1); await opt.click(); await sleep(900); t = await o.shot("06b-home-one-state"); want(t, "one state " + look.name, ["What changed", "Pick All stores to see it"]); }
  const back = o.page.getByRole("button", { name: /Previous day|day before/i }).first(); if (await back.count()) { await back.click(); await sleep(1500); await o.shot("06c-home-day-before"); }
  await o.ctx.close();
  let n = 7;
  for (const code of STORES) { o = await open(look, "#/store/" + code); await o.has("Worth a look here"); await o.has(/Time on the kitchen screen/); await o.has("How people order"); await sleep(2600); if (o.together().length) problems.push("store " + code + " " + look.name + ": heavy reads at once: " + o.together().join("; ")); t = await o.shot(String(n++).padStart(2, "0") + "-store-" + code); want(t, "store " + code + " " + look.name, ["Sales", "Checks and average check", "Labor", "Food cost", "Vendor prices that stepped", "Cash, voids and comps", "Month by month", "How people order", "What was bought"]); noUsed(t, "store " + code + " " + look.name);
    want(await o.about("Month by month"), "store, about months " + code + " " + look.name, ["Sales and checks are Crunchtime's wherever it holds both years"]); want(await o.about("Labor against usual"), "store, about labor " + code + " " + look.name, ["Store totals only"]); { const f = await o.about(/^About Food cost/); want(f, "store, about food " + code + " " + look.name, [BOOK]); noUsed(f, "store, about food " + code + " " + look.name); } if (process.env.SAY) { const i = t.lastIndexOf("Month by month"), j = t.indexOf("How people order", i); console.log("  [" + look.name + " " + code + "] " + t.slice(i, j > i ? j : i + 900).replace(/\s*\n\s*/g, " / ")); } await o.ctx.close(); }
}

fs.mkdirSync(OUT, { recursive: true });
browser = await chromium.launch();
try { for (const look of LOOKS) await run(look); } finally { await browser.close(); }
console.log(shots + " pictures in " + OUT);
if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); }
console.log("no problems");
