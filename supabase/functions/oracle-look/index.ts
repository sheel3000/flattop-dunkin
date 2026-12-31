// Oracle MICROS Simphony reporting, read-only, through the signed-in Kernel browser login named "oracle". The account owner
// signs in on Kernel's own page; the login is never here.
// Held to reading:
//   1. Every request the browser tries to send is checked before it leaves. GET passes unless its path holds a write word.
//      A POST to Oracle passes only when its path holds a read word and no write word. PUT, PATCH, DELETE are stopped and listed.
//   2. Never signs out: sign-out, session end and token revoke are stopped on any host. Nothing is saved back to the Kernel login.
//   3. Addresses for employees, payroll, users, security and admin are refused and their calls are not recorded.
//   4. Clicks are only on menu items, tabs and links named in the request; never a button that saves, deletes, posts or submits.
// What comes back is the shape of each data call (path, parameter names, field names, types) and the page's menu words, never row values.
// No captcha solving: if the site shows one, the run says so and stops.
// Modes: status (which login Kernel holds), explore { urls: [...], clicks: ["menu words", ...] }.
import Kernel from "npm:@onkernel/sdk@0.160.0";
const KEY = "ct-test-8f3a1c7e52d94b06";   // a one-off word while this is being tried, not a credential
const client = () => { const k = (Deno.env.get("KERNEL_API_KEY") ?? "").trim(); if (!k) throw new Error("KERNEL_API_KEY is not set in this project's secrets"); return new Kernel({ apiKey: k }); };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const isOracle = (s: string) => /oracle|micros|simphony/i.test(s);
const HOSTSRC = "(^|\\.)(oraclerestaurants\\.com|oracleindustry\\.com|oraclecloud\\.com|oracle\\.com|hospitality\\.oracleindustry\\.com)$";
const HOST = new RegExp(HOSTSRC, "i");
const OFF = "(employee|payroll|paycheck|workforce|bank|users?\\b|security|password|admin|w-?2|ssn)";
const off = new RegExp(OFF, "i");
// deno-lint-ignore no-explicit-any
async function connections(k: any) { const out: any[] = []; try { for await (const c of k.auth.connections.list({})) out.push({ domain: c.domain, profile: c.profile_name, status: c.status, flow_status: c.flow_status ?? null, error: c.error_code ?? null, can_reauth: c.can_reauth ?? null }); } catch (_e) { /* none */ } return out; }
// deno-lint-ignore no-explicit-any
async function profiles(k: any): Promise<string[]> { const out: string[] = []; try { const r = await k.profiles.list(); if (Array.isArray(r)) for (const p of r) out.push(String((p as any).name ?? "")); else for await (const p of r as any) out.push(String(p.name ?? "")); } catch (_e) { /* none */ } return out.filter(Boolean); }

const GUARD = `
const blocked = [];
const READ = new Set("retrieve get fetch load list search query find filter lookup read view views export report reports reporting graphql session token refresh oauth oidc oauth2 auth authorize login signin sso connect grid features permissions config configs preferences themes version dashboard dashboards data analytics metadata menu navigation locations hierarchy summary detail details describe info content render run".split(" "));
const WRITE = new Set("save update create delete remove insert add edit set post approve unapprove submit import upload send email unlock lock complete void reopen copy assign unassign publish unpublish mark reset move merge archive restore generate recalc recalculate apply process execute cancel close change rename replace sync upsert patch put write modify toggle enable disable activate deactivate register subscribe unsubscribe dismiss acknowledge favorite pin clone duplicate finalize reject accept clear new start stop finish schedule batch mutate".split(" "));
const HOST = new RegExp(${JSON.stringify(HOSTSRC)}, "i");
const words = (p) => p.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
await context.route("**/*", (route) => { const rq = route.request(), m = rq.method(); let u; try { u = new URL(rq.url()); } catch { return route.abort(); }
  const own = HOST.test(u.hostname), w = words(u.pathname), file = /\\.[a-z0-9]{2,5}$/i.test(u.pathname);
  let ok;
  if (/log-?out|sign-?out|log-?off|end-?session|revoc|revoke/i.test(u.pathname + u.search)) ok = false;
  else if (m === "GET" || m === "HEAD" || m === "OPTIONS") ok = file || !w.some((x) => WRITE.has(x));
  else if (m === "POST" && /(^|\\.)kernel\\.sh$/i.test(u.hostname)) ok = true;
  else if (m === "POST" && own) ok = !w.some((x) => WRITE.has(x)) && w.some((x) => READ.has(x));
  else ok = false;
  if (!ok) { blocked.push(m + " " + u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}")); return route.abort(); } return route.continue(); });
`;
const EXPLORE = (urls: string[], clicks: string[]) => `${GUARD}
const OFF = new RegExp(${JSON.stringify(OFF)}, "i");
const shape = (v, d = 0) => v === null ? "null" : Array.isArray(v) ? (v.length ? ["(" + v.length + ")", d < 4 ? shape(v[0], d + 1) : "..."] : []) : typeof v === "object" ? (d < 4 ? Object.fromEntries(Object.entries(v).slice(0, 70).map(([k, x]) => [k, shape(x, d + 1)])) : "{}") : typeof v;
const sentOf = (v, k = "", d = 0) => v === null ? null : Array.isArray(v) ? v.slice(0, 6).map((x) => sentOf(x, k, d + 1)) : typeof v === "object" ? (d < 4 ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([kk, x]) => [kk, sentOf(x, kk, d + 1)])) : "{}") : typeof v === "string" ? (/user|name|email|by$|comment|note|pass|token|secret/i.test(k) || v.length > 28 || /[@\\s]/.test(v) ? "text(" + v.length + ")" : v) : v;
const out = []; let calls = [];
page.on("response", async (rs) => { try { const rq = rs.request(), u = new URL(rs.url()); if (!HOST.test(u.hostname) || !/json/.test(rs.headers()["content-type"] || "")) return;
  const at = u.hostname + u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{20,}|\\d{4,}/gi, "{id}");
  if (OFF.test(u.pathname) || /oidc|oauth|token|idm/i.test(u.hostname + u.pathname)) { calls.push({ m: rq.method(), at: at.replace(/\\/[^/]*$/, "/(not recorded)"), status: rs.status() }); return; }
  let sent = null; try { const p = rq.postData(); if (p) sent = JSON.stringify(sentOf(JSON.parse(p))).slice(0, 700); } catch {}
  let s = null, bytes = null; try { const t = await rs.text(); bytes = t.length; s = shape(JSON.parse(t)); } catch {}
  calls.push({ m: rq.method(), at, q: [...new Set([...u.searchParams.keys()])].slice(0, 30), sent, status: rs.status(), bytes, res: JSON.stringify(s).slice(0, 2200) }); } catch {} });
const look = async () => await page.evaluate((offSrc) => { const OFF = new RegExp(offSrc, "i"), t = (b) => (b.textContent || "").trim().replace(/\\s+/g, " ");
  const menu = [...new Set([...document.querySelectorAll("nav a, nav button, [role=menuitem], [role=tab], [role=treeitem], [role=link], a[href], button")].map((b) => t(b).slice(0, 44)).filter((x) => x && x.length > 1 && !OFF.test(x) && !/@/.test(x)))].slice(0, 120);
  return { title: document.title.slice(0, 80), password: !!document.querySelector("input[type=password]"), captcha: !!document.querySelector("iframe[src*=captcha],[class*=captcha],[id*=captcha]"),
    heads: [...new Set([...document.querySelectorAll("h1,h2,h3,th,[role=columnheader]")].map((b) => t(b).slice(0, 40)).filter(Boolean))].slice(0, 60), menu,
    frames: [...document.querySelectorAll("iframe")].map((f) => { try { const u = new URL(f.src, location.href); return u.hostname + u.pathname; } catch { return null; } }).filter(Boolean).slice(0, 8),
    links: [...new Set([...document.querySelectorAll("a[href]")].map((a) => { try { const u = new URL(a.href, location.href); return u.hostname + u.pathname + u.hash.split("?")[0]; } catch { return null; } }).filter((x) => x && !OFF.test(x)))].slice(0, 100) }; }, ${JSON.stringify(OFF)}).catch(() => null);
const where = () => { try { const u = new URL(page.url()); return u.hostname + u.pathname + u.hash.split("?")[0]; } catch { return null; } };
for (const url of ${JSON.stringify(urls)}) {
  calls = []; let err = null;
  try { await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 }); await page.waitForTimeout(12000); } catch (e) { err = String(e).slice(0, 200); }
  const pg = await look(); out.push({ url, at: where(), err, page: pg, calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) break;
}
const NEVER = /save|delete|remove|submit|post|approve|send|email|sign ?out|log ?out|add|create|new|edit|update|apply|import|upload|schedule|reset|password/i;
for (const label of ${JSON.stringify(clicks)}) {
  calls = []; let err = null, did = false;
  if (NEVER.test(label) || OFF.test(label)) { out.push({ click: label, err: "refused: not a reading click" }); continue; }
  try { const el = page.getByText(label, { exact: true }).first(); await el.click({ timeout: 8000 }); did = true; await page.waitForTimeout(9000); } catch (e) { err = String(e).slice(0, 160); }
  const pg = await look(); out.push({ click: label, did, at: where(), err, page: pg, calls: calls.slice(0, 40) });
  if (pg && (pg.password || pg.captcha)) break;
}
return { out, blocked: [...new Set(blocked)].slice(0, 40) };
`;
async function run(code: string, timeout = 120) {
  const k = client(), cs = await connections(k), c = cs.filter((x) => isOracle(`${x.domain} ${x.profile}`))[0];
  const profile = c?.profile ?? (await profiles(k)).filter(isOracle)[0];
  if (!profile) throw new Error("no Oracle login found on Kernel yet");
  const b = await k.browsers.create({ profile: { name: profile, save_changes: false }, headless: true, stealth: false, timeout_seconds: timeout + 40 });
  try {
    const r = await k.browsers.playwright.execute(b.session_id, { code, timeout_sec: timeout });
    if (!r.success) throw new Error("kernel browser: " + String(r.error ?? "").slice(0, 400));
    // deno-lint-ignore no-explicit-any
    return { login: { domain: c?.domain ?? null, profile, status: c?.status ?? "profile only" }, result: r.result as any };
  } finally { await k.browsers.deleteByID(b.session_id).catch(() => {}); }
}
Deno.serve(async (req) => {
  if (req.headers.get("x-test") !== KEY) return new Response("no", { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    if (body.mode === "explore") {
      const urls = (Array.isArray(body.urls) ? body.urls : []).map(String).filter((s: string) => { try { const u = new URL(s); return u.protocol === "https:" && HOST.test(u.hostname) && !off.test(u.pathname + u.hash); } catch { return false; } }).slice(0, 3);
      const clicks = (Array.isArray(body.clicks) ? body.clicks : []).map(String).filter((s: string) => s.length > 1 && s.length < 50).slice(0, 4);
      if (!urls.length) return json({ mode: "explore", error: "no address to open: it must be an https Oracle page outside the off-limits areas" }, 400);
      return json({ mode: "explore", ...(await run(EXPLORE(urls, clicks), 40 + urls.length * 20 + clicks.length * 20)) });
    }
    const k = client(), cs = await connections(k), ps = await profiles(k);
    return json({ mode: "status", oracle_logins: cs.filter((x) => isOracle(`${x.domain} ${x.profile}`)), oracle_profiles: ps.filter(isOracle), logins_in_all: cs.length, profiles_in_all: ps.length });
  } catch (e) { return json({ error: String((e as Error).message).slice(0, 400) }, 200); }
});

