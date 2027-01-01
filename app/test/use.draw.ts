// Draws Should have used (every product, one product, one store, a store with no read), its finding and the card on a store's page, from the built app, on a phone and a laptop, light and dark.
// Nothing reaches the real project: every request is answered here from a folder of saved answers, which is never kept in this repo.
// The folder holds dunkin_history.json, use.json and use_<product or store>.json (dunkin_use), ins_list.json, ins_use.json and ins_bacon.json (dunkin_insights), q_list.json and q_count.json (dunkin_questions), store_<number>.json.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/use.draw.ts <answers folder> <pictures folder> [built app folder]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/use-answers"), OUT = path.resolve(process.argv[3] || "/tmp/use-shots"), DIST = path.resolve(process.argv[4] || path.resolve(import.meta.dirname, "../dist")), ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0;
const LOOKS = [[390, true, false], [390, true, true], [1280, false, false], [1280, false, true], [360, true, false]] as [number, boolean, boolean][];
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
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), b = JSON.parse(req.postData() || "{}"), a = fn === "dunkin_insights" ? read("ins_" + (b.p_what || "list")) : fn === "dunkin_questions" ? read("q_" + (b.p_what || "list")) : fn === "dunkin_store_insights" ? read("store_" + b.p_store) || { allowed: true, rows: [], near: [] } : fn === "dunkin_use" ? read("use" + (b.p_store || b.p_product ? "_" + (b.p_store || b.p_product) : "")) : read(fn);
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: H, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(), name = w + (dark ? "-dark" : "-light"); page.on("pageerror", (e: Error) => problems.push(name + " page error: " + e.message));
  const shot = async (n: string) => {
    await sleep(350); const tall = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 0) + 130); await page.setViewportSize({ width: w, height: Math.max(phone ? 844 : 800, Math.min(9000, tall)) }); await sleep(250); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++;
    const x = await page.evaluate(() => { const W = innerWidth, past: string[] = []; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto")) past.push(e.tagName + " " + (e.textContent || "").slice(0, 30)); }); const clip: string[] = []; document.querySelectorAll("#main svg text").forEach((e) => { const r = e.getBoundingClientRect(), s = (e as SVGElement).ownerSVGElement!.getBoundingClientRect(); if (r.width && (r.left < s.left - 1.5 || r.right > s.right + 1.5)) clip.push(e.textContent || ""); }); return { t: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), W, past: past.slice(0, 3), clip: clip.slice(0, 4) }; });
    const bad = (t: string) => problems.push(n + "-" + name + ": " + t); if (x.wide > x.W) bad("scrolls sideways"); if (x.past.length) bad("past the edge: " + x.past.join(" | ")); if (x.clip.length) bad("words cut off in a picture: " + x.clip.join(" | ")); if (/[\u2014\u2013]/.test(x.t.replace(/\n–\n/g, ""))) bad("a long dash: " + /.{0,25}[\u2014\u2013].{0,25}/.exec(x.t)?.[0]); if (/\b(undefined|NaN|null|Infinity|\[object)\b/.test(x.t)) bad("a raw value: " + /.{0,30}\b(undefined|NaN|null|Infinity|\[object)\b.{0,20}/.exec(x.t)?.[0]);
    await page.setViewportSize({ width: w, height: phone ? 844 : 800 });
  };
  const at = async (hash: string, wait: RegExp) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.getByText(wait).first().waitFor({ timeout: 12000 }).catch(() => problems.push(hash + " " + name + ": did not draw")); await sleep(400); };
  const files = fs.readdirSync(ANS).filter((f) => /^use_/.test(f)).map((f) => f.slice(4, -5)), few = w === 360;
  await at("#/use", /Product by product/); await shot("0-group");
  if (!dark) { await page.getByRole("button", { name: "Coffee", exact: true }).click(); await shot("0-group-coffee"); await page.locator("#main button[aria-label^='About']").first().click(); await sleep(400); await page.screenshot({ path: path.join(OUT, "0-group-info-" + name + ".png") }); shots++; await page.keyboard.press("Escape"); }
  { const row = page.locator("#main [data-bar-row]").first(); await at("#/use", /Product by product/); if (phone) await row.tap(); else await row.hover(); await sleep(300); const card = await page.locator("[data-hover-card]").innerText().catch(() => ""); if (!/Bought/.test(card) || !/Rung up/.test(card)) problems.push("group " + name + ": a tap on a bar opens no card"); await page.screenshot({ path: path.join(OUT, "0-group-card-" + name + ".png") }); shots++; }
  for (const f of few ? files.slice(0, 2) : files) { await at("#/use/" + f, /^P/.test(f) ? /never rung up/ : /No read on this store yet|Past the middle store/); await shot("1-" + f); }
  await at("#/money/use", /Past the middle store, by product/); await shot("2-finding"); if (!few) { await at("#/money/bacon", /Against the recipe/); await shot("2-bacon"); await at("#/money", /Your stores on the ground|findings/); await shot("2-list"); }
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
