// Draws the days ahead from the built app: the card on Home, Home > Next 7 days, a store's page, the stores' list and the line in Worth a look, and the same pages with no forecast at all.
// Nothing reaches the real project: every request is answered from a folder of saved answers, never kept in this repo: <function>.json, weather_<first day>[_<store>].json, and for the forecast
// fc_ahead[_<store>].json, fc_came[_<store>].json, fc_stores.json and fc_good.json.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/forecast.draw.ts <answers folder> <pictures folder> <store code>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/forecast-answers"), OUT = path.resolve(process.argv[3] || "/tmp/forecast-shots"), STORE = process.argv[4], DIST = path.resolve(import.meta.dirname, "../dist");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0;
const answer = (fn: string, b: any, none: boolean) => {
  const one = b.p_codes?.length === 1 ? "_" + b.p_codes[0] : "", at = b.p_from ? "__" + b.p_from + "_" + b.p_to : "", what = b.p_what ? "_" + b.p_what : b.p_kind ? "_" + b.p_kind : "", who = b.p_store || b.p_code ? "_" + (b.p_store || b.p_code) : one;
  if (fn === "dunkin_me") return { allowed: true, role: "owner" };
  if (fn === "dunkin_forecast") return none ? null : read("fc_" + b.p_what + one);
  if (fn === "dunkin_weather") return read("weather_" + b.p_from + one);
  return read(fn + what + who + at) || read(fn + what + who) || (fn.startsWith("dunkin_period") ? null : read(fn + who) || read(fn));
};
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const none of [false, true]) for (const [w, dark] of (none ? [[390, false]] : [[390, false], [1280, false], [390, true], [1280, true], [320, false]]) as [number, boolean][]) {
  const phone = w < 700, name = (none ? "none-" : "") + w + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "someone@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), C = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: C, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: C, body: JSON.stringify(session.user) });
    const a = answer(u.pathname.replace("/rest/v1/rpc/", ""), JSON.parse(req.postData() || "{}"), none);
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: C, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(), bad = (t: string) => problems.push(name + ": " + t); page.on("pageerror", (e: Error) => { if (!/localStorage/.test(e.message)) bad("page error " + e.message); });
  const at = async (hash: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator("#main h1").first().waitFor({ timeout: 20000 }); await sleep(900); };
  const look = async (n: string, el: string) => { const box = page.locator(el).first(); if (!(await box.waitFor({ timeout: 12000 }).then(() => true, () => false))) return bad("no " + n); await box.scrollIntoViewIfNeeded(); await sleep(350);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) bad(n + " scrolls sideways"); const t = await box.innerText(); if (/NaN|undefined|null|Infinity|\u2014/.test(t)) bad(n + " says " + /.{0,30}(NaN|undefined|null|Infinity|\u2014).{0,30}/.exec(t)![0]); await box.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; };
  if (none) { await at("#/home"); await sleep(1500); if (await page.locator("[data-ahead],[data-surprise]").count()) bad("a forecast card with no forecast"); await at("#/home/ahead"); await at("#/store/" + STORE); await look("store-weather", "[data-store-weather]"); await ctx.close(); continue; }
  await at("#/home"); await look("home", "[data-ahead]"); await look("surprise", "[data-surprise]");
  { const c = page.locator('[data-ahead] [data-chart="x"]').first(), b = (await c.locator("[data-i]").nth(1).boundingBox())!; await c.scrollIntoViewIfNeeded(); const q = (await c.locator("[data-i]").nth(1).boundingBox()) || b; if (phone) await page.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2); else await page.mouse.move(q.x + q.width / 2, q.y + 6); await sleep(250); await page.screenshot({ path: path.join(OUT, "card-" + name + ".png") }); shots++; }
  await at("#/home/ahead"); await look("days", "[data-ahead-days]"); await page.getByText("14 days", { exact: true }).first().click(); await look("days14", "[data-ahead-days]"); await look("stores", "[data-stores-ahead]"); await look("came", "[data-came]"); await look("good", "[data-good]");
  await at("#/store/" + STORE); await look("store", "[data-store-ahead]");
  await at("#/home/ahead?when=2026-12"); await look("month-picked", "[data-ahead-days]");
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
