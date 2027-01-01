// Opens every address the dashboard has had in the built app and checks where it lands: the lit item, the tab, the part, the title, the tab in view, no sideways scroll.
// Also draws the sidebar, the More sheet and the search by old names, on a phone and a laptop, light and dark.
// Nothing reaches the real project: every request is answered here from a folder of saved answers (<function>.json), never kept in this repo. Only dunkin_history.json is
// needed; a card without an answer says it didn't load, which is fine for this check.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/nav.draw.ts <answers folder> <pictures folder> [built app folder]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { REVIEWS, WAS } from "./nav.addresses.ts";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/nav-answers"), OUT = path.resolve(process.argv[3] || "/tmp/nav-shots"), DIST = path.resolve(process.argv[4] || path.resolve(import.meta.dirname, "../dist"));
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string) => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; }, problems: string[] = []; let shots = 0, opened = 0;
if (/P\.reviews = /.test(fs.readFileSync(path.resolve(import.meta.dirname, "../src/App.tsx"), "utf8"))) Object.assign(WAS, REVIEWS);
const store = read("dunkin_history").stores[0].code as string;
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, dark] of [[390, false], [1280, false], [390, true], [1280, true], [360, false], [768, false]] as [number, boolean][]) {
  const phone = w < 700, name = w + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.addInitScript("window.__name = (f) => f"); // tsx wraps named functions, also the ones sent to the page
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: H, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: H, body: JSON.stringify(session.user) });
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), a = fn === "dunkin_me" ? { allowed: true, role: "owner" } : read(fn);
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: H, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(); page.on("pageerror", (e: Error) => { if (!/localStorage/.test(e.message)) problems.push(name + " page error: " + e.message); });
  const at = async (hash: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await sleep(150); }, shot = async (n: string) => { await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; };
  for (const [a0, want] of Object.entries(WAS)) {
    const a = a0.replace("100001", store), bad = (t: string) => problems.push("#/" + a0 + " " + name + ": " + t); await at("#/" + a); opened++;
    if (a.startsWith("settings") || a === "emails") await page.locator("#main nav[aria-label=Sections] [aria-current]").waitFor({ timeout: 5000 }).catch(() => bad("no tab")); if (a.startsWith("settings")) await page.locator("#main nav[aria-label^=Parts] [aria-current]").waitFor({ timeout: 5000 }).catch(() => bad("no part"));
    const [G, T, P] = want.split(" > "), x = await page.evaluate(() => { const on = (s: string) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => ({ t: (e as HTMLElement).innerText.trim(), l: e.getBoundingClientRect().left, r: e.getBoundingClientRect().right })), m = document.getElementById("main")!; return { h1: (document.querySelector("#main h1") as HTMLElement).innerText, lit: on("aside [aria-current], nav[aria-label=Main] [aria-current]"), tab: on("#main nav[aria-label=Sections] [aria-current]"), tabs: on("#main nav[aria-label=Sections] button").length, part: on("#main nav[aria-label^=Parts] [aria-current]"), wide: document.documentElement.scrollWidth > innerWidth || m.scrollWidth > m.clientWidth, W: innerWidth, rows: [...document.querySelectorAll("#main [data-row]")].map((e) => e.getBoundingClientRect().height) }; });
    const inBar = ["Home", "Today", "Stores", "Labor"].includes(G), lit = x.lit.map((e) => e.t).join(); if (lit !== (w >= 1024 || inBar ? G : "")) bad("lit: " + (lit || "nothing")); if (x.tabs > 5) bad(x.tabs + " tabs");
    if (T ? x.h1 !== G : x.h1 === G && a0 !== "money/labor") bad("title: " + x.h1);
    if (T && x.tabs && (x.tab.length !== 1 || !x.tab[0].t.startsWith(T))) bad("tab: " + (x.tab[0]?.t || "none")); if (!T && x.tab.length) bad("a tab is picked: " + x.tab[0].t); if ((P || "") !== (x.part[0]?.t || "")) bad("part: " + (x.part[0]?.t || "none"));
    for (const e of [...x.tab, ...x.part]) if (e.l < 0 || e.r > x.W) bad("the current tab is out of view: " + e.t); if (x.wide) bad("scrolls sideways"); if (x.rows.some((h) => h > 50)) bad("the tabs wrap"); if (T && !x.tabs && !/Guests/.test(G)) bad("no tabs");
    if (w !== 360 && w !== 768 && ["home", "stores", "items", "labor", "dcp/open", "donuts", "donuts/rung", "delivery/quality", "emails", "stores/order"].includes(a0)) await shot(a0.replace("/", "-"));
  }
  if (phone) { await at("#/donuts/rung"); await page.getByRole("button", { name: "More", exact: true }).click(); await sleep(400); await shot("more"); const t = await page.getByRole("dialog").getByRole("heading").allInnerTexts(); for (const g of ["Find money", "Sales", "Buying", "Donuts", "Guests", "Labor", "Settings"]) if (!t.includes(g)) problems.push(name + ": More has no " + g); await page.getByRole("dialog").getByRole("button", { name: "National DCP" }).click(); await sleep(400); if (!page.url().endsWith("#/dcp")) problems.push(name + ": More went to " + page.url()); }
  for (const [q, l, h] of [["DCP", "National DCP", "#/dcp"], ["stock", "Stock", "#/stock"], ["price list", "Price list", "#/dcp/prices"]]) { await at("#/home"); await page.getByRole("button", { name: "Search" }).first().click(); await page.getByPlaceholder("Find a store or a page").fill(q); await sleep(150); if (q === "DCP") await shot("search"); await page.getByRole("dialog").getByRole("button").filter({ hasText: l }).first().click(); await sleep(350); if (!page.url().endsWith(h)) problems.push(name + ": searching " + q + " went to " + page.url()); }
  await ctx.close();
}
await browser.close(); console.log(opened + " addresses opened, " + shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
