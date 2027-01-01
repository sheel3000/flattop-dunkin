// Draws the Delivery page (sales, what you keep, food quality signs) from the built app, on a phone and a laptop, light and dark.
// Nothing reaches the real project: every request is answered here from a folder of saved answers, which is never kept in this repo.
// The folder holds dunkin_history.json, dunkin_delivery.json, and the answers for the days picked as sales.draw.ts names them (dunkin_delivery_span__..., dunkin_quality_span__...). Every kind of stretch is drawn there; here the page is used. FILES=1 also draws the page as it would look once payout files are in, on made-up files.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/delivery.draw.ts <answers folder> <pictures folder> [built app folder]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/money-answers"), OUT = path.resolve(process.argv[3] || "/tmp/money-shots"), DIST = path.resolve(process.argv[4] || path.resolve(import.meta.dirname, "../dist"));
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0;
const LOOKS = [[390, true, false], [390, true, true], [1280, false, false], [1280, false, true], [360, true, false]] as [number, boolean, boolean][];
// TEST ONLY: made-up payouts in the function's own shape, to see the cards that wait for a file. Never a real number, never saved
const FAKE = (d: any) => ({ ...d, files: [{ app: "DoorDash", name: "made-up.csv", from: "2026-12-01", to: "2026-12-31", payouts: 12, net: 21000, at: "2027-01-01T10:00:00Z" }], statements: d.day.rows.slice(0, 12).map((r: any[], i: number) => { const s = 2000 + i * 100, c = s * 0.15, e = s * (0.004 + i * 0.001); return ["DoorDash", r[0], "2026-12", 1, s, c, 0, 20, 90, 30, 30, e, 0, s - c - 110 - e, 0, 0]; }) });
let fake = false;
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, phone, dark] of LOOKS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: H, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: H, body: JSON.stringify(session.user) });
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), b = JSON.parse(req.postData() || "{}"), x = read(fn + (b.p_what ? "_" + b.p_what : "") + (b.p_from ? "__" + b.p_from + "_" + b.p_to : "") + (b.p_cmp_from ? "__" + b.p_cmp_from : "")) || read(fn), a = fake && fn === "dunkin_delivery" ? FAKE(x) : x;
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: H, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(), name = w + (dark ? "-dark" : "-light"); page.on("pageerror", (e: Error) => problems.push(name + " page error: " + e.message));
  const shot = async (n: string) => {
    await sleep(350); const tall = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 0) + 130); await page.setViewportSize({ width: w, height: Math.max(phone ? 844 : 800, Math.min(9000, tall)) }); await sleep(250); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++;
    const x = await page.evaluate(() => { const W = innerWidth, past: string[] = []; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto")) past.push(e.tagName + " " + (e.textContent || "").slice(0, 30)); }); const clip: string[] = []; document.querySelectorAll("#main svg text").forEach((e) => { const r = e.getBoundingClientRect(), s = (e as SVGElement).ownerSVGElement!.getBoundingClientRect(); if (r.width && (r.left < s.left - 1.5 || r.right > s.right + 1.5)) clip.push(e.textContent || ""); }); return { t: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), W, past: past.slice(0, 3), clip: clip.slice(0, 4) }; });
    const bad = (t: string) => problems.push(n + "-" + name + ": " + t); if (x.wide > x.W) bad("scrolls sideways"); if (x.past.length) bad("past the edge: " + x.past.join(" | ")); if (x.clip.length) bad("words cut off in a picture: " + x.clip.join(" | ")); if (/[\u2014\u2013]/.test(x.t.replace(/\n–\n/g, ""))) bad("a long dash: " + /.{0,25}[\u2014\u2013].{0,25}/.exec(x.t)?.[0]); if (/\b(undefined|NaN|null|Infinity|\[object)\b/.test(x.t)) bad("a raw value: " + /.{0,30}\b(undefined|NaN|null|Infinity|\[object)\b.{0,20}/.exec(x.t)?.[0]);
    await page.setViewportSize({ width: w, height: phone ? 844 : 800 });
  };
  const at = async (hash: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await sleep(600); };
  fake = false; await at("#/delivery?when=2026-12"); await page.getByText("Every store").first().waitFor({ timeout: 9000 }).catch(() => problems.push(name + ": Sales did not draw")); await shot("1-sales");
  if (!dark && w !== 360) { await page.getByText("Per store", { exact: true }).first().click(); await page.getByText(/^\w{3}, \w{3} \d+$/).first().click(); await page.getByText("Ask if it is switched on").first().click().catch(() => {}); await shot("1-sales-day"); }
  await at("#/delivery/keeps?when=2026-12"); await shot("2-keeps");
  if (!dark && w !== 360) { await page.locator("input[type=range]").fill("20"); const f = path.join(OUT, "made-up.csv"); fs.writeFileSync(f, "Store name,Merchant store ID,Payout date,Payout ID,Subtotal,Commission,Error charges,Net total\nTest,306321,01/12/2026,P1,$100.00,($15.00),($2.00),$83.00\nSomebody else,999999,01/12/2026,P2,$50.00,($5.00),$0.00,$40.00\n"); await page.locator("input[type=file]").setInputFiles(f); await page.getByText("1 payout at 1 store").waitFor({ timeout: 3000 }).catch(() => problems.push(name + ": the file was not read")); await page.locator("#main").getByText("Share", { exact: true }).first().click(); await shot("2-keeps-used"); fs.rmSync(f); }
  await at("#/delivery/quality?when=2026-12"); await page.getByText("Two signs or more").first().waitFor({ timeout: 9000 }).catch(() => problems.push(name + ": Quality did not draw")); await shot("3-quality");
  if (process.env.FILES && !dark) { fake = true; await at("#/delivery/keeps"); await shot("4-MADE-UP-files"); fake = false; }
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
