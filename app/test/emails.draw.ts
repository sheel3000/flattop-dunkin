// Draws the Emails page from the built app and checks what it shows, on a phone and a laptop, light and dark.
// Nothing here reaches the real project, the real site or a mail service: every request the page makes is answered in this
// file. The email-reports answers come from the function's own code (core.ts, daily.ts, weekly.ts) on the fake database and
// the stand-in mail service (fake.ts), so the page is driven by the same rules the real function runs, and "sent" only means
// the stand-in wrote it down. Nobody here is real: the people, the stores, the numbers, the key and the tokens are made up.
//
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/emails.draw.ts /tmp/emails-shots
// Needs Playwright with Chromium (npm i -g playwright). Writes one picture per state into the folder named.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { handle, NO_KEY, ORIGIN } from "../../supabase/functions/email-reports/core.ts";
import { A, ADDR, B, C, client, KEY, post, weeklyData, world, type Opt, type World } from "../../supabase/functions/email-reports/fake.ts";

const { chromium } = createRequire(import.meta.url)("playwright");
const OUT = path.resolve(process.argv[2] || "/tmp/emails-shots"), DIST = path.resolve(import.meta.dirname, "../dist");
const PROJECT = "aivtwfnbawtiprbtsgma", API = "https://" + PROJECT + ".supabase.co";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
/** A token in the right shape and nothing more. It is never checked by anything real */
const token = (id: string) => b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: id, role: "authenticated", exp: 4102444800 }) + ".made-up";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Look = { name: string; w: number; h: number; phone: boolean; dark: boolean };
const LOOKS: Look[] = [{ name: "phone-light", w: 390, h: 844, phone: true, dark: false }, { name: "phone-dark", w: 390, h: 844, phone: true, dark: true }, { name: "laptop-light", w: 1280, h: 800, phone: false, dark: false }, { name: "laptop-dark", w: 1280, h: 800, phone: false, dark: true }];
type How = { who?: string; opt?: Opt; first?: (w: World) => void };

let browser: any, shots = 0;
const problems: string[] = [];

async function open(look: Look, how: How = {}) {
  const w = world(how.opt); how.first?.(w);
  const who = how.who || A; w.tokens[token(who)] = who;
  const state = { w, asked: [] as string[], stray: [] as string[], allowOrigin: "" };
  const ctx = await browser.newContext({ viewport: { width: look.w, height: look.h }, deviceScaleFactor: look.phone ? 2 : 1, isMobile: look.phone, hasTouch: look.phone });
  const session = { access_token: token(who), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: who, aud: "authenticated", role: "authenticated", email: ADDR[who], app_metadata: {}, user_metadata: {}, created_at: "2031-01-01T10:00:00Z" } };
  await ctx.addInitScript(([k, v, dark]: string[]) => { try { if (!localStorage.getItem("drawn")) { localStorage.setItem(k, v); localStorage.setItem("ft-dark", dark); localStorage.setItem("drawn", "1"); } } catch { /* no storage */ } }, ["sb-" + PROJECT + "-auth-token", JSON.stringify(session), look.dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    if (u.origin === ORIGIN) {
      const file = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname);
      if (!file.startsWith(DIST) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
    }
    // anything else, a mail service included, is written down as a problem and never leaves this machine
    if (u.origin !== API) { state.stray.push(req.method() + " " + u.origin + u.pathname); return route.abort(); }
    if (u.pathname === "/rest/v1/rpc/dunkin_history") return json(200, { allowed: true, stores: [], sales: [], labor: [], checks: [], item_days: [], feeds: [], pulled: null });
    if (u.pathname === "/rest/v1/rpc/dunkin_me") { const m = w.t.members.find((x) => x.user_id === who); return json(200, m ? { allowed: true, role: m.role } : { allowed: false, role: null }); }
    if (u.pathname === "/functions/v1/email-reports") {
      const headers = await req.allHeaders(), body = req.postData() || ""; let action = ""; try { const j = JSON.parse(body); action = j.action + (j.dry ? " dry" : ""); } catch { /* not JSON */ }
      if (req.method() === "POST") state.asked.push(action);
      const r = await handle(new Request(req.url(), { method: req.method(), headers, body: req.method() === "POST" ? body : undefined }), { svc: client(w), key: () => w.opt.key, send: post(w), now: () => new Date(w.clock) });
      state.allowOrigin = r.headers.get("access-control-allow-origin") || "";
      return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
    }
    if (u.pathname === "/auth/v1/logout") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" }, body: "" });
    if (u.pathname === "/auth/v1/user") return json(200, session.user);
    state.stray.push(req.method() + " " + u.pathname); return route.abort();
  });
  const page = await ctx.newPage(), errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(String(e.message)));
  page.on("console", (m: any) => { if (m.type() === "error" && !/Failed to load resource|net::ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(ORIGIN + "/#/emails");
  /** One picture, and the checks every state has to pass */
  const shot = async (name: string, full = false) => {
    await sleep(420);
    const file = name + "-" + look.name + ".png"; await page.screenshot({ path: path.join(OUT, file), fullPage: false }); shots++;
    if (full) { const main = page.locator("#main"); await main.evaluate((m: HTMLElement) => m.scrollTo(0, 0)); }
    const seen = await page.evaluate(() => ({ text: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), room: window.innerWidth, theme: document.documentElement.dataset.theme }));
    const bad = (t: string) => problems.push(file + ": " + t);
    if (seen.wide > seen.room) bad("scrolls sideways (" + seen.wide + " in " + seen.room + ")");
    if (/[\u2014\u2013]/.test(seen.text)) bad("a long dash on screen");
    if (/\b(undefined|NaN|null|\[object)\b/.test(seen.text)) bad("a raw value on screen");
    if (seen.theme !== (look.dark ? "dark" : "light")) bad("wrong theme");
    if (errors.length) bad("page errors: " + errors.join(" | "));
    if (state.stray.length) bad("a request nothing answers: " + state.stray.join(", "));
    return seen.text;
  };
  const has = async (t: string | RegExp) => { await page.getByText(t).first().waitFor({ state: "visible", timeout: 8000 }); };
  /** What the email in the preview frame says, and whether it fits its frame */
  const mail = async () => {
    const f = page.frameLocator("[data-mail-frame]"); await f.locator("body").waitFor({ state: "attached", timeout: 8000 }); await sleep(250);
    const m = await f.locator("html").evaluate((h: HTMLElement) => ({ text: h.ownerDocument.body.innerText, wide: h.scrollWidth, room: h.clientWidth }));
    if (m.wide > m.room) problems.push(look.name + ": the email in the preview scrolls sideways (" + m.wide + " in " + m.room + ")");
    // the frame hides whatever runs past its right edge, so look at each piece of the email too
    const past = await f.locator("html").evaluate((h: HTMLElement) => { const W = h.clientWidth, out: string[] = []; h.ownerDocument.querySelectorAll("body *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1) out.push(e.tagName.toLowerCase() + " +" + Math.round(r.right - W)); }); return out.slice(0, 3); });
    if (past.length) problems.push(look.name + ": the email in the preview is cut off on the right (" + past.join(", ") + ")");
    if (/[\u2014\u2013]/.test(m.text) || /\b(undefined|NaN|null|\[object)\b/.test(m.text)) problems.push(look.name + ": a long dash or a raw value in the email");
    return m.text;
  };
  const btn = (n: string | RegExp) => page.getByRole("button", { name: n }), sw = (n: string | RegExp) => page.getByRole("switch", { name: n }), tab = (n: string) => page.getByRole("radio", { name: n });
  return { page, ctx, shot, has, mail, btn, sw, tab, ...state, state };
}

/** An owner before the key is added: it says so once, previews work, every switch but sending works, and nothing can be sent */
async function ownerNoKey(look: Look) {
  const o = await open(look), { page, w } = o;
  await o.has("Your emails");
  let text = await o.shot("01-owner-no-key");
  assert.equal(text.split(NO_KEY).length - 1, 1, "the key sentence, once"); assert.equal(NO_KEY, "Email isn't connected yet. Add RESEND_API_KEY under Edge Functions > Secrets in Supabase.");
  for (const t of ["Emails", "Email me the daily report (and the weekly one on Mondays)", "Send me a test", "Sending is off", "Who gets them", "0 of 3 switched on", "person.a@example.test", "person.b@example.test", "person.c@example.test", "Recent sends", "Nothing has been sent yet.", "Preview", "Subject: Dunkin' stores: daily report for Wednesday, March 5"]) assert.ok(text.includes(t), "owner, no key: " + t);
  assert.ok(!text.includes("person.d@example.test") && !text.includes("person.e@example.test"), "only members are listed");
  let m = await o.mail(); for (const t of ["Wednesday, March 5: $8,000 in net sales at 4 stores.", "What is and is not in", "Open Flattop"]) assert.ok(m.includes(t), "daily preview: " + t);
  assert.ok(await o.btn("Send me a test").isDisabled(), "no test without the key"); assert.ok(await o.sw("Sending").isDisabled(), "the master switch can't be turned on without the key"); assert.ok(await o.btn("Send the daily report now").isDisabled(), "no send without the key");
  // the weekly preview
  await o.tab("Weekly").click(); await o.has("Subject: Dunkin' stores: weekly report for February 24 to March 2");
  m = await o.mail(); for (const t of ["Week of February 24 to March 2: $57,000 in net sales at 4 stores.", "By store", "Food cost next to the 28% line"]) assert.ok(m.includes(t), "weekly preview: " + t);
  await o.shot("02-owner-no-key-weekly");
  // my own switch, and another person's, still work
  await o.sw("Email me the daily report (and the weekly one on Mondays)").click(); await o.has("Switched on for person.a@example.test.");
  await o.sw("Email reports for person.c@example.test").click(); await o.has("2 of 3 switched on");
  text = await o.shot("03-owner-no-key-switched");
  assert.deepEqual(w.t.email_prefs.filter((p) => p.reports && [A, B, C].includes(p.user_id)).map((p) => p.user_id).sort(), [A, C], "both switches were saved");
  assert.equal(w.sent.length, 0, "nothing was sent"); assert.equal(w.t.email_log.length, 0, "nothing was logged"); assert.equal(w.t.email_settings[0].sending_on, false, "sending is still off");
  assert.equal(o.state.allowOrigin, ORIGIN, "the function answers for this site only");
  await o.ctx.close();
}

/** An owner with a (made-up) key: turn sending on with a plain confirm, send now once, a test, and the log */
async function ownerSends(look: Look) {
  const o = await open(look, { opt: { key: KEY }, first: (w) => { w.t.email_prefs.push({ user_id: B, reports: true }); } }), { page, w } = o;
  await o.has("Your emails"); await o.mail();
  let text = await o.shot("04-owner-key-off");
  assert.ok(!text.includes("isn't connected"), "no key sentence once the key is there"); assert.ok(text.includes("Sending is off") && text.includes("1 of 3 switched on") && text.includes("From Flattop Reports <reports@flattop.ai>"), "off to begin with");
  assert.ok(await o.btn("Send the daily report now").isDisabled(), "send now waits for the master switch");
  // turning it on asks first; Cancel leaves it off
  await o.sw("Sending").click(); await o.has("Turn sending on?"); text = await o.shot("05-turn-on-ask");
  assert.ok(text.includes("Nothing goes out by itself: there is no timer yet.") && text.includes("1 person switched on right now"), "the confirm says what it does");
  await o.btn("Cancel").click(); await sleep(250); assert.equal(w.t.email_settings[0].sending_on, false, "Cancel leaves it off");
  await o.sw("Sending").click(); await o.btn("Turn sending on").click(); await o.has("Sending is on."); assert.equal(w.t.email_settings[0].sending_on, true, "on after the confirm");
  await o.sw("Email me the daily report (and the weekly one on Mondays)").click(); await o.has("2 of 3 switched on");
  await o.shot("06-sending-on");
  // send now: it says who first, then sends once each
  await o.btn("Send the daily report now").click(); await o.has("Send to 2 people?"); text = await o.shot("07-send-ask");
  assert.ok(text.includes("This emails the daily report for Wednesday, March 5 to 2 people, once each."), "the confirm names the report and how many"); assert.equal(w.sent.length, 0, "asking sends nothing");
  await o.btn("Send now").click(); await o.has("Sent to 2 people."); text = await o.shot("08-sent");
  assert.deepEqual(w.sent.map((s) => s.to[0]).sort(), [ADDR[A], ADDR[B]], "one each, to the two switched on (the stand-in wrote them down; nothing left this machine)");
  assert.equal(await page.locator("[data-sent]").count(), 2, "two lines in the recent sends");
  await o.btn("Send the daily report now").click(); await o.has("Nobody to send to"); text = await o.shot("09-already");
  assert.ok(text.includes("Everyone who is switched on already has the daily report for Wednesday, March 5."), "nobody gets it twice"); await o.btn("OK").click(); assert.equal(w.sent.length, 2, "still two");
  // a test goes to the signed-in person only
  await o.btn("Send me a test").click(); await o.has("Sent to person.a@example.test, marked (test).");
  assert.deepEqual(w.sent[2].to, [ADDR[A]], "the test went to the signed-in person only"); assert.ok(w.sent[2].subject.endsWith("(test)"));
  await page.getByText("Test", { exact: true }).first().waitFor({ state: "visible", timeout: 8000 }); await o.shot("10-test-sent");
  assert.equal(await page.locator("[data-sent]").count(), 3, "three lines in the recent sends"); assert.ok(!JSON.stringify(w.t.email_log).includes("@"), "no address in the log");
  assert.deepEqual(o.asked.filter((a) => /send_now|test|set_sending/.test(a)), ["set_sending", "send_now dry", "send_now", "send_now dry", "test"], "what the page asked the function to do");
  await o.ctx.close();
}

/** A member who is not an owner: their own switch, a test, the previews, and nothing an owner has */
async function member(look: Look) {
  const o = await open(look, { who: C }), { page, w } = o;
  await o.has("Your emails"); await o.mail();
  const text = await o.shot("11-member");
  assert.ok(text.includes("Email isn't connected yet, so nothing can be sent until an owner connects it.") && !text.includes("RESEND_API_KEY"), "a member is told plainly, without the setup step");
  for (const t of ["Who gets them", "Recent sends", "Sending is off", "Send the daily report now", "person.a@example.test", "person.b@example.test"]) assert.ok(!text.includes(t), "a member does not see: " + t);
  assert.equal(await page.getByRole("switch").count(), 1, "one switch: their own");
  await o.sw("Email me the daily report (and the weekly one on Mondays)").click(); await o.has("Switched on for person.c@example.test.");
  assert.ok(w.t.email_prefs.some((p) => p.user_id === C && p.reports), "saved"); assert.equal(w.sent.length, 0);
  await o.ctx.close();
}

/** The database part is missing, and a week that is not whole yet */
async function edges(look: Look) {
  let o = await open(look, { opt: { noTables: true } });
  await o.has("Not set up yet"); let text = await o.shot("12-not-set-up");
  assert.ok(text.includes("Nothing else on the dashboard is affected."), "not set up"); await o.ctx.close();
  o = await open(look, { opt: { key: KEY, sending: true, weekly: weeklyData({ curDays: 5 }) } });
  await o.has("Your emails"); await o.tab("Weekly").click(); await o.has("Not ready to send."); await o.mail(); text = await o.shot("13-week-not-ready");
  assert.ok(text.includes("Sales for the week of Feb 24 to Mar 2 are on file for 5 of its 7 days"), "says why"); assert.ok(await o.btn("Send the weekly report now").isDisabled() && await o.btn("Send me a test").isDisabled(), "nothing to send");
  await o.ctx.close();
}

fs.mkdirSync(OUT, { recursive: true });
browser = await chromium.launch(fs.existsSync("/usr/bin/google-chrome") ? { executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] } : {});
try { for (const look of LOOKS) { await ownerNoKey(look); await ownerSends(look); await member(look); await edges(look); } }
finally { await browser.close(); }
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(shots + " pictures in " + OUT + ", every check passed");
