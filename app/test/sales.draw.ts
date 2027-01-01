// Draws the Sales and Guests pages from the built app for a day, a week, a month and odd ranges, on a phone and a laptop, light and dark.
// Nothing reaches the real project: every request is answered from a folder of saved answers, never kept in this repo:
//   <function>[_<p_what or p_kind>][_<store>][__<from>_<to>[__<the other stretch's first day>]].json
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/sales.draw.ts <answers folder> <pictures folder> [only addresses that hold this text]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const ANS = path.resolve(process.argv[2] || "/tmp/sales-answers"), OUT = path.resolve(process.argv[3] || "/tmp/sales-shots"), ONLY = process.argv[4] || "", DIST = path.resolve(import.meta.dirname, "../dist");
const REF = "aivtwfnbawtiprbtsgma", API = "https://" + REF + ".supabase.co", ORIGIN = "https://flattop-dunkin.netlify.app", TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), WHO = "00000000-0000-4000-8000-0000000000aa", token = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: WHO, role: "authenticated", exp: 4102444800 }) + ".made-up", sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const kept = new Map<string, any>(), file = (n: string) => { if (!kept.has(n)) { const f = path.join(ANS, n + ".json"); kept.set(n, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null); } return kept.get(n); }, problems: string[] = [], asked = new Set<string>(); let shots = 0, checks = 0;
const answer = (fn: string, b: any) => { const what = b.p_what || b.p_kind ? "_" + (b.p_what || b.p_kind) : "", who = b.p_code || b.p_store ? "_" + (b.p_code || b.p_store) : "", at = b.p_from ? "__" + b.p_from + "_" + b.p_to : "", cmp = b.p_cmp_from ? "__" + b.p_cmp_from : "", a = file(fn + what + who + at + cmp) || (cmp ? null : file(fn + what + who + at)) || (at && fn !== "dunkin_review_list_days" ? null : file(fn + what) || file(fn)); if (!a) asked.add(fn + what + who + at + cmp); return a; };
const WHEN = ["", "?when=2026-12-30", "?when=w2026-12-14", "?when=2026-12", "?when=2026-11", "?when=2026-10-08_2026-10-20", "?when=2026-12-10_2026-12-19", "?when=2026-01-01_2026-12-31"];
const PAGES = ["items", "items/categories", "items/offers", "items/paid", "items/menu", "stores/order", "delivery", "delivery/keeps", "delivery/quality", "reviews", "reviews/inbox", "reviews/stores", "reviews/topics"];
fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch();
for (const [w, dark, all] of [[390, false, true], [1280, false, true], [390, true, false], [1280, true, false], [360, false, false], [320, false, false]] as [number, boolean, boolean][]) {
  const phone = w < 1024, name = w + (dark ? "-dark" : "-light"), ctx = await browser.newContext({ viewport: { width: w, height: phone ? 844 : 800 }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone }), session = { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: WHO, aud: "authenticated", role: "authenticated", email: "person.a@example.test", app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, d]: string[]) => { try { localStorage.setItem(k, v); localStorage.setItem("ft-dark", d); } catch { /* the blank page between two looks */ } }, ["sb-" + REF + "-auth-token", JSON.stringify(session), dark ? "1" : "0"]);
  await ctx.addInitScript("window.__name = (f) => f");
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), C = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (u.origin === ORIGIN) { const f = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: "" }); }
    if (u.origin !== API) { problems.push("a request to " + u.origin); return route.abort(); }
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: C, body: "" });
    if (u.pathname === "/auth/v1/user") return route.fulfill({ status: 200, contentType: "application/json", headers: C, body: JSON.stringify(session.user) });
    const fn = u.pathname.replace("/rest/v1/rpc/", ""), a = answer(fn, JSON.parse(req.postData() || "{}"));
    return route.fulfill({ status: a ? 200 : 404, contentType: "application/json", headers: C, body: JSON.stringify(a || { message: "no saved answer" }) });
  });
  const page = await ctx.newPage(); page.on("pageerror", (e: Error) => { if (!/localStorage/.test(e.message)) problems.push(name + " page error: " + e.message); });
  for (const pg of PAGES) for (const when of pg === "items/menu" ? [""] : all ? WHEN : ["", "?when=2026-12", "?when=2026-10-08_2026-10-20"]) {
    const n = (pg + when).replace(/[/?=]/g, "-"); if (ONLY && !(pg + when).includes(ONLY)) continue;
    await page.goto("about:blank"); await page.goto(ORIGIN + "/#/" + pg + when); await page.locator("#main h1").first().waitFor({ timeout: 15000 }); await sleep(450);
    const tall = await page.evaluate(() => (document.getElementById("main")?.scrollHeight || 0) + 130); await page.setViewportSize({ width: w, height: Math.max(phone ? 844 : 800, Math.min(7000, tall)) }); await sleep(200); await page.screenshot({ path: path.join(OUT, n + "-" + name + ".png") }); shots++;
    const x = await page.evaluate(() => { const W = innerWidth, past: string[] = [], clip: string[] = []; document.querySelectorAll("#main *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto")) past.push(e.tagName + " " + (e.textContent || "").slice(0, 30)); }); document.querySelectorAll("#main svg text").forEach((e) => { const r = e.getBoundingClientRect(), s = (e as SVGElement).ownerSVGElement!.getBoundingClientRect(); if (r.width && (r.left < s.left - 1.5 || r.right > s.right + 1.5)) clip.push(e.textContent || ""); }); return { t: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), W, past: past.slice(0, 3), clip: clip.slice(0, 4), wait: document.querySelectorAll("#main [aria-label=Loading]").length, pick: !!document.querySelector("[data-period]") }; });
    const ok = (is: boolean, t: string) => { checks++; if (!is) problems.push(n + "-" + name + ": " + t); };
    ok(x.wide <= x.W, "scrolls sideways"); ok(!x.past.length, "past the edge: " + x.past.join(" | ")); ok(!x.clip.length, "words cut off in a picture: " + x.clip.join(" | ")); ok(!/[\u2014\u2013]/.test(x.t.replace(/(^|\n|\t)\u2013(?=\n|\t|$)/g, "")), "a long dash: " + /.{0,25}[\u2014\u2013].{0,25}/.exec(x.t)?.[0]); ok(!/\b(undefined|NaN|null|Infinity|\[object)\b/.test(x.t), "a raw value: " + /.{0,30}\b(undefined|NaN|null|Infinity|\[object)\b.{0,20}/.exec(x.t)?.[0]); ok(!x.wait, "still loading"); ok(!/couldn't be (drawn|read)|Couldn't load/.test(x.t), "didn't load: " + /.{0,40}(couldn't be (drawn|read)|Couldn't load).{0,40}/.exec(x.t)?.[0]); ok(x.pick === (pg !== "items/menu"), "the picker is " + (x.pick ? "there" : "missing"));
    await page.setViewportSize({ width: w, height: phone ? 844 : 800 });
  }
  await ctx.close();
}
await browser.close(); console.log(checks + " checks, " + shots + " pictures in " + OUT); if (asked.size) console.log("no saved answer for: " + [...asked].slice(0, 40).join(", ")); if (problems.length) { console.log(problems.length + " problems:\n" + problems.slice(0, 60).join("\n")); process.exit(1); } console.log("no problems");
