// Draws every card that deals with stores opened in between (Same stores and new stores, app sales, labor over time, the donut kitchen's bills, its fees, the years) from the
// built app, clicks through them, and checks what they say against the answers: the parts of a month add up to the cent, and a per-store change is the one worked out here.
// Nothing reaches the real project: every request is answered from a folder of saved answers, never kept in this repo. The folder holds dunkin_history, dunkin_same_stores
// (and dunkin_same_stores_IL), dunkin_delivery, dunkin_labor_time_day / _week / _month, dunkin_donuts, ins_fees (dunkin_insights), dunkin_years_months / _stores / _heat and dunkin_orc_store_months.
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/samestores.draw.ts <answers folder> <pictures folder>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { allPct, exact, partsOf, perChange, samePct, wholeOf } from "../src/dunkin/samestores.ts";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/same-answers"), OUT = path.resolve(process.argv[3] || "/tmp/same-shots"), DIST = path.resolve(import.meta.dirname, "../dist");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = (n: string): any => { const f = path.join(ANS, n + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
const answer = (fn: string, b: any) => fn === "dunkin_me" ? { allowed: true, role: "owner" } : fn === "dunkin_same_stores" ? read(fn + (b.p_state ? "_" + b.p_state : "")) : fn === "dunkin_labor_time" ? read(fn + "_" + b.p_grain) : fn === "dunkin_years" ? read(fn + "_" + b.p_what) : fn === "dunkin_insights" ? read("ins_" + (b.p_what || "list")) : fn === "dunkin_orc_group_months" ? read(fn + "_" + b.p_kind) : read(fn);
const problems: string[] = []; let shots = 0; const sg = (n: number) => (Math.abs(n) < 0.05 ? "0.0%" : (n > 0 ? "+" : "\u2212") + Math.abs(n).toFixed(1) + "%"), bare = (n: number) => Math.abs(n).toFixed(1) + "%";
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, dark] of [[390, false], [1280, false], [390, true], [1280, true], [360, false]] as [number, boolean][]) {
  const phone = w < 700, name = w + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: H, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: H, body: JSON.stringify(session.user) });
    let b: any = {}; try { b = JSON.parse(req.postData() || "{}"); } catch { /* no body */ } const a = answer(u.pathname.replace("/rest/v1/rpc/", ""), b);
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: H, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(), bad = (t: string) => problems.push(name + ": " + t); page.on("pageerror", (e: Error) => { if (!/localStorage/.test(e.message)) bad("page error: " + e.message); });
  const at = async (hash: string) => { await page.goto("about:blank"); await page.goto(ORIGIN + "/" + hash); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await sleep(700); if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.getElementById("main")!.scrollWidth > document.getElementById("main")!.clientWidth)) bad(hash + " scrolls sideways"); };
  const card = (t: string) => page.locator("#main section").filter({ has: page.getByRole("heading", { name: t }) }).first(), shot = async (l: any, n: string) => { await l.scrollIntoViewIfNeeded(); await sleep(150); await l.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++; }, tap = async (l: any) => { await l.scrollIntoViewIfNeeded(); await (phone ? l.tap() : l.click()); await sleep(250); }, has = async (l: any, what: string, where: string) => { const t = (await l.innerText()).replace(/\s+/g, " "); if (!t.includes(what)) bad(where + " should say " + what); };
  // ---- same stores and new stores
  const M = wholeOf(read("dunkin_same_stores")), last = M[M.length - 1], first = M[0];
  await at("#/stores/years"); const S1 = card("Same stores and new stores"); await shot(S1, "01-same"); await has(S1, "Same " + last.same.stores + " stores", "the card"); await has(S1, sg(samePct(last)), "the card"); await has(S1, "All " + last.stores + " stores", "the card"); await has(S1, sg(allPct(last)), "the card");
  for (const p of partsOf(last)) await has(S1, exact(p.usd), "the parts"); await has(S1, exact(last.change), "the parts");
  if (partsOf(last).reduce((t, p) => t + Math.round(p.usd * 100), 0) !== Math.round(last.change * 100)) bad("the parts don't add up");
  if (last.new.stores.length) { await tap(S1.getByRole("button", { name: new RegExp("^" + last.new.count + " new store") })); for (const s of last.new.stores) await has(S1.locator("[data-new-stores]"), exact(s[2]), "the new stores"); await shot(S1, "02-same-new"); }
  await tap(S1.getByRole("button", { name: /Every month in dollars/ })); await shot(S1, "03-same-months"); await tap(S1.locator("tbody button").last()); await has(S1, sg(samePct(first)), "the first month"); await has(S1, exact(first.change), "the first month"); await shot(S1, "04-same-first-month");
  await shot(page.locator("#main [data-months-card]"), "05-years"); await tap(page.getByRole("radio", { name: "Same dates" }).or(page.getByRole("button", { name: "Same dates" })).first()); await sleep(500); await shot(card("Month by month"), "06-same-dates");
  // ---- app sales
  const D = read("dunkin_delivery"); await at("#/delivery"); const tiles = page.locator("#main .grid").first(), sum = (p: string, i: number) => D.apps.filter((a: any[]) => a[0] === p).reduce((t: number, a: any[]) => t + Number(a[i]), 0), sd = (p: string) => D.store_days.find((r: any[]) => r[0] === p), p1 = D.months[D.months.length - 1][0], p0 = Number(p1.slice(0, 4)) - 1 + p1.slice(4);
  await has(tiles, bare(perChange(sum(p1, 2), sd(p1)[2], sum(p0, 2), sd(p0)[2])!), "app sales"); await has(tiles, bare(perChange(sum(p1, 3), sd(p1)[2], sum(p0, 3), sd(p0)[2])!), "app orders"); await has(tiles, "per store, in a year", "app sales"); await shot(tiles, "07-app-tiles");
  await tap(tiles.getByRole("button").first()); const dlg = page.getByRole("dialog"); await has(dlg, sg(100 * (sum(p1, 2) / sum(p0, 2) - 1)), "behind app sales"); await has(dlg, sd(p1)[1] + " in ", "behind app sales"); await has(dlg, sd(p0)[1] + " in ", "behind app sales"); await page.screenshot({ path: path.join(OUT, "08-app-tap-" + name + ".png") }); shots++; await page.keyboard.press("Escape"); await sleep(300);
  for (const v of ["Per store", "All stores"]) { await tap(card("Through the apps").getByText(v, { exact: true }).last()); await shot(card("Through the apps"), "09-app-" + v.toLowerCase().replace(" ", "-")); } await shot(card("By app"), "10-by-app");
  // ---- labor over time
  await at("#/labor"); const L = page.locator("#main [data-labor-time]"); await L.waitFor(); for (const g of ["Days", "Weeks", "Months"]) { await tap(L.getByText(g, { exact: true }).first()); await sleep(400);
    for (const m of ["Hours", "Cost", "Overtime"]) { if (phone) { await tap(L.getByRole("combobox", { name: "What to chart" })); await tap(page.getByRole("option", { name: m === "Hours" ? "Hours worked" : m === "Cost" ? "Labor cost" : "Overtime hours" })); } else await tap(L.getByRole("button", { name: m, exact: true }).first()); await has(L, "per store a day", m + " by " + g); if (m !== "Overtime" || g === "Months") await shot(L, "11-labor-" + g.toLowerCase() + "-" + m.toLowerCase()); }
    const R = read("dunkin_labor_time_" + g.slice(0, -1).toLowerCase()).rows, x = R[R.length - 1]; if (x.same) { await has(L.locator("[data-point]"), (x.same.h / x.same.sd).toFixed(1) + " a store", "the point, " + g); await has(L.locator("[data-point]"), String(Number((x.same.h0 / x.same.sd).toFixed(1))) + " last yr", "the point, " + g); } }
  // ---- the kitchen's bills and fees, home
  await at("#/donuts"); await sleep(400); for (const t of ["Billed by day", "Invoiced by week"]) { await has(card(t), "to", t); await shot(card(t), "12-" + t.toLowerCase().replaceAll(" ", "-")); } await tap(card("Invoiced by week").getByText("Per store", { exact: true })); for (const t of ["Billed by day", "Invoiced by week"]) await shot(card(t), "13-" + t.toLowerCase().replaceAll(" ", "-") + "-per");
  await at("#/money/fees"); await sleep(400); const F = card("Donut kitchen fees by month"); await shot(F, "14-fees"); await tap(F.getByText("Per store", { exact: true })); await shot(F, "15-fees-per");
  await at("#/money/munchkins"); await sleep(400); await shot(card("The kitchen's Munchkin bill by week"), "16-munchkins");
  await at("#/home"); await sleep(600); const C = card("What changed"); if (!/Same stores/.test(await C.innerText())) bad("Home doesn't say the same stores"); await shot(C, "17-home");
  await ctx.close();
}
await browser.close(); console.log(shots + " pictures in " + OUT); if (problems.length) { console.log(problems.length + " problems:\n" + problems.join("\n")); process.exit(1); } console.log("no problems");
