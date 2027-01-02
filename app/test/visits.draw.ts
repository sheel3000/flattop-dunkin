// Where visits and same stores show: does every page draw with the better count, and are stores still settling said, on a phone and a laptop, light and dark.
// Nothing reaches the real project: every request is answered from a folder of saved answers, never kept in this repo (<function>.json, or <function>_<word>.json for one of its words).
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/visits.draw.ts <pictures folder> <a store still settling> <an older store> <answers folder> [more answers folders]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [OUT, NEW, OLD, ...ANS] = [path.resolve(process.argv[2]), process.argv[3], process.argv[4], ...process.argv.slice(5).map((x) => path.resolve(x))], DIST = path.resolve(import.meta.dirname, "../dist");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const problems: string[] = [], missing = new Set<string>(); let shots = 0, checks = 0;
const file = (n: string) => { for (const d of ANS) { const f = path.join(d, n + ".json"); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8")); } return null; };
const answer = (fn: string, b: any) => { const one = b.p_store || b.p_code || (Array.isArray(b.p_codes) && b.p_codes.length === 1 ? b.p_codes[0] : ""), word = b.p_what || b.p_tab || b.p_grain || b.p_kind || "", days = b.p_from ? b.p_from + "_" + b.p_to : ""; for (const n of [[fn, word, one, days], [fn, word, one], [fn, word, days], ...(word ? [] : [[fn, one]]), [fn, word], ...(word ? [] : [[fn, days]]), ...(one || word ? [] : [[fn]])]) { const a = file(n.filter(Boolean).join("_")); if (a) return a; } missing.add(fn + " " + JSON.stringify(b)); return null; };
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
const LOOKS: [string, string, string][] = [["home", "#/home", "[data-tag]:text-is('Checks counted better since Jan 2, 2027')"], ["home-month", "#/home?when=2026-12", "[data-period-table]"], ["store-settling-month", "#/store/" + NEW + "?when=2026-12", "[data-period-table]"], ["streaks", "#/stores/streaks", "[data-settling]"], ["years", "#/stores/years", "[data-settling]"], ["stores", "#/stores", "h2:text-is('Every store')"], ["drivers", "#/money/check", "h2:text-is('Why checks are counted a better way')"], ["store-settling", "#/store/" + NEW, "[data-tag]:text-is('Still settling')"], ["store", "#/store/" + OLD, "[data-store-streak] [data-g]"]];
for (const [w, dark] of [[390, false], [1280, false], [390, true], [1280, true]] as [number, boolean][]) {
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
  for (const [n, hash, wait] of LOOKS) {
    await page.setViewportSize({ width: w, height: w < 700 ? 844 : 800 }); await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); checks++;
    await page.locator(wait).first().waitFor({ timeout: 9000 }).catch(() => problems.push(name + " " + n + ": never showed " + wait)); await sleep(700);
    const broke = await page.getByText("This page couldn't be drawn").count(); checks++; if (broke) problems.push(name + " " + n + ": " + await page.locator("#main").innerText());
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); checks++; if (wide > 1) problems.push(name + " " + n + ": runs " + wide + "px past the side");
    const h = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 800) + 130); await page.setViewportSize({ width: w, height: Math.min(7000, Math.max(800, h)) }); await sleep(350); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++;
  }
  await ctx.close();
}
await browser.close(); if (missing.size) console.log(missing.size + " answers not saved:\n" + [...missing].join("\n"));
console.log(checks + " checks, " + shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
