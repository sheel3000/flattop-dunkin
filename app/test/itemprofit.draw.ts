// Draws Profit > By menu item (the items, one item open, one store, who sells more, offers and prices, and dates with nothing on file) from the built app, on a phone and a laptop, light and dark.
// Nothing reaches the real project: every request is answered here from a folder of saved answers, which is never kept in this repo.
// The folder holds dunkin_history.json, profit_all.json and profit_<store>.json (dunkin_item_profit) and item_stores.json (dunkin_item_stores).
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/itemprofit.draw.ts <answers folder> <pictures folder> [built app folder]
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
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), b = JSON.parse(req.postData() || "{}"), a = fn === "dunkin_item_profit" ? (b.p_from < "2026-12-01" ? { allowed: true, rows: [], days: 0, store_days: 0, all_on_file: ["2026-12-01", "2026-12-31"], extras: [], offers: [], left: [], out: {}, ups: [] } : read("profit_" + (b.p_store || "all"))) : fn === "dunkin_item_stores" ? read("item_stores"): read(fn);
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: H, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(), name = w + (dark ? "-dark" : "-light"); page.on("pageerror", (e: Error) => problems.push(name + " page error: " + e.message));
  const shot = async (n: string) => {
    await sleep(350); const tall = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 0) + 130); await page.setViewportSize({ width: w, height: Math.max(phone ? 844 : 800, Math.min(9000, tall)) }); await sleep(250); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++;
    const x = await page.evaluate(() => { const W = innerWidth, past: string[] = []; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto,[aria-hidden=true]")) past.push(e.tagName + " " + (e.textContent || "").slice(0, 30)); }); const clip: string[] = []; document.querySelectorAll("#main svg text").forEach((e) => { const r = e.getBoundingClientRect(), s = (e as SVGElement).ownerSVGElement!.getBoundingClientRect(); if (r.width && (r.left < s.left - 1.5 || r.right > s.right + 1.5)) clip.push(e.textContent || ""); }); return { t: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), W, past: past.slice(0, 3), clip: clip.slice(0, 4) }; });
    const bad = (t: string) => problems.push(n + "-" + name + ": " + t); if (x.wide > x.W) bad("scrolls sideways"); if (x.past.length) bad("past the edge: " + x.past.join(" | ")); if (x.clip.length) bad("words cut off in a picture: " + x.clip.join(" | ")); if (/[\u2014\u2013]/.test(x.t.replace(/\n–\n/g, ""))) bad("a long dash: " + /.{0,25}[\u2014\u2013].{0,25}/.exec(x.t)?.[0]); if (/\b(undefined|NaN|null|Infinity|\[object)\b/.test(x.t)) bad("a raw value: " + /.{0,30}\b(undefined|NaN|null|Infinity|\[object)\b.{0,20}/.exec(x.t)?.[0]);
    await page.setViewportSize({ width: w, height: phone ? 844 : 800 });
  };
  const at = async (hash: string, wait: RegExp) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.getByText(wait).first().waitFor({ timeout: 12000 }).catch(() => problems.push(hash + " " + name + ": did not draw")); await sleep(400); };
  const one = fs.readdirSync(ANS).filter((f) => /^profit_\d+/.test(f)).map((f) => f.slice(7, -5))[0], want = (k: string) => !ONLY.length || ONLY.includes(k);
  if (want("items")) { await at("#/itemprofit", /Which items earn their place/); await shot("0-items");
    await page.getByText("Food", { exact: true }).first().click(); await sleep(200); if (!(await page.getByText("Sausage Egg & Cheese", { exact: true }).count())) problems.push(name + ": Food shows no sandwich"); if (!dark) await shot("0-items-food");
    // one item opens, and leads to the stores that sell less of it
    await page.getByText("Sausage Egg & Cheese", { exact: true }).first().click(); await page.getByText("What one costs", { exact: false }).first().waitFor({ timeout: 4000 }).catch(() => problems.push(name + ": an item did not open")); await sleep(400); await page.screenshot({ path: path.join(OUT, "1-item-" + name + ".png") }); shots++;
    await page.getByRole("button", { name: "Who sells more of it" }).click(); await page.getByText("Where to push Sausage Egg & Cheese").first().waitFor({ timeout: 4000 }).catch(() => problems.push(name + ": the item's stores did not open")); await shot("2-who-picked"); }
  if (want("who")) { await at("#/itemprofit/stores", /Where to push/); await shot("2-who"); if (phone && !dark) { await page.getByPlaceholder("Or find any item").fill("matcha"); await sleep(400); await page.screenshot({ path: path.join(OUT, "2-who-find-" + name + ".png") }); shots++; } }
  if (want("prices")) { await at("#/itemprofit/prices", /What costs more since July/); await shot("3-prices"); }
  if (want("store") && one) { await at("#/itemprofit/" + one, /Which items earn their place/); await shot("4-store"); }
  if (want("none")) { await at("#/itemprofit?when=2026-11", /No item sales on file/); await shot("5-none"); }
  if (want("trust") && !dark) { await at("#/itemprofit", /Can I trust the costs/); await page.getByText("Can I trust the costs?").click(); await shot("6-trust"); }
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
