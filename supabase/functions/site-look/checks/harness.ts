// Loads two versions of site-look with Kernel, the database and the network replaced by stand-ins, sends both the same requests,
// and compares the page code each would have run, the time allowed, the browser options and the answer.
const load = async (path: string, tag: string) => {
  let src = await Deno.readTextFile(path);
  const rec: any[] = [];
  src = src.replace('import Kernel from "npm:@onkernel/sdk@0.160.0";', `class Kernel { constructor(_o: any) {} 
    auth = { connections: { list: (_q: any) => (async function* () { for (const s of ["oracle","ndcp","supplyit"]) yield { id: "c-" + s, domain: s + ".example", profile_name: s, status: "AUTHENTICATED", flow_status: "SUCCESS", flow_step: "COMPLETED", error_code: null, can_reauth: true }; })(), login: async (_id: string) => { (globalThis as any).__rec_${tag}.push({ login: _id }); } } };
    profiles = { list: async () => [{ name: "oracle" }, { name: "ndcp" }, { name: "supplyit" }] };
    browsers = { create: async (o: any) => { (globalThis as any).__rec_${tag}.push({ create: o }); return { session_id: "s1" }; }, deleteByID: async (_s: string) => {},
      playwright: { execute: async (_s: string, o: any) => { (globalThis as any).__rec_${tag}.push({ code: o.code, timeout_sec: o.timeout_sec }); return { success: true, result: { out: [{ calls: [{ at: "x", sent: null, text: "T", res: "{}" }] }], did: { a: 1 }, tables: [{ tables: [{ rows: [[1],[2]] }] }], sets: [{ option: "o", url: "u", note: "n", tables: [], posted: { status: 200, kind: "text/csv", chars: 5, columns: 2, tables: [{ rows: [[1]] }] } }], at: "here", blocked: [] } }; } } };
  }`);
  if (!src.includes("class Kernel")) throw new Error("import not replaced");
  src = src.replace("Deno.serve(async (req) => {", `(globalThis as any).__handler_${tag} = (async (req: Request) => {`);
  src = src.replace(/const sleepless = 0;/, "");
  src = src.replace("await new Promise((ok) => setTimeout(ok, 5000));", "await new Promise((ok) => setTimeout(ok, 1));");
  const out = `/tmp/site-look-check/_mod_${tag}.ts`; await Deno.writeTextFile(out, src);
  (globalThis as any)[`__rec_${tag}`] = rec; await import(out);
  return { handler: (globalThis as any)[`__handler_${tag}`] as (r: Request) => Promise<Response>, rec };
};
const realFetch = globalThis.fetch; const sent: any[] = [];
globalThis.fetch = (async (u: any, init?: any) => { const url = String(u);
  if (url.includes("/rest/v1/look_sites")) { const s = decodeURIComponent(url.split("site=eq.")[1] || ""); const m: any = { oracle: { match: "oracle", hosts: "(^|\\.)oraclerestaurants\\.com$" }, ndcp: { match: "ndcp|nationaldcp|natdcp", hosts: "(^|\\.)(natdcp|nationaldcp|ndcpmarketplace)\\.com$" }, supplyit: { match: "supplyit", hosts: "(^|\\.)supplyit\\.com$" } }; return new Response(JSON.stringify(m[s] ? [m[s]] : []), { headers: { "content-type": "application/json" } }); }
  if (url.includes("/rest/v1/look_allow")) { const s = decodeURIComponent(url.split("site=eq.")[1] || ""); const m: any = { oracle: [{ host: "simphony-home.dunk.oraclerestaurants.com", path: "/reports/v1/reports/generate/" }], ndcp: [{ host: "ndcp-zend.natdcp.com", path: "/api/changepc" }], supplyit: [{ host: "app.supplyit.com", path: "/Access/Home/Relocate" }] }; return new Response(JSON.stringify(m[s] ?? []), { headers: { "content-type": "application/json" } }); }
  if (url.includes("/rest/v1/raw_pulls")) { sent.push({ url, body: init?.body }); return new Response("", { status: 201 }); }
  throw new Error("unexpected fetch " + url); }) as typeof fetch;
const [oldPath, newPath, casesPath] = Deno.args;
const A = await load(oldPath, "old"), B = await load(newPath, "new");
const cases = JSON.parse(await Deno.readTextFile(casesPath));
let same = 0, diff = 0, ran = 0, keptN = 0; const diffs: string[] = [];
for (const [i, c] of cases.entries()) {
  const ask = async (h: any, rec: any[]) => { rec.length = 0; sent.length = 0; const rs = await h(new Request("http://x/", { method: "POST", headers: { "content-type": "application/json", "x-test": c.key ?? "ct-test-8f3a1c7e52d94b06" }, body: JSON.stringify(c.body) })); return JSON.stringify({ status: rs.status, answer: await rs.text(), rec: [...rec], kept: [...sent] }); };
  const a = await ask(A.handler, A.rec), b = await ask(B.handler, B.rec);
  if (JSON.parse(a).rec.some((x: any) => x.code)) ran++; if (JSON.parse(a).kept.length) keptN++;
  if (a === b) same++; else { diff++; diffs.push(`#${i} ${c.name}`); if (Deno.env.get("SHOW")) { const ja = JSON.parse(a), jb = JSON.parse(b); const ca = ja.rec.find((x: any) => x.code)?.code ?? "", cb = jb.rec.find((x: any) => x.code)?.code ?? ""; const la = ca.split("\n"), lb = cb.split("\n"); console.log("  lines", la.length, lb.length, "timeout", ja.rec.find((x: any) => x.code)?.timeout_sec, jb.rec.find((x: any) => x.code)?.timeout_sec, "answer same:", ja.answer === jb.answer); } }
}
console.log(JSON.stringify({ cases: cases.length, reached_the_browser: ran, kept_a_pull: keptN, identical: same, different: diff, which: diffs }));
