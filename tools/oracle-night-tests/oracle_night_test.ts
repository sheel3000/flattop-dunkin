// oracle-night with the database and site-look as stand-ins: nothing leaves the machine.   deno run -A oracle_night_test.ts
const WORD = "w".repeat(48); Deno.env.set("SUPABASE_URL", "http://x.local"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
const log: string[] = []; let queue: any[] = [], answers: any[] = []; const waits: Promise<unknown>[] = []; let handler: any;
(globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => waits.push(p) }; (Deno as any).serve = (h: any) => { handler = h; };
const st = globalThis.setTimeout; (globalThis as any).setTimeout = (f: any, _ms: number) => st(f, 0);
globalThis.fetch = (async (u: any, i: any) => { const url = String(u), b = JSON.parse(i?.body ?? "{}");
  if (url.endsWith("/night_gate_ok")) return new Response(String(b.p_word === WORD));
  if (url.endsWith("/orc_night_next")) { log.push("next:" + b.p_force); return new Response(JSON.stringify(queue.shift() ?? { do: "nothing", why: "nothing left to read" })); }
  if (url.endsWith("/orc_night_signed_in")) { log.push("signed_in:" + b.p_ok); return new Response("null"); }
  if (url.endsWith("/orc_night_done")) { log.push("done:" + b.p_seq + ":" + b.p_ok + ":" + (b.p_trouble ?? "-")); return new Response("{}"); }
  if (url.endsWith("/site-look")) { log.push("look:" + b.mode + ":" + (i.headers["x-night-gate"] === WORD)); return new Response(JSON.stringify(answers.shift())); }
  if (url.endsWith("/oracle-night")) return await handler(new Request("http://x/", { method: "POST", headers: i.headers, body: i.body }));
  throw new Error(url); }) as typeof fetch;
await import("../../supabase/functions/oracle-night/index.ts");
const signin = { do: "sign_in" }, look = (seq: number, ask: any = { dates: ["2026-12-31"] }) => ({ do: "look", day: "2026-12-31", seq, name: "n" + seq, body: { mode: "explore", keep: "orc_x", ask_again: ask } });
const good = { kept: "orc_x", did: { again: { done: ["2026-12-31"], stopped: null } } }, yes = { after: { status: "AUTHENTICATED", flow_status: "SUCCESS" } };
let bad = 0; const run = async (name: string, q: any[], a: any[], want: string[], word = WORD) => { log.length = 0; queue = q; answers = a; waits.length = 0; const r = await handler(new Request("http://x/", { method: "POST", headers: { "x-night-gate": word }, body: '{"force":true}' })); for (let n = 0; n < waits.length; n++) await waits[n];
  const ok = JSON.stringify(log) === JSON.stringify(want) && (word === WORD ? r.status === 200 : r.status === 401); if (!ok) bad++; console.log(ok ? "ok  " : "BAD ", name, ok ? "" : JSON.stringify(log)); };
const N = "next:true";
await run("sign-in, two looks, end: each starts the next", [signin, look(1), look(2)], [yes, good, good], [N, "look:relogin:true", "signed_in:true", N, "look:explore:true", "done:1:true:-", N, "look:explore:true", "done:2:true:-", N]);
await run("a sign-in that fails goes no further", [signin, look(1)], [{ after: { status: "NEEDS_AUTH", flow_status: "FAILED" } }], [N, "look:relogin:true", "signed_in:false"]);
await run("a look cut by time goes no further", [look(1), look(2)], [{ kept: "orc_x", did: { again: { done: [], stopped: "out of time before 2026-12-31" } } }], [N, "look:explore:true", "done:1:false:-"]);
await run("password page", [look(1), look(2)], [{ kept: "orc_x", stopped: "asked for a password: signed out" }], [N, "look:explore:true", "done:1:false:password"]);
await run("captcha", [look(1)], [{ kept: "orc_x", stopped: "captcha" }], [N, "look:explore:true", "done:1:false:captcha"]);
await run("an answer that is not 200", [look(1)], [{ kept: "orc_x", did: { again: { done: [], stopped: "stopped at 2026-12-31: 401" } } }], [N, "look:explore:true", "done:1:false:unusual"]);
await run("busy", [look(1), look(2)], [{ busy: true }], [N, "look:explore:true", "done:1:false:-"]);
await run("sign-in busy", [signin, look(1)], [{ busy: true }], [N, "look:relogin:true"]);
await run("store by store: one store short is not done", [look(1, { dates: ["a"], each_location: true, locations: ["1", "2"] })], [good], [N, "look:explore:true", "done:1:false:-"]);
await run("wait", [{ do: "wait", seconds: 60 }], [], [N]);
await run("wrong word", [look(1)], [], [], "x".repeat(48));
console.log(bad ? bad + " BAD" : "all good"); Deno.exit(bad ? 1 : 0);
