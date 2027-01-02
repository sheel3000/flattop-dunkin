// Draws Labor, Buying and Donuts for a day, a week, a month and a range picked in the top bar, from the built app, and looks at each for what a person would trip over.
// Nothing reaches the real project: every request is answered from folders of saved answers (the first that has it), never kept in this repo: <function>__<from>_<to>.json for a stretch,
// <function>_<what>.json or <function>.json for the rest. A request with no saved answer is listed at the end.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/ops.draw.ts <answers folder[,another]> <pictures folder> <address> [<address> ...]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const DIRS = (process.argv[2] || "/tmp/ops-answers").split(",").map((d) => path.resolve(d)), OUT = path.resolve(process.argv[3] || "/tmp/ops-shots"), AT = process.argv.slice(4), DIST = path.resolve(import.meta.dirname, "../dist"), WIDE = (process.env.LOOKS || "390,1280,390d,1280d").split(",");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const file = (n: string) => { for (const d of DIRS) { const f = path.join(d, n + ".json"); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8")); } return null; }, problems: string[] = [], asked = new Set<string>(); let shots = 0;
const answer = (fn: string, b: any) => { const at = b.p_from ? "__" + b.p_from + "_" + b.p_to : "", what = b.p_what || b.p_grain ? "_" + (b.p_what || b.p_grain) : "", who = b.p_store ? "_" + b.p_store : ""; const a = (at && who && file(fn + who + at)) || (at && !(who && fn === "dunkin_donut_money") && file(fn + at)) || (!/_between$/.test(fn) && (file(fn + what + who) || file(fn + what) || file(fn))); if (!a) asked.add(fn + what + who + at); return a; };
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const look of WIDE) {
  const w = parseInt(look), dark = look.endsWith("d"), phone = w < 700, name = w + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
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
  for (const a of AT) {
    await page.goto("about:blank"); await page.goto(ORIGIN + "/#/" + a); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await page.waitForFunction(() => !document.querySelector("#main .animate-pulse"), undefined, { timeout: 8000 }).catch(() => problems.push(a + " " + name + ": still loading after 8 seconds")); await sleep(250);
    const tall = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 0) + 130); await page.setViewportSize({ width: w, height: Math.max(phone ? 844 : 800, Math.min(9000, tall)) }); await sleep(300); await page.screenshot({ path: path.join(OUT, a.replace(/[/?=&]/g, "-") + "-" + name + ".png") }); shots++;
    const x = await page.evaluate(() => { const W = innerWidth, past: string[] = [], clip: string[] = []; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto")) past.push(e.tagName + " " + (e.textContent || "").slice(0, 30)); });
      document.querySelectorAll("#main svg text").forEach((e) => { const r = e.getBoundingClientRect(), s = (e as SVGElement).ownerSVGElement!.getBoundingClientRect(); if (r.width && (r.left < s.left - 1.5 || r.right > s.right + 1.5)) clip.push(e.textContent || ""); }); return { wide: document.documentElement.scrollWidth, W, past: past.slice(0, 3), clip: clip.slice(0, 3), t: document.getElementById("main")!.innerText, err: !!document.querySelector("#main [role=alert]") }; });
    const bad = (t: string) => problems.push(a + " " + name + ": " + t); if (x.wide > x.W) bad("scrolls sideways"); if (x.past.length) bad("past the edge: " + x.past.join(" | ")); if (x.clip.length) bad("words cut off in a picture: " + x.clip.join(" | ")); if (x.err) bad("shows an error"); if (/couldn't be drawn/.test(x.t)) bad("couldn't be drawn: " + x.t.slice(0, 200)); if (/[\u2014]/.test(x.t)) bad("a long dash: " + /.{0,25}\u2014.{0,25}/.exec(x.t)?.[0]);
    if (/\b(undefined|NaN|null|Infinity|Invalid Date|\[object)\b/.test(x.t)) bad("a raw value: " + /.{0,30}\b(undefined|NaN|null|Infinity|Invalid Date|\[object)\b.{0,20}/.exec(x.t)?.[0]);
    await page.setViewportSize({ width: w, height: phone ? 844 : 800 });
  }
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (asked.size) console.log("no saved answer for: " + [...asked].slice(0, 40).join(", ")); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
