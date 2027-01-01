// A read-only look at a vendor site through a signed-in Kernel browser login. The sites are rows of the table look_sites
// (today: oracle, ndcp, supplyit). The account owner signs in on Kernel's own page; the login is never here.
// Held to reading:
//   1. Every request the browser tries to send is checked before it leaves. GET passes unless its path holds a write word.
//      A POST to the site passes only when its path holds a read word and no write word. PUT, PATCH, DELETE are stopped and listed.
//      Named exceptions live in the table look_allow (site, host, path, why): a request whose address starts with one passes.
//   2. Never signs out: sign-out, session end and token revoke are stopped on any host.
//   3. Addresses for employees, payroll, users, security, admin, cart, checkout and payment are refused and not recorded.
//   4. Clicks are only on menu items, tabs and links named in the request; never one that saves, deletes, orders, pays or submits.
//      ("Add Locations" and "Select Locations" are allowed: they only choose which stores a report covers.)
//      The only things ever typed are dates, a short search word, and the column list of an export (owner said yes, Dec 31), and the only
//      buttons pressed are Search / Go / Apply / View / Find / Refresh / Build Report. A report is never asked for by email.
// explore: what a page and its frames show (menu words, headings, an outline of the text without its pickers, form fields) and each
//   data call (path, parameter names, field names, types; for a non-JSON answer just its kind). Extras:
//   clicks: [label] (a label starting with ~ matches part of the text; ending in #2 takes the second match), settle: ms to wait after the last click, find: "word" returns the page text around that word,
//   pick_option { picker name: option text or "#index" }, fill_dates: ["MM/DD/YYYY", ...] (chosen on the page's own calendar),
//   date_boxes { input name: "MM/DD/YYYY" } sets a date box BY ITS NAME through the page's own calendar (opens it, goes to the month,
//   picks the day), in the order given; it answers with what each box held before and after. Added Jan 1, 2027; nothing else changes without it.
//   ask_again { dates: ["YYYY-MM-DD" or "YYYY-MM-DD..YYYY-MM-DD"], only: [part of a report part's name], system, type, locations, pause, max }
//   (oracle only, with values): after the clicks have opened a report and the page has run it, each of the page's own report requests
//   (only those at an address named in look_allow, i.e. "generate") is asked again from the page, unchanged except for the business
//   date (and, if given, the store list), one at a time with a pause; it stops at the first answer that is not 200 or when time runs
//   short, and says which dates were done. Added Jan 1, 2027; nothing else changes without it.
//   A calendar date needs type: 1 and system: "" (with a named system such as MostRecentOperations or Yesterday Oracle answers for
//   that named period whatever date is sent). Two more choices inside ask_again, added Jan 1, 2027, nothing changes without them:
//   each_location: true asks once for EACH store of `locations` (up to 40) instead of all of them together, and
//   partial: true keeps the answers already received when time runs short in the middle of a date.
//   margin: 1.1 to 1.5 (inside ask_again; 1.5 without it): how much time must be left, as a multiple of the slowest answer so far,
//   before another request is sent. Added Jan 1, 2027; nothing changes without it.
//   span: "star" or "days" (inside ask_again): how a date written "YYYY-MM-DD..YYYY-MM-DD" is sent. Without it the two ends are sent
//   as two values, as before (Oracle adds those two days together). "star" sends them as ONE value "start*end", the form Oracle's own
//   pages use for a range; "days" sends every calendar day from the first to the last as separate values. With span a range longer
//   than 31 days, one that ends before it starts, or one with a day that is not on the calendar is left out. Single dates are sent as before. Added Jan 1, 2027; nothing
//   changes without it.
//   fill_text { input name: word or date }, set_checks { name: choice } chooses a radio or ticks a box of a report filter, tick: [label] ticks a box by its label,
//   column_spec: "..." writes the column list of an export into its Column Specification box,
//   press: "Search" | "Go" | "Apply" | "Build Report"; with post_form: true the form's answer is asked for the way the button would
//   (following the report address it names) and read as tables or the rows of a CSV, instead of pressing.
//   rows: N reads the first N rows of each table (columns that name a person are hidden),
//   line_table: "word" also reads, whole, each table after a page's first six whose headings hold that word (an invoice's line table):
//   up to `rows` of its lines, with a heading row inside it (a category) kept as ["#", its text]. Added Jan 1, 2027; nothing else changes without it.
//   pick_first: true chooses the pick_option pickers right after the page opens, BEFORE any click (a store chosen, then an invoice
//   clicked), and not again afterwards; if a picker cannot be chosen the run stops there. Added Jan 1, 2027; nothing else changes without it.
//   skip_tables: ["BILL TO", "SHIP TO"] leaves out, whole, every table whose FIRST heading is one of these (any letter case): it is
//   dropped inside the browser run, before anything is returned or kept, and did.skipped_tables says how many were left out. The other
//   tables come back exactly as without it. With it, the loose text of a popped window or of a posted form's answer is left out too.
//   Added Jan 1, 2027; nothing else changes without it.
//   values: [path part] (oracle only) returns the text of a report's answer,
//   each: { name, from, count, press, once: [picker names chosen once before the walk] } walks a picker's options (choosing the other
//   pickers, typing and pressing at each if asked) and reads the tables,
//   more_urls: [...] opens each address and reads it (visit_clicks: [labels] are clicked there first),
//   each_click: { start, labels } opens start, clicks a label, then reads more_urls, for each label,
//   keep: "label" stores what was read in raw_pulls (site, what = label) and answers with counts only. Kept report answers drop
//   their display-only parts (formatting, classes) so a large report fits.
// get: asks the site for one of its own GET addresses the way its page does, and answers with the shape; values come back only for
//   the fields named in "pick", and never for a field that names a person, a login or a contact.
// relogin: asks Kernel to sign in again with the credentials the owner saved on Kernel (owner said yes for Oracle, Dec 31). They never pass through here.
// save: true keeps the browser's refreshed session on the Kernel login after a look, so a short-lived session stays alive.
// No captcha solving: if the site shows one, the run says so and stops.
// One Oracle request at a time, whoever asks: before Oracle is touched (a look, a get, a sign-in) the busy lock is taken in the database
// (orc_lock_take) and it is given back afterwards (orc_lock_release). If it is taken, or the database cannot be asked, the answer is
// { busy: true } and nothing is opened. A lock left behind frees itself when its time is up. The other sites are not concerned.
import Kernel from "npm:@onkernel/sdk@0.160.0";
// The gate. The caller shows a word in the header x-night-gate; the database says whether it is the right one (night_gate_ok,
// service only). The word lives in the vault: it is not in this file and is never compared here. Anything but a plain "true"
// from the database, an error included, means no.
async function gateOk(req: Request): Promise<boolean> {
  const w = req.headers.get("x-night-gate") ?? ""; if (w.length < 40 || w.length > 200) return false;
  try {
    const key = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim(), url = (Deno.env.get("SUPABASE_URL") ?? "").trim();
    const r = await fetch(url + "/rest/v1/rpc/night_gate_ok", { method: "POST", headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify({ p_word: w }), signal: AbortSignal.timeout(10000) });
    return r.ok && (await r.json()) === true;
  } catch { return false; }
}
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const client = () => { const k = env("KERNEL_API_KEY"); if (!k) throw new Error("KERNEL_API_KEY is not set in this project's secrets"); return new Kernel({ apiKey: k }); };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const OFF = "(employee|payroll|paycheck|workforce|bank|users?\\b|security|password|admin|w-?2|ssn|cart|checkout|payment|pay-?now|credit-?card|billing)";
const off = new RegExp(OFF, "i");
const PERSONFIELD = /user|email|phone|employee|owner|contact|password|token|ssn|secret/i;
const NEVERCLICK = /save|delete|remove|submit|post|approve|send|email|sign ?out|log ?out|\badd\b|create|\bnew\b|edit|update|import|upload|schedule|reset|password|order now|place|checkout|cart|pay|buy|reorder|confirm|archive|generate|print/i;
type Allow = { host: string; path: string };
type Site = { is: RegExp; hosts: string };
const dbHead = () => ({ apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json" });
async function siteOf(name: string): Promise<Site | null> {
  try { const r = await fetch(env("SUPABASE_URL") + "/rest/v1/look_sites?select=match,hosts&site=eq." + encodeURIComponent(name), { headers: dbHead() }); const j = await r.json();
    if (Array.isArray(j) && j[0] && typeof j[0].match === "string" && typeof j[0].hosts === "string") return { is: new RegExp(j[0].match, "i"), hosts: j[0].hosts }; } catch (_e) { /* no such site */ }
  return null;
}
async function allowed(site: string): Promise<Allow[]> {
  try { const r = await fetch(env("SUPABASE_URL") + "/rest/v1/look_allow?select=host,path&site=eq." + encodeURIComponent(site), { headers: dbHead() });
    const j = await r.json(); return Array.isArray(j) ? j.filter((x) => typeof x.host === "string" && typeof x.path === "string" && x.path.length > 5 && !off.test(x.path)).slice(0, 12) : []; } catch (_e) { return []; }
}
const lockTake = async (by: string, seconds: number): Promise<boolean> => { try { const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/orc_lock_take", { method: "POST", headers: dbHead(), body: JSON.stringify({ p_by: by, p_seconds: seconds }) }); return r.ok && (await r.json()) === true; } catch (_e) { return false; } };
const lockFree = async (by: string) => { try { await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/orc_lock_release", { method: "POST", headers: dbHead(), body: JSON.stringify({ p_by: by }) }); } catch (_e) { /* it frees itself when its time is up */ } };
// deno-lint-ignore no-explicit-any
async function connections(k: any) { const out: any[] = []; try { for await (const c of k.auth.connections.list({})) out.push({ id: c.id, domain: c.domain, profile: c.profile_name, status: c.status, flow_status: c.flow_status ?? null, flow_step: c.flow_step ?? null, error: c.error_code ?? null, can_reauth: c.can_reauth ?? null }); } catch (_e) { /* none */ } return out; }
// deno-lint-ignore no-explicit-any
const brief = (c: any) => c ? ({ domain: c.domain, profile: c.profile, status: c.status, flow_status: c.flow_status, flow_step: c.flow_step, error: c.error, can_reauth: c.can_reauth }) : null;
// deno-lint-ignore no-explicit-any
async function profiles(k: any): Promise<string[]> { const out: string[] = []; try { const r = await k.profiles.list(); if (Array.isArray(r)) for (const p of r) out.push(String((p as any).name ?? "")); else for await (const p of r as any) out.push(String(p.name ?? "")); } catch (_e) { /* none */ } return out.filter(Boolean); }

const GUARD = (hosts: string, allow: Allow[]) => `
const blocked = [];
const READ = new Set("retrieve get fetch load list search query find filter lookup read view views export report reports reporting graphql session token refresh oauth oidc oauth2 auth authorize login signin sso connect grid features permissions config configs preferences themes version dashboard dashboards data analytics metadata menu navigation locations hierarchy summary detail details describe info content render run history invoices invoice orders order statements catalog products items pricing prices inquiry tracking guides itemhistory orderguides".split(" "));
const WRITE = new Set("save update create delete remove insert add edit set post approve unapprove submit import upload send email unlock lock complete void reopen copy assign unassign publish unpublish mark reset move merge archive restore generate recalc recalculate apply process execute cancel close change rename replace sync upsert patch put write modify toggle enable disable activate deactivate register subscribe unsubscribe dismiss acknowledge favorite pin clone duplicate finalize reject accept clear new start stop finish schedule batch mutate checkout cart pay payment purchase place reorder".split(" "));
const HOST = new RegExp(${JSON.stringify(hosts)}, "i"), ALLOW = ${JSON.stringify(allow)};
const shape = (v, d = 0) => v === null ? "null" : Array.isArray(v) ? (v.length ? ["(" + v.length + ")", d < 4 ? shape(v[0], d + 1) : "..."] : []) : typeof v === "object" ? (d < 4 ? Object.fromEntries(Object.entries(v).slice(0, 70).map(([k, x]) => [k, shape(x, d + 1)])) : "{}") : typeof v;
const words = (p) => p.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
await context.route("**/*", (route) => { const rq = route.request(), m = rq.method(); let u; try { u = new URL(rq.url()); } catch { return route.abort(); }
  const own = HOST.test(u.hostname), w = words(u.pathname), file = /\\.[a-z0-9]{2,5}$/i.test(u.pathname), named = own && ALLOW.some((a) => u.hostname === a.host && u.pathname.startsWith(a.path));   // named: an exception from look_allow
  let ok;
  if (/log-?out|sign-?out|log-?off|end-?session|revoc|revoke/i.test(u.pathname + u.search)) ok = false;
  else if (m === "GET" || m === "HEAD" || m === "OPTIONS") ok = file || named || !w.some((x) => WRITE.has(x));
  else if (m === "POST" && /(^|\\.)kernel\\.sh$/i.test(u.hostname)) ok = true;
  else if (m === "POST" && named) ok = true;
  else if (m === "POST" && own) ok = !w.some((x) => WRITE.has(x)) && w.some((x) => READ.has(x)) && !/\\bmutation\\b/i.test((rq.postData() || "").slice(0, 4000));
  else ok = false;
  if (!ok) { blocked.push(m + " " + u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}")); return route.abort(); } return route.continue(); });
`;
type Each = { name: string; from: number; count: number; wait: number; press: boolean; once: string[] } | null;
type Again = { dates: string[]; only: string[]; system: string | null; type: number; locations: string[]; pause: number; max: number; until: number } | null;
type Opt = { values: string[]; pickOpt: Record<string, string>; press: string; rows: number; textCap: number; each: Each; more: string[]; dates: string[]; compact: boolean; texts: Record<string, string>; settle: number; eachClick: { start: string; labels: string[] } | null; vclicks: string[]; checks: Record<string, string>; ticks: string[]; form: boolean; spec: string; find: string; named: Record<string, string>; again: Again; first: boolean; lineTable: string; againEach: boolean; againPartial: boolean; againMargin: string; skip: string[]; againSpan: string };
// the page code for ask_again: empty unless it was asked for
const AGAINCODE = (o: Opt) => !o.again ? "" : `
// a report the page has just run, asked for again for other business dates: the page's own request at the same named address, with only the date (and the stores, if asked) changed
const AGAIN = ${JSON.stringify(o.again)}, seenAsks = [], T0 = Date.now();
page.on("request", (rq) => { try { if (rq.method() !== "POST") return; const u = new URL(rq.url()); if (!ALLOW.some((a) => u.hostname === a.host && u.pathname.startsWith(a.path))) return; const p = rq.postData(); if (!p || p.length > 60000) return; const j = JSON.parse(p); if (!j || !j.businessDateSelection) return;
  const key = u.pathname + "|" + ((j.performanceMetricParams || {}).eventIdentifier || ""); if (!seenAsks.some((s) => s.key === key)) seenAsks.push({ key, url: rq.url(), headers: rq.headers(), body: p }); } catch {} });
const askAgain = async () => { const mine = seenAsks.filter((s) => !AGAIN.only.length || AGAIN.only.some((w) => s.body.includes(w))).slice(0, AGAIN.max), note = { seen: seenAsks.length, chosen: mine.length, done: [], stopped: null };
  const us = (d) => d.slice(5, 7) + "/" + d.slice(8, 10) + "/" + d.slice(0, 4);${o.againSpan === "days" ? `
  const daysOf = (e) => { const r = [], z = Date.parse(e[1] + "T00:00:00Z"); for (let t = Date.parse(e[0] + "T00:00:00Z"); t <= z && r.length < 31; t += 86400000) r.push(new Date(t).toISOString().slice(0, 10)); return r.length ? r : e; };` : ""}
  let slow = 6000;
  outer: for (const d of AGAIN.dates) ${o.againEach ? "for (const loc of AGAIN.locations) " : ""}{ calls = []; const got = [];
    for (const s of mine) { if (Date.now() - T0 + slow * ${o.againMargin} > AGAIN.until) { note.stopped = "out of time before " + d${o.againEach ? ' + " " + loc' : ""};${o.againPartial ? ` if (got.length) { await page.waitForTimeout(400); out.push({ again: d,${o.againEach ? " location: loc," : ""} partial: true, got, at: where(), calls: calls.slice(0, 40) }); }` : ""} break outer; } const t1 = Date.now();
      const j = JSON.parse(s.body), b = j.businessDateSelection, ends = d.split("..");
      b.selectionValues = [${o.againSpan === "star" ? 'ends.length === 2 ? [ends.join("*")] : ends' : o.againSpan === "days" ? "ends.length === 2 ? daysOf(ends) : ends" : "ends"}]; b.selectionDisplay = [ends.map(us).join(" - ")]; if (AGAIN.type) b.selectionValueTypes = [AGAIN.type]; if (AGAIN.system !== null) b.selectionSystemTypes = [AGAIN.system];
      ${o.againEach ? "if (j.locationSelection) j.locationSelection.locationIdList = [[loc]];" : "if (AGAIN.locations.length && j.locationSelection) j.locationSelection.locationIdList = [AGAIN.locations];"}
      const h = {}; for (const k of Object.keys(s.headers)) if (/^(authorization|x-|accept$|content-type$)/i.test(k) && !/^x-forwarded|^x-real/i.test(k)) h[k] = s.headers[k];
      const r = await page.evaluate(async ([u, h, body]) => { try { const x = new URL(u); if (x.searchParams.has("audituuid") && crypto.randomUUID) x.searchParams.set("audituuid", crypto.randomUUID()); const rs = await fetch(x.href, { method: "POST", headers: h, body, credentials: "include" }); const t = await rs.text(); return { status: rs.status, chars: t.length }; } catch (e) { return { err: String(e).slice(0, 80) }; } }, [s.url, h, JSON.stringify(j)]).catch((e) => ({ err: String(e).slice(0, 80) }));
      got.push(r.err || (r.status + " " + r.chars)); slow = Math.max(slow, Date.now() - t1); await page.waitForTimeout(AGAIN.pause);
      if (r.err || r.status !== 200) { note.stopped = "stopped at " + d + ": " + (r.err || r.status); out.push({ again: d,${o.againEach ? " location: loc," : ""} got, at: where(), calls: calls.slice(0, 40) }); break outer; } }
    await page.waitForTimeout(400); out.push({ again: d,${o.againEach ? " location: loc," : ""} got, at: where(), calls: calls.slice(0, 40) }); note.done.push(d${o.againEach ? ' + " " + loc' : ""}); }
  did.again = note; };`;
// the page code for date_boxes: empty unless it was asked for, so every other request runs exactly the code it ran before
const NAMEDCODE = (o: Opt) => !Object.keys(o.named).length ? "" : `
// a date box set by its name through the page's own calendar, the way a person does: open it, go to the month, pick the day
const NAMED = ${JSON.stringify(o.named)};
const setNamed = async () => { const done = [], got = {};
  const shown = (cal) => cal.evaluate((b) => { const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], gs = [...b.querySelectorAll(".ui-datepicker-group")];
    return (gs.length ? gs : [b]).map((g) => { const ys = g.querySelector(".ui-datepicker-year"), ms = g.querySelector(".ui-datepicker-month"); if (!ys || !ms) return null; return { y: Number(ys.tagName === "SELECT" ? ys.value : ys.textContent), m: ms.tagName === "SELECT" ? Number(ms.value) + 1 : MON.indexOf((ms.textContent || "").trim().toLowerCase().slice(0, 3)) + 1 }; }); });
  const same = (v, m, day, y) => { const a = String(v).trim().match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/), b = String(v).trim().match(/^(\\d{4})-(\\d{2})-(\\d{2})/); return a ? Number(a[1]) === m && Number(a[2]) === day && Number(a[3]) === y : b ? Number(b[1]) === y && Number(b[2]) === m && Number(b[3]) === day : false; };
  for (const name of Object.keys(NAMED)) { const [m, day, y] = NAMED[name].split("/").map(Number), short = name.split(".").slice(-1)[0].slice(0, 16); let r = "no such box";
    for (const f of everywhere()) { try { const box = f.locator("input[name=" + JSON.stringify(name) + "]").first(); if (!(await box.count())) continue;
        const ty = ((await box.getAttribute("type")) || "text").toLowerCase(); if (!/^(text|search|date)$/.test(ty)) { r = "not a date box"; break; }
        const was = await box.inputValue(), cal = f.locator("#ui-datepicker-div");
        await box.click({ timeout: 6000 }); await page.waitForTimeout(500);
        if (!(await cal.count()) || !(await cal.isVisible()) || !(await cal.locator(".ui-datepicker-calendar").count())) { r = "was " + (was || "empty") + ", no calendar opened"; break; }
        let why = "", at = -1;
        for (let n = 0; n < 48; n++) { const parts = await shown(cal); if (!parts.length || parts.some((p) => !p)) { why = "no month shown"; break; }
          at = parts.findIndex((p) => p.y === y && p.m === m); if (at >= 0) break;
          const diff = (y - parts[0].y) * 12 + (m - parts[0].m), b = cal.locator(diff < 0 ? ".ui-datepicker-prev" : ".ui-datepicker-next").first();
          if (!(await b.count()) || /ui-state-disabled/.test((await b.getAttribute("class")) || "")) { why = "the calendar stops at " + parts[0].m + "/" + parts[0].y; break; }
          await b.click({ timeout: 4000 }); await page.waitForTimeout(160); }
        if (at < 0) { r = "was " + (was || "empty") + ", " + (why || "month not reached"); await page.keyboard.press("Escape").catch(() => {}); break; }
        const groups = cal.locator(".ui-datepicker-group"), part = (await groups.count()) ? groups.nth(at) : cal;
        const cell = part.locator("td:not(.ui-datepicker-other-month):not(.ui-state-disabled):not(.ui-datepicker-unselectable) a").filter({ hasText: new RegExp("^\\\\s*" + day + "\\\\s*$") }).first();
        if (!(await cell.count())) { r = "was " + (was || "empty") + ", day not offered"; await page.keyboard.press("Escape").catch(() => {}); break; }
        await cell.click({ timeout: 4000 }); await page.waitForTimeout(450);
        const now = await box.inputValue(); got[name] = now; r = "was " + (was || "empty") + " now " + (now || "empty") + (same(now, m, day, y) ? "" : " (NOT " + NAMED[name] + ")");
      } catch (e) { r = String(e).slice(0, 90); } break; }
    done.push(short + " " + r); }
  for (const name of Object.keys(got)) { for (const f of everywhere()) { try { const box = f.locator("input[name=" + JSON.stringify(name) + "]").first(); if (!(await box.count())) continue; const v = await box.inputValue(); if (v !== got[name]) done.push(name.split(".").slice(-1)[0].slice(0, 16) + " ended as " + (v || "empty")); break; } catch { break; } } }
  if (${o.compact ? "false" : "true"}) { for (const f of everywhere()) { try { const all = await f.evaluate(() => [...document.querySelectorAll("input.hasDatepicker, input[id^='dp']")].map((e) => (e.offsetParent || e.getClientRects().length ? "" : "hidden ") + String(e.name || e.id).split(".").slice(-2).join(".").slice(0, 34) + "=" + String(e.value).slice(0, 12)).slice(0, 8)); if (all.length) { did.boxes = all; break; } } catch {} } }
  return done.join("; "); };`;
// the page code for pick_first: empty unless it was asked for. The same choosing pick_option does later, done before the clicks instead.
const FIRSTCODE = (o: Opt) => !o.first ? "" : `
const FIRST = {}; { calls = []; const WANT = ${JSON.stringify(o.pickOpt)};
  for (const name of Object.keys(WANT)) { for (const f of everywhere()) { try { const sel = f.locator("select[name=" + JSON.stringify(name) + "]").first(); if (!(await sel.count())) continue;
    const opts = await sel.locator("option").allTextContents(), want = WANT[name], i = /^#\\d+$/.test(want) ? Number(want.slice(1)) : opts.findIndex((x) => x.trim().toLowerCase().startsWith(want.toLowerCase()));
    if (i < 0 || i >= opts.length) { FIRST[name] = "no such option"; break; } await sel.selectOption({ index: i }); FIRST[name] = "chose option " + i + " of " + opts.length; await page.waitForTimeout(4500); break; } catch (e) { FIRST[name] = String(e).slice(0, 100); } }
    if (!FIRST[name]) FIRST[name] = "no such picker"; }
  out.push({ picked: FIRST, at: where(), calls: calls.slice(0, 12) });
  // a store that could not be chosen stops the run here, so nothing is read under another store
  const miss = Object.keys(FIRST).find((k) => !/^chose option /.test(FIRST[k])); if (miss) return { out, stopped: "pick_first: " + miss + ": " + FIRST[miss], blocked: [...new Set(blocked)].slice(0, 40) }; }`;
// the page code for skip_tables: empty unless it was asked for. Tables are dropped here, inside the browser run, by their first heading.
const SKIPCODE = (o: Opt) => !o.skip.length ? "" : `const SKIP = ${JSON.stringify(o.skip)}; let skippedN = 0;
const dropT = (list) => (Array.isArray(list) ? list : []).filter((x) => { const k = String((x && x.head && x.head[0]) || "").trim().toLowerCase(); if (SKIP.includes(k)) { skippedN++; return false; } return true; });
`;
// the page code for line_table: empty unless it was asked for
const LINECODE = (o: Opt) => !o.lineTable ? "" : `.concat([...document.querySelectorAll("table")].filter((x) => x.rows.length > 1 && x.querySelectorAll("th").length && (x.offsetParent || x.getClientRects().length)).slice(6).filter((x) => [...x.querySelectorAll("th")].some((h) => t(h).toLowerCase().includes(${JSON.stringify(o.lineTable.toLowerCase())}))).slice(0, 4).map((x) => { const first = [...x.rows].find((r) => r.querySelectorAll("th").length && !r.querySelectorAll("td").length), head = first ? [...first.cells].map((h) => t(h).slice(0, 30)) : [], lines = [...x.rows].filter((r) => r !== first && r.cells.length), body = lines.filter((r) => r.querySelectorAll("td").length);
    return { head, whole: true, total: body.length, sections: lines.length - body.length, rows: lines.slice(0, body.length > n ? lines.indexOf(body[n]) : lines.length).map((r) => r.querySelectorAll("td").length ? [...r.cells].map((c, i) => HIDE.test(head[i] || "") ? "(hidden)" : t(c).replace(/\\S+@\\S+/g, "(email)").slice(0, 64)) : ["#", t(r).replace(/\\S+@\\S+/g, "(email)").slice(0, 64)]) }; }))`;
const EXPLORE = (hosts: string, allow: Allow[], urls: string[], clicks: string[], o: Opt) => `${GUARD(hosts, allow)}
const OFF = new RegExp(${JSON.stringify(OFF)}, "i"), VALUES = ${JSON.stringify(o.values)}, MINI = [${JSON.stringify(OFF)}, ${JSON.stringify(o.find)}];
const sentOf = (v, k = "", d = 0) => v === null ? null : Array.isArray(v) ? v.slice(0, 6).map((x) => sentOf(x, k, d + 1)) : typeof v === "object" ? (d < 4 ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([kk, x]) => [kk, sentOf(x, kk, d + 1)])) : "{}") : typeof v === "string" ? (/user|name|email|by$|comment|note|pass|token|secret/i.test(k) || v.length > 28 || /[@\\s]/.test(v) ? "text(" + v.length + ")" : v) : v;
const strip = (v) => Array.isArray(v) ? v.map(strip) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "formatting" && k !== "classes" && k !== "autoExpand").map(([k, x]) => [k, strip(x)])) : v;
const out = []; let calls = [];${AGAINCODE(o)}
page.on("response", async (rs) => { try { const rq = rs.request(), u = new URL(rs.url()); if (!HOST.test(u.hostname)) return; const ct = rs.headers()["content-type"] || "";
  if (/jet-composites|\\/translation\\//.test(u.pathname)) return;
  const at = u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}");
  if (!/json/.test(ct)) { if (/^(xhr|fetch)$/.test(rq.resourceType()) || rq.method() === "POST") calls.push({ m: rq.method(), at, status: rs.status(), kind: ct.split(";")[0] || rq.resourceType(), q: [...new Set([...u.searchParams.keys()])].slice(0, 20) }); return; }
  if (OFF.test(u.pathname) || /oidc|oauth|token|idm|isloggedin/i.test(u.hostname + u.pathname)) { calls.push({ m: rq.method(), at: at.replace(/\\/[^/]*$/, "/(not recorded)"), status: rs.status() }); return; }
  let sent = null; try { const p = rq.postData(); if (p) sent = JSON.stringify(sentOf(JSON.parse(p))).slice(0, 900); } catch {}
  let s = null, bytes = null, text = null; try { const t = await rs.text(); bytes = t.length; const j = JSON.parse(t); s = shape(j); if (VALUES.some((v) => u.pathname.includes(v))) { const c = ${o.compact} ? JSON.stringify(strip(j)) : t; text = c.length > ${o.textCap} ? null : c; if (text === null) s = { tooBig: c.length }; } } catch {}
  calls.push({ m: rq.method(), at, q: [...new Set([...u.searchParams.keys()])].slice(0, 30), sent, status: rs.status(), bytes, res: JSON.stringify(s).slice(0, 2200), text }); } catch {} });
// what a document shows: headings, menu words, form fields, and its text without pickers, scripts or people's names
const mini = ([offSrc, find]) => { const OFF = new RegExp(offSrc, "i"), t = (b) => (b.textContent || "").trim().replace(/\\s+/g, " "), seen = (e) => !!(e.offsetParent || e.getClientRects().length);
  const PERSON = /profile|franchisee|welcome|hello|signed in|my account|\\bhi\\b/i;
  const main = document.querySelector("main, [role=main], #main-content, #content, .region-content") || document.body, c = main ? main.cloneNode(true) : null;
  if (c) c.querySelectorAll("select, option, script, style, noscript").forEach((e) => e.remove());
  const text = (c ? c.textContent || "" : "").replace(/\\S+@\\S+/g, "(email)").replace(/[A-Z][a-z]+ [A-Z][a-z]+, DD Franchisee/g, "(account)").replace(/Posted by [^.\\n]{2,40}/g, "Posted by (name)").replace(/Welcome \\w+/g, "Welcome (name)").replace(/\\s+/g, " ").trim();
  let found; if (find && document.body) { const c2 = document.body.cloneNode(true); c2.querySelectorAll("script, style, noscript, nav, header").forEach((e) => e.remove()); const full = (c2.textContent || "").replace(/\\S+@\\S+/g, "(email)").replace(/\\s+/g, " "), low = full.toLowerCase(); found = []; let i = -1; while (found.length < 3 && (i = low.indexOf(find.toLowerCase(), i + 1)) >= 0) { found.push(full.slice(Math.max(0, i - 300), i + 1100)); i += 1100; } }
  return { title: document.title.split("|").map((x) => x.trim()).filter((x) => !/^[a-z]+\\d+$/i.test(x)).join(" | ").slice(0, 80), password: [...document.querySelectorAll("input[type=password]")].some(seen), captcha: [...document.querySelectorAll("iframe[src*=captcha],[class*=captcha],[id*=captcha]")].some(seen), found,
    heads: [...new Set([...document.querySelectorAll("h1,h2,h3,h4,th,label,legend,[role=columnheader]")].filter(seen).map((b) => t(b).slice(0, 40)).filter((x) => x && !PERSON.test(x)))].slice(0, 80),
    menu: [...new Set([...document.querySelectorAll("nav a, nav button, [role=menuitem], [role=tab], [role=treeitem], [role=link], a[href], button, input[type=submit], input[type=button]")].filter(seen).map((b) => (t(b) || b.value || "").slice(0, 44)).filter((x) => x && x.length > 1 && !OFF.test(x) && !PERSON.test(x) && !/@/.test(x)))].slice(0, 150),
    outline: text.slice(0, 1000), tail: text.length > 1000 ? text.slice(-600) : "",
    fields: [...document.querySelectorAll("select, input:not([type=hidden]):not([type=password]), textarea")].filter((e) => seen(e) || (e.tagName === "TEXTAREA" && /specification/i.test(e.name || ""))).slice(0, 30).map((e) => ({ tag: e.tagName.toLowerCase(), name: String(e.name || e.id || e.getAttribute("aria-label") || e.placeholder || "").slice(0, 70), id: String(e.id || "").slice(0, 30), type: e.type || null, options: e.tagName === "SELECT" ? e.options.length : undefined, chosen: e.tagName === "SELECT" && e.selectedOptions[0] ? (e.selectedOptions[0].textContent || "").trim().slice(0, 30) : undefined, some: e.tagName === "SELECT" && e.options.length <= 14 ? [...e.options].map((x) => (x.textContent || "").trim().slice(0, 24)) : undefined, value: e.tagName === "TEXTAREA" && /specification/i.test(e.name || "") ? String(e.value).replace(/\\S+@\\S+/g, "(email)").slice(0, 1200) : e.tagName === "INPUT" && (/date/i.test(e.name || "") || /^dp/.test(e.id || "") || e.classList.contains("hasDatepicker")) ? String(e.value).slice(0, 12) : undefined, on: e.type === "radio" || e.type === "checkbox" ? e.checked : undefined })),
    links: [...new Set([...document.querySelectorAll("a[href]")].map((a) => { try { const u = new URL(a.href, location.href); return /^https?:$/.test(u.protocol) ? u.hostname + u.pathname + u.hash.split("?")[0] : null; } catch { return null; } }).filter((x) => x && !OFF.test(x) && !/@/.test(x)))].slice(0, 170) }; };
const look = async () => await page.evaluate(mini, MINI).catch(() => null);
const inside = async () => { const fs = []; for (const f of page.frames().slice(1, 5)) { let at = null; try { const u = new URL(f.url()); at = u.hostname + u.pathname.replace(/\\d{5,}/g, "{id}"); } catch {} if (!at || OFF.test(at) || /chromewebdata|^blank/.test(at)) continue; try { fs.push({ at, ...(await f.evaluate(mini, MINI)) }); } catch (e) { fs.push({ at, err: String(e).slice(0, 80) }); } } return fs; };
const where = () => { try { const u = new URL(page.url()); return u.hostname + u.pathname.replace(/\\d{4,}/g, "{id}") + u.hash.split("?")[0]; } catch { return null; } };
const everywhere = () => [page, ...page.frames().slice(1)];
const pops = []; context.on("page", (p) => { if (p !== page) pops.push(p); });
const clickOn = async (label) => { const m = label.match(/^(.*)#(\\d)$/), nth = m ? Number(m[2]) - 1 : 0, raw = m ? m[1] : label, part = raw.startsWith("~"), want = part ? raw.slice(1) : raw; for (const f of everywhere()) { const all = f.getByText(want, { exact: !part }); if ((await all.count().catch(() => 0)) > nth) { await all.nth(nth).click({ timeout: 8000 }); return true; } } throw new Error("not on the page"); };
for (const url of ${JSON.stringify(urls)}) {
  calls = []; let err = null;
  try { await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }); await page.waitForTimeout(${o.each || o.more.length || o.eachClick ? 6000 : 12000}); } catch (e) { err = String(e).slice(0, 200); }
  const pg = await look(); out.push({ url, at: where(), err, page: pg, inside: await inside(), calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) return { out, stopped: pg.password ? "asked for a password: signed out" : "captcha", blocked: [...new Set(blocked)].slice(0, 40) };
}${FIRSTCODE(o)}
for (const label of ${JSON.stringify(clicks)}) {
  calls = []; let err = null, did = false;
  try { await clickOn(label); did = true; await page.waitForTimeout(${o.values.length ? 16000 : 8000}); } catch (e) { err = String(e).slice(0, 160); }
  const pg = await look(); out.push({ click: label, did, at: where(), err, page: pg, inside: await inside(), calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) break;
}
if (${o.settle} > 0) { calls = []; await page.waitForTimeout(${o.settle}); out.push({ settled: ${o.settle}, at: where(), calls: calls.slice(0, 40) }); }
// reading what a page lists: choose an option in a named picker, set report choices, type dates or a search word, press its button, read the tables
const PICK = ${JSON.stringify(o.first ? {} : o.pickOpt)}, PRESS = ${JSON.stringify(o.press)}, ROWS = ${o.rows}, EACH = ${JSON.stringify(o.each)}, MORE = ${JSON.stringify(o.more)}, DATES = ${JSON.stringify(o.dates)}, TEXTS = ${JSON.stringify(o.texts)}, EC = ${JSON.stringify(o.eachClick)}, VCLICKS = ${JSON.stringify(o.vclicks)}, CHECKS = ${JSON.stringify(o.checks)}, TICKS = ${JSON.stringify(o.ticks)}, FORM = ${o.form}, SPEC = ${JSON.stringify(o.spec)}, CAP = ${o.compact ? 300000 : 3000}, did = {};${o.first ? " did.pick_first = FIRST;" : ""}${o.again ? " await askAgain();" : ""}
${SKIPCODE(o)}const readTables = async (n) => { const all = []; for (const f of everywhere()) { try { const got = await f.evaluate((n) => { const t = (b) => (b.innerText || b.textContent || "").trim().replace(/\\s+/g, " "), HIDE = /user|email|phone|driver|employee|signed|received by|delivered by|posted by|server|cashier|buyer|entered by/i;
  return [...document.querySelectorAll("table")].filter((x) => x.rows.length > 1 && x.querySelectorAll("th").length && (x.offsetParent || x.getClientRects().length)).slice(0, 6).map((x) => { const head = [...x.querySelectorAll("th")].map((h) => t(h).slice(0, 30)), body = [...x.rows].filter((r) => r.querySelectorAll("td").length);
    return { head, total: body.length, rows: body.slice(0, n).map((r) => [...r.cells].map((c, i) => HIDE.test(head[i] || "") ? "(hidden)" : t(c).replace(/\\S+@\\S+/g, "(email)").slice(0, 64))) }; })${LINECODE(o)}; }, n);
  if (got.length) all.push({ at: (() => { try { const u = new URL(f.url()); return u.hostname + u.pathname; } catch { return null; } })(), tables: ${o.skip.length ? "dropT(got)" : "got"} }); } catch {} } return all; };
// a window the site opens (a built report): its tables and text are read, then it is closed
const readPops = async () => { const got = []; for (const p of pops.splice(0)) { try { await p.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(2500); let at = null; try { const u = new URL(p.url()); at = u.hostname + u.pathname; } catch {}
  if (!at || OFF.test(at)) { await p.close().catch(() => {}); continue; }
  const r = await p.evaluate(([n, cap]) => { const t = (c) => (c.textContent || "").trim().replace(/\\s+/g, " "), HIDE = /user|email|phone|driver|employee|signed|server|cashier|buyer|\\bby$/i;
    const tables = [...document.querySelectorAll("table")].map((x) => { const rs = [...x.rows]; if (rs.length < 2) return null; const head = [...rs[0].cells].map((c) => t(c).slice(0, 30)); return { head, total: rs.length - 1, rows: rs.slice(1, n + 1).map((r) => [...r.cells].map((c, i) => HIDE.test(head[i] || "") ? "(hidden)" : t(c).replace(/\\S+@\\S+/g, "(email)").slice(0, 64))) }; }).filter(Boolean).slice(0, 60);
    return { title: document.title.slice(0, 80), tables, text: (document.body ? document.body.innerText || "" : "").replace(/\\S+@\\S+/g, "(email)").slice(0, cap) }; }, [ROWS || 30, CAP]).catch((e) => ({ err: String(e).slice(0, 100) }));
  ${o.skip.length ? 'if (r && r.tables) { r.tables = dropT(r.tables); r.text = ""; } ' : ""}got.push({ at, ...r }); await p.close().catch(() => {}); } catch (e) { got.push({ err: String(e).slice(0, 100) }); } } return got; };
// dates are chosen the way a person does: through the calendar's own widget when the page exposes it, otherwise by opening the calendar and picking the day
const fillDates = async () => { if (!DATES.length) return "none"; const errs = []; for (const f of everywhere()) { try {
  const r = await f.evaluate(async (dates) => { const ins = [...document.querySelectorAll("input[id^='dp'], input.hasDatepicker")]; if (ins.length < dates.length) return null;
    const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], how = [];
    let $ = null; for (const k of ["jQuery", "$", "$j", "jq", ...Object.getOwnPropertyNames(window).filter((x) => /^DP_jQuery_/.test(x))]) { try { const c = window[k]; if (c && c.fn && c.fn.datepicker) { $ = c; break; } } catch {} }
    for (let i = 0; i < dates.length; i++) { const el = ins[i], [m, day, y] = dates[i].split("/").map(Number), was = el.value; let by = "";
      try { if ($) { $(el).datepicker("setDate", new Date(y, m - 1, day)); by = "widget (" + $(el).datepicker("option", "dateFormat") + ")"; const os = $(el).datepicker("option", "onSelect"); if (typeof os === "function") { os.call(el, el.value, $.datepicker._getInst(el)); by += "+select"; } } } catch (e) { by = "widget failed " + String(e).slice(0, 40); }
      if (!$ || /failed/.test(by)) { try { el.focus(); el.dispatchEvent(new MouseEvent("click", { bubbles: true })); await sleep(400); const box = document.querySelector("#ui-datepicker-div"); if (!box || !box.querySelector(".ui-datepicker-calendar")) by += " no calendar opened";
        else { let reach = true; for (let n = 0; n < 60; n++) { const ys = box.querySelector(".ui-datepicker-year"), ms = box.querySelector(".ui-datepicker-month"); if (!ys || !ms) { reach = false; by += " no month shown"; break; }
            const cy = Number(ys.tagName === "SELECT" ? ys.value : ys.textContent), cm = ms.tagName === "SELECT" ? Number(ms.value) + 1 : MON.indexOf((ms.textContent || "").trim().toLowerCase().slice(0, 3)) + 1, diff = (y - cy) * 12 + (m - cm); if (!diff) break;
            const b = box.querySelector(diff < 0 ? ".ui-datepicker-prev" : ".ui-datepicker-next"); if (!b || b.classList.contains("ui-state-disabled")) { reach = false; by += " stopped at " + cm + "/" + cy; break; } b.click(); await sleep(140); }
          const a = reach ? [...box.querySelectorAll("td:not(.ui-datepicker-other-month):not(.ui-state-disabled) a")].find((x) => (x.textContent || "").trim() === String(day)) : null; if (a) { a.click(); await sleep(300); by += " calendar"; } else by += " day not offered"; } } catch (e) { by += " calendar failed " + String(e).slice(0, 40); } }
      how.push("was " + (was || "empty") + " now " + (el.value || "empty") + " by " + by.trim()); }
    return how.join("; "); }, DATES);
  if (r) return r; } catch (e) { errs.push(String(e).slice(0, 90)); } } return errs.join("; ") || "no date boxes"; };
const fillTexts = async () => { const done = []; for (const name of Object.keys(TEXTS)) { let hit = false; for (const f of everywhere()) { try { const i = f.locator("input[name=" + JSON.stringify(name) + "]").first(); if (!(await i.count())) continue; await i.fill(TEXTS[name]); done.push(name); hit = true; break; } catch (e) { done.push(name + ": " + String(e).slice(0, 60)); hit = true; break; } } if (!hit) done.push(name + ": no such box"); } return done.join(", ") || "none"; };${NAMEDCODE(o)}
// the column list of an export, written into its Column Specification box (owner said yes, Dec 31). Says how long the box was before.
const setSpec = async () => { for (const f of everywhere()) { try { const r = await f.evaluate((spec) => { const el = [...document.querySelectorAll("textarea")].find((e) => /SpecificationFromUser$/.test(e.name || "")); if (!el) return null; const was = el.value; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, spec); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); return "was " + was.length + " chars, now " + el.value.length; }, SPEC); if (r) return r; } catch (e) { return String(e).slice(0, 80); } } return "no such box"; };
// report choices: a box ticked by its label, a radio or box set by its name. An email choice is refused.
const setChecks = async () => { const done = [];
  for (const t of TICKS) { let r = "not on the page"; for (const f of everywhere()) { try { const g = await f.evaluate((t) => { const seen = (e) => !!(e.offsetParent || e.getClientRects().length), txt = (e) => ((e.labels && e.labels[0] ? e.labels[0].textContent : "") || (e.nextElementSibling ? e.nextElementSibling.textContent : "") || (e.nextSibling ? e.nextSibling.textContent : "") || "").trim().replace(/\\s+/g, " ");
      const el = [...document.querySelectorAll("input[type=checkbox]")].filter(seen).find((e) => txt(e) === t); if (!el) return null; if (!el.checked) el.click(); return el.checked ? "on" : "off"; }, t); if (g) { r = g; break; } } catch (e) { r = String(e).slice(0, 50); break; } } done.push(t + ": " + r); }
  for (const name of Object.keys(CHECKS)) { let r = "not on the page"; for (const f of everywhere()) { try { const g = await f.evaluate(([name, want]) => { const els = [...document.querySelectorAll("input[type=radio], input[type=checkbox]")].filter((e) => e.name === name); if (!els.length) return null;
      const lab = (e) => ((e.labels && e.labels[0] ? e.labels[0].textContent : "") || (e.nextSibling ? e.nextSibling.textContent : "") || "").trim().replace(/\\s+/g, " "), w = want.toLowerCase();
      if (els.length === 1 && els[0].type === "checkbox") { const on = !/^(off|false|no)$/.test(w); if (els[0].checked !== on) els[0].click(); return els[0].checked ? "on" : "off"; }
      const el = els.find((e) => String(e.value).toLowerCase() === w || lab(e).toLowerCase() === w); if (!el) return "no such choice among " + els.map((e) => lab(e) || e.value).join("/").slice(0, 90);
      if (/mail/i.test(lab(el) + " " + el.value)) return "refused"; if (!el.checked) el.click(); return "chose " + (lab(el) || el.value).slice(0, 20); }, [name, CHECKS[name]]); if (g) { r = g; break; } } catch (e) { r = String(e).slice(0, 50); break; } } done.push(name.slice(-22) + ": " + r); }
  await page.waitForTimeout(600); return done.join("; "); };
const pressIt = async (wait) => { if (!/^(search|go|view|find|refresh|apply|build report)$/i.test(PRESS)) return "refused"; for (const f of everywhere()) { try { const b = f.locator("input[type=submit][value='" + PRESS + "'], input[type=button][value='" + PRESS + "'], button:has-text('" + PRESS + "'), a.btn:has-text('" + PRESS + "')").first(); if (!(await b.count())) continue; await b.click({ timeout: 8000 }); await page.waitForTimeout(wait); return "pressed"; } catch (e) { return String(e).slice(0, 100); } } return "not found"; };
// asks for a form's answer the way its button would and reads it here: the tables of a page, or the rows of a CSV. When the answer names
// the address of a built report on this site, that address is read. Line breaks are sent the way a browser sends them. Never a form that names a recipient.
const postForm = async () => { if (!/^(search|go|view|find|refresh|apply|build report)$/i.test(PRESS)) return { err: "refused" }; for (const f of everywhere()) { try { const r = await f.evaluate(async ([label, n, cap]) => {
    const b = [...document.querySelectorAll("input[type=submit], input[type=button], button, a")].find((e) => [e.value || "", e.textContent || ""].some((s) => String(s).trim().toLowerCase() === label.toLowerCase())); if (!b) return null;
    const form = b.form || b.closest("form") || document.querySelector("form[method=post]"); if (!form) return { err: "the button is not in a form" };
    let data; try { data = new FormData(form, b.form && b.type === "submit" ? b : undefined); } catch { data = new FormData(form); }
    if ([...data.entries()].some(([k, v]) => /recipient|mail/i.test(k) && String(v).trim())) return { err: "refused: the form names a recipient" };
    const params = new URLSearchParams(); let fieldsSent = 0; for (const [k, v] of data.entries()) { params.append(k, typeof v === "string" ? v.replace(/\\r?\\n/g, "\\r\\n") : ""); fieldsSent++; }
    const rs = await fetch(new URL(form.getAttribute("action") || location.href, location.href).href, { method: "POST", body: params, credentials: "include", headers: { "X-Requested-With": "XMLHttpRequest" } });
    let body = await rs.text(), kind = (rs.headers.get("content-type") || "").split(";")[0], disp = (rs.headers.get("content-disposition") || "").slice(0, 70);
    const out = { status: rs.status, kind, disp, chars: body.length, fieldsSent, locations: [...data.keys()].filter((k) => /location/i.test(k)).length };${Object.keys(o.named).length ? ` out.dated = [...data.entries()].filter(([k]) => /date/i.test(k)).map(([k, v]) => k.split(".").slice(-1)[0].slice(0, 22) + "=" + String(v).slice(0, 12)).slice(0, 10);` : ""}
    if (/json/i.test(kind)) { let j = null; try { j = JSON.parse(body); } catch {} const next = j && typeof j === "object" ? (j.urlFormatted || j.reportPageUrl) : null; if (j && typeof j === "object") out.report = { type: String(j.reportType || "").slice(0, 30), render: String(j.reportRenderType || "").slice(0, 30), keys: Object.keys(j).slice(0, 12) };
      if (typeof next === "string" && next) { const u = new URL(next, location.href); if (u.origin !== location.origin) { out.err = "the report is on another site"; return out; }
        const r2 = await fetch(u.href, { credentials: "include" }); body = await r2.text(); kind = (r2.headers.get("content-type") || "").split(";")[0]; disp = (r2.headers.get("content-disposition") || "").slice(0, 70);
        Object.assign(out, { status: r2.status, kind, disp, chars: body.length, read: u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, "{id}").slice(0, 80), asked: [...u.searchParams.keys()].slice(0, 8), landed: (() => { try { return new URL(r2.url).pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, "{id}").slice(0, 60); } catch { return null; } })() }); } }
    const HIDE = /user|email|phone|driver|employee|signed|server|cashier|buyer|\\bby$/i, clean = (s) => String(s).trim().replace(/\\s+/g, " ").replace(/\\S+@\\S+/g, "(email)").slice(0, 64), shape = (head, rows) => ({ head: head.map((h) => clean(h).slice(0, 30)), total: rows.length, rows: rows.slice(0, n).map((r) => r.map((c, i) => HIDE.test(head[i] || "") ? "(hidden)" : clean(c))) });
    const line = body.slice(0, body.indexOf("\\n") < 0 ? 600 : body.indexOf("\\n")), sep = /csv|tab-separated|\\.tsv/i.test(kind + disp) ? (line.split("\\t").length > line.split(",").length ? "\\t" : ",") : "";
    if (sep) { const rows = []; let row = [], cur = "", q = false; for (let i = 0; i < body.length; i++) { const c = body[i]; if (q) { if (c === '"') { if (body[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === sep) { row.push(cur); cur = ""; } else if (c === "\\n") { row.push(cur); rows.push(row); row = []; cur = ""; } else if (c !== "\\r") cur += c; } if (cur || row.length) { row.push(cur); rows.push(row); }
      out.tables = rows.length ? [shape(rows[0], rows.slice(1))] : []; out.columns = rows.length ? rows[0].length : 0; return out; }
    if (/html/i.test(kind)) { const doc = new DOMParser().parseFromString(body, "text/html"); doc.querySelectorAll("script, style, select, nav, header, .navbar, .sidebar").forEach((e) => e.remove());
      out.tables = [...doc.querySelectorAll("table")].map((x) => { const rs = [...x.rows].map((r) => [...r.cells].map((c) => c.textContent || "")); return rs.length < 2 ? null : shape(rs[0], rs.slice(1)); }).filter(Boolean).slice(0, 80);
      const title = (doc.title || "").slice(0, 60); out.title = title; out.text = /console|relocate/i.test(title) ? "(the site's home page, not a report)" : (doc.querySelector(".validation-summary-errors, .alert, .error") || doc.body || { textContent: "" }).textContent.replace(/\\s+/g, " ").replace(/\\S+@\\S+/g, "(email)").slice(0, out.tables.length ? 600 : Math.min(cap, 1500)); return out; }
    if (/^text\\/|json/i.test(kind)) out.text = body.replace(/\\S+@\\S+/g, "(email)").slice(0, cap); return out; }, [PRESS, ROWS || 30, CAP]);
  if (r) ${o.skip.length ? '{ if (r.tables) { r.tables = dropT(r.tables); if (typeof r.text === "string") r.text = ""; } return r; }' : "return r;"} } catch (e) { return { err: String(e).slice(0, 140) }; } } return { err: "button not found" }; };
const pickAll = async (skip) => { for (const name of Object.keys(PICK)) { if (skip && skip.includes(name)) continue; for (const f of everywhere()) { try { const sel = f.locator("select[name=" + JSON.stringify(name) + "]").first(); if (!(await sel.count())) continue;
  const opts = await sel.locator("option").allTextContents(), want = PICK[name], i = /^#\\d+$/.test(want) ? Number(want.slice(1)) : opts.findIndex((x) => x.trim().toLowerCase().startsWith(want.toLowerCase()));
  if (i < 0 || i >= opts.length) { did[name] = "no such option"; break; } await sel.selectOption({ index: i }); did[name] = "chose option " + i + " of " + opts.length; await page.waitForTimeout(4500); break; } catch (e) { did[name] = String(e).slice(0, 100); } } } };
let posted = null;
const search = async (wait, skip) => { posted = null; await pickAll(skip); if (TICKS.length || Object.keys(CHECKS).length) did.checks = await setChecks(); if (Object.keys(TEXTS).length) did.text = await fillTexts(); if (DATES.length) did.dates = await fillDates();${Object.keys(o.named).length ? " did.date_boxes = await setNamed();" : ""} if (SPEC) did.spec = await setSpec();
  if (PRESS && FORM) { posted = await postForm(); did.press = posted.err || ("asked: " + posted.status + " " + posted.kind + " " + posted.chars); } else if (PRESS) did.press = await pressIt(wait); };
const ACTS = !!(PRESS || SPEC || Object.keys(PICK).length || TICKS.length || Object.keys(CHECKS).length || Object.keys(TEXTS).length${Object.keys(o.named).length ? " || true" : ""});
let tables = null, end = null, popped = null, first = null; const sets = [];
if (!EACH && !EC && !MORE.length) { calls = []; await search(10000); popped = await readPops(); first = posted; }
if (ROWS > 0 && !EACH && !MORE.length && !EC) { tables = await readTables(ROWS); end = await look(); }
if (EACH) { await pickAll(Object.keys(PICK).filter((k) => !EACH.once.includes(k))); let opts = []; try { opts = await page.locator("select[name=" + JSON.stringify(EACH.name) + "]").first().locator("option").allTextContents(); } catch {} did.options = opts.length;
  for (let i = EACH.from; i < Math.min(opts.length, EACH.from + EACH.count); i++) { const option = opts[i].trim().slice(0, 70);
    try { posted = null; await page.locator("select[name=" + JSON.stringify(EACH.name) + "]").first().selectOption({ index: i }); await page.waitForTimeout(EACH.press ? 3500 : EACH.wait); let note; if (EACH.press) { await search(EACH.wait, [EACH.name, ...EACH.once]); note = JSON.stringify(did).slice(0, 400); } const pp = await readPops(); sets.push({ option, note, tables: await readTables(ROWS), posted: posted || undefined, pops: pp.length ? pp : undefined }); } catch (e) { sets.push({ option, err: String(e).slice(0, 100) }); } } }
const visit = async (u, option) => { try { calls = []; posted = null; await page.goto(u, { waitUntil: "domcontentloaded", timeout: 30000 }); await page.waitForTimeout(2500); const clicked = []; for (const c of VCLICKS) { try { await clickOn(c); clicked.push(c); await page.waitForTimeout(1500); } catch (e) { clicked.push(c + ": " + String(e).slice(0, 40)); } }
  if (ACTS) await search(7000); const pp = await readPops(), x = new URL(u), e = { option, url: x.pathname + x.search.slice(0, 90), at: where(), clicked: clicked.length ? clicked : undefined, note: ACTS ? JSON.stringify(did).slice(0, 400) : undefined, tables: await readTables(ROWS), posted: posted || undefined, pops: pp.length ? pp : undefined };
  if (${o.compact ? "false" : "true"}) { const pg = await look(); if (pg) Object.assign(e, { title: pg.title, heads: pg.heads, menu: pg.menu.slice(0, 70), fields: pg.fields, found: pg.found, outline: pg.outline.slice(0, 600), tail: pg.tail.slice(-300), links: pg.links.slice(0, 60), calls: calls.slice(0, 10), inside: (await inside()).map((f) => ({ at: f.at, heads: (f.heads || []).slice(0, 30), outline: (f.outline || "").slice(0, 300) })) }); } sets.push(e); } catch (e) { sets.push({ option, url: u, err: String(e).slice(0, 100) }); } };
if (EC) { for (const label of EC.labels) { try { await page.goto(EC.start, { waitUntil: "domcontentloaded", timeout: 30000 }); await page.waitForTimeout(2500); await clickOn(label); await page.waitForTimeout(4000); } catch (e) { sets.push({ option: label, err: String(e).slice(0, 100) }); continue; }
  if (!MORE.length) sets.push({ option: label, at: where(), tables: await readTables(ROWS) }); for (const u of MORE) await visit(u, label); } }
else for (const u of MORE) await visit(u);
${o.skip.length ? "did.skipped_tables = skippedN;\n" : ""}return { out, did, tables, sets, posted: first || undefined, pops: popped && popped.length ? popped : undefined, at: where(), end: end ? { heads: end.heads, menu: end.menu, fields: end.fields, found: end.found, outline: end.outline, tail: end.tail } : null, after: calls.slice(0, 14), blocked: [...new Set(blocked)].slice(0, 40) };
`;
/** Opens a page of the site, borrows the headers its own data calls carry, and asks for the named GET addresses the same way. */
const GETS = (hosts: string, allow: Allow[], start: string, paths: string[], pick: string[]) => `${GUARD(hosts, allow)}
let hdr = null;
page.on("request", (rq) => { try { const u = new URL(rq.url()); if (HOST.test(u.hostname) && /^(xhr|fetch)$/.test(rq.resourceType())) { const h = rq.headers(); if (!hdr || (h.authorization && !hdr.authorization)) hdr = h; } } catch {} });
await page.goto(${JSON.stringify(start)}, { waitUntil: "domcontentloaded", timeout: 45000 }); await page.waitForTimeout(12000);
if (await page.evaluate(() => [...document.querySelectorAll("input[type=password]")].some((e) => !!(e.offsetParent || e.getClientRects().length))).catch(() => false)) return { stopped: "asked for a password: signed out" };
const keep = {}; for (const k of Object.keys(hdr || {})) if (/^(authorization|x-|accept$)/i.test(k) && !/^x-forwarded|^x-real/i.test(k)) keep[k] = hdr[k];
const out = [];
for (const p of ${JSON.stringify(paths)}) {
  const r = await page.evaluate(async ([u, keep, pick]) => { const r = await fetch(u, { headers: keep, credentials: "include" }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
    let rows = null; if (j && pick.length) { const list = Array.isArray(j) ? j : (Object.values(j).find(Array.isArray) || []); rows = list.slice(0, 700).map((x) => Object.fromEntries(pick.map((k) => [k, x == null ? null : typeof x[k] === "string" ? x[k].slice(0, 140) : (x[k] !== null && typeof x[k] === "object" ? null : x[k])]))); }
    return { status: r.status, bytes: t.length, j: pick.length ? null : j, rows }; }, [p, keep, ${JSON.stringify(pick)}]);
  out.push({ path: new URL(p).pathname, status: r.status, bytes: r.bytes, shape: r.j ? JSON.stringify(shape(r.j)).slice(0, 2600) : null, rows: r.rows });
  await page.waitForTimeout(800);
}
return { out, sent_with: Object.keys(keep), blocked: [...new Set(blocked)].slice(0, 10) };
`;
// deno-lint-ignore no-explicit-any
async function run(S: Site, site: string, code: string, timeout = 120, save = false): Promise<any> {
  const by = site === "oracle" ? crypto.randomUUID() : "";
  if (by && !(await lockTake(by, timeout + 60))) return { busy: true };
  try {
  const k = client(), cs = await connections(k), c = cs.filter((x) => S.is.test(`${x.domain} ${x.profile}`))[0];
  const profile = c?.profile ?? (await profiles(k)).filter((p) => S.is.test(p))[0];
  if (!profile) throw new Error("no " + site + " login found on Kernel yet");
  const b = await k.browsers.create({ profile: { name: profile, save_changes: save }, headless: true, stealth: false, timeout_seconds: timeout + 40 });
  try {
    const r = await k.browsers.playwright.execute(b.session_id, { code, timeout_sec: timeout });
    if (!r.success) throw new Error("kernel browser: " + String(r.error ?? "").slice(0, 400));
    // deno-lint-ignore no-explicit-any
    return { login: { domain: c?.domain ?? null, profile, status: c?.status ?? "profile only" }, saved: save, result: r.result as any };
  } finally { await k.browsers.deleteByID(b.session_id).catch(() => {}); }
  } finally { if (by) await lockFree(by); }
}
Deno.serve(async (req) => {
  if (!(await gateOk(req))) return new Response("no", { status: 401 });
  const body = await req.json().catch(() => ({})), site = String(body.site || "oracle").replace(/[^a-z0-9_]/g, ""), S = await siteOf(site), save = body.save === true;
  if (!S) return json({ error: "unknown site" }, 400);
  const HOST = new RegExp(S.hosts, "i");
  const fine = (s: string) => { try { const u = new URL(s); return u.protocol === "https:" && HOST.test(u.hostname) && !off.test(u.pathname + u.hash) && !/log-?out|sign-?out/i.test(u.pathname); } catch { return false; } };
  const label = (s: string) => s.length > 1 && s.length < 60 && (/^(Add|Select) Locations$/.test(s) || !NEVERCLICK.test(s)) && !off.test(s);
  const pname = (k: string) => /^[\w.-]{1,70}$/.test(k);
  try {
    if (body.mode === "explore") {
      const urls = (Array.isArray(body.urls) ? body.urls : []).map(String).filter(fine).slice(0, 3);
      const asked = (Array.isArray(body.clicks) ? body.clicks : []).map(String), clicks = asked.filter(label).slice(0, 5), refused = asked.filter((s: string) => !label(s));
      if (!urls.length) return json({ mode: "explore", error: "no address to open: it must be an https page of this site outside the off-limits areas" }, 400);
      const keep = /^[a-z_0-9]{3,30}$/.test(String(body.keep ?? "")) ? String(body.keep) : "";
      const values = site === "oracle" && Array.isArray(body.values) ? body.values.map(String).filter((v: string) => /^[\w\/-]{4,60}$/.test(v) && !off.test(v)).slice(0, 3) : [];
      const pickOpt: Record<string, string> = {}; for (const [k, v] of Object.entries(body.pick_option ?? {}).slice(0, 5)) if (pname(k)) pickOpt[k] = String(v).replace(/[^\w #,.()&-]/g, "").slice(0, 60);
      const texts: Record<string, string> = {}; for (const [k, v] of Object.entries(body.fill_text ?? {}).slice(0, 3)) { const s = String(v); if (pname(k) && (/date$/i.test(k) ? /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s) : /search|item|desc|keyword|query|number|filter/i.test(k) && /^[\w %*.-]{0,24}$/.test(s))) texts[k] = s; }
      const named: Record<string, string> = {}; for (const [k, v] of Object.entries(body.date_boxes ?? {}).slice(0, 4)) { const s = String(v); if (pname(k) && /date/i.test(k) && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) named[k] = s; }
      const ag = body.ask_again; let again: Again = site === "oracle" && values.length && ag && typeof ag === "object" && Array.isArray(ag.dates) ? { dates: ag.dates.map(String).filter((d: string) => /^\d{4}-\d{2}-\d{2}(\.\.\d{4}-\d{2}-\d{2})?$/.test(d)).slice(0, 16), only: (Array.isArray(ag.only) ? ag.only : []).map(String).filter((w: string) => /^[\w ]{3,40}$/.test(w)).slice(0, 6), system: typeof ag.system === "string" && /^[A-Za-z]{0,30}$/.test(ag.system) ? ag.system : null, type: Number.isInteger(ag.type) && ag.type > 0 && ag.type < 10 ? ag.type : 0, locations: (Array.isArray(ag.locations) ? ag.locations : []).map(String).filter((x: string) => /^[\w-]{1,20}$/.test(x)).slice(0, 12), pause: Math.min(Math.max(Number(ag.pause) || 2000, 1500), 8000), max: Math.min(Math.max(Number(ag.max) || 8, 1), 12), until: 0 } : null;
      if (again && !again.dates.length) again = null;
      const againSpan = again && (ag.span === "star" || ag.span === "days") ? String(ag.span) : "";
      if (again && againSpan) { again.dates = again.dates.filter((d: string) => { const e = d.split(".."); if (e.length < 2) return true; const t = e.map((x: string) => Date.parse(x + "T00:00:00Z")); if (t.some((x: number, i: number) => !Number.isFinite(x) || new Date(x).toISOString().slice(0, 10) !== e[i])) return false; const n = (t[1] - t[0]) / 86400000; return n >= 0 && n <= 30; }); if (!again.dates.length) again = null; }
      let againEach = !!again && ag.each_location === true; const againPartial = !!again && ag.partial === true;
      if (again && againEach) { const ls = (Array.isArray(ag.locations) ? ag.locations : []).map(String).filter((x: string) => /^[\w-]{1,20}$/.test(x)).slice(0, 40); if (ls.length) again.locations = ls; else againEach = false; }
      const checks: Record<string, string> = {}; for (const [k, v] of Object.entries(body.set_checks ?? {}).slice(0, 6)) { const s = String(v); if (pname(k) && !/mail|recipient|address/i.test(k) && /^[\w ().&-]{1,30}$/.test(s) && !/mail/i.test(s)) checks[k] = s; }
      const ticks = (Array.isArray(body.tick) ? body.tick : []).map(String).filter(label).slice(0, 3), form = body.post_form === true;
      const specAsked = String(body.column_spec ?? ""), spec = /^[\w\s\[\]{}()":,.|=\/-]{1,2500}$/.test(specAsked) && !/mail|phone|password|user/i.test(specAsked) ? specAsked : "";
      const find = /^[\w ]{3,30}$/.test(String(body.find ?? "")) ? String(body.find) : "";
      const first = body.pick_first === true && Object.keys(pickOpt).length > 0, lineTable = /^[\w .#]{3,30}$/.test(String(body.line_table ?? "")) ? String(body.line_table) : "";
      const skip = (Array.isArray(body.skip_tables) ? body.skip_tables : []).map((s: unknown) => String(s).trim().toLowerCase()).filter((s: string) => /^[\w .#&\/-]{2,30}$/.test(s)).slice(0, 8);
      const againMargin = again && typeof ag.margin === "number" && ag.margin >= 1.1 && ag.margin <= 1.5 ? String(Math.round(ag.margin * 100) / 100) : "1.5";
      const press = String(body.press ?? "").replace(/[^A-Za-z ]/g, "").slice(0, 20), rows = Math.min(Math.max(Number(body.rows) || 0, 0), keep ? 20000 : 30);
      const dates = (Array.isArray(body.fill_dates) ? body.fill_dates : []).map(String).filter((d: string) => /^\d{2}\/\d{2}\/\d{4}$/.test(d)).slice(0, 2);
      const e = body.each, each: Each = keep && e && pname(String(e.name)) ? { name: String(e.name), from: Math.max(Number(e.from) || 0, 0), count: Math.min(Math.max(Number(e.count) || 1, 1), 12), wait: Math.min(Math.max(Number(e.wait) || 6000, 2000), 9000), press: e.press === true && !!press, once: (Array.isArray(e.once) ? e.once : []).map(String).filter(pname).slice(0, 4) } : null;
      const more = (Array.isArray(body.more_urls) ? body.more_urls : []).map(String).filter(fine).slice(0, keep ? 22 : 12);
      const ec = body.each_click, eachClick = ec && fine(String(ec.start)) && Array.isArray(ec.labels) ? { start: String(ec.start), labels: ec.labels.map(String).filter(label).slice(0, 12) } : null;
      const vclicks = (Array.isArray(body.visit_clicks) ? body.visit_clicks : []).map(String).filter(label).slice(0, 4);
      const settle = Math.min(Math.max(Number(body.settle) || 0, 0), 60000);
      const o: Opt = { values, pickOpt, press, rows, textCap: keep ? 9000000 : 9000, each, more, dates, compact: !!keep, texts, settle, eachClick, vclicks, checks, ticks, form, spec, find, named, again, first, lineTable, againEach, againPartial, againMargin, skip, againSpan };
      const per = (press ? 11 : 4) + vclicks.length * 2 + Object.keys(pickOpt).length * 5 + (form ? 6 : 0) + (dates.length ? 6 : 0) + (ticks.length || Object.keys(checks).length ? 1 : 0) + Object.keys(named).length * 6;
      const budget = 60 + urls.length * 12 + clicks.length * (values.length ? 18 : 10) + settle / 1000 + (each ? each.count * (each.wait / 1000 + (each.press ? 12 : 1) + (dates.length ? 6 : 0)) : 0) + (eachClick ? eachClick.labels.length * (9 + more.length * per) : more.length * per) + (first ? Object.keys(pickOpt).length * 6 : 0);
      if (again) again.until = (Math.min(138, Math.round(budget + 80)) - 14) * 1000;
      const res = await run(S, site, EXPLORE(S.hosts, await allowed(site), urls, clicks, o), Math.min(138, Math.round(budget + (again ? 80 : 0))), save);
      if (res.busy) return json({ mode: "explore", site, busy: true });
      if (!keep) return json({ mode: "explore", site, refused, spec_taken: specAsked ? !!spec : undefined, ...res });
      // deno-lint-ignore no-explicit-any
      const r = res.result ?? {}, all = (r.out ?? []).flatMap((x: any) => x.calls ?? []), txt = all.filter((c: any) => c.text).map((c: any) => ({ at: c.at, sent: c.sent, text: c.text }));
      const w = await fetch(env("SUPABASE_URL") + "/rest/v1/raw_pulls", { method: "POST", headers: { ...dbHead(), prefer: "return=minimal" }, body: JSON.stringify({ site, what: keep, body: { at: r.at, did: r.did, tables: r.tables, sets: r.sets, texts: txt, posted: r.posted, pops: r.pops } }) });
      // deno-lint-ignore no-explicit-any
      const tcount = (list: any) => (list ?? []).reduce((m: number, x: any) => m + (x.rows?.length ?? 0), 0);
      // deno-lint-ignore no-explicit-any
      const count = (ts: any) => (ts ?? []).reduce((n: number, t: any) => n + tcount(t.tables), 0);
      // deno-lint-ignore no-explicit-any
      const extra = (s: any) => tcount(s?.posted?.tables) + (s?.pops ?? []).reduce((n: number, p: any) => n + tcount(p.tables), 0);
      // deno-lint-ignore no-explicit-any
      const said = (p: any) => p ? (p.err || (p.status + " " + p.kind + " " + p.chars + (p.columns ? ", " + p.columns + " columns" : "") + (p.text ? ": " + String(p.text).slice(0, 80) : ""))) : undefined;
      // deno-lint-ignore no-explicit-any
      return json({ mode: "explore", site, kept: w.ok ? keep : "not saved: database said " + w.status, stopped: r.stopped ?? null, at: r.at, did: r.did, texts: txt.map((t: any) => ({ at: t.at, chars: t.text.length })), too_big: all.filter((c: any) => /tooBig/.test(c.res ?? "")).map((c: any) => c.res), posted: said(r.posted), table_rows: count(r.tables) + extra(r), sets: (r.sets ?? []).map((s: any) => ({ option: s.option, url: s.url, err: s.err, note: s.note, posted: said(s.posted), rows: count(s.tables) + extra(s) })), blocked: r.blocked });
    }
    if (body.mode === "get") {
      const start = String(body.start || ""), paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter(fine).slice(0, 4);
      const pick = (Array.isArray(body.pick) ? body.pick : []).map(String).filter((k: string) => /^[A-Za-z0-9_]{1,40}$/.test(k) && !PERSONFIELD.test(k)).slice(0, 12);
      if (!fine(start) || !paths.length) return json({ mode: "get", error: "needs a start page and at least one address of this site outside the off-limits areas" }, 400);
      return json({ mode: "get", site, ...(await run(S, site, GETS(S.hosts, await allowed(site), start, paths, pick), 60 + paths.length * 15, save)) });
    }
    const k = client();
    if (body.mode === "relogin") {
      const c = (await connections(k)).filter((x) => S.is.test(`${x.domain} ${x.profile}`))[0];
      if (!c) return json({ mode: "relogin", error: "no " + site + " login found on Kernel" });
      const by = site === "oracle" ? crypto.randomUUID() : "";
      if (by && !(await lockTake(by, 120))) return json({ mode: "relogin", site, busy: true });
      try {
      let started = "asked"; try { await k.auth.connections.login(c.id); } catch (e) { started = "kernel said: " + String((e as Error).message).slice(0, 200); }
      let now = c; for (let i = 0; i < 16; i++) { await new Promise((ok) => setTimeout(ok, 5000)); now = (await connections(k)).filter((x) => x.id === c.id)[0] ?? now; if (i > 1 && now.flow_status && !/progress|pending|running/i.test(String(now.flow_status))) break; }
      return json({ mode: "relogin", site, started, before: brief(c), after: brief(now) });
      } finally { if (by) await lockFree(by); }
    }
    const cs = await connections(k), ps = await profiles(k);
    return json({ mode: "status", site, logins: cs.filter((x) => S.is.test(`${x.domain} ${x.profile}`)).map(brief), profiles: ps.filter((p) => S.is.test(p)), allowed: await allowed(site), logins_in_all: cs.length, profiles_in_all: ps.length });
  } catch (e) { return json({ error: String((e as Error).message).slice(0, 400) }, 200); }
});
