// Proof for the busy lock and the gate (site-look 19). Kernel, the database and the network are stand-ins: nothing leaves the machine.
// The stand-in lock follows the rule of orc_lock_take / orc_lock_release in supabase/migrations/20270101240000_orc_night.sql, with a clock the test moves.
//   deno run -A harness19.ts <v18 index.ts> <v19 index.ts> <cases.json> [<cases.json> ...]
const HERE = Deno.makeTempDirSync() + "/";
const EV: string[] = [];                                    // what happened, in order: take, create, execute, delete, release, login, kept
const L = { until: 0, by: "", now: 1_000_000_000, mode: "real", drop: false, asked: [] as number[] };
const K = { slow: null as Promise<void> | null, failCreate: false };
const load = async (path: string, tag: string) => {
  let src = await Deno.readTextFile(path); const rec: any[] = [];
  src = src.replace('import Kernel from "npm:@onkernel/sdk@0.160.0";', `class Kernel { constructor(_o: any) {}
    auth = { connections: { list: (_q: any) => (async function* () { for (const s of ["oracle","ndcp","supplyit"]) yield { id: "c-" + s, domain: s + ".example", profile_name: s, status: "AUTHENTICATED", flow_status: "SUCCESS", flow_step: "COMPLETED", error_code: null, can_reauth: true }; })(), login: async (_id: string) => { (globalThis as any).__ev.push("login"); (globalThis as any).__rec_${tag}.push({ login: _id }); } } };
    profiles = { list: async () => [{ name: "oracle" }, { name: "ndcp" }, { name: "supplyit" }] };
    browsers = { create: async (o: any) => { if ((globalThis as any).__k.failCreate) throw new Error("kernel is down"); (globalThis as any).__ev.push("create"); (globalThis as any).__rec_${tag}.push({ create: o }); return { session_id: "s1" }; }, deleteByID: async (_s: string) => { (globalThis as any).__ev.push("delete"); },
      playwright: { execute: async (_s: string, o: any) => { (globalThis as any).__ev.push("execute"); { const w = (globalThis as any).__k.slow; if (w) { (globalThis as any).__k.slow = null; await w; } } (globalThis as any).__rec_${tag}.push({ code: o.code, timeout_sec: o.timeout_sec }); return { success: true, result: { out: [{ calls: [{ at: "x", sent: null, text: "T", res: "{}" }] }], did: { a: 1 }, tables: [{ tables: [{ rows: [[1],[2]] }] }], sets: [{ option: "o", url: "u", note: "n", tables: [], posted: { status: 200, kind: "text/csv", chars: 5, columns: 2, tables: [{ rows: [[1]] }] } }], at: "here", blocked: [] } }; } } };
  }`);
  if (!src.includes("class Kernel")) throw new Error("import not replaced");
  src = src.replace("Deno.serve(async (req) => {", `(globalThis as any).__handler_${tag} = (async (req: Request) => {`);
  src = src.replace("await new Promise((ok) => setTimeout(ok, 5000));", "await new Promise((ok) => setTimeout(ok, 1));");
  const out = HERE + `_mod_${tag}.ts`; await Deno.writeTextFile(out, src);
  (globalThis as any)[`__rec_${tag}`] = rec; await import(out);
  return { handler: (globalThis as any)[`__handler_${tag}`] as (r: Request) => Promise<Response>, rec };
};
(globalThis as any).__ev = EV; (globalThis as any).__k = K;
const sent: any[] = [];
globalThis.fetch = (async (u: any, init?: any) => { const url = String(u);
  if (url.includes("/rest/v1/look_sites")) { const s = decodeURIComponent(url.split("site=eq.")[1] || ""); const m: any = { oracle: { match: "oracle", hosts: "(^|\\.)oraclerestaurants\\.com$" }, ndcp: { match: "ndcp|nationaldcp|natdcp", hosts: "(^|\\.)(natdcp|nationaldcp|ndcpmarketplace)\\.com$" }, supplyit: { match: "supplyit", hosts: "(^|\\.)supplyit\\.com$" } }; return new Response(JSON.stringify(m[s] ? [m[s]] : []), { headers: { "content-type": "application/json" } }); }
  if (url.includes("/rest/v1/look_allow")) { const s = decodeURIComponent(url.split("site=eq.")[1] || ""); const m: any = { oracle: [{ host: "simphony-home.dunk.oraclerestaurants.com", path: "/reports/v1/reports/generate/" }], ndcp: [{ host: "ndcp-zend.natdcp.com", path: "/api/changepc" }], supplyit: [{ host: "app.supplyit.com", path: "/Access/Home/Relocate" }] }; return new Response(JSON.stringify(m[s] ?? []), { headers: { "content-type": "application/json" } }); }
  if (url.includes("/rest/v1/raw_pulls")) { EV.push("kept"); sent.push({ url, body: init?.body }); return new Response("", { status: 201 }); }
  if (url.includes("/rest/v1/rpc/orc_lock_take")) { const a = JSON.parse(init.body); EV.push("take:" + a.p_by); L.asked.push(a.p_seconds);
    if (L.mode === "error") throw new Error("database cannot be reached"); if (L.mode === "missing") return new Response('{"message":"no such function"}', { status: 404 }); if (L.mode === "false") return new Response("false");
    if (L.until > L.now) return new Response("false"); L.until = L.now + Math.min(Math.max(a.p_seconds, 30), 600) * 1000; L.by = a.p_by; return new Response("true"); }
  if (url.includes("/rest/v1/rpc/orc_lock_release")) { const a = JSON.parse(init.body); EV.push("release:" + a.p_by); if (L.drop) throw new Error("the function died before the lock was given back"); if (L.by === a.p_by) { L.until = 0; L.by = ""; } return new Response("null"); }
  if (url.includes("/rest/v1/rpc/night_gate_ok")) { G.asked++; if (G.mode === "error") throw new Error("database cannot be reached"); if (G.mode === "missing") return new Response('{"message":"no such function"}', { status: 404 }); if (G.mode === "odd") return new Response('"true"'); return new Response(String(JSON.parse(init.body).p_word === GOOD)); }
  throw new Error("unexpected fetch " + url); }) as typeof fetch;
const GOOD = "stand-in-word-".padEnd(48, "x"), G = { mode: "real", asked: 0 };   // a made-up word for the stand-in gate; the real one is never seen
const [oldPath, newPath, ...caseFiles] = Deno.args;
const A = await load(oldPath, "old"), B = await load(newPath, "new");
const reset = () => { EV.length = 0; L.until = 0; L.by = ""; L.mode = "real"; L.drop = false; L.asked.length = 0; K.slow = null; K.failCreate = false; };
const ask = async (h: any, rec: any[], c: any) => { rec.length = 0; sent.length = 0; const rs = await h(new Request("http://x/", { method: "POST", headers: { "content-type": "application/json", "x-test": c.key ?? "ct-test-8f3a1c7e52d94b06", ...(c.gate === null ? {} : { "x-night-gate": c.gate ?? c.key ?? GOOD }) }, body: JSON.stringify(c.body) })); return JSON.stringify({ status: rs.status, answer: await rs.text(), rec: [...rec], kept: [...sent] }); };
const touches = (ev: string[]) => ev.some((e) => e === "create" || e === "login");          // the request reached Oracle's browser or sign-in
const out: any = {};
for (const file of caseFiles) {
  const cases = JSON.parse(await Deno.readTextFile(file)); const name = file.split("/").pop()!;
  const r = { cases: cases.length, identical_apart_from_lock_calls: 0, different: [] as string[], oracle_touching: 0, lock_before_and_after: 0, lock_order_wrong: [] as string[], other_requests: 0, other_with_lock_calls: [] as string[],
    busy_no_touch: 0, busy_wrong: [] as string[], db_down_no_touch: 0, db_down_wrong: [] as string[], fn_missing_no_touch: 0, untouched_when_busy_same_as_before: 0 };
  for (const [i, c] of cases.entries()) {
    reset(); const a = await ask(A.handler, A.rec, c); const evOld = [...EV];
    reset(); const b = await ask(B.handler, B.rec, c); const ev = [...EV];
    if (a === b) r.identical_apart_from_lock_calls++; else r.different.push(`#${i} ${c.name}`);
    const locks = ev.filter((e) => /^(take|release):/.test(e)), site = String(c.body?.site ?? "oracle");
    if (touches(evOld)) {
      if (site !== "oracle") { r.other_requests++; if (locks.length) r.other_with_lock_calls.push(`#${i}`); }
      else { r.oracle_touching++; const t = ev.findIndex((e) => e.startsWith("take:")), rel = ev.findIndex((e) => e.startsWith("release:")), first = ev.findIndex((e) => e === "create" || e === "login"), last = Math.max(ev.lastIndexOf("delete"), ev.lastIndexOf("login"), ev.lastIndexOf("kept") >= 0 ? -1 : -1);
        const ok = locks.length === 2 && t >= 0 && rel > t && ev[t].slice(5) === ev[rel].slice(8) && t < first && rel > last; if (ok) r.lock_before_and_after++; else r.lock_order_wrong.push(`#${i} ${ev.map((e) => e.split(":")[0]).join(",")}`); }
    } else { r.other_requests++; if (locks.length) r.other_with_lock_calls.push(`#${i}`); }
    // the lock is taken by someone else / the database cannot be asked / the lock function is not there: Oracle must not be touched
    for (const mode of ["false", "error", "missing"]) { reset(); L.mode = mode; const x = await ask(B.handler, B.rec, c); const e2 = [...EV], jx = JSON.parse(x);
      if (touches(evOld) && site === "oracle") { const fine = !touches(e2) && !e2.includes("execute") && !e2.includes("kept") && jx.rec.length === 0 && jx.kept.length === 0 && JSON.parse(jx.answer).busy === true && !e2.some((e) => e.startsWith("release:"));
        if (mode === "false") { if (fine) r.busy_no_touch++; else r.busy_wrong.push(`#${i}`); } else if (mode === "error") { if (fine) r.db_down_no_touch++; else r.db_down_wrong.push(`#${i}`); } else if (fine) r.fn_missing_no_touch++; else r.db_down_wrong.push(`#${i} missing`); }
      else if (mode === "false" && x === a) r.untouched_when_busy_same_as_before++; }
  }
  out[name] = r;
}
// scenes, with one Oracle look, one Oracle sign-in and one look at another site
const U = "https://simphony-home.dunk.oraclerestaurants.com/portal/?root=reports&reports=myReports&myReports=reportGroup&reportGroup=16";
const look = { body: { site: "oracle", mode: "explore", urls: [U], values: ["reports/generate"], keep: "orc_days16", ask_again: { dates: ["2026-11-30..2026-11-30"], only: ["OrderChannelDailyOps_MainRpt"], type: 2, system: "", span: "star" } } };
const signin = { body: { site: "oracle", mode: "relogin" } }, other = { body: { site: "ndcp", mode: "explore", urls: ["https://ndcp-zend.natdcp.com/invoices"], rows: 5 } }, status = { body: { site: "oracle", mode: "status" } };
const busy = (s: string) => JSON.parse(JSON.parse(s).answer).busy === true, count = (w: string) => EV.filter((e) => e === w).length;
const scenes: any = {};
{ // 1. a second request while one is in flight
  reset(); let go!: () => void; K.slow = new Promise<void>((ok) => { go = ok; });
  const first = ask(B.handler, B.rec, look); while (!EV.includes("execute")) await new Promise((ok) => setTimeout(ok, 5));
  const recB2: any[] = []; const h2 = async (c: any) => { const rs = await B.handler(new Request("http://x/", { method: "POST", headers: { "content-type": "application/json", "x-test": "ct-test-8f3a1c7e52d94b06", "x-night-gate": GOOD }, body: JSON.stringify(c.body) })); return JSON.stringify({ status: rs.status, answer: await rs.text() }); };
  const creates = count("create"), logins = count("login");
  const second = await h2(look), third = await h2(signin), st = await h2(status), nd = await h2(other);
  scenes.in_flight = { second_look_busy: busy(second), sign_in_busy: busy(third), no_new_browser_for_oracle: count("create") === creates + 1 /* the one for the other site */, no_sign_in: count("login") === logins, status_still_answers: JSON.parse(JSON.parse(st).answer).mode === "status", other_site_not_held: JSON.parse(nd).status === 200 && !busy(nd) };
  go(); K.slow = null; const a1 = JSON.parse(await first); scenes.in_flight.first_finishes_normally = JSON.parse(a1.answer).kept === "orc_days16" && a1.kept.length === 1;
  const after = await h2(look); scenes.in_flight.next_one_goes_through_after_release = !busy(after) && JSON.parse(after).status === 200;
}
{ // 2. a lock left behind (the function died before giving it back) frees itself after its time
  reset(); L.drop = true; await ask(B.handler, B.rec, look); const seconds = L.asked[0]; L.drop = false; const held = L.until > L.now;
  const soon = await ask(B.handler, B.rec, look); L.now += (seconds - 1) * 1000; const almost = await ask(B.handler, B.rec, look); L.now += 2000; const later = await ask(B.handler, B.rec, look);
  scenes.left_behind = { lock_still_held: held, seconds_asked_for_a_look: seconds, busy_right_after: busy(soon), busy_one_second_before_the_time: busy(almost), free_one_second_after: !busy(later) };
  reset(); L.drop = true; await ask(B.handler, B.rec, signin); scenes.left_behind.seconds_asked_for_a_sign_in = L.asked[0];
}
{ // 3. an error inside the look still gives the lock back
  reset(); K.failCreate = true; const x = JSON.parse(await ask(B.handler, B.rec, look)); scenes.error_inside = { answered_the_error: /kernel is down/.test(x.answer), lock_given_back: EV.some((e) => e.startsWith("release:")) && L.until === 0 };
}
{ // 4. the longest lock any recorded request asks for
  let max = 0; for (const file of caseFiles) for (const c of JSON.parse(await Deno.readTextFile(file))) { reset(); await ask(B.handler, B.rec, c); for (const s of L.asked) max = Math.max(max, s); } scenes.longest_lock_seconds = max;
}
{ // 5. the gate: only the header x-night-gate with the right word, and only on a plain true from the database, gets in
  const st = async (c: any, mode = "real") => { reset(); G.mode = mode; const x = JSON.parse(await ask(B.handler, B.rec, { ...look, ...c })); G.mode = "real"; return x.status === 401 && !touches(EV) && !EV.some((e) => /^take|kept/.test(e)); };
  const g: any = scenes.gate = {}; g.no_header_refused = await st({ gate: null }); g.old_word_alone_refused = await st({ gate: null, key: "ct-test-8f3a1c7e52d94b06" }); g.short_word_refused = await st({ gate: "short" });
  g.wrong_word_refused = await st({ gate: "w".repeat(48) }); for (const m of ["error", "missing", "odd"]) g["database_" + m + "_refused"] = await st({}, m); reset(); g.right_word_goes_in = JSON.parse(await ask(B.handler, B.rec, look)).status === 200;
}
console.log(JSON.stringify({ files: out, scenes }, null, 1));
