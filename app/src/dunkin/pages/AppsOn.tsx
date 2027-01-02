// Sales > Delivery > Is it on (#/delivery/on): which stores aren't on DoorDash or Uber Eats, where a tablet looks switched off, and where the apps seem to start late or stop early.
// Worked out each morning at 8:29 from the registers (dunkin_app_watch). Nothing is read from the apps, and nothing is changed on them.
import * as React from "react";
import { Card, Fold, Insight, Seg, type Why } from "@/components/kit";
import { APP, clock, fresh, offBefore, one, only, perDay, todo, type Say, type Watch } from "@/dunkin/appwatch";
import { H, ids, md, mdY, money, num, set, useAsk, useS, wd, where } from "@/dunkin/core";
import { None, Oops, Ranked, Wait } from "@/dunkin/parts";
import { AddTodo } from "@/dunkin/storeactions";

const nm = (c: string) => H.by[c]?.short || c, city = (c: string) => (H.by[c] ? where(H.by[c]) : ""), s1 = (n: number, a = "store", b = "stores") => num(n) + " " + (n === 1 ? a : b), peek = (c: string) => set({ peek: c });
const Steps = ({ t }: { t: string[] }) => <ol className="flex flex-col gap-2">{t.map((x, i) => <li key={x} className="flex gap-3 text-[15px] leading-snug text-foreground"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-fu-track text-[13px] font-medium tabular-nums text-fu-body">{i + 1}</span><span className="min-w-0 pt-0.5">{x}</span></li>)}</ol>;
const List = ({ rows }: { rows: [code: string, right: string][] }) => <div>{rows.map(([c, r], i) => <button key={c + i} type="button" onClick={() => peek(c)} className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-border py-2 text-left first:border-t-0 hover:bg-accent"><span className="min-w-0"><span className="block text-[15px] font-medium leading-tight text-foreground">{nm(c)}</span><span className="block text-[13px] text-muted-foreground">{city(c)}</span></span><span className="shrink-0 text-right text-[14px] tabular-nums text-fu-body">{r}</span></button>)}</div>;
const Note = ({ children }: { children: React.ReactNode }) => <p className="text-[14px] leading-snug text-muted-foreground">{children}</p>;
const at = (d: string, h: number) => wd(d) + ", " + md(d) + ", " + clock(h);

function Thing({ x, w, made }: { x: Say; w: Watch; made: string }) {
  const n = x.codes.length, a = x.app ? APP[x.app] : "", few = x.k === "late" ? w.late : w.early;
  if (x.k === "off") { const D = w.dark.filter((d) => d.still && d.app === x.app); return <Insight icon="alert" tone="bad" t={a + " looks switched off"} sub={s1(n) + " with no orders when many should have come"} v={s1(n)}><div className="flex flex-col gap-4 pt-1">
    <Steps t={["Call the store now and ask if the " + a + " tablet is on and charged.", "Look the store up on " + a + " as a guest would. If it shows closed, switch it back on.", "If " + a + " itself closed the store, the tablet says why."]} />
    <List rows={D.map((d) => [d.code, "since " + at(d.from, d.h)])} /><Note>About {D.map((d) => num(d.missed)).join(" and ")} orders would have come in those hours. Seen from the registers, so it is known the next morning, not the same hour.</Note>
    <AddTodo code={x.codes} made={made} by={made} w={{ title: "Get " + a + " back on", role: "manager", why: "No " + a + " order came in for hours when many usually do. Check the tablet is on, then look the store up on the app." }} /></div></Insight>; }
  if (x.k === "none") { const L = w.not_on.filter((d) => d.app === x.app), u = Array.from(new Set(L.map((d) => one(d.usual)))), usd = L[0].usd; return <Insight icon="truck" t={"Get " + s1(n) + " on " + a} sub={"Not one " + a + " order rung up in " + num(Math.min(...L.map((d) => d.days))) + " or more days on file"} v={money(usd)} vsub="a year each"><div className="flex flex-col gap-4 pt-1">
    <Steps t={["Ask Dunkin' if there is a reason: the apps may not reach that address, or the store may have been left out.", "If there isn't one, ask them to add it.", "Watch this page. It clears by itself once orders come in."]} />
    <List rows={L.map((d) => [d.code, "stores like it: " + one(d.usual) + " a day"])} /><Note>{money(usd)} is what the middle store in the same state sells on {a} in a year{u.length > 1 ? ", at the first store listed" : ""}. It is sales before the app's fee, not profit, and some of those guests may already come in.</Note>
    <AddTodo code={x.codes} made={made} w={{ title: "Ask Dunkin' to add " + (n === 1 ? "this store" : "these stores") + " to " + a, role: "owner", why: "No " + a + " order has ever been rung up here. Stores like it get about " + u.join(" or ") + " a day." }} /></div></Insight>; }
  const late = x.k === "late"; return <Insight icon="clock" t={late ? "Switch the apps on at opening" : "Check the apps are on at 3 PM"} sub={late ? s1(n) + (n === 1 ? " opens" : " open") + " by 5 AM but " + (n === 1 ? "gets" : "get") + " few app orders before 7" : s1(n) + (n === 1 ? " gets" : " get") + " few app orders after 2 PM"} v="Free"><div className="flex flex-col gap-4 pt-1">
    <Steps t={late ? ["At 5:30 AM on a weekday, look the store up on DoorDash and Uber Eats as a guest would.", "If it shows closed, check the hours set on the app match the store's, then switch the tablet on at opening.", "If it was on, cross it off. The gap has some other cause."] : ["At 3 PM on a weekday, look the store up on DoorDash and Uber Eats as a guest would.", "If it shows closed, switch the tablet back on and leave it on until close.", "If it was on, cross it off. The gap has some other cause."]} />
    <List rows={few.map((f) => [f.code, one(f.n) + " a day, usual " + one(f.usual)])} /><Note>App orders {late ? "before 7 AM" : "from 2 to 6 PM"}, against stores in the same state with as many app orders in the whole day. We can't see from here whether a tablet was off.</Note>
    <AddTodo code={x.codes} made={made} w={{ title: late ? "Check DoorDash and Uber Eats are on at opening" : "Check DoorDash and Uber Eats are on at 3 PM", role: "manager", why: "App orders " + (late ? "before 7 AM" : "after 2 PM") + " are clearly lower here than at stores like it. Look the store up on the apps then. If it shows closed, switch the tablet on." }} /></div></Insight>;
}
const ABOUT = (w: Watch): Why[] => ["Worked out each morning from the registers, " + md(w.from) + " to " + mdY(w.to) + ". Nothing is read from the apps.",
  ["Not on an app", "No order from it on any day on file in the last four weeks, 14 days or more."],
  ["Switched off", "Open hours with no order, where about " + w.line + " would have come at that store's own pace. Fewer than that is often just luck. Run over October 25 to December 31, 2026 it found one real case and no false ones."],
  ["Slow stores take longer", "A store with four orders a day has to miss about three days before this can tell. At 15 a day it takes less than a day."],
  ["Starts late, stops early", "The gap is bigger than luck and shows in both halves of the days. It is a reason to look, not proof."]];
export function AppsOn() {
  useS(); const q = useAsk<Watch>("dunkin_app_watch", {}), full = q.d, here = ids().join(), [v, setV] = React.useState("DoorDash"), w = React.useMemo(() => (full && full.stores ? only(full, new Set(here.split(","))) : null), [full, here]);
  if (!full) return q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={320} /><Wait h={420} /></>;
  if (!w) return <Card title="Worked out tomorrow morning" sub="It is made each day at 8:29 AM Central" />;
  const T = todo(w), made = w.made_at.slice(0, 10), app = v === "DoorDash" ? "21" : "20", L = perDay(w, app), B = offBefore(w), N = fresh(w), on = w.stores.filter((s) => s[1] >= 14), all = on.filter((s) => s[2] > 0 && s[3] > 0).length;
  return <>
    <Card title="Do this" say={all === on.length ? "Every store is on both apps" : num(all) + " of " + num(on.length) + " stores are on both apps"} sub={T.length ? "Tap one for the stores and the steps" : undefined} info={ABOUT(w)} data-apps-on>
      {T.length ? <div>{T.map((x) => <Thing key={x.k + (x.app || "")} x={x} w={w} made={made} />)}</div> : <None icon="check" t="Nothing looks wrong" s={"No store went quiet on the apps, " + md(w.from) + " to " + md(w.to)} />}</Card>
    <Card title="App orders a day" sub={"Each store, its days on file in the four weeks to " + mdY(w.to)} right={<Seg o={["DoorDash", "Uber Eats"]} v={v} on={setV} />}>
      <Ranked key={v} word="stores" empty={"No " + v + " orders on file"} rows={L.map((r) => ({ k: r.code, name: nm(r.code), sub: city(r.code), t: one(r.v), v: r.v, store: r.code }))} /></Card>
    {B.length || N.length ? <Card title="Also on file"><div>
      {B.length ? <Fold l="Was off, and came back" n={B.length}>{<List rows={B.map((d) => [d.code, APP[d.app] + ", about " + num(d.missed) + " orders"])} />}<Note>{B.map((d) => nm(d.code) + ": " + at(d.from, d.h) + " to " + at(d.to, d.th + 1)).join(". ")}.</Note></Fold> : null}
      {N.length ? <Fold l="Too new to say" n={N.length}><p className="text-[15px] leading-snug text-fu-body">{N.map(nm).join(", ")}. Fewer than 14 days on file.</p></Fold> : null}</div></Card> : null}
  </>;
}
