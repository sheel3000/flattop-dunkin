// To claim: a week's asks from first look to done, on a phone and a laptop, light and dark: does it fit, how many taps does each job take, does a press move the row, and does Undo put it back.
// Nothing reaches the real project: requests are answered from a folder of saved answers, never kept in this repo (dunkin_bills.json, rows.json with the lines by finding, dunkin_history.json), and marks live in this script.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/claims.draw.ts <answers folder> <pictures folder>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [ANS, OUT] = [path.resolve(process.argv[2]), path.resolve(process.argv[3])], DIST = path.resolve(import.meta.dirname, "../dist");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const file = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = [], marks = new Map<string, any>(), sent: any[] = []; let shots = 0, checks = 0;
const BILLS = file("dunkin_bills"), ROWS = file("rows");
const answer = (fn: string, b: any) => {
  if (fn === "dunkin_bills") return { ...BILLS, flags: BILLS.flags.map((f: any) => ({ ...f, ...(marks.get(f.id) || {}) })) };
  if (fn === "dunkin_bill") return { allowed: true, id: b.p_id, rows: ROWS[b.p_id] || null, history: [] };
  if (fn === "dunkin_bill_mark") { sent.push(b.p); for (const id of b.p.ids) b.p.undo ? marks.delete(id) : marks.set(id, { state: b.p.state, reason: b.p.reason, asked_on: BILLS.today, asked: BILLS.flags.find((f: any) => f.id === id).amount, got: b.p.amount ? b.p.amount / b.p.ids.length : undefined }); return { allowed: true, saved: true }; }
  return file(fn);
};
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, dark] of [[390, false], [1280, false], [390, true], [1280, true], [320, false], [768, false]] as [number, boolean][]) {
  marks.clear(); const phone = w < 1024, name = w + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: w < 700 ? 844 : 800 }, deviceScaleFactor: w < 700 ? 2 : 1, isMobile: w < 700, hasTouch: phone });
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
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
  const shot = async (n: string) => { await sleep(350); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; }, whole = async (n: string) => { const h = await page.evaluate(() => document.getElementById("main")!.scrollHeight + 130); await page.setViewportSize({ width: w, height: Math.min(7000, Math.max(800, h)) }); await shot(n); await page.setViewportSize({ width: w, height: w < 700 ? 844 : 800 }); };
  let taps = 0; const tap = async (l: any) => { taps++; await l.scrollIntoViewIfNeeded(); await (phone ? l.tap() : l.click()); await sleep(250); }, btn = (t: string | RegExp) => page.getByRole("button", { name: t, exact: typeof t === "string" }).last(), dlg = page.getByRole("dialog").first(), stat = async (t: string) => (await page.locator("main, #main").first().innerText()).includes(t);
  const fits = async (n: string) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.getElementById("main")!.scrollWidth <= document.getElementById("main")!.clientWidth + 1), n + " scrolls sideways"), small = async (n: string) => { if (w < 700) { const L = await dlg.evaluate((e: HTMLElement) => [...e.querySelectorAll("button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 36).map((b) => (b.textContent || b.getAttribute("aria-label") || "") + " " + Math.round(b.getBoundingClientRect().height))); ok(!L.length, n + " has small buttons: " + L.join("; ")); } };
  await at("#/claims", "[data-claim]"); await whole("list"); await fits("the list"); ok(!/\u2014|undefined|NaN/.test(await page.locator("body").innerText()), "a long dash or a raw value on the list");
  // job 1: ask about the first one
  const first = page.locator("[data-claim]").first(), key = await first.getAttribute("data-claim"); taps = 0; await tap(first); await dlg.waitFor(); await shot("open-group"); await small("the panel"); await tap(btn("Ask the vendor")); await shot("ask"); ok((await page.getByRole("textbox", { name: "The words to send" }).inputValue()).length > 80, "no words to send"); await tap(btn("Copy and mark as asked")); await page.getByText("Copied, and marked as asked").first().waitFor({ timeout: 4000 }); await shot("asked-toast"); console.log(name + " ask: " + taps + " taps"); ok(taps <= 3, "asking takes " + taps + " taps");
  ok((await page.locator("[data-claim]").first().getAttribute("data-claim")) !== key, "the row stayed after asking"); if (!phone) ok((await page.evaluate(() => navigator.clipboard.readText())).includes("Hello"), "nothing was copied");
  await tap(btn("Undo")); await sleep(400); ok((await page.locator("[data-claim]").first().getAttribute("data-claim")) === key, "Undo didn't bring the row back"); ok(sent[sent.length - 1].undo === true, "no undo was sent");
  // job 2: a bill that is right
  const again = page.locator("[data-claim^='again:']").first(); taps = 0; await tap(again); await dlg.locator("[data-lines]").waitFor(); await shot("open-lines"); await tap(btn("It's right")); await tap(dlg.getByText("We wanted one more")); await shot("right"); await tap(btn("Save")); console.log(name + " right: " + taps + " taps"); ok(taps <= 4, "right takes " + taps + " taps"); ok(sent[sent.length - 1].state === "right" && !sent[sent.length - 1].like, "the wrong thing was saved"); await sleep(300);
  // job 3: the credit came, for one asked about before
  await tap(first); await tap(btn("Ask the vendor")); await tap(btn("Copy and mark as asked")); await sleep(300); await tap(page.getByRole("radio", { name: "Asked" }).or(page.getByRole("tab", { name: "Asked" })).or(page.getByRole("button", { name: "Asked", exact: true })).first()); await shot("asked"); taps = 1; await tap(page.locator("[data-claim]").first()); await shot("asked-open"); await tap(btn("Credit came")); await shot("credit"); await small("the credit step"); await tap(btn(/^Save \$/)); console.log(name + " credit: " + taps + " taps"); ok(taps <= 4, "a credit takes " + taps + " taps"); ok(sent[sent.length - 1].amount > 0, "no amount was saved"); await sleep(400); ok(await stat("Nothing asked yet"), "the asked list isn't empty");
  for (const t of ["Crunchtime", "Done"]) { await tap(page.getByRole("radio", { name: t }).or(page.getByRole("tab", { name: t })).or(page.getByRole("button", { name: t, exact: true })).first()); await whole(t === "Done" ? "done" : "books"); await fits(t); }
  await at("#/claims", "[data-claim]"); const fb = page.getByRole("button", { name: /filter/i }).first(); await tap(fb); await shot("filter"); await tap(page.getByText("Donut kitchen", { exact: true }).last()); await shot("filtered"); await page.keyboard.press("Escape");
  await ctx.close();
}
await browser.close(); console.log(checks + " checks, " + shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
