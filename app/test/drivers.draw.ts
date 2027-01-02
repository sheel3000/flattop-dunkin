// Draws Find money > What drives sales from the built app: its three parts, a phone and a laptop, light and dark, with the switches, an answer that isn't there, and one that fails.
// Nothing reaches the real project: every request is answered from a folder of saved answers, never kept in this repo: dunkin_history.json and dunkin_drivers__check, __speed and __night.json.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/drivers.draw.ts <answers folder> <pictures folder>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/drivers-answers"), OUT = path.resolve(process.argv[3] || "/tmp/drivers-shots"), DIST = path.resolve(import.meta.dirname, "../dist"), ONLY = process.env.ONLY || "";
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0, mode = "";
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, phone, dark] of [[390, true, false], [1280, false, false], [390, true, true], [1280, false, true], [360, true, false]] as [number, boolean, boolean][]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, json = (a: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", headers: H, body: JSON.stringify(a) });
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: H, body: "" });
    if (u.pathname === "/auth/v1/user") return json(session.user);
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), b = JSON.parse(req.postData() || "{}");
    if (fn === "dunkin_drivers") return mode === "fail" ? json({ message: "no" }, 500) : mode === "none" ? json({ allowed: true, none: true }) : mode === "wait" ? undefined : json(read("dunkin_drivers__" + b.p_what) || { allowed: true, none: true });
    if (fn === "dunkin_questions") return json(read(fn) || { allowed: true, rows: [], labor: {}, open: 0, asked: 0 });
    const a = read(fn); return json(a || { message: "no saved answer" }, a ? 200 : 404);
  });
  const page = await ctx.newPage(), name = w + (dark ? "-dark" : "-light"); page.on("pageerror", (e: Error) => problems.push(name + " page error: " + e.message));
  const at = async (hash: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await sleep(600); };
  const shot = async (n: string) => {
    await sleep(300); const tall = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 0) + 130); await page.setViewportSize({ width: w, height: Math.max(phone ? 844 : 800, Math.min(12000, tall)) }); await sleep(300); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++;
    const x = await page.evaluate(() => { const W = innerWidth, past: string[] = [], clip: string[] = []; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto")) past.push(e.tagName + " " + (e.textContent || "").slice(0, 30)); }); document.querySelectorAll("#main svg text").forEach((e) => { const r = e.getBoundingClientRect(), s = (e as SVGElement).ownerSVGElement!.getBoundingClientRect(); if (r.width && (r.left < s.left - 1.5 || r.right > s.right + 1.5)) clip.push(e.textContent || ""); }); return { t: document.body.innerText, wide: document.documentElement.scrollWidth, W, past: past.slice(0, 3), clip: clip.slice(0, 3), dots: document.querySelectorAll("#main [data-dot]").length }; });
    const bad = (t: string) => problems.push(n + "-" + name + ": " + t); if (x.wide > x.W) bad("scrolls sideways"); if (x.past.length) bad("past the edge: " + x.past.join(" | ")); if (x.clip.length) bad("words cut off in a picture: " + x.clip.join(" | ")); if (/\u2014/.test(x.t)) bad("a long dash"); if (/\b(undefined|NaN|null|Infinity|\[object)\b/.test(x.t)) bad("a raw value: " + /.{0,30}\b(undefined|NaN|null|Infinity|\[object)\b.{0,20}/.exec(x.t)?.[0]);
    await page.setViewportSize({ width: w, height: phone ? 844 : 800 }); return x.t;
  };
  for (const p of ["check", "speed", "overnight"]) {
    if (ONLY && ONLY !== p) continue; await at("#/money/" + p); await page.locator("[data-answer]").waitFor({ timeout: 8000 }).catch(() => problems.push(p + " " + name + ": no answer")); const was = await shot("1-" + p);
    if (!(await page.getByText("What drives sales").count())) problems.push(p + " " + name + ": the tab isn't there");
    if (p === "overnight" && !dark) { await page.getByRole("radio", { name: "2", exact: true }).or(page.getByRole("button", { name: "2", exact: true })).first().click(); if (was === (await shot("2-overnight-two"))) problems.push("overnight " + name + ": two people changed nothing"); }
    if (!dark && w !== 360) { await page.locator("#main button[aria-label^='About']").first().click(); await sleep(400); await page.screenshot({ path: path.join(OUT, "3-" + p + "-about-" + name + ".png") }); shots++; await page.keyboard.press("Escape"); }
    if (p !== "overnight" && !dark) { const svg = page.locator("#main svg[role=img]").first(), b = (await svg.boundingBox())!, t0 = await page.locator("#main").innerText(); await svg.click({ position: { x: b.width * 0.55, y: b.height * 0.4 } }); await sleep(200); if (t0 === (await page.locator("#main").innerText())) problems.push(p + " " + name + ": a tap picked no other store"); }
  }
  if (!dark && !ONLY) { for (const q of ["none", "fail", "wait"]) { mode = q; await at("#/money/check"); await shot("4-" + q); } mode = ""; }
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
