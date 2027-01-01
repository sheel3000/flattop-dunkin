// A stand-in for the Supabase client, for the test of admin-users (core_test.ts) and for drawing the Settings page
// without touching the real project. Nobody here is real: the people, the passwords and the tokens are made up.
import type { Svc } from "./core.ts";

export const A = "00000000-0000-4000-8000-00000000000a"; export const B = "00000000-0000-4000-8000-00000000000b"; export const C = "00000000-0000-4000-8000-00000000000c"; export const D = "00000000-0000-4000-8000-00000000000d"; export const NOBODY = "00000000-0000-4000-8000-0000000000ff";
export type Acct = { id: string; email: string; created_at: string; last_sign_in_at: string | null; email_confirmed_at: string | null; password?: string };
export type Row = { user_id: string; role: string; added_at: string; added_by: string | null };
export type Opt = { failInsert?: boolean; failUndo?: boolean; failDeleteUser?: boolean; noRoleColumn?: boolean; dbDown?: boolean; trigger?: boolean; /** the owner count read is one change behind, as it can be when two owners act at the same moment */ staleCount?: boolean; /** runs once, right after the caller has been checked as an owner */ afterCheck?: (w: World) => void };
export type World = { accounts: Acct[]; members: Row[]; tokens: Record<string, string>; calls: string[]; opt: Opt };

/** Two owners (a, b), one member (c), and d who made a sign-in and was never added */
export function world(opt: Opt = {}): World {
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
export const ownersIn = (w: World) => w.members.filter((m) => m.role === "owner").length;

/** Answers the way supabase-js does for the calls core.ts makes */
export function client(w: World): Svc {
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
