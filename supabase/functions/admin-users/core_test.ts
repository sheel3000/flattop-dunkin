// Run: deno test supabase/functions/admin-users/core_test.ts
// Every action and every guard of admin-users, against a fake client. Nobody here is real: the people, the passwords
// and the tokens are made up, and nothing leaves this file.
import { handle, ORIGIN, scrub, type Svc } from "./core.ts";

const eq = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(what + ": got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b)); };
const yes = (c: unknown, what: string) => { if (!c) throw new Error(what); };

const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b", C = "00000000-0000-4000-8000-00000000000c", D = "00000000-0000-4000-8000-00000000000d", NOBODY = "00000000-0000-4000-8000-0000000000ff";
const PW = "Made-Up-Pass-123", PW2 = "Another-Fake-456";
type Acct = { id: string; email: string; created_at: string; last_sign_in_at: string | null; email_confirmed_at: string | null; password?: string };
type Row = { user_id: string; role: string; added_at: string; added_by: string | null };
type Opt = { failInsert?: boolean; failUndo?: boolean; failDeleteUser?: boolean; noRoleColumn?: boolean; dbDown?: boolean; trigger?: boolean; /** the owner count read is one change behind, as it can be when two owners act at the same moment */ staleCount?: boolean; /** runs once, right after the caller has been checked as an owner */ afterCheck?: (w: World) => void };
type World = { accounts: Acct[]; members: Row[]; tokens: Record<string, string>; calls: string[]; opt: Opt };

/** Two owners (a, b), one member (c), and d who made a sign-in and was never added */
function world(opt: Opt = {}): World {
  return {
    accounts: [
      { id: A, email: "person.a@example.test", created_at: "2026-12-01T10:00:00Z", last_sign_in_at: "2026-12-30T10:00:00Z", email_confirmed_at: "2026-12-01T10:05:00Z" },
      { id: B, email: "person.b@example.test", created_at: "2026-12-02T10:00:00Z", last_sign_in_at: null, email_confirmed_at: "2026-12-02T10:05:00Z" },
      { id: C, email: "person.c@example.test", created_at: "2026-12-03T10:00:00Z", last_sign_in_at: "2026-12-29T10:00:00Z", email_confirmed_at: "2026-12-03T10:05:00Z" },
      { id: D, email: "person.d@example.test", created_at: "2026-12-04T10:00:00Z", last_sign_in_at: null, email_confirmed_at: null },
    ],
    members: [
      { user_id: A, role: "owner", added_at: "2026-12-01T10:00:00Z", added_by: null },
      { user_id: B, role: "owner", added_at: "2026-12-02T10:00:00Z", added_by: A },
      { user_id: C, role: "member", added_at: "2026-12-03T10:00:00Z", added_by: A },
    ],
    tokens: { "token-a": A, "token-b": B, "token-c": C, "token-d": D },
    calls: [], opt,
  };
}
const ownersIn = (w: World) => w.members.filter((m) => m.role === "owner").length;

/** Answers the way supabase-js does for the calls core.ts makes */
function client(w: World): Svc {
  let checked = false;
  const table = () => {
    let op = "select", patch: Partial<Row> = {}; const filters: [keyof Row, string][] = [];
    const run = () => {
      if (w.opt.dbDown) return { data: null, error: { message: "connection refused", code: "08006" } };
      if (w.opt.noRoleColumn) return { data: null, error: { message: "column members.role does not exist", code: "42703" } };
      const hit = (m: Row) => filters.every(([k, v]) => m[k] === v);
      if (op === "select") { const got = w.members.filter(hit).map((m) => ({ ...m })); if (w.opt.staleCount && filters.some(([k, v]) => k === "role" && v === "owner")) got.push({ user_id: NOBODY, role: "owner", added_at: "", added_by: null }); return { data: got, error: null }; }
      if (op === "insert") {
        if (w.opt.failInsert) return { data: null, error: { message: "insert failed for person.z@example.test", code: "XX000" } };
        if (w.members.some((m) => m.user_id === patch.user_id)) return { data: null, error: { message: "duplicate key value violates unique constraint", code: "23505" } };
        w.members.push({ user_id: patch.user_id!, role: patch.role ?? "member", added_at: "2026-12-31T20:00:00Z", added_by: patch.added_by ?? null }); return { data: null, error: null };
      }
      // the database's own guard (the members_keep_an_owner trigger): no change may leave the list without an owner
      const after = op === "delete" ? w.members.filter((m) => !hit(m)) : w.members.map((m) => (hit(m) ? { ...m, ...patch } : m));
      if (w.opt.trigger !== false && ownersIn(w) > 0 && !after.some((m) => m.role === "owner")) return { data: null, error: { message: "There has to be at least one owner.", code: "P0001" } };
      w.members = after; return { data: null, error: null };
    };
    // deno-lint-ignore no-explicit-any
    const q: any = {
      select: () => q, eq: (k: keyof Row, v: string) => { filters.push([k, v]); return q; },
      insert: (r: Partial<Row>) => { op = "insert"; patch = r; return q; }, update: (r: Partial<Row>) => { op = "update"; patch = r; return q; }, delete: () => { op = "delete"; return q; },
      maybeSingle: () => { const r = run(); const out = Promise.resolve(r.error ? r : { data: (r.data as Row[])[0] ?? null, error: null }); if (!checked) { checked = true; w.opt.afterCheck?.(w); } return out; },
      // deno-lint-ignore no-explicit-any
      then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  return {
    auth: {
      getUser: (t) => Promise.resolve(w.tokens[t] ? { data: { user: { id: w.tokens[t] } }, error: null } : { data: { user: null }, error: { message: "invalid JWT", status: 401 } }),
      admin: {
        listUsers: ({ page, perPage }) => Promise.resolve({ data: { users: w.accounts.slice((page - 1) * perPage, page * perPage).map((a) => ({ ...a, password: undefined })) }, error: null }),
        getUserById: (id) => { const u = w.accounts.find((a) => a.id === id); return Promise.resolve(u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: "User not found", status: 404 } }); },
        createUser: (a) => {
          w.calls.push("createUser");
          if (w.accounts.some((x) => x.email === a.email)) return Promise.resolve({ data: { user: null }, error: { message: "A user with this email address has already been registered", status: 422 } });
          const u: Acct = { id: "00000000-0000-4000-8000-0000000000" + (16 + w.accounts.length).toString(16), email: a.email, created_at: "2026-12-31T20:00:00Z", last_sign_in_at: null, email_confirmed_at: a.email_confirm ? "2026-12-31T20:00:00Z" : null, password: a.password };
          w.accounts.push(u); return Promise.resolve({ data: { user: u }, error: null });
        },
        updateUserById: (id, a) => { w.calls.push("updateUserById"); const u = w.accounts.find((x) => x.id === id); if (!u) return Promise.resolve({ error: { message: "User not found", status: 404 } }); u.password = a.password; return Promise.resolve({ error: null }); },
        deleteUser: (id) => {
          w.calls.push("deleteUser");
          if (w.opt.failDeleteUser || w.opt.failUndo) return Promise.resolve({ error: { message: "could not delete person.z@example.test", status: 500 } });
          if (!w.accounts.some((x) => x.id === id)) return Promise.resolve({ error: { message: "User not found", status: 404 } });
          w.accounts = w.accounts.filter((x) => x.id !== id); return Promise.resolve({ error: null });
        },
      },
    },
    from: (t: string) => { if (t !== "members") throw new Error("unexpected table " + t); return table(); },
  };
}

// Everything the function answers or logs passes through here, so one check covers every test: no password ever comes back or
// is logged, and an email address comes back only from `list`.
const said: string[] = [], logged: string[] = [];
console.error = (...a: unknown[]) => { logged.push(a.map(String).join(" ")); };
// deno-lint-ignore no-explicit-any
type Ans = { status: number; body: any; headers: Headers };
async function call(w: World, token: string | null, body: unknown, method = "POST"): Promise<Ans> {
  const headers: Record<string, string> = { "content-type": "application/json", origin: ORIGIN }; if (token) headers.authorization = "Bearer " + token;
  const r = await handle(new Request("https://example.test/functions/v1/admin-users", { method, headers, body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined }), client(w));
  const text = await r.text();
  // deno-lint-ignore no-explicit-any
  const isList = (body as any)?.action === "list" && r.status === 200;
  if (!isList) said.push(text);
  return { status: r.status, body: text ? JSON.parse(text) : null, headers: r.headers };
}
const snap = (w: World) => JSON.stringify([w.accounts, w.members]);

Deno.test("preflight answers for the dashboard's address only, and only POST is taken", async () => {
  const w = world();
  const pre = await call(w, null, null, "OPTIONS");
  eq(pre.status, 204, "OPTIONS"); eq(pre.headers.get("access-control-allow-origin"), ORIGIN, "allowed origin"); eq(ORIGIN, "https://flattop-dunkin.netlify.app", "the one allowed address");
  eq((await call(w, "token-a", null, "GET")).status, 405, "GET");
});

Deno.test("no token, or a token that is not good: 401, and nothing is read or changed", async () => {
  for (const t of [null, "not-a-token"]) for (const action of ["list", "create", "set_role", "reset_password", "remove"]) {
    const w = world(), before = snap(w);
    const r = await call(w, t, { action, email: "person.z@example.test", password: PW, role: "owner", user_id: C });
    eq(r.status, 401, action + " without a good token"); eq(snap(w), before, "nothing changed"); eq(w.calls, [], "no account call");
  }
});

Deno.test("a member, and a sign-in that was never added: 403 on every action, and nothing changes", async () => {
  for (const t of ["token-c", "token-d"]) for (const action of ["list", "create", "set_role", "reset_password", "remove"]) {
    const w = world(), before = snap(w);
    const r = await call(w, t, { action, email: "person.z@example.test", password: PW, role: "owner", user_id: B });
    eq(r.status, 403, action + " as " + t); eq(r.body.error, "Only an owner can manage people.", "the words"); yes(!("people" in r.body), "no list for them"); eq(snap(w), before, "nothing changed"); eq(w.calls, [], "no account call");
  }
});

Deno.test("before the migration (no role column): 503 'not set up', and a database hiccup is not called that", async () => {
  const r = await call(world({ noRoleColumn: true }), "token-a", { action: "list" });
  eq(r.status, 503, "status"); eq(r.body.code, "not_set_up", "code");
  const d = await call(world({ dbDown: true }), "token-a", { action: "list" });
  eq(d.status, 500, "status when the database is down"); yes(d.body.code !== "not_set_up", "not called 'not set up'");
});

Deno.test("list: everyone with a sign-in, owners first, with role, added and last sign-in; never a password", async () => {
  const w = world(); w.accounts[0].password = PW;
  const r = await call(w, "token-a", { action: "list" });
  eq(r.status, 200, "status"); eq(r.body.me, A, "me");
  eq(r.body.people.map((p: { email: string; role: string | null }) => [p.email, p.role]), [["person.a@example.test", "owner"], ["person.b@example.test", "owner"], ["person.c@example.test", "member"], ["person.d@example.test", null]], "order and roles");
  eq(Object.keys(r.body.people[0]).sort(), ["added_at", "confirmed", "created_at", "email", "id", "last_sign_in_at", "role"], "only these fields");
  eq(r.body.people[3], { id: D, email: "person.d@example.test", role: null, added_at: null, created_at: "2026-12-04T10:00:00Z", last_sign_in_at: null, confirmed: false }, "the sign-in with no access");
  yes(!JSON.stringify(r.body).includes(PW), "no password in the list");
});

Deno.test("list pages through more than 200 sign-ins", async () => {
  const w = world();
  for (let i = 0; i < 450; i++) w.accounts.push({ id: "10000000-0000-4000-8000-" + String(i).padStart(12, "0"), email: "extra." + i + "@example.test", created_at: "2026-12-05T10:00:00Z", last_sign_in_at: null, email_confirmed_at: null });
  eq((await call(w, "token-a", { action: "list" })).body.people.length, 454, "all of them");
});

Deno.test("create: what is refused before anything is made", async () => {
  const bad: [Record<string, unknown>, string][] = [
    [{ email: "not an email", password: PW, role: "member" }, "Enter a valid email address."],
    [{ password: PW, role: "member" }, "Enter a valid email address."],
    [{ email: "person.z@example.test", password: "short", role: "member" }, "The temporary password needs at least 10 characters."],
    [{ email: "person.z@example.test", role: "member" }, "The temporary password needs at least 10 characters."],
    [{ email: "person.z@example.test", password: "x".repeat(73), role: "member" }, "The temporary password can be at most 72 characters."],
    [{ email: "person.z@example.test", password: PW, role: "gm" }, "Choose Owner or Member."],
    [{ email: "person.z@example.test", password: PW, role: "admin" }, "Choose Owner or Member."],
    [{ email: "person.z@example.test", password: PW }, "Choose Owner or Member."],
  ];
  for (const [b, words] of bad) { const w = world(), before = snap(w); const r = await call(w, "token-a", { action: "create", ...b }); eq(r.status, 400, words); eq(r.body.error, words, "the words"); eq(snap(w), before, "nothing made"); eq(w.calls, [], "no account call"); }
});

Deno.test("create: makes the sign-in and the access row together", async () => {
  for (const role of ["member", "owner"]) {
    const w = world();
    const r = await call(w, "token-b", { action: "create", email: "  Person.Z@Example.Test ", password: PW, role });
    eq(r.status, 200, "status"); const u = w.accounts.find((a) => a.email === "person.z@example.test")!;
    yes(u, "the sign-in exists, email trimmed and lowercased"); eq(r.body, { ok: true, id: u.id }, "answer"); eq(u.password, PW, "the temporary password was set"); yes(u.email_confirmed_at, "no confirmation email is needed");
    const m = w.members.find((x) => x.user_id === u.id)!; eq([m.role, m.added_by], [role, B], "role, and who added them");
  }
});

Deno.test("create: an email that already has a sign-in is refused, and that sign-in is not touched", async () => {
  const w = world(), before = snap(w);
  const r = await call(w, "token-a", { action: "create", email: "person.d@example.test", password: PW, role: "owner" });
  eq(r.status, 400, "status"); eq(r.body.error, "That email already has a sign-in. Find it in the list and give it access there.", "the words"); eq(snap(w), before, "nothing changed");
});

Deno.test("create: if the access row fails, the new sign-in is taken back out", async () => {
  const w = world({ failInsert: true }), before = snap(w);
  const r = await call(w, "token-a", { action: "create", email: "person.z@example.test", password: PW, role: "member" });
  eq(r.status, 500, "status"); eq(r.body.error, "Couldn't save their access, so no sign-in was made. Try again.", "the words"); eq(w.calls, ["createUser", "deleteUser"], "made, then undone"); eq(snap(w), before, "nothing left behind");
  const w2 = world({ failInsert: true, failUndo: true });
  const r2 = await call(w2, "token-a", { action: "create", email: "person.z@example.test", password: PW, role: "member" });
  eq(r2.status, 500, "status when the undo fails too"); yes(/left behind/.test(r2.body.error), "says a sign-in was left behind"); yes(!w2.members.some((m) => !["" + A, "" + B, "" + C].includes(m.user_id)), "and it has no access");
});

Deno.test("change role: raise, lower, same again, and letting in someone who made their own sign-in", async () => {
  const w = world();
  eq((await call(w, "token-a", { action: "set_role", user_id: C, role: "owner" })).status, 200, "raise a member"); eq(w.members.find((m) => m.user_id === C)!.role, "owner", "now an owner");
  eq((await call(w, "token-a", { action: "set_role", user_id: B, role: "member" })).status, 200, "lower another owner"); eq(w.members.find((m) => m.user_id === B)!.role, "member", "now a member");
  eq((await call(w, "token-a", { action: "set_role", user_id: B, role: "member" })).status, 200, "same role again is fine");
  eq((await call(w, "token-a", { action: "set_role", user_id: A, role: "owner" })).status, 200, "your own role, unchanged, is fine");
  eq((await call(w, "token-a", { action: "set_role", user_id: D, role: "member" })).status, 200, "give access"); eq(w.members.find((m) => m.user_id === D), { user_id: D, role: "member", added_at: "2026-12-31T20:00:00Z", added_by: A }, "the new access row");
  eq(w.calls, [], "no sign-in was made, changed or deleted");
});

Deno.test("change role: what is refused", async () => {
  const w = world(), before = snap(w);
  let r = await call(w, "token-a", { action: "set_role", user_id: A, role: "member" }); eq([r.status, r.body.error], [400, "You can't lower your own access."], "lowering yourself");
  r = await call(w, "token-a", { action: "set_role", user_id: C, role: "gm" }); eq([r.status, r.body.error], [400, "Choose Owner or Member."], "a role that does not exist");
  r = await call(w, "token-a", { action: "set_role", role: "member" }); eq([r.status, r.body.error], [400, "Missing person."], "nobody named");
  r = await call(w, "token-a", { action: "set_role", user_id: "1 or 1=1", role: "member" }); eq([r.status, r.body.error], [400, "Missing person."], "not an id");
  r = await call(w, "token-a", { action: "set_role", user_id: NOBODY, role: "member" }); eq(r.status, 404, "someone who is not there");
  eq(snap(w), before, "nothing changed");
});

Deno.test("the last owner cannot be lowered", async () => {
  // a is the only owner
  const w = world(); w.members[1].role = "member"; const before = snap(w);
  const r = await call(w, "token-a", { action: "set_role", user_id: A, role: "member" }); eq(r.status, 400, "the only owner lowering themselves"); eq(snap(w), before, "still the owner");
  // two owners lower each other at the same moment: b is lowered between a's check and a's change, so a would be lowering the last owner
  // (the database's own guard is switched off here, so this proves the function's count on its own)
  const w2 = world({ trigger: false, afterCheck: (x) => { x.members[0].role = "member"; } });
  const r2 = await call(w2, "token-a", { action: "set_role", user_id: B, role: "member" });
  eq([r2.status, r2.body.error], [400, "There has to be at least one owner."], "caught by the count"); eq(w2.members.find((m) => m.user_id === B)!.role, "owner", "b is still an owner");
  // and when even the count is a moment out of date, the database's guard refuses and the function passes its words on
  const w3 = world({ staleCount: true, afterCheck: (x) => { x.members[0].role = "member"; } });
  const r3 = await call(w3, "token-a", { action: "set_role", user_id: B, role: "member" });
  eq([r3.status, r3.body.error], [400, "There has to be at least one owner."], "caught by the database"); eq(w3.members.find((m) => m.user_id === B)!.role, "owner", "b is still an owner");
});

Deno.test("new temporary password: set for that one person only", async () => {
  const w = world();
  const r = await call(w, "token-a", { action: "reset_password", user_id: C, password: PW2 });
  eq(r.status, 200, "status"); eq(r.body, { ok: true }, "answer"); eq(w.accounts.map((a) => a.password), [undefined, undefined, PW2, undefined], "only c's password changed"); eq(w.members.length, 3, "access untouched");
  eq((await call(w, "token-a", { action: "reset_password", user_id: B, password: PW2 })).status, 200, "another owner's too");
});

Deno.test("new temporary password: what is refused", async () => {
  const w = world(), before = snap(w);
  let r = await call(w, "token-a", { action: "reset_password", user_id: A, password: PW2 }); eq([r.status, r.body.error], [400, "Change your own password under Account."], "your own");
  r = await call(w, "token-a", { action: "reset_password", user_id: C, password: "short" }); eq(r.status, 400, "too short");
  r = await call(w, "token-a", { action: "reset_password", user_id: C }); eq(r.status, 400, "none given");
  r = await call(w, "token-a", { action: "reset_password", password: PW2 }); eq([r.status, r.body.error], [400, "Missing person."], "nobody named");
  r = await call(w, "token-a", { action: "reset_password", user_id: NOBODY, password: PW2 }); eq(r.status, 404, "someone who is not there");
  eq(snap(w), before, "nothing changed");
});

Deno.test("remove: access and sign-in both go, for a member, another owner, and a sign-in with no access", async () => {
  for (const id of [C, B, D]) {
    const w = world();
    const r = await call(w, "token-a", { action: "remove", user_id: id });
    eq(r.status, 200, "status"); yes(!w.members.some((m) => m.user_id === id), "no access row"); yes(!w.accounts.some((a) => a.id === id), "no sign-in"); eq(w.accounts.length, 3, "only one person removed"); eq(w.members.find((m) => m.user_id === A)!.role, "owner", "the caller is untouched");
  }
});

Deno.test("remove: what is refused", async () => {
  const w = world(), before = snap(w);
  let r = await call(w, "token-a", { action: "remove", user_id: A }); eq([r.status, r.body.error], [400, "You can't remove yourself."], "yourself");
  r = await call(w, "token-a", { action: "remove" }); eq([r.status, r.body.error], [400, "Missing person."], "nobody named");
  r = await call(w, "token-a", { action: "remove", user_id: NOBODY }); eq(r.status, 404, "someone who is not there");
  eq(snap(w), before, "nothing changed");
});

Deno.test("the last owner cannot be removed", async () => {
  const w = world(); w.members[1].role = "member"; const before = snap(w);
  const r = await call(w, "token-a", { action: "remove", user_id: A }); eq(r.status, 400, "the only owner removing themselves"); eq(snap(w), before, "still there");
  // a was lowered by b between a's check and a's change, so b is the last owner
  for (const [opt, how] of [[{ trigger: false }, "caught by the count"], [{ staleCount: true }, "caught by the database"]] as [Opt, string][]) {
    const w2 = world({ ...opt, afterCheck: (x) => { x.members[0].role = "member"; } }), before2 = w2.accounts.length;
    const r2 = await call(w2, "token-a", { action: "remove", user_id: B });
    eq([r2.status, r2.body.error], [400, "There has to be at least one owner."], how); yes(w2.members.some((m) => m.user_id === B && m.role === "owner"), "b keeps access"); eq(w2.accounts.length, before2, "b keeps the sign-in"); eq(w2.calls, [], "no delete of the sign-in was tried");
  }
});

Deno.test("remove: if the sign-in can't be deleted, access is already gone and the words say so", async () => {
  const w = world({ failDeleteUser: true });
  const r = await call(w, "token-a", { action: "remove", user_id: C });
  eq(r.status, 500, "status"); eq(r.body.error, "Their access is removed, but the sign-in couldn't be deleted. Tap Remove again.", "the words"); yes(!w.members.some((m) => m.user_id === C), "access is gone");
  w.opt.failDeleteUser = false;
  eq((await call(w, "token-a", { action: "remove", user_id: C })).status, 200, "the second tap finishes it"); yes(!w.accounts.some((a) => a.id === C), "sign-in is gone");
});

Deno.test("an unknown action or a body that is not JSON: 400, nothing changes", async () => {
  const w = world(), before = snap(w);
  for (const b of [{ action: "drop_everything" }, {}, "not json", [1, 2], { action: ["list"] }]) { const r = await call(w, "token-a", b); eq([r.status, r.body.error], [400, "Unknown action."], JSON.stringify(b)); }
  eq(snap(w), before, "nothing changed");
});

Deno.test("an unexpected failure comes back as words, with the address and the password taken out", async () => {
  eq(scrub(new Error("could not add person.z@example.test with " + PW), PW), "could not add (email) with (password)", "scrub");
  eq(scrub(null), "That didn't work.", "scrub with nothing");
  const w = world(); let n = 0;
  const svc = client(w), from = svc.from;
  svc.from = (t: string) => { if (++n > 1) throw new Error("boom for person.c@example.test"); return from(t); };
  const r = await handle(new Request("https://example.test/", { method: "POST", headers: { authorization: "Bearer token-a" }, body: JSON.stringify({ action: "remove", user_id: C, password: PW }) }), svc);
  const t = await r.text(); said.push(t);
  eq([r.status, JSON.parse(t).error], [500, "boom for (email)"], "scrubbed");
});

// Last, so it sees what every test above produced
Deno.test("nothing answered (outside list) or logged ever held a password or an email address", () => {
  yes(said.length > 60, "answers were collected: " + said.length);
  for (const t of said.concat(logged)) { yes(!t.includes(PW) && !t.includes(PW2), "a password in: " + t); yes(!/@example\.test/i.test(t), "an address in: " + t); }
  yes(logged.length >= 1 && logged.every((l) => l.startsWith("admin-users ")), "only the action name and scrubbed words are logged");
});
