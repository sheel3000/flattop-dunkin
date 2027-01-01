// Streaks on Home, Stores > Streaks and a store's page: does it fit, does a week box answer a tap, and how it looks on a phone and a laptop, light and dark.
// Nothing reaches the real project: every request is answered from a folder of saved answers, never kept in this repo (<function>_<what>_<store>.json).
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/streaks.draw.ts <answers folder> <pictures folder> <a store down for weeks> <a new store>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [ANS, OUT, OLD, NEW] = [path.resolve(process.argv[2]), path.resolve(process.argv[3]), process.argv[4], process.argv[5]], DIST = path.resolve(import.meta.dirname, "../dist");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const file = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0, checks = 0;
const answer = (fn: string, b: any) => { const who = b.p_code || b.p_store ? "_" + (b.p_code || b.p_store) : "", what = b.p_what || b.p_grain ? "_" + (b.p_what || b.p_grain) : ""; return file(fn + what + who) || (fn === "dunkin_streaks" ? null : file(fn + who) || file(fn + what) || file(fn)); };
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, dark] of [[390, false], [1280, false], [390, true], [1280, true], [320, false], [768, false]] as [number, boolean][]) {
  const phone = w < 1024, name = w + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 800 }, deviceScaleFactor: w < 700 ? 2 : 1, isMobile: w < 700, hasTouch: phone });
  const session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T00:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.addInitScript("window.__name = (f) => f");
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), C = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: C, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: C, body: JSON.stringify(session.user) });
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), a = fn === "dunkin_me" ? { allowed: true, role: "owner" } : answer(fn, JSON.parse(req.postData() || "{}"));
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: C, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(); page.on("pageerror", (e: Error) => { if (!/localStorage/.test(e.message)) problems.push(name + " page error: " + e.message); });
  const ok = (is: boolean, t: string) => { checks++; if (!is) problems.push(name + ": " + t); };
  const at = async (hash: string, wait: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator(wait).first().waitFor({ timeout: 15000 }).catch(async (e: Error) => { await page.screenshot({ path: path.join(OUT, "stuck-" + name + ".png") }); throw e; }); await sleep(500); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById("main")!.scrollWidth <= document.getElementById("main")!.clientWidth), hash + " is wider than the screen"); };
  const card = async (sel: string, n: string) => { const e = page.locator(sel).first(); await e.scrollIntoViewIfNeeded(); await sleep(200); await e.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; };
  const whole = async (n: string) => { const h = await page.evaluate(() => document.getElementById("main")!.scrollHeight + 130); await page.setViewportSize({ width: w, height: Math.min(7000, Math.max(800, h)) }); await sleep(300); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; await page.setViewportSize({ width: w, height: w < 700 ? 844 : 800 }); };
  await at("#/home", "[data-streaks]"); await card("[data-streaks]", "home"); ok(await page.locator("[data-slip]").count() === 1, "Home has no slipping line"); await card("[data-slip]", "home-slip");
  await at("#/stores/streaks", "table"); await whole("tab"); ok((await page.locator("[data-g]").count()) === 52, "not 52 boxes"); ok((await page.locator("nav[aria-label=Sections] button").count()) === 5, "not five tabs");
  await page.getByRole("tab", { name: "Months" }).or(page.getByRole("button", { name: "Months", exact: true })).or(page.getByRole("radio", { name: "Months" })).first().click(); await sleep(250); ok((await page.locator("[data-g]").count()) === 12, "not 12 months"); await page.screenshot({ path: path.join(OUT, "tab-months-" + name + ".png") }); shots++;
  await at("#/store/" + OLD, "[data-store-streak] [data-g]"); await card("[data-store-streak]", "store"); const box = page.locator("[data-store-streak] [data-g]").nth(44); await box.scrollIntoViewIfNeeded(); if (phone) await box.tap(); else await box.hover(); await sleep(250); ok(await page.locator("[data-hover-card]").count() === 1, "a week box says nothing"); ok((await page.locator("[data-hover-card]").innerText()).startsWith("Week of "), "the card isn't about a week"); await page.screenshot({ path: path.join(OUT, "store-week-" + name + ".png") }); shots++;
  await at("#/store/" + NEW, "h2:text-is('Streak')"); await page.getByText("No year ago yet").first().waitFor({ timeout: 8000 }); await card("section:has(h2:text-is('Streak'))", "store-new");
  await ctx.close();
}
await browser.close(); console.log(checks + " checks, " + shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
