// Schedule: one store's week, built the way its manager already thinks about it (who is on, next to the transactions and sales he looks at),
// as a calendar he can tap and drag, a day by the hour, the sheet he types, and a page to print. Everything on screen is in app/src/dunkin/schedule/.
// What is saved has not changed since the first version: a store, a week, and rows of a name and seven texts, through dunkin_schedule_save.
// Names stay in the store's own rows and in this browser; they are never logged or sent anywhere else.
import * as React from "react";
import { Card, Page } from "@/components/kit";
import { IconButton } from "@/components/ui/icon-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { H, S, go, md, scoped, useS, where } from "@/dunkin/core";
import { None, Wait } from "@/dunkin/parts";
import { addDays, sunday } from "@/dunkin/schedule";
import { Planner } from "@/dunkin/schedule/Planner";
import { draftGet, have, lists, pullList, pullWeek, weeks, wk } from "@/dunkin/schedule/state";

const today = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const span = (w: string) => md(w) + " to " + md(addDays(w, 6));

export function Schedule() {
  useS(); const L = scoped().slice().sort((a, b) => a.short.localeCompare(b.short)), m = /^(.*?)(?:_(\d{4}-\d{2}-\d{2}))?$/.exec(S.sub || "") || [], now = sunday(today()), ahead = new Date(today() + "T12:00:00Z").getUTCDay() >= 4 ? addDays(now, 7) : now;
  let kept0 = ""; try { kept0 = localStorage.getItem("ft-sched-store") || ""; } catch { /* starts at the first store */ }
  const code = H.by[m[1] || ""] ? m[1] : H.by[kept0] && (L.some((s) => s.code === kept0) || !L.length) ? kept0 : L[0]?.code || "", store = H.by[code], week = m[2] && !isNaN(new Date(m[2] + "T12:00:00Z").getTime()) ? sunday(m[2]) : /* from Thursday on, the week to make is the next one */ ahead;
  React.useEffect(() => { if (code) { pullWeek(code, week); pullWeek(code, addDays(week, -7)); pullList(code); try { localStorage.setItem("ft-sched-store", code); } catch { /* only this visit */ } } });
  const cur = weeks.get(wk(code, week)), prev = weeks.get(wk(code, addDays(week, -7))), list = lists.get(code), saved = have(list) ? list : null, to = (c: string, w: string) => go("schedule", c + "_" + w);
  // last week's schedule as saved, or as it sits unsaved on this device when nothing is saved
  const before = React.useMemo(() => (have(prev) && prev.rows.length ? prev.rows : code ? draftGet(code, addDays(week, -7)) : null), [prev, code, week]);
  if (!store) return <Page title="Schedule"><Card><None t="No stores are on file yet." /></Card></Page>;
  const opts = Array.from(new Set([week, now, addDays(now, 7)].concat((saved || []).map((x) => x.week)))).sort().reverse(), label = (w: string) => span(w) + (w === now ? ", this week" : w === addDays(now, 7) ? ", next week" : "") + ((saved || []).some((x) => x.week === w) ? ", saved" : "");
  const stores = L.some((s) => s.code === code) ? L : [store].concat(L), waiting = !cur || cur === "wait" || !prev || prev === "wait";
  return <Page title="Schedule" sub={where(store)} info={["One store's week, Sunday to Saturday: " + store.short + ", Sunday " + md(week) + " to Saturday " + md(addDays(week, 6)) + (week === now ? ", this week" : week === addDays(now, 7) ? ", next week" : "") + "."]}
    right={<><Select value={code} onValueChange={(v) => to(v, week)}><SelectTrigger aria-label="Store" className="min-w-0 max-w-full sm:max-w-[260px] [&>span]:block [&>span]:truncate"><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{stores.map((s) => <SelectItem key={s.code} value={s.code}>{s.short}{s.city ? ", " + s.city : ""}</SelectItem>)}</SelectContent></Select>
      <span className="flex min-w-0 max-w-[calc(100vw-2rem)] items-center gap-1"><IconButton icon="chevron-right" label="The week before" className="shrink-0 [&_svg]:rotate-180" onClick={() => to(code, addDays(week, -7))} /><Select value={week} onValueChange={(v) => to(code, v)}><SelectTrigger aria-label="Week" className="min-w-0 [&>span]:block [&>span]:truncate"><SelectValue>{innerWidth < 640 ? label(week).replace(/, saved$/, "") : label(week)}</SelectValue></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{opts.map((w) => <SelectItem key={w} value={w}>{label(w)}</SelectItem>)}</SelectContent></Select><IconButton icon="chevron-right" label="The week after" className="shrink-0" onClick={() => to(code, addDays(week, 7))} /></span></>}>
    {waiting ? <><Wait h={44} /><Wait h={62} /><Wait h={360} /></> : <Planner key={wk(code, week)} store={store} week={week} got={have(cur) ? cur : null} before={before} />}
  </Page>;
}
