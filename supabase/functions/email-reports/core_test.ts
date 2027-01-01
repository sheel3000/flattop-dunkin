// Run: deno test supabase/functions/email-reports/core_test.ts
// Every action and every refusal of email-reports, against a fake database and a fake mail service. Nobody here is real:
// the people, the addresses, the stores, the numbers and the key are made up, and nothing leaves this file. No email is sent.
import { handle, NO_KEY, ORIGIN, RESEND, scrub } from "./core.ts";
import { A, ADDR, B, C, client, counterData, D, dailyData, GONE, KEY, post, type Row, weeklyData, world, type World } from "./fake.ts";
import { dailyEmail, GAP_NOTE, LEFT_NOTE } from "./daily.ts";
import { weeklyEmail } from "./weekly.ts";
import { APP, NO_FILE, NOT_IN, store } from "./look.ts";

const eq = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ": got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b)); };
const yes = (c: unknown, what: string) => { if (!c) throw new Error(what); };

async function call(w: World, token: string | null, body: unknown, method = "POST") {
  const r = await handle(new Request("https://example.test/functions/v1/email-reports", { method, headers: { ...(token ? { authorization: "Bearer " + token } : {}), "content-type": "application/json" }, body: method === "POST" ? JSON.stringify(body) : undefined }),
    { svc: client(w), key: () => w.opt.key, send: post(w), now: () => new Date(w.clock) });
  const text = await r.text();
  return { status: r.status, headers: r.headers, body: text ? JSON.parse(text) : null, text };
}
const everyAddress = Object.values(ADDR);
const holdsAddress = (x: unknown) => everyAddress.some((a) => JSON.stringify(x).includes(a)) || /@example\.test/.test(JSON.stringify(x));

// ---------- who may call
Deno.test("the page's origin only, and POST only", async () => {
  const w = world(), o = await call(w, null, null, "OPTIONS");
  eq(o.status, 204, "OPTIONS"); eq(o.headers.get("access-control-allow-origin"), ORIGIN, "allowed origin"); eq(ORIGIN, "https://flattop-dunkin.netlify.app", "the origin");
  eq((await call(w, "token-a", null, "GET")).status, 405, "GET");
});
Deno.test("no token, or a bad one: 401, whatever is asked", async () => {
  for (const action of ["state", "preview", "test", "set_pref", "set_pref_for", "set_sending", "send_now"]) {
    const w = world({ key: KEY, sending: true });
    eq((await call(w, null, { action, kind: "daily", on: true })).status, 401, action + " without a token");
    eq((await call(w, "not-a-token", { action, kind: "daily", on: true })).status, 401, action + " with a bad token");
    eq(w.sent.length, 0, "nothing sent"); eq(w.rpc.length, 0, "no numbers read"); eq(w.t.email_log.length, 0, "nothing logged");
  }
});
Deno.test("signed in but not in members: 403, whatever is asked", async () => {
  for (const action of ["state", "preview", "test", "set_pref", "set_pref_for", "set_sending", "send_now"]) {
    const w = world({ key: KEY, sending: true }), r = await call(w, "token-d", { action, kind: "daily", on: true, user_id: B });
    eq(r.status, 403, action); yes(/hasn't been added/.test(r.body.error), "says why");
    eq(w.sent.length, 0, "nothing sent"); eq(w.rpc.length, 0, "no numbers read"); eq(w.t.email_prefs.length, 1, "no switch changed"); eq(w.t.email_settings[0].sending_on, true, "master switch untouched");
  }
});
Deno.test("a member who is not an owner cannot do an owner's things", async () => {
  for (const body of [{ action: "set_pref_for", user_id: C, on: true }, { action: "set_sending", on: true }, { action: "send_now", kind: "daily" }, { action: "send_now", kind: "daily", dry: true }]) {
    const w = world({ key: KEY, sending: false }), r = await call(w, "token-b", body);
    eq(r.status, 403, body.action); eq(r.body.error, "Only an owner can do that.", "the words");
    eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_settings[0].sending_on, false, "switch still off"); eq(w.t.email_prefs.length, 1, "no switch changed");
  }
});
Deno.test("the tables are not there yet: it says so", async () => {
  const w = world({ noTables: true }), r = await call(w, "token-a", { action: "state" });
  eq(r.status, 503, "status"); eq(r.body.code, "not_set_up", "code");
});

// ---------- state
Deno.test("state for a member: connected or not, the master switch, their own switch, and nothing else", async () => {
  const w = world({ key: KEY }), r = await call(w, "token-b", { action: "state" });
  eq(r.body, { configured: true, sending_on: false, me: { reports: false, owner: false } }, "a member's state");
  const n = await call(world(), "token-b", { action: "state" });
  eq(n.body.configured, false, "no key: not connected"); yes(!r.text.includes(KEY), "the key is never sent back");
});
Deno.test("state for an owner: how many are switched on, who, and the recent sends", async () => {
  const w = world({ key: KEY });
  await call(w, "token-b", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "state" });
  eq(r.body.opted_in, 1, "one member is on (the removed person's old switch does not count)");
  eq(r.body.people.map((p: Row) => [p.user_id, p.role, p.reports, p.me]), [[A, "owner", false, true], [B, "member", true, false], [C, "member", false, false]], "members only");
  eq(r.body.from, "Flattop Reports <reports@flattop.ai>", "from"); eq(r.body.log, [], "no sends yet"); yes(!r.text.includes(KEY), "the key is never sent back");
});

// ---------- preview
Deno.test("preview works with no key, sends nothing, and is drawn on the server", async () => {
  const w = world();
  const d = await call(w, "token-b", { action: "preview", kind: "daily" }), k = await call(w, "token-b", { action: "preview", kind: "weekly", date: "2031-03-02" });
  eq(d.status, 200, "daily"); eq(d.body.report_date, "2031-03-05", "the day"); eq(d.body.subject, "Dunkin' stores: daily report for Wednesday, March 5", "the subject names the day"); yes(d.body.html.includes("Wednesday, March 5: $8,000 in net sales at 4 stores."), "the first line names the day");
  eq(k.status, 200, "weekly"); eq(k.body.report_date, "2031-03-02", "the Sunday that ends the week"); eq(k.body.subject, "Dunkin' stores: weekly report for February 24 to March 2", "weekly subject");
  eq(w.rpc, [{ fn: "email_daily_data", args: {} }, { fn: "email_counter_data", args: { p_day: "2031-03-05" } }, { fn: "email_weekly_data", args: { p_end: "2031-03-02" } }], "the reads, with the date asked for: the daily, Oracle's closing read for the daily's own day, the weekly");
  yes(d.body.html.includes("Yesterday at the counter"), "the daily carries the counter block when the database hands it over");
  eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_log.length, 0, "nothing logged"); yes(!holdsAddress(d.body) && !holdsAddress(k.body), "no address in a preview");
});
Deno.test("preview refuses a kind or a date it cannot read", async () => {
  const w = world();
  eq((await call(w, "token-a", { action: "preview", kind: "monthly" })).status, 400, "kind");
  eq((await call(w, "token-a", { action: "preview", kind: "daily", date: "2031-02-30" })).status, 400, "no such day");
  eq((await call(w, "token-a", { action: "preview", kind: "daily", date: "yesterday; drop" })).status, 400, "not a date");
  eq(w.rpc.length, 0, "no read was made");
});

// ---------- switches
Deno.test("set_pref is the caller's own switch", async () => {
  const w = world();
  eq((await call(w, "token-c", { action: "set_pref", on: true, user_id: B })).body, { ok: true, reports: true }, "on");
  eq(w.t.email_prefs.filter((p) => p.reports).map((p) => p.user_id).sort(), [C, GONE].sort(), "only the caller's row changed, whatever user_id was sent");
  await call(w, "token-c", { action: "set_pref", on: false });
  eq(w.t.email_prefs.find((p) => p.user_id === C)!.reports, false, "off"); eq((await call(w, "token-c", { action: "set_pref", on: "yes" })).status, 400, "on must be true or false");
});
Deno.test("set_pref_for: an owner switches a member, never someone who is not a member", async () => {
  const w = world();
  eq((await call(w, "token-a", { action: "set_pref_for", user_id: B, on: true })).body, { ok: true, user_id: B, reports: true }, "a member");
  eq((await call(w, "token-a", { action: "set_pref_for", user_id: D, on: true })).status, 404, "not a member");
  eq((await call(w, "token-a", { action: "set_pref_for", user_id: "everyone", on: true })).status, 400, "not an id");
  eq(w.t.email_prefs.find((p) => p.user_id === B)!.updated_by, A, "who changed it is kept");
});
Deno.test("the master switch starts off, and cannot be turned on without the key", async () => {
  const w = world(), r = await call(w, "token-a", { action: "set_sending", on: true });
  eq(r.status, 409, "refused"); eq(r.body.error, "Email isn't connected yet. Add RESEND_API_KEY under Edge Functions > Secrets in Supabase.", "the sentence"); eq(r.body.error, NO_KEY, "same words everywhere");
  eq(w.t.email_settings[0].sending_on, false, "still off");
  const k = world({ key: KEY });
  eq((await call(k, "token-a", { action: "set_sending", on: true })).body, { ok: true, sending_on: true }, "on with the key"); eq(k.t.email_settings[0].updated_by, A, "who");
  eq((await call(k, "token-a", { action: "set_sending", on: false })).body, { ok: true, sending_on: false }, "off again");
});

// ---------- a test email
Deno.test("test with no key: the sentence, and nothing is sent or logged", async () => {
  const w = world(), r = await call(w, "token-b", { action: "test", kind: "daily" });
  eq(r.status, 409, "refused"); eq(r.body.error, NO_KEY, "the sentence"); eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_log.length, 0, "nothing logged");
});
Deno.test("test goes to the caller's own address and nowhere else, even when the page asks otherwise", async () => {
  const w = world({ key: KEY, sending: false });
  const r = await call(w, "token-b", { action: "test", kind: "daily", to: ADDR[C], email: ADDR[C], user_id: C, recipients: [ADDR[A], ADDR[C]] });
  eq(r.body, { ok: true, kind: "daily", report_date: "2031-03-05" }, "sent while the master switch is off");
  eq(w.sent.length, 1, "one email"); eq(w.sent[0].to, [ADDR[B]], "to the caller only"); eq(w.sent[0].url, RESEND, "to Resend"); eq(w.sent[0].key, "Bearer " + KEY, "with the key");
  eq(w.sent[0].from, "Flattop Reports <reports@flattop.ai>", "from"); eq(w.sent[0].idem, null, "a test can be sent again"); yes(w.sent[0].subject.endsWith("(test)"), "marked as a test");
  eq(w.t.email_log.map((l) => [l.user_id, l.kind, l.report_date, l.test, l.status]), [[B, "daily", "2031-03-05", true, "sent"]], "logged by user id"); yes(!holdsAddress(w.t.email_log) && !holdsAddress(r.body), "no address in the log or the answer");
});
Deno.test("five tests in ten minutes, then wait", async () => {
  const w = world({ key: KEY });
  for (let i = 0; i < 5; i++) eq((await call(w, "token-b", { action: "test", kind: "weekly" })).status, 200, "test " + (i + 1));
  eq((await call(w, "token-b", { action: "test", kind: "weekly" })).status, 429, "the sixth"); eq(w.sent.length, 5, "five went");
  eq((await call(w, "token-c", { action: "test", kind: "weekly" })).status, 200, "someone else is not held up");
  w.clock += 11 * 60000; eq((await call(w, "token-b", { action: "test", kind: "weekly" })).status, 200, "and again after ten minutes");
});
Deno.test("a refusal from the mail service is logged without the address", async () => {
  const w = world({ key: KEY, refuse: true }), r = await call(w, "token-b", { action: "test", kind: "daily" });
  eq(r.status, 502, "passed on"); yes(/refused it \(422\)/.test(r.body.error), "with the reason"); yes(!holdsAddress(r.body), "no address in the answer");
  eq(w.t.email_log.map((l) => [l.status, l.test]), [["failed", true]], "logged as failed"); yes(w.t.email_log[0].error.includes("(email)") && !holdsAddress(w.t.email_log), "no address in the log");
  eq(scrub("bad: someone@example.test is blocked"), "bad: (email) is blocked", "scrub");
});

// ---------- send now
Deno.test("send_now refuses without the key, and refuses while the master switch is off", async () => {
  const none = world({ sending: true }); await call(none, "token-b", { action: "set_pref", on: true });
  const r = await call(none, "token-a", { action: "send_now", kind: "daily" });
  eq(r.status, 409, "no key"); eq(r.body.error, NO_KEY, "the sentence"); eq(none.sent.length, 0, "nothing sent");
  const off = world({ key: KEY, sending: false }); await call(off, "token-b", { action: "set_pref", on: true });
  const s = await call(off, "token-a", { action: "send_now", kind: "daily" });
  eq(s.status, 409, "switch off"); eq(s.body.error, "Sending is off. Turn it on first.", "the words"); eq(off.sent.length, 0, "nothing sent"); eq(off.t.email_log.length, 0, "nothing logged");
});
Deno.test("send_now: one email each to the members switched on, once", async () => {
  const w = world({ key: KEY, sending: true });
  await call(w, "token-b", { action: "set_pref", on: true }); await call(w, "token-a", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([r.body.sent, r.body.failed, r.body.already, r.body.opted_in, r.body.report_date], [2, 0, 0, 2, "2031-03-05"], "two went");
  eq(w.sent.map((s) => s.to).sort(), [[ADDR[A]], [ADDR[B]]], "one address each: c is off, and the removed person's old switch is ignored");
  eq(w.sent.map((s) => s.idem).sort(), [`flattop-dunkin-daily-2031-03-05-${A}`, `flattop-dunkin-daily-2031-03-05-${B}`], "an idempotency key per person, kind and day");
  yes(w.sent.every((s) => !s.subject.includes("test") && s.html.includes(APP) && s.text.length > 200), "the real subject, the button and a plain-text copy");
  const again = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([again.body.sent, again.body.already], [0, 2], "nobody gets it twice"); eq(w.sent.length, 2, "still two");
  await call(w, "token-c", { action: "set_pref", on: true });
  const late = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([late.body.sent, late.body.already], [1, 2], "someone switched on later gets theirs"); eq(w.sent[2].to, [ADDR[C]], "only them");
  const wk = await call(w, "token-a", { action: "send_now", kind: "weekly" });
  eq([wk.body.sent, wk.body.report_date], [3, "2031-03-02"], "the weekly is its own report"); yes(!holdsAddress(w.t.email_log) && !holdsAddress(wk.body), "no address in the log or the answers");
  eq(w.t.email_log.filter((l) => l.status === "sent" && !l.test).length, 6, "six rows in the log");
});
Deno.test("send_now: one refusal does not stop the others, and it can be tried again", async () => {
  const w = world({ key: KEY, sending: true, refuseFor: ADDR[B] });
  await call(w, "token-b", { action: "set_pref", on: true }); await call(w, "token-c", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([r.body.sent, r.body.failed], [1, 1], "one went, one failed"); yes(!holdsAddress(w.t.email_log), "the failure is logged without the address");
  w.opt.refuseFor = undefined;
  const again = await call(w, "token-a", { action: "send_now", kind: "daily" });
  eq([again.body.sent, again.body.already], [1, 1], "the failed one goes on the next try"); eq(w.sent.map((s) => s.to[0]), [ADDR[C], ADDR[B]], "each once");
});
Deno.test("send_now dry: works it out with no key and the switch off, and sends nothing", async () => {
  const w = world(); await call(w, "token-b", { action: "set_pref", on: true });
  const r = await call(w, "token-a", { action: "send_now", kind: "weekly", dry: true });
  eq([r.status, r.body.dry, r.body.would_send, r.body.opted_in, r.body.configured, r.body.sending_on], [200, true, 1, 1, false, false], "dry"); eq(w.sent.length, 0, "nothing sent"); eq(w.t.email_log.length, 0, "nothing logged");
});
Deno.test("nothing on file: nothing is sent, and it says why", async () => {
  const empty = { kind: "daily", today: "2031-03-06", day: null, on_file: false };
  const w = world({ key: KEY, sending: true, daily: empty, weekly: weeklyData({ curDays: 5 }) }); await call(w, "token-b", { action: "set_pref", on: true });
  const d = await call(w, "token-a", { action: "send_now", kind: "daily" }), k = await call(w, "token-a", { action: "send_now", kind: "weekly" }), t = await call(w, "token-a", { action: "test", kind: "daily" });
  eq([d.status, k.status, t.status], [409, 409, 409], "refused"); yes(/No complete day/.test(d.body.error) && /5 of its 7 days/.test(k.body.error), "with the reason"); eq(w.sent.length, 0, "nothing sent");
  const p = await call(w, "token-a", { action: "preview", kind: "daily" });
  eq([p.body.ready, p.body.report_date], [false, null], "the preview says it is not ready"); yes(p.body.html.includes("not in yet"), "in words");
});

// ---------- what the emails say
const clean = (html: string) => { yes(!/[\u2014\u2013]/.test(html), "no em or en dashes"); yes(!/NaN|undefined|Infinity|\[object|>null</.test(html.replace(/<style[\s\S]*?<\/style>/, "")), "no broken values"); yes(!/color:\s*(red|green)|#(c13515|b42318|d92d20|16a34a|15803d|dc2626|22c55e)/i.test(html), "no red or green"); yes(html.includes(`href="${APP}"`) && html.includes("Open Flattop"), "the button"); yes(html.includes("What is and is not in"), "the last block"); };
Deno.test("the daily email: the day first, every comparison named, the donut note word for word", () => {
  const m = dailyEmail(dailyData()); clean(m.html);
  eq(GAP_NOTE, "The gap is what was thrown out, given away, or rung up under another button (a combo or an offer). It is the most that could have been wasted, not what was.", "the note");
  yes(m.html.includes(GAP_NOTE), "the donut note is in the email"); yes(m.ready && m.report_date === "2031-03-05", "ready");
  yes(m.text.includes("Sales were up 5.3% from Wed, Feb 26, at the 4 stores with sales on both days."), "the comparison says what with, and how many stores");
  for (const t of ["Net sales", "Transactions", "Average check", "Labor hours", "Overtime hours", "Labor share of sales", "Furthest above", "Furthest below", "Most overtime", "Voids", "Comps and discounts", "Over or short", "Delivered", "Rung up", "$8.00", "20.0%", "100 Sample St"]) yes(m.html.includes(t), "has " + t);
  yes(!/90000\d/.test(m.html), "stores are shown by street, not by number");
});
Deno.test("the daily email: donuts split into paid, free on an offer, in boxes and left", () => {
  const m = dailyEmail(dailyData({ split: true })); clean(m.html);
  for (const t of ["Rung up alone, paid", "Free on an offer", "In boxes", "Left, not accounted for", "1,200 delivered", "2,000 delivered", ">490<", ">30<", ">195<", ">15<", ">280<", "40.8%", "2.5%", "23.3%", "42.5%", "#4D98FE", "#FF72AB", "#1B4F9C", "#E0E0E0", LEFT_NOTE, "counted once, as free"]) yes(m.html.includes(t), "in the split: " + t);
  yes(!m.html.includes(GAP_NOTE) && !m.html.includes("Counts these buttons"), "the older note is for the older table only");
  yes(!m.html.includes(">520<"), "the free ones are taken out of the ones rung up alone"); yes(!/combo/i.test(m.html.split("Donuts and Munchkins: delivered")[1].split("What is and is not in")[0].replace(LEFT_NOTE, "")), "no combo was rung up: combos are not mentioned");
  const d = dailyData({ split: true }); Object.assign(d.donuts, { donuts_combos: 20, donuts_left: 260, combos_open: 2 }); const c = dailyEmail(d); clean(c.html);
  yes(c.html.includes(">20<") && c.html.includes("2 combos rung up do not say how many pieces are inside, so they are not counted.") && c.html.includes("In combos"), "combos are shown when there are some, and never guessed at");
  const o = dailyEmail(dailyData()); yes(o.html.includes(GAP_NOTE) && !o.html.includes("not accounted for") && !o.html.includes("Free on an offer"), "without the split the table is as before");
});
Deno.test("the daily email: what is missing reads Not in yet, never a zero", () => {
  const m = dailyEmail(dailyData({ prev: false, labor: false, tx: false, donuts: false, deposits: false })); clean(m.html);
  yes(m.text.includes("Wed, Feb 26 is not on file, so there is no comparison with a week earlier."), "no week earlier");
  yes(m.html.split(NOT_IN).length > 6, "Not in yet, many times"); yes(!/\$0\b|>0\.0%<|>0<\/div>/.test(m.html), "no zero stands in for a missing number");
  for (const t of ["Clock-ins for this day are not on file", "Transactions for this day are not on file", "No store has a deposit entered", "No day in the last two weeks has both"]) yes(m.html.includes(t), "says why: " + t);
  yes(!m.html.includes(GAP_NOTE), "no donut note without donut numbers");
});
Deno.test("the daily email: yesterday at the counter, from Oracle's closing read for the same day", () => {
  const m = dailyEmail({ ...dailyData(), counter: counterData() }); clean(m.html);
  for (const t of ["Yesterday at the counter", "$8,100", ">900<", "$9.00", "From Crunchtime, as above", "Given away in discounts", "$450", "5.3% of sales before discounts", "How orders came in", "Drive Thru", "50.0%", "Delivery: Sample App", "2 other ways of ordering", "Top sellers", "Sample Donut", "The counter: Oracle's closing read"]) yes(m.html.includes(t), "has " + t);
  yes(m.text.includes("The labor share is Crunchtime's, the same as at the top of this email. Oracle's own is not used: some people never clock out there, so its hours run high."), "says whose labor share it is and why");
  const part = m.html.slice(m.html.indexOf("Yesterday at the counter"), m.html.indexOf("How orders came in")); yes(part.includes("20.0%") && m.html.slice(0, m.html.indexOf("Yesterday at the counter")).includes("20.0%") && !m.html.includes("21.0%") && !m.html.includes("1,701"), "Crunchtime's labor share stands in both places; Oracle's share and pay are nowhere");
  const nl = dailyEmail({ ...dailyData({ labor: false }), counter: counterData() }); clean(nl.html); yes(nl.html.includes("Yesterday at the counter") && !nl.html.includes("From Crunchtime, as above") && !nl.html.includes("21.0%"), "no clock-ins on file: the share is not in yet, and Oracle's does not fill the gap");
  yes(!m.html.includes("anything from Oracle"), "the last block no longer says nothing is from Oracle");
  yes(m.html.indexOf("Yesterday at the counter") < m.html.indexOf("Stores furthest from"), "it sits right under the day's big numbers");
});
Deno.test("the daily email: no closed read for the day, or no counter at all, and the email is exactly as it was before", () => {
  const none = dailyEmail(dailyData()); clean(none.html); yes(!/at the counter/i.test(none.html) && none.html.includes("anything from Oracle"), "without it the email is as it was");
  const open = dailyEmail({ ...dailyData(), counter: counterData({ open: true }) }); eq(open.html, none.html, "a day whose closing read is not on file: the block is left out and nothing else moves"); eq(open.text, none.text, "the plain text too");
  const other = dailyEmail({ ...dailyData(), counter: counterData({ day: "2031-03-04" }) }); eq(other.html, none.html, "a closing read for another day is never shown as this day's");
  const late = dailyEmail({ ...dailyData(), today: "2031-03-08", counter: counterData() }); yes(late.html.includes("At the counter") && !late.html.includes("Yesterday at the counter"), "it is only called yesterday when the day is yesterday");
});
Deno.test("the counter block is an extra: a database without its function still sends the daily as before", async () => {
  const w = world({ counter: "none" }), d = await call(w, "token-b", { action: "preview", kind: "daily" });
  eq(d.status, 200, "the preview still works"); yes(!/at the counter/i.test(d.body.html) && d.body.html.includes("Wednesday, March 5: $8,000 in net sales at 4 stores."), "the daily without the block");
});
Deno.test("the weekly email: two whole weeks side by side, by store", () => {
  const m = weeklyEmail(weeklyData()); clean(m.html);
  yes(m.ready && m.report_date === "2031-03-02", "ready");
  yes(m.text.includes("the week before (Feb 17 to 23), at the 4 stores with sales in both weeks."), "the comparison says what with");
  for (const t of ["By store", "Trans.", "OT hrs", "What the donut kitchen billed", "Delivery Fee", "National DCP price changes", "Sample Cups", "Food cost next to the 28% line", "The line is 28%", "What is and is not in"]) yes(m.html.includes(t), "has " + t);
  yes(!m.html.includes("Delivery Fee (Delivery Fee)"), "a fee's name is written once");
  eq(m.html.split("over the line").length - 1, 1, "only the store above 28% is marked");
  yes(m.html.length < 100000, "small enough that Gmail shows all of it");
});
Deno.test("the weekly email: a week before with days missing is not compared", () => {
  const m = weeklyEmail(weeklyData({ beforeDays: 4, txDays: 4 })); clean(m.html);
  yes(m.ready, "this week is whole, so it goes");
  yes(m.text.includes("The week before (Feb 17 to 23) has sales on file for 4 of its 7 days, so the two weeks are not compared yet."), "says why");
  yes(m.text.includes("Transactions are on file for 4 of the week's 7 days"), "transactions not in yet"); yes(!m.html.includes("Trans.</th>"), "no transactions column");
  yes(!/vs Feb 17/.test(m.html), "no percent against a part week");
});
Deno.test("the weekly email: not sent when its own week is not whole or not over", () => {
  const part = weeklyEmail(weeklyData({ curDays: 5 })), early = weeklyEmail(weeklyData({ over: false }));
  yes(!part.ready && /5 of its 7 days \(missing: Sat, Mar 1 and Sun, Mar 2\)/.test(part.why), "part week"); yes(!early.ready && /has not ended yet/.test(early.why), "not over");
  yes(!part.html.includes("$57,000"), "a part week is not added up");
});
Deno.test("food cost: only from real bills and sales, and marked only when over the line", () => {
  const over = weeklyEmail(weeklyData({ foodPct: 30 })), under = weeklyEmail(weeklyData({ foodPct: 26 })), noSales = weeklyEmail(weeklyData({ foodDays: 5 })), noBill = weeklyEmail(weeklyData({ kitchen: false }));
  yes(over.html.includes("Over the 28% line") && over.html.includes(">30.0%<"), "over"); yes(under.html.includes("The line is 28%") && !under.html.includes("Over the 28% line"), "under");
  yes(noSales.html.includes("Sales are on file for 5 of the 7 days from Feb 23 to Mar 1, so food cost cannot be worked out"), "sales missing"); yes(noBill.html.includes("is not on file (the latest is dated Sat, Feb 15)"), "bill missing");
  yes(under.html.includes("1 store is not on the Supplyit login that is read"), "and why the other stores have none");
});

// ---------- the site's rules: labor's share, overtime by state, street names
Deno.test("labor share: stores without both hours and $100 in sales are left out, and the email says how many", () => {
  const all = dailyEmail(dailyData()); yes(!all.html.includes("left out of it"), "nobody left out: nothing is said");
  const d = dailyData(); Object.assign(d.labor, { left_out: 1, share_stores: 3, cost: 1500, net: 6000 }); const m = dailyEmail(d); clean(m.html);
  yes(m.html.includes("25.0%"), "the share is over the sales of the stores that count, not of every store"); yes(m.html.includes("at stores with hours worked and at least $100 in sales") && m.html.includes("1 store did not have both that day and is left out of it."), "and says so");
  const w = weeklyData(); Object.assign(w.week.labor, { left_out: 3 }); const k = weeklyEmail(w); clean(k.html); yes(k.html.includes("3 store days of the week's 28 did not have both and are left out."), "the weekly counts store days");
});
Deno.test("the weekly: a store with too few days with hours has no labor share, and a day's labor is in by the stores that sold", () => {
  const w = weeklyData(); w.stores[0].bdays = 5; yes(weeklyEmail(w).text.split(NOT_IN).length === weeklyEmail(weeklyData()).text.split(NOT_IN).length + 1, "5 of 7 days is under eight in ten");
  w.stores[0].bdays = 6; eq(weeklyEmail(w).text, weeklyEmail(weeklyData()).text, "6 of 7 is enough");
  const h = weeklyData(); Object.assign(h.days[13], { labor_stores: 2, sal_stores: 2, both_stores: 2 }); yes(!/Clock-ins are on file for/.test(weeklyEmail(h).html), "stores that were shut do not make a day's clock-ins missing");
  const g = weeklyData(); Object.assign(g.days[13], { both_stores: 1 }); yes(weeklyEmail(g).html.includes("Clock-ins are on file for 6 of the week's 7 days, so labor is not in yet."), "a day when most stores that sold have no hours is missing");
});
Deno.test("overtime: only states where it is on file are counted, the others read Not on file, never 0", () => {
  const m = dailyEmail(dailyData()); clean(m.html);
  yes(m.html.includes("2 of 3 Illinois stores had overtime. Overtime is not on file for Indiana and Michigan."), "x of y is out of the stores that report it"); yes(m.html.includes("Overtime is for Illinois stores only. It is not on file for Indiana and Michigan."), "and under the big numbers");
  const d = dailyData(); Object.assign(d.labor, { ot: null, ot_stores: 0, ot_base: 0, ot_states: [], ot_none: ["IN"] }); d.labor.both.ot = d.labor.both.ot_was = null; d.overtime = []; const n = dailyEmail(d); clean(n.html);
  yes(n.html.includes(">" + NO_FILE + "<") && n.html.includes("Overtime is not on file for Indiana.") && !/>0\.0</.test(n.html), "no state with overtime: not on file");
  const a = dailyData(); Object.assign(a.labor, { ot_none: [], ot_states: ["IL", "IN"], ot_base: 4 }); yes(dailyEmail(a).html.includes("2 of 4 Illinois and Indiana stores had overtime.") && !dailyEmail(a).html.includes("not on file for"), "a state joins once it has some");
  const k = weeklyEmail(weeklyData()); clean(k.html); eq(k.html.split(">" + NO_FILE + "<").length - 1, 1, "the one store in Indiana, once: no week before under it"); yes(k.html.includes("Overtime is for Illinois stores only. It is not on file for Indiana."), "the weekly says so too"); yes(k.html.includes("6.0 Feb 17 to Feb 23"), "the week before is added up over the same stores");
});
Deno.test("a manager clock left out of labor is said, with its stores and dollars, and only when there is one", () => {
  const was = [dailyEmail(dailyData()).html, weeklyEmail(weeklyData()).html]; yes(!was.join("").includes("manager clock"), "no such clock: nothing is said");
  const at = [{ name: "900001 - 100Sample Route 59", city: "Sampleton" }, { name: "900002 - 2 <b>Made</b> Up St", city: null }], d = dailyData(); d.labor.clock = { stores: at, hours: 43, ot: 43, cost: 1130.05, confirmed: false }; d.overtime[0].clock = true;
  const m = dailyEmail(d); clean(m.html); yes(m.html.includes("Adjusted: manager clocks that never stop are left out of labor at 100 Sample Route 59 and 2 &lt;b&gt;Made&lt;/b&gt; Up St ($1,130 that day). This is our reading, not confirmed by payroll."), "the daily says what was left out, and that it is our reading"); eq(m.html.split("manager clock left out").length - 1, 1, "only the store it touches is marked");
  const w = weeklyData(); w.week.labor.clock = { stores: at.slice(0, 1), hours: 150, ot: 100, cost: 2877.33, confirmed: true }; w.stores[0].clock = true;
  const k = weeklyEmail(w); clean(k.html); yes(k.html.includes("Adjusted: a manager clock that never stops is left out of labor at 100 Sample Route 59 ($2,877 in the week). Payroll said those hours are not paid."), "the weekly, once payroll has answered"); eq(k.html.split("manager clock left out").length - 1, 1, "and its row");
  const z = dailyData({ labor: false }); z.labor.clock = d.labor.clock; yes(!dailyEmail(z).html.includes("Adjusted"), "no clock-ins on file: nothing to adjust");
});
Deno.test("a store's street gets the space its vendor left out, as on the site", () => {
  for (const [a, b] of [["900001 - 100Sample Route 59", "100 Sample Route 59"], ["900001 - 100 Sample St", "100 Sample St"], ["900001 - 100 95th St", "100 95th St"], ["900001 - 11th St", "11th St"], ["100N Main St", "100N Main St"], ["", "A store"]]) eq(store(a), b, a);
});
