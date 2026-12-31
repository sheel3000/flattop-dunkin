// A read-only look at a vendor site through a signed-in Kernel browser login. Sites: "oracle" (Oracle MICROS Simphony reporting,
// Kernel login named oracle) and "ndcp" (National DCP, Kernel login named ndcp). The account owner signs in on Kernel's own page;
// the login is never here.
// Held to reading:
//   1. Every request the browser tries to send is checked before it leaves. GET passes unless its path holds a write word.
//      A POST to the site passes only when its path holds a read word and no write word. PUT, PATCH, DELETE are stopped and listed.
//      Named exceptions live in the table look_allow (site, host, path, why): a POST whose address starts with one passes. Today:
//      Oracle's "generate" (runs a report) and National DCP's "changepc" (switches which store the session shows).
//   2. Never signs out: sign-out, session end and token revoke are stopped on any host.
//   3. Addresses for employees, payroll, users, security, admin, cart, checkout and payment are refused and not recorded.
//   4. Clicks are only on menu items, tabs and links named in the request; never one that saves, deletes, orders, pays or submits.
// explore: what a page and its frames show (menu words, headings, a short outline of the text, form fields) and the shape of each
//   data call (path, parameter names, field names, types). Extras: pick_option { picker name: option text or "#index" },
//   press: "Search" | "Go", rows: N reads the first N rows of each table (columns that name a person are hidden),
//   values: [path part] (oracle only) returns the text of a report's answer,
//   each: { name, from, count } walks a picker's options and reads the tables at each, more_urls: [...] reads the tables at each address,
//   keep: "label" stores what was read in raw_pulls (site, what = label) and answers with counts only.
// get: asks the site for one of its own GET addresses the way its page does, and answers with the shape; values come back only for
//   the fields named in "pick", and never for a field that names a person, a login or a contact.
// relogin: asks Kernel to sign in again with the credentials the owner saved on Kernel (owner said yes for Oracle, Dec 31). They never pass through here.
// save: true keeps the browser's refreshed session on the Kernel login after a look, so a short-lived session stays alive.
// No captcha solving: if the site shows one, the run says so and stops.
import Kernel from "npm:@onkernel/sdk@0.160.0";
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word while this is being tried, not a credential
const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const client = () => { const k = env("KERNEL_API_KEY"); if (!k) throw new Error("KERNEL_API_KEY is not set in this project's secrets"); return new Kernel({ apiKey: k }); };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const SITES: Record<string, { is: RegExp; hosts: string }> = {
  oracle: { is: /oracle|micros|simphony/i, hosts: "(^|\\.)(oraclerestaurants\\.com|oracleindustry\\.com|oraclecloud\\.com|oracle\\.com)$" },
  ndcp: { is: /ndcp|nationaldcp|national dcp/i, hosts: "(^|\\.)(nationaldcp\\.com|ndcp\\.com|natdcp\\.com|ndcpmarketplace\\.com)$" },
};
const OFF = "(employee|payroll|paycheck|workforce|bank|users?\\b|security|password|admin|w-?2|ssn|cart|checkout|payment|pay-?now|credit-?card|billing)";
const off = new RegExp(OFF, "i");
const PERSONFIELD = /user|email|phone|employee|owner|contact|password|token|ssn|secret/i;
type Allow = { host: string; path: string };
const dbHead = () => ({ apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: "Bearer " + env("SUPABASE_SERVICE_ROLE_KEY"), "content-type": "application/json" });
async function allowed(site: string): Promise<Allow[]> {
  try { const r = await fetch(env("SUPABASE_URL") + "/rest/v1/look_allow?select=host,path&site=eq." + encodeURIComponent(site), { headers: dbHead() });
    const j = await r.json(); return Array.isArray(j) ? j.filter((x) => typeof x.host === "string" && typeof x.path === "string" && x.path.length > 5 && !off.test(x.path)).slice(0, 12) : []; } catch (_e) { return []; }
}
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
  const own = HOST.test(u.hostname), w = words(u.pathname), file = /\\.[a-z0-9]{2,5}$/i.test(u.pathname);
  let ok;
  if (/log-?out|sign-?out|log-?off|end-?session|revoc|revoke/i.test(u.pathname + u.search)) ok = false;
  else if (m === "GET" || m === "HEAD" || m === "OPTIONS") ok = file || !w.some((x) => WRITE.has(x));
  else if (m === "POST" && /(^|\\.)kernel\\.sh$/i.test(u.hostname)) ok = true;
  else if (m === "POST" && own && ALLOW.some((a) => u.hostname === a.host && u.pathname.startsWith(a.path))) ok = true;   // a named exception from look_allow
  else if (m === "POST" && own) ok = !w.some((x) => WRITE.has(x)) && w.some((x) => READ.has(x)) && !/\\bmutation\\b/i.test((rq.postData() || "").slice(0, 4000));
  else ok = false;
  if (!ok) { blocked.push(m + " " + u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}")); return route.abort(); } return route.continue(); });
`;
type Each = { name: string; from: number; count: number; wait: number } | null;
const EXPLORE = (hosts: string, allow: Allow[], urls: string[], clicks: string[], values: string[], pickOpt: Record<string, string>, press: string, rowsN: number, textCap: number, each: Each, more: string[]) => `${GUARD(hosts, allow)}
const OFF = new RegExp(${JSON.stringify(OFF)}, "i"), VALUES = ${JSON.stringify(values)};
const sentOf = (v, k = "", d = 0) => v === null ? null : Array.isArray(v) ? v.slice(0, 6).map((x) => sentOf(x, k, d + 1)) : typeof v === "object" ? (d < 4 ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([kk, x]) => [kk, sentOf(x, kk, d + 1)])) : "{}") : typeof v === "string" ? (/user|name|email|by$|comment|note|pass|token|secret/i.test(k) || v.length > 28 || /[@\\s]/.test(v) ? "text(" + v.length + ")" : v) : v;
const out = []; let calls = [];
page.on("response", async (rs) => { try { const rq = rs.request(), u = new URL(rs.url()); if (!HOST.test(u.hostname) || !/json/.test(rs.headers()["content-type"] || "")) return;
  if (/jet-composites|\\/translation\\//.test(u.pathname)) return;
  const at = u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}");
  if (OFF.test(u.pathname) || /oidc|oauth|token|idm|isloggedin/i.test(u.hostname + u.pathname)) { calls.push({ m: rq.method(), at: at.replace(/\\/[^/]*$/, "/(not recorded)"), status: rs.status() }); return; }
  let sent = null; try { const p = rq.postData(); if (p) sent = JSON.stringify(sentOf(JSON.parse(p))).slice(0, 900); } catch {}
  let s = null, bytes = null, text = null; try { const t = await rs.text(); bytes = t.length; s = shape(JSON.parse(t)); if (VALUES.some((v) => u.pathname.includes(v))) text = t.slice(0, ${textCap}); } catch {}
  calls.push({ m: rq.method(), at, q: [...new Set([...u.searchParams.keys()])].slice(0, 30), sent, status: rs.status(), bytes, res: JSON.stringify(s).slice(0, 2200), text }); } catch {} });
const look = async () => await page.evaluate((offSrc) => { const OFF = new RegExp(offSrc, "i"), t = (b) => (b.textContent || "").trim().replace(/\\s+/g, " "), seen = (e) => !!(e.offsetParent || e.getClientRects().length);
  const PERSON = /profile|franchisee|welcome|hello|signed in|my account|\\bhi\\b/i;
  const menu = [...new Set([...document.querySelectorAll("nav a, nav button, [role=menuitem], [role=tab], [role=treeitem], [role=link], a[href], button, input[type=submit], input[type=button]")].filter(seen).map((b) => (t(b) || b.value || "").slice(0, 44)).filter((x) => x && x.length > 1 && !OFF.test(x) && !PERSON.test(x) && !/@/.test(x)))].slice(0, 140);
  const main = document.querySelector("main, [role=main], #main-content, #content, .region-content") || document.body;
  return { title: document.title.split("|").map((x) => x.trim()).filter((x) => !/^[a-z]+\\d+$/i.test(x)).join(" | ").slice(0, 80), password: [...document.querySelectorAll("input[type=password]")].some(seen), captcha: [...document.querySelectorAll("iframe[src*=captcha],[class*=captcha],[id*=captcha]")].some(seen),
    heads: [...new Set([...document.querySelectorAll("h1,h2,h3,h4,th,label,legend,[role=columnheader]")].filter(seen).map((b) => t(b).slice(0, 40)).filter((x) => x && !PERSON.test(x)))].slice(0, 80), menu,
    outline: (main.innerText || "").replace(/\\S+@\\S+/g, "(email)").replace(/[A-Z][a-z]+ [A-Z][a-z]+, DD Franchisee/g, "(account)").replace(/\\s+/g, " ").trim().slice(0, 1100),
    fields: [...document.querySelectorAll("select, input:not([type=hidden]):not([type=password]), textarea")].filter(seen).slice(0, 24).map((e) => ({ tag: e.tagName.toLowerCase(), name: String(e.name || e.id || e.getAttribute("aria-label") || e.placeholder || "").slice(0, 40), type: e.type || null, options: e.tagName === "SELECT" ? e.options.length : undefined })),
    links: [...new Set([...document.querySelectorAll("a[href]")].map((a) => { try { const u = new URL(a.href, location.href); return u.hostname + u.pathname + u.hash.split("?")[0]; } catch { return null; } }).filter((x) => x && !OFF.test(x)))].slice(0, 160) }; }, ${JSON.stringify(OFF)}).catch(() => null);
// the same look inside each frame of the page: some sites draw their whole tool in one
const mini = () => { const t = (b) => (b.textContent || "").trim().replace(/\\s+/g, " "), seen = (e) => !!(e.offsetParent || e.getClientRects().length);
  return { title: document.title.slice(0, 60), heads: [...new Set([...document.querySelectorAll("h1,h2,h3,h4,th,label,legend")].filter(seen).map((b) => t(b).slice(0, 40)).filter(Boolean))].slice(0, 80),
    menu: [...new Set([...document.querySelectorAll("a, button, input[type=submit], input[type=button], [role=tab], [role=menuitem]")].filter(seen).map((b) => (t(b) || b.value || "").slice(0, 44)).filter((x) => x && x.length > 1 && !/@/.test(x)))].slice(0, 100),
    fields: [...document.querySelectorAll("select, input:not([type=hidden]):not([type=password]), textarea")].filter(seen).slice(0, 24).map((e) => ({ tag: e.tagName.toLowerCase(), name: String(e.name || e.id || e.placeholder || "").slice(0, 40), type: e.type || null, options: e.tagName === "SELECT" ? e.options.length : undefined })),
    links: [...new Set([...document.querySelectorAll("a[href]")].map((a) => { try { const u = new URL(a.href, location.href); return u.hostname + u.pathname; } catch { return null; } }).filter(Boolean))].slice(0, 60),
    outline: (document.body ? document.body.innerText || "" : "").replace(/\\S+@\\S+/g, "(email)").replace(/\\s+/g, " ").trim().slice(0, 900) }; };
const inside = async () => { const fs = []; for (const f of page.frames().slice(1, 5)) { let at = null; try { const u = new URL(f.url()); at = u.hostname + u.pathname.replace(/\\d{5,}/g, "{id}"); } catch {} if (!at || OFF.test(at) || /chromewebdata|^blank/.test(at)) continue; try { fs.push({ at, ...(await f.evaluate(mini)) }); } catch (e) { fs.push({ at, err: String(e).slice(0, 80) }); } } return fs; };
const where = () => { try { const u = new URL(page.url()); return u.hostname + u.pathname.replace(/\\d{4,}/g, "{id}") + u.hash.split("?")[0]; } catch { return null; } };
const everywhere = () => [page, ...page.frames().slice(1)];
for (const url of ${JSON.stringify(urls)}) {
  calls = []; let err = null;
  try { await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }); await page.waitForTimeout(${each || more.length ? 7000 : 12000}); } catch (e) { err = String(e).slice(0, 200); }
  const pg = await look(); out.push({ url, at: where(), err, page: pg, inside: await inside(), calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) return { out, stopped: pg.password ? "asked for a password: signed out" : "captcha", blocked: [...new Set(blocked)].slice(0, 40) };
}
const NEVER = /save|delete|remove|submit|post|approve|send|email|sign ?out|log ?out|\\badd\\b|create|\\bnew\\b|edit|update|apply|import|upload|schedule|reset|password|order now|place|checkout|cart|pay|buy|reorder|confirm/i;
for (const label of ${JSON.stringify(clicks)}) {
  calls = []; let err = null, did = false;
  if (NEVER.test(label) || OFF.test(label)) { out.push({ click: label, err: "refused: not a reading click" }); continue; }
  try { let el = null; for (const f of everywhere()) { const c = f.getByText(label, { exact: true }).first(); if (await c.count().catch(() => 0)) { el = c; break; } }
    if (!el) throw new Error("not on the page"); await el.click({ timeout: 8000 }); did = true; await page.waitForTimeout(${values.length ? 16000 : 9000}); } catch (e) { err = String(e).slice(0, 160); }
  const pg = await look(); out.push({ click: label, did, at: where(), err, page: pg, inside: await inside(), calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) break;
}
// reading what a page lists: choose an option in a named picker, press a named search button, then read the tables
const PICK = ${JSON.stringify(pickOpt)}, PRESS = ${JSON.stringify(press)}, ROWS = ${rowsN}, EACH = ${JSON.stringify(each)}, MORE = ${JSON.stringify(more)}, did = {};
const readTables = async (n) => { const all = []; for (const f of everywhere()) { try { const got = await f.evaluate((n) => { const t = (b) => (b.innerText || b.textContent || "").trim().replace(/\\s+/g, " "), HIDE = /contact|user|email|phone|driver|employee|signed|received by|server|cashier|buyer|entered by/i;
  return [...document.querySelectorAll("table")].filter((x) => x.rows.length > 1 && x.querySelectorAll("th").length && (x.offsetParent || x.getClientRects().length)).slice(0, 4).map((x) => { const head = [...x.querySelectorAll("th")].map((h) => t(h).slice(0, 30)), body = [...x.rows].filter((r) => r.querySelectorAll("td").length);
    return { head, total: body.length, rows: body.slice(0, n).map((r) => [...r.cells].map((c, i) => HIDE.test(head[i] || "") ? "(hidden)" : t(c).replace(/\\S+@\\S+/g, "(email)").slice(0, 64))) }; }); }, n);
  if (got.length) all.push({ at: (() => { try { const u = new URL(f.url()); return u.hostname + u.pathname; } catch { return null; } })(), tables: got }); } catch {} } return all; };
for (const name of Object.keys(PICK)) { for (const f of everywhere()) { try { const sel = f.locator("select[name='" + name + "']").first(); if (!(await sel.count())) continue;
  const opts = await sel.locator("option").allTextContents(), want = PICK[name], i = /^#\\d+$/.test(want) ? Number(want.slice(1)) : opts.findIndex((o) => o.trim().toLowerCase().startsWith(want.toLowerCase()));
  if (i < 0 || i >= opts.length) { did[name] = "no such option"; break; } await sel.selectOption({ index: i }); did[name] = "chose option " + i + " of " + opts.length; await page.waitForTimeout(6000); break; } catch (e) { did[name] = String(e).slice(0, 100); } } }
if (PRESS) { if (!/^(search|go|view|find|refresh)$/i.test(PRESS)) did.press = "refused"; else { calls = []; did.press = "not found"; for (const f of everywhere()) { try { const b = f.locator("input[type=submit][value='" + PRESS + "'], input[type=button][value='" + PRESS + "'], button:has-text('" + PRESS + "')").first(); if (!(await b.count())) continue; await b.click({ timeout: 8000 }); did.press = "pressed"; await page.waitForTimeout(10000); break; } catch (e) { did.press = String(e).slice(0, 100); } } } }
let tables = null, end = null; const sets = [];
if (ROWS > 0 && !EACH && !MORE.length) { tables = await readTables(ROWS); end = await look(); }
if (EACH) { let opts = []; try { opts = await page.locator("select[name='" + EACH.name + "']").first().locator("option").allTextContents(); } catch {} did.options = opts.length;
  for (let i = EACH.from; i < Math.min(opts.length, EACH.from + EACH.count); i++) { const option = opts[i].trim().slice(0, 70);
    try { await page.locator("select[name='" + EACH.name + "']").first().selectOption({ index: i }); await page.waitForTimeout(EACH.wait); sets.push({ option, tables: await readTables(ROWS) }); } catch (e) { sets.push({ option, err: String(e).slice(0, 100) }); } } }
for (const u of MORE) { try { await page.goto(u, { waitUntil: "domcontentloaded", timeout: 30000 }); await page.waitForTimeout(2500); sets.push({ url: new URL(u).pathname, tables: await readTables(ROWS) }); } catch (e) { sets.push({ url: u, err: String(e).slice(0, 100) }); } }
return { out, did, tables, sets, at: where(), end: end ? { heads: end.heads, menu: end.menu, fields: end.fields, outline: end.outline } : null, after: calls.slice(0, 12), blocked: [...new Set(blocked)].slice(0, 40) };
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
async function run(site: string, code: string, timeout = 120, save = false) {
  const S = SITES[site], k = client(), cs = await connections(k), c = cs.filter((x) => S.is.test(`${x.domain} ${x.profile}`))[0];
  const profile = c?.profile ?? (await profiles(k)).filter((p) => S.is.test(p))[0];
  if (!profile) throw new Error("no " + site + " login found on Kernel yet");
  const b = await k.browsers.create({ profile: { name: profile, save_changes: save }, headless: true, stealth: false, timeout_seconds: timeout + 40 });
  try {
    const r = await k.browsers.playwright.execute(b.session_id, { code, timeout_sec: timeout });
    if (!r.success) throw new Error("kernel browser: " + String(r.error ?? "").slice(0, 400));
    // deno-lint-ignore no-explicit-any
    return { login: { domain: c?.domain ?? null, profile, status: c?.status ?? "profile only" }, saved: save, result: r.result as any };
  } finally { await k.browsers.deleteByID(b.session_id).catch(() => {}); }
}
Deno.serve(async (req) => {
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  const body = await req.json().catch(() => ({})), site = String(body.site || "oracle"), S = SITES[site], save = body.save === true;
  if (!S) return json({ error: "unknown site" }, 400);
  const HOST = new RegExp(S.hosts, "i");
  const fine = (s: string) => { try { const u = new URL(s); return u.protocol === "https:" && HOST.test(u.hostname) && !off.test(u.pathname + u.hash) && !/log-?out|sign-?out/i.test(u.pathname); } catch { return false; } };
  try {
    if (body.mode === "explore") {
      const urls = (Array.isArray(body.urls) ? body.urls : []).map(String).filter(fine).slice(0, 3);
      const clicks = (Array.isArray(body.clicks) ? body.clicks : []).map(String).filter((s: string) => s.length > 1 && s.length < 50).slice(0, 4);
      if (!urls.length) return json({ mode: "explore", error: "no address to open: it must be an https page of this site outside the off-limits areas" }, 400);
      const keep = /^[a-z_]{3,30}$/.test(String(body.keep ?? "")) ? String(body.keep) : "";
      const values = site === "oracle" && Array.isArray(body.values) ? body.values.map(String).filter((v: string) => /^[\w\/-]{4,60}$/.test(v) && !off.test(v)).slice(0, 3) : [];
      const pickOpt: Record<string, string> = {}; for (const [k, v] of Object.entries(body.pick_option ?? {}).slice(0, 3)) if (/^[\w-]{1,30}$/.test(k)) pickOpt[k] = String(v).replace(/[^\w #,.-]/g, "").slice(0, 60);
      const press = String(body.press ?? "").replace(/[^A-Za-z ]/g, "").slice(0, 20), rowsN = Math.min(Math.max(Number(body.rows) || 0, 0), keep ? 400 : 25);
      const e = body.each, each: Each = keep && e && /^[\w-]{1,30}$/.test(String(e.name)) ? { name: String(e.name), from: Math.max(Number(e.from) || 0, 0), count: Math.min(Math.max(Number(e.count) || 1, 1), 12), wait: Math.min(Math.max(Number(e.wait) || 6000, 2000), 9000) } : null;
      const more = keep ? (Array.isArray(body.more_urls) ? body.more_urls : []).map(String).filter(fine).slice(0, 22) : [];
      const res = await run(site, EXPLORE(S.hosts, await allowed(site), urls, clicks, values, pickOpt, press, rowsN, keep ? 1500000 : 9000, each, more), Math.min(135, 70 + urls.length * 14 + clicks.length * 20 + (each ? each.count * (each.wait / 1000 + 1) : 0) + more.length * 5), save);
      if (!keep) return json({ mode: "explore", site, ...res });
      // deno-lint-ignore no-explicit-any
      const r = res.result ?? {}, texts = (r.out ?? []).flatMap((o: any) => (o.calls ?? []).filter((c: any) => c.text).map((c: any) => ({ at: c.at, sent: c.sent, text: c.text })));
      const w = await fetch(env("SUPABASE_URL") + "/rest/v1/raw_pulls", { method: "POST", headers: { ...dbHead(), prefer: "return=minimal" }, body: JSON.stringify({ site, what: keep, body: { at: r.at, did: r.did, tables: r.tables, sets: r.sets, texts } }) });
      // deno-lint-ignore no-explicit-any
      const count = (ts: any) => (ts ?? []).reduce((n: number, t: any) => n + (t.tables ?? []).reduce((m: number, x: any) => m + (x.rows?.length ?? 0), 0), 0);
      // deno-lint-ignore no-explicit-any
      return json({ mode: "explore", site, kept: w.ok ? keep : "not saved: database said " + w.status, stopped: r.stopped ?? null, at: r.at, did: r.did, texts: texts.map((t: any) => ({ at: t.at, chars: t.text.length })), table_rows: count(r.tables), sets: (r.sets ?? []).map((s: any) => ({ option: s.option, url: s.url, err: s.err, rows: count(s.tables) })), blocked: r.blocked });
    }
    if (body.mode === "get") {
      const start = String(body.start || ""), paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter(fine).slice(0, 4);
      const pick = (Array.isArray(body.pick) ? body.pick : []).map(String).filter((k: string) => /^[A-Za-z0-9_]{1,40}$/.test(k) && !PERSONFIELD.test(k)).slice(0, 12);
      if (!fine(start) || !paths.length) return json({ mode: "get", error: "needs a start page and at least one address of this site outside the off-limits areas" }, 400);
      return json({ mode: "get", site, ...(await run(site, GETS(S.hosts, await allowed(site), start, paths, pick), 60 + paths.length * 15, save)) });
    }
    const k = client();
    if (body.mode === "relogin") {
      const c = (await connections(k)).filter((x) => S.is.test(`${x.domain} ${x.profile}`))[0];
      if (!c) return json({ mode: "relogin", error: "no " + site + " login found on Kernel" });
      let started = "asked"; try { await k.auth.connections.login(c.id); } catch (e) { started = "kernel said: " + String((e as Error).message).slice(0, 200); }
      let now = c; for (let i = 0; i < 16; i++) { await new Promise((ok) => setTimeout(ok, 5000)); now = (await connections(k)).filter((x) => x.id === c.id)[0] ?? now; if (i > 1 && now.flow_status && !/progress|pending|running/i.test(String(now.flow_status))) break; }
      return json({ mode: "relogin", site, started, before: brief(c), after: brief(now) });
    }
    const cs = await connections(k), ps = await profiles(k);
    return json({ mode: "status", site, logins: cs.filter((x) => S.is.test(`${x.domain} ${x.profile}`)).map(brief), profiles: ps.filter((p) => S.is.test(p)), allowed: await allowed(site), logins_in_all: cs.length, profiles_in_all: ps.length });
  } catch (e) { return json({ error: String((e as Error).message).slice(0, 400) }, 200); }
});

