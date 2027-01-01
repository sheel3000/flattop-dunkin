// Draws Settings (People and Account) from the built app and checks what it shows, on a phone and a laptop, light and dark.
// Nothing here reaches the real project or the real site: every request the page makes is answered in this file. The
// admin-users answers come from the function's own code (core.ts) on the fake client (fake.ts), so the page is driven
// by the same rules the real function runs. Nobody here is real: the people, the passwords and the tokens are made up.
//
// Run, from the repo: (cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/settings.draw.ts /tmp/settings-shots
// Needs Playwright with Chromium (npm i -g playwright). Writes one picture per state into the folder named.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { handle, ORIGIN } from "../../supabase/functions/admin-users/core.ts";
import { A, B, C, D, client, world, type Opt, type World } from "../../supabase/functions/admin-users/fake.ts";

const { chromium } = createRequire(import.meta.url)("playwright");
const OUT = path.resolve(process.argv[2] || "/tmp/settings-shots"), DIST = path.resolve(import.meta.dirname, "../dist");
const PROJECT = "aivtwfnbawtiprbtsgma", API = "https://" + PROJECT + ".supabase.co";
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
/** A token in the right shape and nothing more. It is never checked by anything real */
const token = (id: string) => b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: id, role: "authenticated", exp: 4102444800 }) + ".made-up";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Look = { name: string; w: number; h: number; phone: boolean; dark: boolean };
const LOOKS: Look[] = [{ name: "phone-light", w: 390, h: 844, phone: true, dark: false }, { name: "phone-dark", w: 390, h: 844, phone: true, dark: true }, { name: "laptop-light", w: 1280, h: 800, phone: false, dark: false }, { name: "laptop-dark", w: 1280, h: 800, phone: false, dark: true }];
type How = { /** what the page thinks today is */ today?: string; /** who is signed in */ who?: string; opt?: Opt; /** another owner lowers the signed-in owner just as they change somebody */ loweredMeanwhile?: boolean; /** change the made-up world before the page opens */ first?: (w: World) => void; /** hold the list back this long */ slowList?: number; slowMe?: number; /** what dunkin_me() does */ me?: "ok" | "missing" | "down"; /** the function can't be reached at all */ offline?: boolean; /** listUsers fails with these words */ listFails?: string };

let browser: any, shots = 0;
const problems: string[] = [];

async function open(look: Look, how: How = {}) {
  const w = world(how.opt); how.first?.(w);
  const who = how.who || A, acct = w.accounts.find((a) => a.id === who)!; w.tokens[token(who)] = who;
  const state = { w, how, asked: [] as string[], headers: new Set<string>(), stray: [] as string[], allowOrigin: "", ownPassword: [] as string[] };
  if (how.loweredMeanwhile) w.opt.afterCheck = (x) => { if (state.asked[state.asked.length - 1] !== "list") x.members[0].role = "member"; };
  const ctx = await browser.newContext({ viewport: { width: look.w, height: look.h }, deviceScaleFactor: look.phone ? 2 : 1, isMobile: look.phone, hasTouch: look.phone });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
  const session = { access_token: token(who), token_type: "bearer", expires_in: 3600, expires_at: 4102444800, refresh_token: "made-up", user: { id: who, aud: "authenticated", role: "authenticated", email: acct.email, app_metadata: {}, user_metadata: {}, created_at: acct.created_at } };
  await ctx.addInitScript(([k, v, dark]: string[]) => { try { if (!localStorage.getItem("drawn")) { localStorage.setItem(k, v); localStorage.setItem("ft-dark", dark); localStorage.setItem("drawn", "1"); } } catch { /* no storage */ } }, ["sb-" + PROJECT + "-auth-token", JSON.stringify(session), look.dark ? "1" : "0"]);
  await ctx.route("**/*", async (route: any) => {
    const req = route.request(), u = new URL(req.url()), json = (status: number, body: unknown) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    if (u.origin === ORIGIN) {
      const file = path.join(DIST, u.pathname === "/" ? "index.html" : u.pathname);
      if (!file.startsWith(DIST) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
    }
    if (u.origin !== API) { state.stray.push(req.method() + " " + u.origin + u.pathname); return route.abort(); }
    if (u.pathname === "/rest/v1/rpc/dunkin_history") return json(200, { allowed: true, stores: [], sales: [], labor: [], checks: [], item_days: [], feeds: [], pulled: null });
    if (u.pathname === "/rest/v1/rpc/dunkin_me") {
      if (how.slowMe) await sleep(how.slowMe);
      if (how.me === "down") return json(500, { code: "XX000", message: "made-up failure" });
      if (how.me === "missing") return json(404, { code: "PGRST202", message: "Could not find the function public.dunkin_me in the schema cache" });
      const m = w.members.find((x) => x.user_id === who); return json(200, m ? { allowed: true, role: m.role } : { allowed: false, role: null });
    }
    if (u.pathname === "/functions/v1/admin-users") {
      const headers = await req.allHeaders(), body = req.postData() || ""; let action = ""; try { action = JSON.parse(body).action; } catch { /* not JSON */ }
      state.asked.push(action); Object.keys(headers).forEach((h) => state.headers.add(h.toLowerCase()));
      if (how.offline) return route.abort();
      if (how.slowList && action === "list") await sleep(how.slowList);
      const svc = client(w); if (how.listFails) svc.auth.admin.listUsers = () => Promise.resolve({ data: null, error: { message: how.listFails } });
      const r = await handle(new Request(req.url(), { method: req.method(), headers, body }), svc);
      state.allowOrigin = r.headers.get("access-control-allow-origin") || "";
      return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
    }
    if (u.pathname === "/auth/v1/logout") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" }, body: "" });
    if (u.pathname === "/auth/v1/user") { if (req.method() === "PUT") state.ownPassword.push(JSON.parse(req.postData() || "{}").password); return json(200, session.user); }
    state.stray.push(req.method() + " " + u.pathname); return route.abort();
  });
  const page = await ctx.newPage(), errors: string[] = [];
  if (how.today) await page.clock.setFixedTime(new Date(how.today));
  page.on("pageerror", (e: Error) => errors.push(String(e.message)));
  page.on("console", (m: any) => { if (m.type() === "error" && !/Failed to load resource|net::ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(ORIGIN + "/#/settings");
  /** One picture, and the checks every state has to pass */
  const shot = async (name: string) => {
    await sleep(380);
    const file = name + "-" + look.name + ".png"; await page.screenshot({ path: path.join(OUT, file) }); shots++;
    const seen = await page.evaluate(() => ({ text: document.body.innerText, wide: Math.max(document.documentElement.scrollWidth, document.getElementById("main")?.scrollWidth || 0), room: window.innerWidth, mainRoom: document.getElementById("main")?.clientWidth || 0, theme: document.documentElement.dataset.theme }));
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
  return { page, ctx, shot, has, ...state, state };
}

/** The whole owner visit: list, add, change a role, new password, remove, let someone in, own account */
async function owner(look: Look) {
  const o = await open(look), { page, w } = o, btn = (n: string | RegExp) => page.getByRole("button", { name: n });
  await o.has("3 people with access");
  let text = await o.shot("01-people");
  for (const t of ["Settings", "Who can open this dashboard", "Everyone here sees every store", "person.a@example.test", "person.b@example.test", "person.c@example.test", "1 sign-in with no access", "person.d@example.test", "You", "Add a person"]) assert.ok(text.includes(t), "people: " + t);
  await btn("About Settings").click(); await o.has("Sees every store, manages people and emails."); const roles = await page.locator("[data-info]").innerText(); for (const t of ["Owner", "Member", "Sees every store."]) assert.ok(roles.includes(t), "behind the i: " + t); await btn("Close").click(); await sleep(250);
  assert.equal(await page.locator("[data-person]").count(), 3); assert.equal(await page.locator("[data-waiting]").count(), 1);
  assert.equal(await page.locator("[data-person]").first().getByRole("button").count(), 0, "no Edit on your own line");
  assert.ok(look.phone ? /Owner\. Added Dec 1(, 2026)?\. Last in Dec 30(, 2026)?/.test(text) : /Person\s+Role\s+Added\s+Last sign-in/.test(text), "role, added and last sign-in are shown");
  assert.ok(!/store access|which stores|region/i.test(text), "no per-store access is offered");

  // add a person: first an address that already has a sign-in, and the function's own words come back
  await btn("Add a person").click(); await o.has("Temporary password");
  const code = page.locator("[role=dialog] code[data-temp-pw]"), pw1 = (await code.innerText()).trim(); assert.match(pw1, /^[A-HJ-NP-Za-km-z2-9]{14}$/, "a generated password, 14 characters that read out loud");
  await btn("New one").click(); const pw = (await code.innerText()).trim(); assert.notEqual(pw, pw1, "New one makes another");
  await page.locator("[role=dialog]").getByRole("button", { name: "Copy" }).click(); await o.has("Copied");
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), pw, "Copy puts the password shown on the clipboard");
  await page.getByPlaceholder("name@example.com").fill("person.d@example.test");
  text = await o.shot("02-add");
  for (const t of ["Add a person", "Email", "Role", "Owner", "Sees every store, manages people and emails", "Member", "Sees every store", "Send this to them yourself. Flattop doesn't email it. Ask them to change it after they sign in, under Settings, Account."]) assert.ok(text.includes(t), "add: " + t);
  await btn("Add person").click(); await o.has("That email already has a sign-in. Find it in the list and give it access there.");
  await o.shot("03-add-refused"); assert.equal(w.accounts.length, 4, "nothing was made"); assert.equal(await page.getByText("That email already has a sign-in.").count(), 1, "said once, in the drawer");
  await page.getByPlaceholder("name@example.com").fill("Person.Z@example.test"); await btn("Add person").click();
  await o.has("4 people with access"); text = await o.shot("04-added");
  assert.ok(text.includes("Added person.z@example.test as a member. Send them flattop-dunkin.netlify.app and this temporary password yourself:") && text.includes(pw) && text.includes("It won't be shown again, and Flattop doesn't email it. Ask them to change it under Settings, Account."), "added: the words and the password, once");
  const made = w.accounts.find((a) => a.email === "person.z@example.test")!; assert.equal(made.password, pw, "the password sent is the one shown"); assert.deepEqual([w.members.find((m) => m.user_id === made.id)!.role, w.members.find((m) => m.user_id === made.id)!.added_by], ["member", A]);
  await page.locator("[role=status]").getByRole("button", { name: "Copy" }).click(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), pw);
  await btn("Close").click(); await sleep(150); assert.ok(!(await page.content()).includes(pw), "after Close the password is nowhere on the page");

  // change a role
  await page.locator("[data-person]", { hasText: "person.c@example.test" }).getByRole("button", { name: "Edit" }).click(); await o.has("Give a new temporary password");
  text = await o.shot("05-edit"); assert.ok(text.includes("Member: sees every store") && text.includes("Remove this person"), "edit");
  assert.ok(await btn("Save role").isDisabled(), "nothing to save until the role changes");
  await page.locator("[role=dialog]").getByRole("button", { name: /^Owner/ }).click(); await btn("Save role").click();
  await o.has("is now an owner."); await o.shot("06-role-changed"); assert.equal(w.members.find((m) => m.user_id === C)!.role, "owner");
  await btn("Close").click();

  // a new temporary password for another owner
  await page.locator("[data-person]", { hasText: "person.b@example.test" }).getByRole("button", { name: "Edit" }).click();
  await page.getByText("Give a new temporary password").click(); await o.has("Their old one stops working.");
  await o.shot("07-password-ask"); assert.equal(w.accounts.find((a) => a.id === B)!.password, undefined, "nothing changes until it is confirmed");
  await btn("Make a new password").click(); await o.has("New temporary password for");
  text = await o.shot("08-password-done"); const pw2 = w.accounts.find((a) => a.id === B)!.password!; assert.match(pw2, /^[A-HJ-NP-Za-km-z2-9]{14}$/); assert.ok(text.includes(pw2) && text.includes("Send it to them yourself:"), "the new password is shown once");
  await btn("Close").click(); await sleep(150); assert.ok(!(await page.content()).includes(pw2));

  // remove, with a plain confirm; Keep leaves everything as it was
  const edit = async (who: string) => { await page.locator("[data-person]", { hasText: who }).getByRole("button", { name: "Edit" }).click(); await page.getByText("Remove this person").click(); await o.has("You can add them again later."); };
  await edit("person.c@example.test"); text = await o.shot("09-remove-ask");
  assert.ok(text.includes("This removes access for person.c@example.test and deletes their sign-in. They can't open the dashboard anymore. You can add them again later."), "remove: the confirm");
  await btn("Keep").click(); await page.locator("[role=dialog]").getByRole("button", { name: "Close" }).click(); await sleep(250); assert.ok(w.accounts.some((a) => a.id === C) && w.members.some((m) => m.user_id === C), "Keep removes nobody");
  await edit("person.c@example.test"); await btn("Remove for good").click(); await o.has("Their access and their sign-in are gone.");
  await o.shot("10-removed"); assert.ok(!w.accounts.some((a) => a.id === C) && !w.members.some((m) => m.user_id === C), "access and sign-in both gone"); await o.has("3 people with access");
  await btn("Close").click();

  // let in someone who made their own sign-in
  await btn("Give access").click(); await o.has("No access yet"); await o.shot("11-give-access");
  await page.locator("[role=dialog]").getByRole("button", { name: "Give access" }).click(); await o.has("now has access as a member.");
  assert.deepEqual([w.members.find((m) => m.user_id === D)!.role, w.members.find((m) => m.user_id === D)!.added_by], ["member", A]); assert.equal(await page.locator("[data-waiting]").count(), 0);
  await btn("Close").click();

  // your own account
  await page.locator("#main nav").getByRole("button", { name: "Your account" }).click(); await o.has("Change password");
  text = await o.shot("12-account-owner"); for (const t of ["person.a@example.test", "Owner: sees every store, manages people and emails", "Sign out", look.dark ? "Light mode" : "Dark mode"]) assert.ok(text.includes(t), "account: " + t);
  await page.getByText("Change password").click(); await o.has("Type it again");
  await page.locator("input[type=password]").nth(0).fill("Made-Up-Pass-123"); await page.locator("input[type=password]").nth(1).fill("Made-Up-Pass-124"); await page.locator("[role=dialog]").getByRole("button", { name: "Change password" }).click();
  await o.has("The two passwords don't match"); await o.shot("13-own-password");
  await page.locator("input[type=password]").nth(1).fill("Made-Up-Pass-123"); await page.locator("[role=dialog]").getByRole("button", { name: "Change password" }).click();
  await o.has("Password changed."); assert.deepEqual(o.state.ownPassword, ["Made-Up-Pass-123"], "your own password goes to the sign-in service once, and not to the function");

  // what the page sent: nothing the function's preflight answer doesn't allow, and only the actions that were tapped
  assert.equal(o.state.allowOrigin, "https://flattop-dunkin.netlify.app", "the function answers for the dashboard's address");
  const allowed = ["authorization", "x-client-info", "apikey", "content-type"], browserOwn = /^(accept|accept-language|accept-encoding|content-length|origin|referer|user-agent|host|connection|priority|sec-.*)$/;
  const extra = [...o.state.headers].filter((h) => !allowed.includes(h) && !browserOwn.test(h)); assert.deepEqual(extra, [], "headers the function's preflight answer doesn't allow");
  assert.deepEqual(o.asked.filter((a) => a !== "list"), ["create", "create", "set_role", "reset_password", "remove", "set_role"], "only what was tapped was asked");
  await o.ctx.close();
}

/** Every other state, each in a fresh visit */
async function states(look: Look) {
  const btn = (p: any, n: string | RegExp) => p.getByRole("button", { name: n });
  // only the owner so far
  let o = await open(look, { first: (w) => { w.accounts = w.accounts.slice(0, 1); w.members = w.members.slice(0, 1); } });
  await o.has("1 person with access"); let text = await o.shot("20-only-you"); assert.ok(text.includes("It's only you so far. Tap Add a person to let someone else in."), "only you: the words"); await o.ctx.close();

  // loading, then the list
  o = await open(look, { slowList: 1500 }); await o.has("Loading people"); await o.shot("21-loading"); await o.has("3 people with access"); await o.ctx.close();
  o = await open(look, { slowMe: 1500 }); await o.has("Checking your access"); text = await o.shot("22-checking"); assert.ok(text.includes("Sign out"), "sign out is there while it checks"); await o.ctx.close();

  // failed, with the function's own words (and no address in them); Try again works once it is back
  o = await open(look, { listFails: "Database error finding users near person.b@example.test" }); await o.has("Couldn't load people");
  text = await o.shot("23-failed"); assert.ok(text.includes("Database error finding users near (email)") && text.includes("Try again") && !text.includes("person.b@"), "failed: the function's words, scrubbed");
  delete o.state.how.listFails; await btn(o.page, "Try again").click(); await o.has("3 people with access"); await o.ctx.close();
  o = await open(look, { offline: true }); await o.has("Couldn't load people"); text = await o.shot("24-offline"); assert.ok(text.includes("That didn't go through. Check your connection and try again."), "offline: the words"); await o.ctx.close();
  o = await open(look, { opt: { noRoleColumn: true } }); await o.has("Not set up yet"); await o.shot("25-not-set-up"); await o.ctx.close();
  o = await open(look, { me: "down" }); await o.has("Couldn't check your access"); text = await o.shot("26-check-failed"); assert.ok(text.includes("Try again") && text.includes("Sign out") && !text.includes("people with access"), "check failed: words, and no list"); assert.deepEqual(o.asked, [], "the function is not asked"); await o.ctx.close();

  // the last owner: another owner lowered you a moment ago, so the function refuses and the page says its words
  o = await open(look, { loweredMeanwhile: true }); await o.has("3 people with access");
  await o.page.locator("[data-person]", { hasText: "person.b@example.test" }).getByRole("button", { name: "Edit" }).click(); await o.has("Give a new temporary password");
  await o.page.locator("[role=dialog]").getByRole("button", { name: /^Member/ }).click(); await btn(o.page, "Save role").click(); await o.has("There has to be at least one owner.");
  await o.shot("27-last-owner"); assert.equal(o.w.members.find((m) => m.user_id === B)!.role, "owner", "the last owner stays an owner"); await o.ctx.close();

  // a member: their own account line and Sign out, and People is never drawn or asked for
  o = await open(look, { who: C }); await o.has("Member: sees every store");
  text = await o.shot("30-member"); for (const t of ["Settings", "person.c@example.test", "Member: sees every store", "Change password", "Sign out"]) assert.ok(text.includes(t), "member: " + t);
  assert.ok(!/people with access|Add a person|person\.a@|person\.b@|People/.test(text), "a member sees nobody else and no People");
  await o.page.evaluate(() => { location.hash = "#/settings/people"; }); await sleep(400); assert.ok(!(await o.page.evaluate(() => document.body.innerText)).includes("people with access"), "the People address shows a member nothing more");
  assert.deepEqual(o.asked, [], "a member's page never asks the function");
  await btn(o.page, "Sign out").click(); await o.has("Sign in"); await o.shot("31-signed-out"); await o.ctx.close();

  // where Settings sits: the bottom of the sidebar, and in More on a phone
  o = await open(look); await o.has("3 people with access");
  if (look.phone) { await btn(o.page, "More").click(); await sleep(300); const tiles = await o.page.locator("[role=dialog] button").allInnerTexts(); assert.ok(tiles.some((t: string) => t.trim() === "Accounts"), "Settings > Accounts is in More"); await o.shot("40-more"); }
  else { const side = (await o.page.locator("aside button").allInnerTexts()).map((t: string) => t.trim()), at = side.indexOf("Settings"); assert.ok(at > side.indexOf("Data") && at === side.length - 2, "Settings is the last page in the sidebar, above the account menu"); assert.equal(await o.page.locator("aside button[aria-current=page]").innerText(), "Settings"); }
  await o.ctx.close();
}

/** Other widths, and the day after New Year when every date carries its year: nothing scrolls sideways and no date is split */
async function widths() {
  for (const w of [320, 360, 640, 768, 1024, 1280]) {
    const o = await open({ name: w + "-wide", w, h: 800, phone: w < 640, dark: false }, { today: "2027-01-02T15:00:00Z" }); await o.has("3 people with access");
    const text = await o.shot("50-next-year"); assert.ok(text.includes("Dec 30, 2026"), "the year is shown once it isn't this year");
    const tall = await o.page.evaluate(() => [...document.querySelectorAll("[data-person] span.whitespace-nowrap")].filter((e) => (e as HTMLElement).offsetParent).map((e) => e.getBoundingClientRect().height));
    assert.ok(tall.length >= 6 && tall.every((h: number) => h < 30), w + " wide: a date is split over two lines");
    await o.page.getByRole("button", { name: "Add a person" }).click(); await o.has("Temporary password"); await o.shot("51-add"); await o.ctx.close();
  }
}

fs.mkdirSync(OUT, { recursive: true });
assert.ok(fs.existsSync(path.join(DIST, "index.html")), "build the app first: cd app && npm run build");
browser = await chromium.launch({ args: ["--no-sandbox"] });
let failed = 0;
for (const look of LOOKS) for (const [what, run] of [["owner", owner], ["states", states]] as const) {
  try { await run(look); console.log("ok   " + look.name + " " + what); }
  catch (e) { failed++; console.log("FAIL " + look.name + " " + what + ": " + String((e as Error).message).split("\n")[0]); }
}
try { await widths(); console.log("ok   other widths"); } catch (e) { failed++; console.log("FAIL other widths: " + String((e as Error).message).split("\n")[0]); }
await browser.close();
for (const p of problems) console.log("PROBLEM " + p);
console.log(shots + " pictures in " + OUT + ", " + failed + " failed, " + problems.length + " problems");
process.exit(failed || problems.length ? 1 : 0);
