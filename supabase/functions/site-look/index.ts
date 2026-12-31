// A read-only look at a vendor site through a signed-in Kernel browser login. Sites: "oracle" (Oracle MICROS Simphony reporting,
// Kernel login named oracle) and "ndcp" (National DCP, Kernel login named ndcp). The account owner signs in on Kernel's own page;
// the login is never here.
// Held to reading:
//   1. Every request the browser tries to send is checked before it leaves. GET passes unless its path holds a write word.
//      A POST to the site passes only when its path holds a read word and no write word. PUT, PATCH, DELETE are stopped and listed.
//   2. Never signs out: sign-out, session end and token revoke are stopped on any host.
//   3. Addresses for employees, payroll, users, security, admin, cart, checkout and payment are refused and not recorded.
//   4. Clicks are only on menu items, tabs and links named in the request; never one that saves, deletes, orders, pays or submits.
// explore: what a page and its frames show (menu words, headings, a short outline of the text, form fields) and the shape of each
//   data call (path, parameter names, field names, types), never the rows.
// get: asks the site for one of its own GET addresses the way its page does, and answers with the shape; values come back only for
//   the fields named in "pick", and never for a field that names a person, a login or a contact.
// relogin: asks Kernel to sign in again with the credentials the owner saved on Kernel (owner said yes for Oracle, Dec 31). They never pass through here.
// save: true keeps the browser's refreshed session on the Kernel login after a look, so a short-lived session stays alive.
// No captcha solving: if the site shows one, the run says so and stops.
// Body: { site, mode: "status" | "explore" | "get" | "relogin", urls, clicks, start, paths, pick, save }.
import Kernel from "npm:@onkernel/sdk@0.160.0";
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word while this is being tried, not a credential
const client = () => { const k = (Deno.env.get("KERNEL_API_KEY") ?? "").trim(); if (!k) throw new Error("KERNEL_API_KEY is not set in this project's secrets"); return new Kernel({ apiKey: k }); };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const SITES: Record<string, { is: RegExp; hosts: string }> = {
  oracle: { is: /oracle|micros|simphony/i, hosts: "(^|\\.)(oraclerestaurants\\.com|oracleindustry\\.com|oraclecloud\\.com|oracle\\.com)$" },
  ndcp: { is: /ndcp|nationaldcp|national dcp/i, hosts: "(^|\\.)(nationaldcp\\.com|ndcp\\.com|natdcp\\.com|ndcpmarketplace\\.com)$" },
};
const OFF = "(employee|payroll|paycheck|workforce|bank|users?\\b|security|password|admin|w-?2|ssn|cart|checkout|payment|pay-?now|credit-?card|billing)";
const off = new RegExp(OFF, "i");
const PERSONFIELD = /user|email|phone|employee|owner|contact|password|token|ssn|secret/i;
// deno-lint-ignore no-explicit-any
async function connections(k: any) { const out: any[] = []; try { for await (const c of k.auth.connections.list({})) out.push({ id: c.id, domain: c.domain, profile: c.profile_name, status: c.status, flow_status: c.flow_status ?? null, flow_step: c.flow_step ?? null, error: c.error_code ?? null, can_reauth: c.can_reauth ?? null }); } catch (_e) { /* none */ } return out; }
// deno-lint-ignore no-explicit-any
const brief = (c: any) => c ? ({ domain: c.domain, profile: c.profile, status: c.status, flow_status: c.flow_status, flow_step: c.flow_step, error: c.error, can_reauth: c.can_reauth }) : null;
// deno-lint-ignore no-explicit-any
async function profiles(k: any): Promise<string[]> { const out: string[] = []; try { const r = await k.profiles.list(); if (Array.isArray(r)) for (const p of r) out.push(String((p as any).name ?? "")); else for await (const p of r as any) out.push(String(p.name ?? "")); } catch (_e) { /* none */ } return out.filter(Boolean); }

const GUARD = (hosts: string) => `
const blocked = [];
const READ = new Set("retrieve get fetch load list search query find filter lookup read view views export report reports reporting graphql session token refresh oauth oidc oauth2 auth authorize login signin sso connect grid features permissions config configs preferences themes version dashboard dashboards data analytics metadata menu navigation locations hierarchy summary detail details describe info content render run history invoices invoice orders order statements catalog products items pricing prices inquiry tracking guides".split(" "));
const WRITE = new Set("save update create delete remove insert add edit set post approve unapprove submit import upload send email unlock lock complete void reopen copy assign unassign publish unpublish mark reset move merge archive restore generate recalc recalculate apply process execute cancel close change rename replace sync upsert patch put write modify toggle enable disable activate deactivate register subscribe unsubscribe dismiss acknowledge favorite pin clone duplicate finalize reject accept clear new start stop finish schedule batch mutate checkout cart pay payment purchase place reorder".split(" "));
const HOST = new RegExp(${JSON.stringify(hosts)}, "i");
const shape = (v, d = 0) => v === null ? "null" : Array.isArray(v) ? (v.length ? ["(" + v.length + ")", d < 4 ? shape(v[0], d + 1) : "..."] : []) : typeof v === "object" ? (d < 4 ? Object.fromEntries(Object.entries(v).slice(0, 70).map(([k, x]) => [k, shape(x, d + 1)])) : "{}") : typeof v;
const words = (p) => p.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
await context.route("**/*", (route) => { const rq = route.request(), m = rq.method(); let u; try { u = new URL(rq.url()); } catch { return route.abort(); }
  const own = HOST.test(u.hostname), w = words(u.pathname), file = /\\.[a-z0-9]{2,5}$/i.test(u.pathname);
  let ok;
  if (/log-?out|sign-?out|log-?off|end-?session|revoc|revoke/i.test(u.pathname + u.search)) ok = false;
  else if (m === "GET" || m === "HEAD" || m === "OPTIONS") ok = file || !w.some((x) => WRITE.has(x));
  else if (m === "POST" && /(^|\\.)kernel\\.sh$/i.test(u.hostname)) ok = true;
  else if (m === "POST" && own) ok = !w.some((x) => WRITE.has(x)) && w.some((x) => READ.has(x)) && !/\\bmutation\\b/i.test((rq.postData() || "").slice(0, 4000));
  else ok = false;
  if (!ok) { blocked.push(m + " " + u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}")); return route.abort(); } return route.continue(); });
`;
const EXPLORE = (hosts: string, urls: string[], clicks: string[]) => `${GUARD(hosts)}
const OFF = new RegExp(${JSON.stringify(OFF)}, "i");
const sentOf = (v, k = "", d = 0) => v === null ? null : Array.isArray(v) ? v.slice(0, 6).map((x) => sentOf(x, k, d + 1)) : typeof v === "object" ? (d < 4 ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([kk, x]) => [kk, sentOf(x, kk, d + 1)])) : "{}") : typeof v === "string" ? (/user|name|email|by$|comment|note|pass|token|secret/i.test(k) || v.length > 28 || /[@\\s]/.test(v) ? "text(" + v.length + ")" : v) : v;
const out = []; let calls = [];
page.on("response", async (rs) => { try { const rq = rs.request(), u = new URL(rs.url()); if (!HOST.test(u.hostname) || !/json/.test(rs.headers()["content-type"] || "")) return;
  if (/jet-composites|\\/translation\\//.test(u.pathname)) return;
  const at = u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}");
  if (OFF.test(u.pathname) || /oidc|oauth|token|idm|isloggedin/i.test(u.hostname + u.pathname)) { calls.push({ m: rq.method(), at: at.replace(/\\/[^/]*$/, "/(not recorded)"), status: rs.status() }); return; }
  let sent = null; try { const p = rq.postData(); if (p) sent = JSON.stringify(sentOf(JSON.parse(p))).slice(0, 700); } catch {}
  let s = null, bytes = null; try { const t = await rs.text(); bytes = t.length; s = shape(JSON.parse(t)); } catch {}
  calls.push({ m: rq.method(), at, q: [...new Set([...u.searchParams.keys()])].slice(0, 30), sent, status: rs.status(), bytes, res: JSON.stringify(s).slice(0, 2200) }); } catch {} });
const look = async () => await page.evaluate((offSrc) => { const OFF = new RegExp(offSrc, "i"), t = (b) => (b.textContent || "").trim().replace(/\\s+/g, " "), seen = (e) => !!(e.offsetParent || e.getClientRects().length);
  const PERSON = /profile|franchisee|welcome|hello|signed in|my account|\\bhi\\b/i;
  const menu = [...new Set([...document.querySelectorAll("nav a, nav button, [role=menuitem], [role=tab], [role=treeitem], [role=link], a[href], button, input[type=submit], input[type=button]")].filter(seen).map((b) => (t(b) || b.value || "").slice(0, 44)).filter((x) => x && x.length > 1 && !OFF.test(x) && !PERSON.test(x) && !/@/.test(x)))].slice(0, 140);
  const main = document.querySelector("main, [role=main], #main-content, #content, .region-content") || document.body;
  return { title: document.title.split("|").map((x) => x.trim()).filter((x) => !/^[a-z]+\\d+$/i.test(x)).join(" | ").slice(0, 80), password: [...document.querySelectorAll("input[type=password]")].some(seen), captcha: [...document.querySelectorAll("iframe[src*=captcha],[class*=captcha],[id*=captcha]")].some(seen),
    heads: [...new Set([...document.querySelectorAll("h1,h2,h3,h4,th,label,legend,[role=columnheader]")].filter(seen).map((b) => t(b).slice(0, 40)).filter((x) => x && !PERSON.test(x)))].slice(0, 80), menu,
    outline: (main.innerText || "").replace(/\\S+@\\S+/g, "(email)").replace(/\\s+/g, " ").trim().slice(0, 1100),
    fields: [...document.querySelectorAll("select, input:not([type=hidden]):not([type=password]), textarea")].filter(seen).slice(0, 24).map((e) => ({ tag: e.tagName.toLowerCase(), name: String(e.name || e.id || e.getAttribute("aria-label") || e.placeholder || "").slice(0, 40), type: e.type || null, options: e.tagName === "SELECT" ? e.options.length : undefined })),
    links: [...new Set([...document.querySelectorAll("a[href]")].map((a) => { try { const u = new URL(a.href, location.href); return u.hostname + u.pathname + u.hash.split("?")[0]; } catch { return null; } }).filter((x) => x && !OFF.test(x)))].slice(0, 120) }; }, ${JSON.stringify(OFF)}).catch(() => null);
// the same look inside each frame of the page: some sites draw their whole tool in one
const mini = () => { const t = (b) => (b.textContent || "").trim().replace(/\\s+/g, " "), seen = (e) => !!(e.offsetParent || e.getClientRects().length);
  return { title: document.title.slice(0, 60), heads: [...new Set([...document.querySelectorAll("h1,h2,h3,h4,th,label,legend")].filter(seen).map((b) => t(b).slice(0, 40)).filter(Boolean))].slice(0, 80),
    menu: [...new Set([...document.querySelectorAll("a, button, input[type=submit], input[type=button], [role=tab], [role=menuitem]")].filter(seen).map((b) => (t(b) || b.value || "").slice(0, 44)).filter((x) => x && x.length > 1 && !/@/.test(x)))].slice(0, 100),
    fields: [...document.querySelectorAll("select, input:not([type=hidden]):not([type=password]), textarea")].filter(seen).slice(0, 24).map((e) => ({ tag: e.tagName.toLowerCase(), name: String(e.name || e.id || e.placeholder || "").slice(0, 40), type: e.type || null, options: e.tagName === "SELECT" ? e.options.length : undefined })),
    links: [...new Set([...document.querySelectorAll("a[href]")].map((a) => { try { const u = new URL(a.href, location.href); return u.hostname + u.pathname; } catch { return null; } }).filter(Boolean))].slice(0, 60),
    outline: (document.body ? document.body.innerText || "" : "").replace(/\\S+@\\S+/g, "(email)").replace(/\\s+/g, " ").trim().slice(0, 900) }; };
const inside = async () => { const fs = []; for (const f of page.frames().slice(1, 5)) { let at = null; try { const u = new URL(f.url()); at = u.hostname + u.pathname.replace(/\\d{5,}/g, "{id}"); } catch {} if (!at || OFF.test(at)) continue; try { fs.push({ at, ...(await f.evaluate(mini)) }); } catch (e) { fs.push({ at, err: String(e).slice(0, 80) }); } } return fs; };
const where = () => { try { const u = new URL(page.url()); return u.hostname + u.pathname.replace(/\\d{4,}/g, "{id}") + u.hash.split("?")[0]; } catch { return null; } };
for (const url of ${JSON.stringify(urls)}) {
  calls = []; let err = null;
  try { await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }); await page.waitForTimeout(12000); } catch (e) { err = String(e).slice(0, 200); }
  const pg = await look(); out.push({ url, at: where(), err, page: pg, inside: await inside(), calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) return { out, stopped: pg.password ? "asked for a password: signed out" : "captcha", blocked: [...new Set(blocked)].slice(0, 40) };
}
const NEVER = /save|delete|remove|submit|post|approve|send|email|sign ?out|log ?out|\\badd\\b|create|\\bnew\\b|edit|update|apply|import|upload|schedule|reset|password|order now|place|checkout|cart|pay|buy|reorder|confirm/i;
for (const label of ${JSON.stringify(clicks)}) {
  calls = []; let err = null, did = false;
  if (NEVER.test(label) || OFF.test(label)) { out.push({ click: label, err: "refused: not a reading click" }); continue; }
  try { let el = null; for (const f of [page, ...page.frames().slice(1)]) { const c = f.getByText(label, { exact: true }).first(); if (await c.count().catch(() => 0)) { el = c; break; } }
    if (!el) throw new Error("not on the page"); await el.click({ timeout: 8000 }); did = true; await page.waitForTimeout(9000); } catch (e) { err = String(e).slice(0, 160); }
  const pg = await look(); out.push({ click: label, did, at: where(), err, page: pg, inside: await inside(), calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) break;
}
return { out, blocked: [...new Set(blocked)].slice(0, 40) };
`;
/** Opens a page of the site, borrows the headers its own data calls carry, and asks for the named GET addresses the same way. */
const GETS = (hosts: string, start: string, paths: string[], pick: string[]) => `${GUARD(hosts)}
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
      return json({ mode: "explore", site, ...(await run(site, EXPLORE(S.hosts, urls, clicks), 40 + urls.length * 20 + clicks.length * 20, save)) });
    }
    if (body.mode === "get") {
      const start = String(body.start || ""), paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter(fine).slice(0, 4);
      const pick = (Array.isArray(body.pick) ? body.pick : []).map(String).filter((k: string) => /^[A-Za-z0-9_]{1,40}$/.test(k) && !PERSONFIELD.test(k)).slice(0, 12);
      if (!fine(start) || !paths.length) return json({ mode: "get", error: "needs a start page and at least one address of this site outside the off-limits areas" }, 400);
      return json({ mode: "get", site, ...(await run(site, GETS(S.hosts, start, paths, pick), 60 + paths.length * 15, save)) });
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
    return json({ mode: "status", site, logins: cs.filter((x) => S.is.test(`${x.domain} ${x.profile}`)).map(brief), profiles: ps.filter((p) => S.is.test(p)), logins_in_all: cs.length, profiles_in_all: ps.length });
  } catch (e) { return json({ error: String((e as Error).message).slice(0, 400) }, 200); }
});

