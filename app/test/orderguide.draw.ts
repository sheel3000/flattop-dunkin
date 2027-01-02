// Draws Buying > Orders > What to order from the built app on a phone and a laptop, light and dark: every store, a store on one truck a week and one on two, counts typed in, a store with no guide, and the function missing.
// Nothing reaches the real project: every request is answered here from a folder of saved answers, never kept in this repo (dunkin_history.json, dunkin_order_guide.json and dunkin_order_guide_<store>.json).
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/orderguide.draw.ts <answers folder> <pictures folder> [built app folder]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/orderguide-answers"), OUT = path.resolve(process.argv[3] || "/tmp/orderguide-shots"), DIST = path.resolve(process.argv[4] || path.resolve(import.meta.dirname, "../dist")), ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0;
const LOOKS = [[390, true, false], [390, true, true], [1280, false, false], [1280, false, true], [360, true, false]] as [number, boolean, boolean][];
const CODES = (process.env.CODES || "306321,308226").split(","), NONE = process.env.NONE || "358498";
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, phone, dark] of LOOKS) {
  let gone = false;
  const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: H, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: H, body: JSON.stringify(session.user) });
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), b = JSON.parse(req.postData() || "{}"); let a: any = null;
    if (fn === "dunkin_order_guide") a = gone ? null : read(fn + (b.p_store ? "_" + b.p_store : ""));
    else a = read(fn) || read(fn + "_" + (b.p_store || b.p_what || ""));
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: H, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(), name = w + (dark ? "-dark" : "-light"); page.on("pageerror", (e: Error) => problems.push(name + " page error: " + e.message));
  const shot = async (n: string) => {
    await sleep(350); const tall = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 0) + 130); await page.setViewportSize({ width: w, height: Math.max(phone ? 844 : 800, Math.min(9000, tall)) }); await sleep(250); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++;
    const x = await page.evaluate(() => { const W = innerWidth, past: string[] = []; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto")) past.push(e.tagName + " " + (e.textContent || "").slice(0, 30)); }); const clip: string[] = []; document.querySelectorAll("#main svg text").forEach((e) => { const r = e.getBoundingClientRect(), s = (e as SVGElement).ownerSVGElement!.getBoundingClientRect(); if (r.width && (r.left < s.left - 1.5 || r.right > s.right + 1.5)) clip.push(e.textContent || ""); }); return { t: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), W, past: past.slice(0, 3), clip: clip.slice(0, 4) }; });
    const bad = (t: string) => problems.push(n + "-" + name + ": " + t); if (x.wide > x.W) bad("scrolls sideways"); if (x.past.length) bad("past the edge: " + x.past.join(" | ")); if (x.clip.length) bad("words cut off in a picture: " + x.clip.join(" | ")); if (/[\u2014\u2013]/.test(x.t.replace(/\n–\n/g, ""))) bad("a long dash: " + /.{0,25}[\u2014\u2013].{0,25}/.exec(x.t)?.[0]); if (/\b(undefined|NaN|null|Infinity|\[object)\b/.test(x.t)) bad("a raw value: " + /.{0,30}\b(undefined|NaN|null|Infinity|\[object)\b.{0,20}/.exec(x.t)?.[0]);
    await page.setViewportSize({ width: w, height: phone ? 844 : 800 });
  };
  const at = async (hash: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await sleep(600); }, text = () => page.locator("#main").innerText(), say = (t: string) => problems.push(name + ": " + t);
  const screen = async (n: string) => { await sleep(300); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; }, order = (i: number) => page.locator("#main [data-order]").nth(i).innerText();
  await at("#/orders/guide"); await page.getByText("Worth a look at the shelf").first().waitFor(); await screen("0-open"); await page.getByText("How good is the usual?").click(); await shot("0-every"); let t = await text();
  for (const x of ["Which store?", "Nothing is ordered or sent", "Short, in 100", "look at the shelf", "Every store"]) if (!t.includes(x)) say("missing: " + x);
  if (/\bwaste\b|sav(e|ing)s?\b|a year/i.test(t)) say("a word it may not use: " + /.{0,20}(\bwaste\b|sav(e|ing)s?\b|a year).{0,20}/i.exec(t)?.[0]);
  await page.locator("#main tbody tr.cursor-pointer").first().click(); await sleep(400); if (!/store=\d+/.test(await page.evaluate(() => location.hash))) say("a store didn't open");
  await at("#/orders/guide"); await page.getByLabel("Which store?").first().click(); await page.keyboard.type("Naper Bl"); await sleep(300); await screen("1-pick"); await page.keyboard.press("Enter"); await sleep(500); if (!/store=306321/.test(await page.evaluate(() => location.hash))) say("the store picker didn't open the store");
  for (const c of CODES) {
    await at("#/orders/guide?store=" + c); await page.locator("#main [data-thing]").first().waitFor(); await screen("2-store-" + c); await shot("2-whole-" + c);
    const small = await page.evaluate(() => [...document.querySelectorAll("#main [data-thing] > button, #main [data-bar] button")].filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent || e.getAttribute("aria-label"))); if (small.length) say(c + ": under 44 px to press: " + small.slice(0, 3).join(" | "));
    const was = await order(0); await page.locator("#main [data-thing] > button").first().click(); await sleep(250); await screen("3-thing-" + c);
    const shelf = page.getByLabel("On the shelf", { exact: true }).first(); await shelf.fill("40"); await shelf.press("Enter"); await sleep(200); if ((await order(0)) !== "0") say(c + ": 40 on the shelf still orders " + (await order(0)) + ", was " + was); await shelf.fill("0"); await shelf.press("Enter"); await sleep(200); if (Number(await order(0)) < 1) say(c + ": an empty shelf orders nothing");
    await page.getByRole("button", { name: "Next thing" }).click(); await sleep(250); const own = page.getByLabel("Order", { exact: true }).first(); await own.fill("9"); await own.press("Enter"); await sleep(200); if ((await order(1)) !== "9") say(c + ": your own number isn't used: " + (await order(1)));
    t = await text(); if (!/2 changes/.test(t) || !/from count/.test(t) || !/yours/.test(t)) say(c + ": the changes aren't counted or named"); await screen("4-changed-" + c);
    await page.reload(); await page.locator("#main [data-thing]").first().waitFor(); if (!/2 changes/.test(await text())) say(c + ": what was put in is gone after a reload");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download the sheet" }).click()]), f = fs.readFileSync(await dl.path(), "utf8"), all = read("dunkin_order_guide_" + c).store.items.length; if (f.split("\r\n").length !== all + 1 || !/,count,/.test(f) || !/,yours,/.test(f)) say(c + ": the sheet has " + f.split("\r\n").length + " lines for " + all + " things");
    await page.getByRole("button", { name: "Copy order" }).click(); await page.getByText("Order copied", { exact: false }).first().waitFor({ timeout: 3000 }).catch(() => say(c + ": no word after copying")); await screen("5-copied-" + c);
    await page.getByRole("button", { name: "Reset" }).click(); await sleep(250); if (/2 changes/.test(await text())) say(c + ": Reset keeps the changes"); await page.getByRole("button", { name: "Undo" }).last().click({ timeout: 3000 }).catch(() => say(c + ": no Undo")); await sleep(250); if (!/2 changes/.test(await text())) say(c + ": Undo didn't bring them back"); await page.getByRole("button", { name: "Reset" }).click();
    const every = page.getByText("Everything", { exact: true }); if (await every.count()) await every.first().click(); await sleep(200); if ((await page.locator("#main [data-thing]").count()) !== all) say(c + ": not every thing is listed"); await page.getByText("Not on the list: order by eye").click(); await shot("6-all-" + c);
  }
  await at("#/orders/guide?store=" + NONE); if (!/No list for .* yet/.test(await text())) say("nothing said for a store with no list"); await screen("7-none");
  gone = true; await at("#/orders/guide"); if (!/didn't load/.test(await text())) say("nothing said when the answer is missing");
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); console.log(problems.length ? problems.length + " problems:\n" + problems.join("\n") : "no problems"); process.exit(problems.length ? 1 : 0);
