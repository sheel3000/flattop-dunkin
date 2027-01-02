// Draws Donuts > Orders > Suggested from the built app on a phone and a laptop, light and dark: every store, another day, another cost of running short, a store's sheet, and the functions missing.
// Nothing reaches the real project: every request is answered here from a folder of saved answers, never kept in this repo (dunkin_history.json and donut_suggest_all.json:
// { every: { "day|times": answer }, one: { "store|day|times": answer } }).
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/donutsuggest.draw.ts <answers folder> <pictures folder> [built app folder]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/donutsuggest-answers"), OUT = path.resolve(process.argv[3] || "/tmp/donutsuggest-shots"), DIST = path.resolve(process.argv[4] || path.resolve(import.meta.dirname, "../dist")), ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0;
const LOOKS = [[390, true, false], [390, true, true], [1280, false, false], [1280, false, true], [360, true, false]] as [number, boolean, boolean][];
const ALL = read("donut_suggest_all"), DAY = process.env.DAY || "2027-01-02", CODES = (process.env.CODES || "352434,306321").split(",");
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
    if (fn === "dunkin_donut_suggest") a = gone ? null : ALL.every[(b.p_day || DAY) + "|" + (b.p_times || 1)]; else if (fn === "dunkin_donut_suggest_store") a = gone ? null : ALL.one[b.p_store + "|" + (b.p_day || DAY) + "|" + (b.p_times || 1)];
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
  await at("#/donuts/suggest?day=" + DAY); await page.getByText("Every store", { exact: true }).waitFor(); let t = await text(); await shot("0-every"); for (const w of ["Nothing is sent", "How good is it", "What we don't know yet", "Kept score", "one kind fewer", "Takes too many of"]) if (!t.includes(w)) say("missing: " + w); if (/a year/.test(t)) say("a yearly number is shown"); if (/Being retested/.test(t) && /(less|more) than the (orders|standing)/.test(t)) say("savings shown while being retested");
  await page.getByRole("radio", { name: "$4.80" }).click(); await sleep(600); if (!/cost=3/.test(await page.evaluate(() => location.hash))) say("the cost isn't in the address"); await page.getByText(/(Where the standing order|Where its own order) did better/).click({ timeout: 2000 }).catch(() => /Being retested/.test(t) || say("no list of where it loses")); await shot("1-cost");
  await page.getByRole("radio", { name: "$1.60" }).click(); await sleep(400); await page.getByRole("button", { name: /^Tue/ }).click(); await sleep(500); await page.locator("#main tbody tr").first().click(); await sleep(500); if (!/store=\d+/.test(await page.evaluate(() => location.hash))) say("a store didn't open");
  for (const c of CODES) { await at("#/donuts/suggest?store=" + c + "&day=2027-01-05"); await page.getByText("Flavor", { exact: true }).first().waitFor(); await shot("2-store-" + c); if (!phone || !dark) { await page.getByRole("radio", { name: "By type" }).first().click(); await sleep(300); await shot("3-type-" + c); if (!/An estimate from the flavors picked/.test(await text())) say(c + ": by type is empty"); await page.getByRole("radio", { name: "Order", exact: true }).first().click(); await sleep(200); } t = await text(); if (!/Likely to sell/.test(t) || !/Nothing is sent/.test(t)) say(c + ": words missing"); }
  gone = true; await at("#/donuts/suggest"); if (!/couldn't be read/.test(await text())) say("nothing said when the answer is missing");
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); console.log(problems.length ? problems.length + " problems:\n" + problems.join("\n") : "no problems"); process.exit(problems.length ? 1 : 0);
