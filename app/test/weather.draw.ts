// Draws the weather and holiday pieces from the built app: the line on Home and Today, a chart's card on a snow day, a store's week ahead, and the effects on Stores > Years.
// Nothing reaches the real project: every request is answered here from a folder of saved answers (<function>.json), never kept in this repo. Needs dunkin_history.json, dunkin_worth.json,
// dunkin_weather_effects.json and weather_<first day>[_<store>].json. It also makes one day of every answer a snow day, to see the words, and runs once with no weather at all: the pages must then look as they did.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/weather.draw.ts <answers folder> <pictures folder> <store code>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/weather-answers"), OUT = path.resolve(process.argv[3] || "/tmp/weather-shots"), STORE = process.argv[4], DIST = path.resolve(import.meta.dirname, "../dist");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0;
const latest = (read("dunkin_history").days as [string][]).at(-1)![0];
type Mode = "real" | "snow" | "none";
function weather(body: any, mode: Mode) {
  if (mode === "none") return null; const one = body.p_codes?.length === 1, a = read("weather_" + body.p_from + (!body.p_codes ? "" : one ? "_" + body.p_codes[0] : "_some")); if (!a || mode === "real") return a;
  const n = one ? 1 : 101, on = one ? 1 : 31; return { ...a, days: a.days.map((d: any) => d.day === latest ? { ...d, n, snow: [on, 4, 4], hi: 29, lo: 17 } : d.ahead && d.day.endsWith("-04") ? { ...d, snow: [one ? 1 : n, 1, one ? 1 : 3.2] } : d.ahead && d.day.endsWith("-06") ? { ...d, cold: on, lo: -4, hi: 12 } : d) };
}
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const mode of ["real", "snow", "none"] as Mode[]) for (const [w, dark] of [[390, false], [1280, false], [390, true], [1280, true]] as [number, boolean][]) {
  const phone = w < 700, name = mode + "-" + (phone ? "phone" : "laptop") + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: H, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: H, body: JSON.stringify(session.user) });
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), body = JSON.parse(req.postData() || "{}");
    const a = fn === "dunkin_me" ? { allowed: true, role: "owner" } : fn === "dunkin_weather" ? weather(body, mode) : fn === "dunkin_weather_effects" && mode === "none" ? null : fn === "dunkin_worth_more" ? read("donuts") : fn === "dunkin_food" ? read("dunkin_food_" + (body.p_store || body.p_what)) : fn === "dunkin_prices" && body.p_store ? read("dunkin_prices_" + body.p_store) : read(fn);
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: H, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(), bad = (t: string) => problems.push(name + ": " + t); page.on("pageerror", (e: Error) => bad("page error " + e.message));
  const at = async (hash: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await sleep(900); };
  const look = async (n: string, el?: string) => { const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); if (wide) bad(n + " scrolls sideways"); const box = el ? page.locator(el).first() : null; if (box) { await box.scrollIntoViewIfNeeded(); await sleep(150); const t = await box.innerText(); if (/[\u2014\u2013]|undefined|NaN|null/.test(t)) bad(n + " a long dash or a raw value"); if (/because|due to|caused/i.test(t)) bad(n + " claims a cause"); const cut = await box.evaluate((e: Element) => [...e.querySelectorAll("*")].some((x) => x.getBoundingClientRect().right > innerWidth + 1)); if (cut) bad(n + " runs past the edge"); } await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; };
  await at("#/today"); if (mode === "none") { if (await page.locator("[data-weather-line]").count()) bad("a weather line with no weather"); await look("today"); await at("#/home"); await page.getByText("What changed").first().waitFor(); await sleep(800); if (await page.locator("[data-weather-line],[data-day-reasons]").count()) bad("Home shows weather with none on file"); await ctx.close(); continue; }
  await page.locator("[data-weather-line]").waitFor({ timeout: 8000 }).catch(() => bad("no line on Today")); await look("today", "[data-weather-line]");
  if (mode === "snow" && !(await page.locator("[data-weather-line]").innerText()).includes("Snow, 4 in., at 31 stores")) bad("the snow line doesn't read as it should");
  { const c = page.locator('#main [data-chart="x"]').first(); await c.scrollIntoViewIfNeeded(); const b = (await c.locator("[data-i]").last().boundingBox())!; if (phone) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else { await page.mouse.move(b.x + b.width / 2, b.y + 4); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); } await sleep(300); const t = await page.locator("[data-hover-card]").innerText().catch(() => ""); if (mode === "snow" ? !/Snow, 4 in\./.test(t) : !/New Year's Eve|[A-Z]/.test(t)) bad("the day's card has no weather: " + t.replace(/\s+/g, " ")); await look("today-card"); }
  await at("#/home"); await page.locator("[data-weather-line]").waitFor({ timeout: 8000 }).catch(() => bad("no line on Home")); await look("home", "[data-weather-line]");
  await at("#/store/" + STORE); await page.locator("[data-store-weather]").waitFor({ timeout: 9000 }).catch(() => bad("no week ahead")); await look("store", "[data-store-weather]");
  await at("#/stores/years"); await page.locator("[data-weather-effects]").waitFor({ timeout: 9000 }).catch(() => bad("no effects")); await look("years", "[data-weather-effects]"); if (mode === "real") await page.locator("[data-weather-effects]").screenshot({ path: path.join(OUT, "effects-" + name + ".png") });
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
