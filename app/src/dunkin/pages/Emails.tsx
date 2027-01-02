// Emails: the daily and the weekly report as they would land in an inbox, the signed-in person's own switch and a test to
// their own address, and for owners the master switch, who gets them, "Send now" and the recent sends.
// The emails are drawn by the email-reports function, on the server, from what is on file. This page only shows what the
// function answers and sends it clicks: every rule (who may do what, the switches, one email per person per report) is
// checked there. Nothing goes out on a timer yet: see docs/email_schedule.md.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, Drawer, Page, Seg } from "@/components/kit";
import { cn } from "@/lib/utils";
import { R, db, useS } from "@/dunkin/core";
import { Note } from "@/dunkin/parts";

type Kind = "daily" | "weekly";
type Someone = { user_id: string; role: string; reports: boolean; email: string; me: boolean };
type Sent = { id: number; user_id: string | null; kind: Kind; report_date: string; subject: string | null; test: boolean; status: "sent" | "failed"; error: string | null; created_at: string };
type State = { configured: boolean; sending_on: boolean; me: { reports: boolean; owner: boolean }; from?: string; reply_to?: string | null; opted_in?: number; people?: Someone[]; log?: Sent[] };
type Preview = { kind: Kind; report_date: string | null; ready: boolean; why: string; subject: string; html: string };
type Plan = { kind: Kind; report_date: string; subject: string; opted_in: number; already: number; would_send: number };

const NO_KEY = "Email isn't connected yet. Whoever set up this dashboard has to add the key.", HOW = "For them: add RESEND_API_KEY under Edge Functions > Secrets in Supabase.";
const wrap = "[overflow-wrap:anywhere]";
const day = (d: string | null | undefined, long = false) => (d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: long ? "long" : "short", month: long ? "long" : "short", day: "numeric", timeZone: "UTC" }) : "");
const stamp = (t: string) => { const x = new Date(t); return Number.isNaN(x.getTime()) ? "" : x.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); };
/** "the daily report for Wednesday, December 30" / "the weekly report for the week that ended Sunday, December 27" */
const named = (k: Kind, d: string | null) => (k === "daily" ? "the daily report" + (d ? " for " + day(d, true) : "") : "the weekly report" + (d ? " for the week that ended " + day(d, true) : ""));
const people = (n: number) => (n === 1 ? "1 person" : n + " people");

class Said extends Error { setup = false; }
/** One call to the email-reports function. When it says no, the words are the function's own */
async function api<T = any>(action: string, body?: Record<string, unknown>): Promise<T> {
  let res: { data: any; error: any };
  try { res = await db.functions.invoke("email-reports", { body: { action, ...(body || {}) } }); }
  catch { throw new Said("That didn't go through. Check your connection and try again."); }
  if (!res.error) return res.data as T;
  const ctx = res.error.context as Response | undefined;
  if (ctx && typeof ctx.json === "function") {
    let j: any = null; try { j = await ctx.json(); } catch { /* not JSON: say so below */ }
    const e = new Said((j && typeof j.error === "string" && j.error) || (ctx.status === 401 ? "Sign in again." : "That didn't work. Try again in a minute."));
    // no such function, or it answered that the database part is missing
    e.setup = (ctx.status === 404 && !(j && j.error)) || (j && j.code === "not_set_up"); throw e;
  }
  throw new Said("That didn't go through. Check your connection and try again.");
}

/** A small button is a thumb tall on a phone */
const SM = innerWidth < 640 ? ("default" as const) : ("sm" as const);
/** On or off. The words beside it say what it does */
const Switch = ({ on, set, label, off }: { on: boolean; set: (v: boolean) => void; label: string; off?: boolean }) => <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={off} onClick={() => set(!on)} className="-my-2 inline-flex h-11 w-12 shrink-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45"><span className={cn("flex h-7 w-12 items-center rounded-full transition-colors duration-200 motion-reduce:transition-none", on ? "bg-foreground" : "bg-input")}><i className={cn("pointer-events-none block size-[22px] rounded-full bg-card shadow-[0_1px_2px_rgb(0_0_0/0.25)] transition-transform duration-200 ease-out motion-reduce:transition-none", on ? "translate-x-[23px]" : "translate-x-[3px]")} /></span></button>;
const Line = ({ t, s, children }: { t: React.ReactNode; s?: React.ReactNode; children?: React.ReactNode }) => <div className="flex items-center gap-4"><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{t}</b>{s ? <span className="mt-0.5 block text-[14px] leading-snug text-muted-foreground">{s}</span> : null}</span>{children}</div>;
const Words = ({ t, s, alert, children }: { t: string; s?: string; alert?: boolean; children?: React.ReactNode }) => <Card><div className="flex flex-col items-center gap-2 py-9 text-center"><p className="text-[17px] font-medium text-foreground">{t}</p>{s ? <p role={alert ? "alert" : undefined} className="max-w-[460px] text-[15px] leading-snug text-muted-foreground">{s}</p> : null}{children}</div></Card>;
const Told = ({ m }: { m: { ok: boolean; t: string } | null }) => (m ? <p role={m.ok ? "status" : "alert"} className={cn("text-[14px] leading-snug", m.ok ? "text-fu-body" : "text-fu-negative-text")}>{m.t}</p> : null);

/** The narrowest inbox the email is laid out for: a small phone. The card on a phone is narrower than that */
const INBOX = 375;
/** The email itself, in a frame with its own styles. Scripts cannot run in it and its links do nothing here.
 *  Where the card is narrower than a phone's inbox the email is drawn at that width and shown smaller, whole, instead of with its right side cut off */
function Frame({ html, title }: { html: string; title: string }) {
  const at = React.useRef<HTMLIFrameElement | null>(null), box = React.useRef<HTMLDivElement | null>(null), [h, setH] = React.useState(480), [room, setRoom] = React.useState(0);
  React.useEffect(() => { const b = box.current; if (!b) return; const see = () => setRoom(b.clientWidth); see(); if (typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(see); ro.observe(b); return () => ro.disconnect(); }, []);
  const k = room > 0 && room < INBOX ? room / INBOX : 1;
  const doc = React.useMemo(() => html.replace("</head>", "<style>a{pointer-events:none;cursor:default}html,body{overflow:hidden}</style></head>"), [html]);
  React.useEffect(() => {
    const f = at.current; if (!f) return; let ro: ResizeObserver | null = null, dead = false;
    const fit = () => { const d = !dead && f.contentDocument; if (d && d.documentElement) setH(Math.max(240, Math.ceil(d.documentElement.scrollHeight))); };
    const ready = () => { const d = f.contentDocument; if (dead || !d || !d.body) return; fit(); if (!ro && typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(fit); ro.observe(d.body); } };
    f.addEventListener("load", ready); if (f.contentDocument && f.contentDocument.readyState === "complete") ready();
    return () => { dead = true; f.removeEventListener("load", ready); if (ro) ro.disconnect(); };
  }, [doc]);
  return <div ref={box} className="w-full overflow-hidden rounded-lg border border-border bg-white" style={{ height: Math.ceil(h * k) }}><iframe ref={at} title={title} srcDoc={doc} sandbox="allow-same-origin" data-mail-frame data-mail-scale={k < 1 ? k.toFixed(3) : undefined} style={{ height: h, width: k < 1 ? INBOX : "100%", transform: k < 1 ? "scale(" + k + ")" : undefined, transformOrigin: "0 0" }} className="block bg-white" /></div>;
}

export function Emails() {
  useS();
  const [st, setSt] = React.useState<State | null>(null), [err, setErr] = React.useState<{ t: string; setup: boolean } | null>(null);
  const [tab, setTab] = React.useState("Daily"), kind: Kind = tab === "Weekly" ? "weekly" : "daily";
  const [pv, setPv] = React.useState<Partial<Record<Kind, Preview | { error: string }>>>({});
  const [busy, setBusy] = React.useState(""), [mine, setMine] = React.useState<{ ok: boolean; t: string } | null>(null), [boss, setBoss] = React.useState<{ ok: boolean; t: string } | null>(null);
  const [see, setSee] = React.useState(innerWidth >= 1024), /* on a phone the email is long, so it opens on a tap */ [askOn, setAskOn] = React.useState(false), [plan, setPlan] = React.useState<Plan | null>(null);
  const who = (R.user && R.user.email) || "";

  const load = React.useCallback(() => api<State>("state").then((d) => { if (!d || typeof d !== "object" || !d.me) { setErr({ t: "The email settings couldn't be read just now. Try again in a minute.", setup: false }); return; } setSt(d); setErr(null); }, (e: Said) => setErr({ t: e.message, setup: e.setup })), []);
  React.useEffect(() => { load(); }, [load]);
  const draw = React.useCallback((k: Kind) => { setPv((p) => ({ ...p, [k]: undefined })); api<Preview>("preview", { kind: k }).then((d) => setPv((p) => ({ ...p, [k]: d && typeof d.html === "string" ? d : { error: "The preview couldn't be drawn just now. Try again in a minute." } })), (e: Said) => setPv((p) => ({ ...p, [k]: { error: e.message } }))); }, []);
  React.useEffect(() => { if (st && pv[kind] === undefined) draw(kind); }, [st, kind]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <Page title="Emails" sub="The daily and weekly reports by email">{err.setup ? <Words t="Not set up yet" s="Emails needs its tables in the database and the email-reports function. One of them isn't in place yet. Nothing else on the dashboard is affected." /> : <Words t="Emails couldn't load" s={err.t} alert><Button variant="outline" onClick={() => { setErr(null); load(); }}>Try again</Button></Words>}</Page>;
  if (!st) return <Page title="Emails" sub="The daily and weekly reports by email"><Card><p role="status" className="animate-pulse py-10 text-center text-[15px] text-muted-foreground">Loading emails</p></Card></Page>;

  const p = pv[kind], shown = p && !("error" in p) ? p : null, owner = st.me.owner, list = st.people || [], on = st.opted_in ?? 0;
  const run = (name: string, f: () => Promise<unknown>, say: (m: { ok: boolean; t: string } | null) => void) => { if (busy) return; setBusy(name); say(null); f().then(() => setBusy(""), (e: Said) => { setBusy(""); say({ ok: false, t: e.message }); }); };
  const setMy = (v: boolean) => run("mine", () => api("set_pref", { on: v }).then(() => { setSt({ ...st, me: { ...st.me, reports: v }, people: list.map((x) => (x.me ? { ...x, reports: v } : x)), opted_in: owner ? on + (v ? 1 : -1) * (st.me.reports === v ? 0 : 1) : st.opted_in }); setMine({ ok: true, t: v ? "Switched on for " + who + "." : "Switched off." }); }), setMine);
  const test = () => run("test", () => api("test", { kind }).then(() => { setMine({ ok: true, t: "Sent to " + who + ", marked (test). Check spam if it isn't there in a minute." }); if (owner) load(); }), setMine);
  const setFor = (x: Someone, v: boolean) => run("who" + x.user_id, () => api("set_pref_for", { user_id: x.user_id, on: v }).then(() => setSt({ ...st, me: x.me ? { ...st.me, reports: v } : st.me, people: list.map((y) => (y.user_id === x.user_id ? { ...y, reports: v } : y)), opted_in: on + (v ? 1 : -1) * (x.reports === v ? 0 : 1) })), setBoss);
  const setSending = (v: boolean) => run("sending", () => api("set_sending", { on: v }).then(() => { setSt({ ...st, sending_on: v }); setBoss({ ok: true, t: v ? "Sending is on." : "Sending is off. Nothing goes out." }); }), setBoss);
  const ask = () => run("plan", () => api<Plan>("send_now", { kind, dry: true }).then(setPlan), setBoss);
  const send = () => { const k = plan ? plan.kind : kind; setPlan(null); run("send", () => api<{ sent: number; failed: number; already: number }>("send_now", { kind: k }).then((r) => { setBoss({ ok: !r.failed, t: (r.sent ? "Sent to " + people(r.sent) + "." : "Nobody was left to send to.") + (r.already ? " " + people(r.already) + " already had it." : "") + (r.failed ? " " + r.failed + " did not go: see the recent sends." : "") }); load(); }), setBoss); };
  const canSend = st.configured && st.sending_on, whyNot = !st.configured ? "Needs email to be connected first." : !st.sending_on ? "Turn sending on first." : "";
  const name = (id: string | null) => { const x = list.find((y) => y.user_id === id); return x ? (x.me ? "you" : x.email || "a member") : "someone no longer on the list"; };

  return <Page title="Emails" sub="The daily and weekly reports, as they land in an inbox" info={["Drawn from what is on file right now.", ["When they go out", "There is no morning timer yet. With sending on, they go when an owner presses Send now."]]} right={<Seg o={["Daily", "Weekly"]} v={tab} on={setTab} />}>
    {!st.configured ? <Note more={owner ? [HOW] : undefined} about="connecting email">{owner ? NO_KEY : "Email isn't connected yet, so nothing can be sent until an owner connects it."}</Note> : null}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
      <div className="flex min-w-0 flex-col gap-4 lg:order-2">
        <Card title="Your emails" sub={who ? <span className={wrap}>Go to {who}</span> : undefined}>
          <div className="flex flex-col gap-4">
            <Line t="Email me the daily report (and the weekly one on Mondays)" s={st.sending_on ? "An owner sends them: there is no morning timer yet." : "Nothing goes out while sending is off."}><Switch on={st.me.reports} set={setMy} label="Email me the daily report (and the weekly one on Mondays)" off={busy === "mine"} /></Line>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-4"><Button variant="outline" size={SM} disabled={!st.configured || !shown || !shown.ready || busy === "test"} onClick={test}>{busy === "test" ? "Sending" : "Send me a test"}</Button><span className="min-w-0 flex-1 basis-[180px] text-[14px] leading-snug text-muted-foreground">{!st.configured ? "A test needs email to be connected." : shown && !shown.ready ? "There is nothing to send yet." : "The " + kind + " report on this page, to your own address only."}</span></div>
            <Told m={mine} />
          </div>
        </Card>
        {owner ? <>
          <Card>
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-4"><span className="min-w-0 flex-1"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">{st.sending_on ? "Sending is on" : "Sending is off"}</h2><span className="block text-[14px] leading-snug text-muted-foreground">{st.sending_on ? people(on) + " switched on. Reports go when an owner presses Send now" : "Nothing is emailed to anyone." + (st.configured ? " A test to your own address still works" : "")}</span></span><Switch on={st.sending_on} set={(v) => (v ? setAskOn(true) : setSending(false))} label="Sending" off={busy === "sending" || (!st.configured && !st.sending_on)} /></div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><Button size={SM} disabled={!canSend || !shown || !shown.ready || busy === "plan" || busy === "send"} onClick={ask}>{busy === "send" ? "Sending" : busy === "plan" ? "Checking" : "Send the " + kind + " report now"}</Button><span className="min-w-0 flex-1 basis-[160px] text-[14px] leading-snug text-muted-foreground">{whyNot || (shown && !shown.ready ? "There is nothing to send yet." : "To everyone switched on who doesn't have it yet.")}</span></div>
              <Told m={boss} />
              {st.from ? <p className={cn("text-[14px] leading-snug text-muted-foreground", wrap)}>From {st.from}{st.reply_to ? ". Replies go to " + st.reply_to : ""}</p> : null}
            </div>
          </Card>
          <Card title="Who gets them" sub={on + " of " + list.length + " switched on"}>
            {list.length ? <div className="-my-1">{list.map((x) => <div key={x.user_id} data-who className="flex items-center gap-4 border-b border-border py-3 last:border-b-0"><span className="min-w-0 flex-1"><b className={cn("block text-[15px] font-medium leading-snug text-foreground", wrap)}>{x.email || "No address on file"}</b><span className="block text-[14px] text-muted-foreground">{x.role === "owner" ? "Owner" : "Member"}{x.me ? ", you" : ""}</span></span><Switch on={x.reports} set={(v) => setFor(x, v)} label={"Email reports for " + (x.email || "this person")} off={busy === "who" + x.user_id} /></div>)}</div> : <p className="py-6 text-center text-[15px] text-muted-foreground">Nobody has access yet.</p>}
          </Card>
          <Card title="Recent sends" sub="Newest first" info={["The last 30, newest first. Tests are marked."]}>
            {(st.log || []).length ? <div className="-my-1">{(st.log || []).map((l) => <div key={l.id} data-sent className="border-b border-border py-2.5 last:border-b-0"><p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><b className="text-[15px] font-medium text-foreground">{l.kind === "weekly" ? "Weekly" : "Daily"}, {day(l.report_date)}</b><span className="flex items-center gap-1.5">{l.test ? <Badge>Test</Badge> : null}{l.status === "sent" ? <Badge variant="success">Sent</Badge> : <Badge variant="destructive">Did not go</Badge>}</span></p><p className={cn("text-[14px] leading-snug text-muted-foreground", wrap)}>To {name(l.user_id)}, {stamp(l.created_at)}{l.status !== "sent" && l.error ? ". " + l.error : ""}</p></div>)}</div> : <p className="py-6 text-center text-[15px] text-muted-foreground">Nothing has been sent yet.</p>}
          </Card>
        </> : null}
      </div>
      <Card className="lg:order-1" title="Preview" sub={shown ? <span className={wrap}>Subject: {shown.subject}</span> : "The email as it would be sent"}>
        {p === undefined ? <p role="status" className="animate-pulse py-16 text-center text-[15px] text-muted-foreground">Drawing the {kind} report</p>
          : "error" in p ? <div className="flex flex-col items-center gap-3 py-12 text-center"><p role="alert" className="max-w-[420px] text-[15px] leading-snug text-muted-foreground">{p.error}</p><Button variant="outline" size={SM} onClick={() => draw(kind)}>Try again</Button></div>
          : <div className="flex flex-col gap-3">{!p.ready ? <Note>Not ready to send. {p.why}</Note> : null}{see ? <div className="mx-auto w-full max-w-[680px]"><Frame html={p.html} title={"Preview of " + named(kind, p.report_date)} /></div> : <Button variant="outline" className="self-start" onClick={() => setSee(true)}>Show the email</Button>}</div>}
      </Card>
    </div>
    <Drawer open={askOn} onClose={() => setAskOn(false)} title="Turn sending on?" sub={people(on) + " switched on right now"} foot={<><Button variant="outline" onClick={() => setAskOn(false)}>Cancel</Button><Button onClick={() => { setAskOn(false); setSending(true); }}>Turn sending on</Button></>}>
      <p className="text-[15px] leading-relaxed">With sending on, an owner can press Send now and the report goes to everyone who is switched on. Nothing goes out by itself: there is no timer yet. You can turn it off again at any time.</p>
    </Drawer>
    <Drawer open={!!plan} onClose={() => setPlan(null)} title={plan ? (plan.would_send ? "Send to " + people(plan.would_send) + "?" : "Nobody to send to") : ""} sub={plan ? <span className={wrap}>{plan.subject}</span> : undefined} foot={<><Button variant="outline" onClick={() => setPlan(null)}>{plan && plan.would_send ? "Cancel" : "OK"}</Button>{plan && plan.would_send ? <Button onClick={send}>Send now</Button> : null}</>}>
      {plan ? <p className="text-[15px] leading-relaxed">{plan.would_send ? "This emails " + named(plan.kind, plan.report_date) + " to " + people(plan.would_send) + ", once each." : plan.opted_in ? "Everyone who is switched on already has " + named(plan.kind, plan.report_date) + "." : "Nobody is switched on yet. Switch people on under Who gets them."}{plan.would_send && plan.already ? " " + people(plan.already) + " already " + (plan.already === 1 ? "has" : "have") + " it and won't get it again." : ""}</p> : null}
    </Drawer>
  </Page>;
}
