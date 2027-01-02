// Settings: People (owners only) and the signed-in person's own account. Every state has words: loading, not set up yet,
// failed (with the function's own words), nobody yet. The rules live in the admin-users function; see people.ts.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Drawer, Page, Row, SubTabs } from "@/components/kit";
import { cn } from "@/lib/utils";
import { R, S, setDark, signOut, useS } from "@/dunkin/core";
import { P, ROLE, ROLES, changeMyPassword, copyText, loadMe, loadPeople, newPassword, personCreate, personSave, roleLine, say, when, type Person, type Role } from "@/dunkin/people";
/** A small button is a thumb tall on a phone */
const SM = innerWidth < 640 ? ("default" as const) : ("sm" as const);

const lab = "mb-1.5 block text-[15px] text-muted-foreground", wrap = "[overflow-wrap:anywhere]";
const Face = ({ who }: { who: string }) => <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-[15px] font-medium uppercase text-fu-body">{(who || "?")[0]}</span>;
/** A button that says what happened when it is tapped */
function Copy({ t }: { t: string }) {
  const [s, setS] = React.useState(""); React.useEffect(() => { if (!s) return; const x = setTimeout(() => setS(""), 2500); return () => clearTimeout(x); }, [s]);
  return <Button size={SM} variant="outline" onClick={() => copyText(t).then((ok) => setS(ok ? "Copied" : "Copy it by hand"))}>{s || "Copy"}</Button>;
}
const Bad = () => (P.msg && !P.msg.ok ? <p role="alert" className="text-[15px] text-fu-negative-text">{P.msg.t}</p> : null);
/** What just happened, at the top of the page. A new temporary password shows here once. What didn't work is said in the drawer it happened in */
function Said() {
  const m = P.msg; if (!m || !m.ok) return null;
  return <Card><div role={m.ok ? "status" : "alert"} className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
    <div className="min-w-0 flex-1 basis-[250px]"><p className={cn("text-[15px] leading-relaxed", m.ok ? "text-fu-body" : "text-fu-negative-text")}>{m.t}{m.t && m.who ? " " : ""}{m.who ? <b className={cn("font-medium text-foreground", wrap)}>{m.who}</b> : null}{m.after ? (/^[.,]/.test(m.after) ? "" : " ") + m.after : ""}{m.code ? <code data-temp-pw className="ml-2 inline-block select-all rounded-md bg-fu-track px-2 py-0.5 font-fu-mono text-[15px] text-foreground">{m.code}</code> : null}</p>{m.small ? <p className="mt-1 text-[14px] leading-snug text-muted-foreground">{m.small}</p> : null}</div>
    <div className="flex gap-2">{m.code ? <Copy t={m.code} /> : null}<Button size={SM} variant="ghost" onClick={() => say(null)}>Close</Button></div></div></Card>;
}
/** The two roles, said the way they work */
function Pick({ v, on }: { v: Role; on: (r: Role) => void }) {
  return <div><p className={lab}>Role</p><div role="group" aria-label="Role" className="grid gap-2 sm:grid-cols-2">{ROLES.map((x) => <button key={x} type="button" aria-pressed={v === x} onClick={() => on(x)} className={cn("rounded-lg border p-3 text-left transition-colors", v === x ? "border-foreground bg-fu-selected" : "border-border hover:bg-accent")}><b className="block text-[15px] font-medium text-foreground">{ROLE[x].l}</b><span className="block text-[14px] leading-snug text-muted-foreground">{ROLE[x].d}</span></button>)}</div></div>;
}
const Words = ({ t, s, alert, children }: { t: string; s?: string; alert?: boolean; children?: React.ReactNode }) => <Card><div className="flex flex-col items-center gap-2 py-9 text-center"><p className="text-[17px] font-medium text-foreground">{t}</p>{s ? <p role={alert ? "alert" : undefined} className="max-w-[460px] text-[15px] leading-snug text-muted-foreground">{s}</p> : null}{children}</div></Card>;
const NotSetUp = () => <Words t="Not set up yet" s="People needs one change to the database and the admin-users function. One of them isn't in place yet. Nothing else on the dashboard is affected." />;
const Loading = ({ t }: { t: string }) => <Card><p role="status" className="animate-pulse py-10 text-center text-[15px] text-muted-foreground">{t}</p></Card>;

const GRID = "md:grid-cols-[minmax(0,1fr)_84px_108px_112px_64px]";
/** Words that stay on one line, so a date is never split */
const One = ({ children }: { children: React.ReactNode }) => <span className="whitespace-nowrap">{children}</span>;
function People() {
  const [add, setAdd] = React.useState(false), [f, setF] = React.useState<{ email: string; pw: string; role: Role }>({ email: "", pw: "", role: "member" }), [one, setOne] = React.useState<Person | null>(null), [v, setV] = React.useState<Role>("member"), [ask, setAsk] = React.useState<"" | "pw" | "rm">(""), [busy, setBusy] = React.useState(false);
  React.useEffect(() => { loadPeople(P.list === "ok"); }, []);
  if (P.list === "wait") return <Loading t="Loading people" />;
  if (P.list === "setup") return <NotSetUp />;
  if (P.list === "failed") return <Words t="Couldn't load people" s={P.listErr} alert><Button variant="outline" size={SM} className="mt-1" onClick={() => loadPeople()}>Try again</Button></Words>;
  const inn = P.people.filter((u) => u.role), out = P.people.filter((u) => !u.role);
  const unsay = () => { if (P.msg && !P.msg.ok) say(null); }, shut = () => { setOne(null); setAdd(false); setAsk(""); unsay(); };
  const run = (p: Promise<boolean>) => { setBusy(true); p.then((ok) => { setBusy(false); if (ok) { setOne(null); setAdd(false); setAsk(""); document.getElementById("main")?.scrollTo(0, 0); } }); };
  const open = (u: Person) => { unsay(); setAsk(""); setV(u.role || "member"); setOne(u); };
  const last = (u: Person) => (u.last_sign_in_at ? when(u.last_sign_in_at) : "");
  return <>
    <Card title={inn.length === 1 ? "1 person with access" : inn.length + " people with access"} sub="Everyone here sees every store" right={<Button onClick={() => { unsay(); setF({ email: "", pw: newPassword(), role: "member" }); setAdd(true); }}>Add a person</Button>}>
      <div className={cn("hidden gap-4 border-b border-border px-1 pb-2 text-[14px] text-muted-foreground md:grid", GRID)}><span>Person</span><span>Role</span><span>Added</span><span>Last sign-in</span><span /></div>
      {inn.length ? inn.map((u) => { const me = u.id === P.myId; return <div key={u.id} data-person className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border px-1 py-3 last:border-b-0", GRID)}>
        <div className="flex min-w-0 items-center gap-3"><Face who={u.email} /><span className="min-w-0"><b className={cn("block text-[15px] font-medium leading-snug text-foreground", wrap)}>{u.email}</b><span className="block text-[14px] text-muted-foreground md:hidden">{ROLE[u.role!].l}. {when(u.added_at) ? <><One>Added {when(u.added_at)}.</One>{" "}</> : null}<One>{last(u) ? "Last in " + last(u) : "Never signed in"}</One></span></span></div>
        <span className="hidden text-[15px] font-medium text-foreground md:block">{ROLE[u.role!].l}</span><span data-date className="hidden whitespace-nowrap text-[15px] tabular-nums md:block">{when(u.added_at) || "Not on file"}</span><span data-date className="hidden whitespace-nowrap text-[15px] tabular-nums md:block">{last(u) || "Never"}</span>
        {me ? <span className="px-1 text-[14px] text-muted-foreground md:text-right">You</span> : <Button size={SM} variant="outline" className="justify-self-end" onClick={() => open(u)}>Edit</Button>}</div>; }) : <p className="py-8 text-center text-[15px] text-muted-foreground">Nobody has access yet</p>}
      {inn.length === 1 && inn[0].id === P.myId && !out.length ? <p data-only-you className="px-1 pt-3 text-[15px] text-muted-foreground">It's only you so far. Tap Add a person to let someone else in.</p> : null}
    </Card>
    {out.length ? <Card title={out.length === 1 ? "1 sign-in with no access" : out.length + " sign-ins with no access"} sub="They see nothing until you let them in. Only let in people you know" info={["They made a sign-in on the sign-in page."]}>
      {out.map((u) => <div key={u.id} data-waiting className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border px-1 py-3 last:border-b-0"><div className="flex min-w-0 items-center gap-3"><Face who={u.email} /><span className="min-w-0"><b className={cn("block text-[15px] font-medium leading-snug text-foreground", wrap)}>{u.email}</b><span className="block text-[14px] text-muted-foreground">{when(u.created_at) ? "Made " + when(u.created_at) : "No access yet"}{u.confirmed ? "" : ". Email not confirmed yet"}</span></span></div><Button size={SM} variant="outline" onClick={() => open(u)}>Give access</Button></div>)}
    </Card> : null}
    <Drawer open={add} onClose={shut} title="Add a person" sub="You send them the address and the password yourself" foot={<Button disabled={busy || !f.email.trim()} onClick={() => run(personCreate(f))}>{busy ? "Adding" : "Add person"}</Button>}>
      <label><span className={lab}>Email</span><Input type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@example.com" className="h-12 text-[15px]" /></label>
      <Pick v={f.role} on={(role) => setF({ ...f, role })} />
      <div><p className={lab}>Temporary password</p><div className="flex flex-wrap items-center gap-2"><code data-temp-pw className="flex h-12 min-w-0 flex-1 basis-[190px] select-all items-center rounded-sm border border-input bg-fu-sunken px-3 font-fu-mono text-[16px] text-foreground">{f.pw}</code><Copy t={f.pw} /><Button size={SM} variant="outline" onClick={() => setF({ ...f, pw: newPassword() })}>New one</Button></div>
        <p className="mt-2 text-[14px] leading-snug text-muted-foreground">Send this to them yourself. Flattop doesn't email it. Ask them to change it after they sign in, under Settings, Account.</p></div>
      <Bad /></Drawer>
    <Drawer open={!!one} onClose={shut} title={<span className={wrap}>{one?.email}</span>} sub={one ? roleLine(one.role) : ""} foot={!one ? null : ask === "rm" ? <><Button variant="outline" onClick={() => setAsk("")}>Keep</Button><Button variant="destructive" disabled={busy} onClick={() => run(personSave("rm", one, { role: v }))}>{busy ? "Removing" : one.role ? "Remove for good" : "Delete for good"}</Button></>
      : ask === "pw" ? <><Button variant="outline" onClick={() => setAsk("")}>Keep the old one</Button><Button disabled={busy} onClick={() => run(personSave("pw", one, { role: v, pw: newPassword() }))}>{busy ? "Saving" : "Make a new password"}</Button></>
      : one.role ? <Button disabled={busy || v === one.role} onClick={() => run(personSave("role", one, { role: v }))}>{busy ? "Saving" : "Save role"}</Button> : <Button disabled={busy} onClick={() => run(personSave("role", one, { role: v }))}>{busy ? "Saving" : "Give access"}</Button>}>
      {!one ? null : ask === "rm" ? <p className="text-[15px] leading-relaxed">{one.role ? <>This removes access for <b className={cn("font-medium text-foreground", wrap)}>{one.email}</b> and deletes their sign-in. They can't open the dashboard anymore. You can add them again later.</> : <>This deletes the sign-in for <b className={cn("font-medium text-foreground", wrap)}>{one.email}</b>. They never had access.</>}</p>
        : ask === "pw" ? <p className="text-[15px] leading-relaxed">This replaces the password for <b className={cn("font-medium text-foreground", wrap)}>{one.email}</b> right away. Their old one stops working. You'll see the new one once, and you send it to them yourself.</p>
        : <><Pick v={v} on={setV} /><div className="-mx-2">{one.role ? <Row icon="lock" title="Give a new temporary password" sub="Shown to you once. Their old one stops working" onClick={() => { unsay(); setAsk("pw"); }} /> : null}<Row icon="trash" title={one.role ? "Remove this person" : "Delete this sign-in"} sub={one.role ? <>Ends their access and deletes their <One>sign-in</One></> : undefined} onClick={() => { unsay(); setAsk("rm"); }} /></div></>}
      <Bad /></Drawer>
  </>;
}
function Account() {
  const [pw, setPw] = React.useState(false), [a, setA] = React.useState(""), [b, setB] = React.useState(""), [err, setErr] = React.useState(""), [busy, setBusy] = React.useState(false), who = (R.user && R.user.email) || "";
  const save = (e: React.FormEvent) => { e.preventDefault(); if (a.length < 10) return setErr("Use at least 10 characters"); if (a !== b) return setErr("The two passwords don't match"); setErr(""); setBusy(true); changeMyPassword(a).then((x) => { setBusy(false); if (x) setErr(x); else { setPw(false); setA(""); setB(""); say({ ok: true, t: "Password changed." }); } }); };
  return <><Card title={<span className={wrap}>{who}</span>} sub={P.me === "ok" && P.role ? roleLine(P.role) : "Signed in"}>
    <div className="-mx-2"><Row icon={S.dark ? "sun" : "moon"} title={S.dark ? "Light mode" : "Dark mode"} onClick={() => setDark(!S.dark)} /><Row icon="lock" title="Change password" sub="At least 10 characters" onClick={() => { setErr(""); setA(""); setB(""); setPw(true); }} /></div>
    <div className="mt-3 border-t border-border pt-4"><Button variant="outline" onClick={signOut}>Sign out</Button></div></Card>
    <Drawer open={pw} onClose={() => setPw(false)} title="Change password" sub="For your own sign-in"><form onSubmit={save} className="flex flex-col gap-4"><label><span className={lab}>New password</span><Input type="password" autoComplete="new-password" value={a} onChange={(e) => { setA(e.target.value); setErr(""); }} className="h-12 text-[15px]" /></label><label><span className={lab}>Type it again</span><Input type="password" autoComplete="new-password" value={b} onChange={(e) => { setB(e.target.value); setErr(""); }} className="h-12 text-[15px]" /></label>{err ? <p role="alert" className="text-[15px] text-fu-negative-text">{err}</p> : null}<Button type="submit" disabled={busy}>{busy ? "Saving" : "Change password"}</Button></form></Drawer></>;
}
export function Settings() {
  useS(); const who = (R.user && R.user.email) || "";
  React.useEffect(() => { loadMe(); }, [who]);
  const owner = P.who === who && P.me === "ok" && P.role === "owner", tabs = [{ k: "people", l: "People" }, { k: "account", l: "Account" }], cur = owner ? (S.sub === "account" ? "account" : "people") : "account";
  // a person who is not an owner gets their own account and nothing else; People is never drawn for them
  return <Page title="Settings" sub={owner && cur === "people" ? "Who can open this dashboard" : undefined} info={owner && cur === "people" ? [["Owner", "Sees every store, manages people and emails."], ["Member", "Sees every store."]] : undefined} tabs={owner ? <SubTabs page="settings" cur={cur} tabs={tabs} /> : undefined}>
    {/* what was said to the last person who signed in here is never drawn for the next one */}
    {P.who === who ? <Said /> : null}
    {P.who !== who || P.me === "wait" ? <Loading t="Checking your access" /> : P.me === "failed" ? <Words t="Couldn't check your access" s={P.meErr} alert><Button variant="outline" size={SM} className="mt-1" onClick={() => loadMe(true)}>Try again</Button></Words> : P.me === "setup" ? <NotSetUp /> : null}
    {owner && cur === "people" ? <People /> : <Account />}
  </Page>;
}
