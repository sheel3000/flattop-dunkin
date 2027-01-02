// Find money > Findings > Store by store: every store's moves, most dollars first. Reads dunkin_store_read(): see storeactions.tsx for the card each row opens.
import * as React from "react";
import { Card, Chips, Fold, Page } from "@/components/kit";
import { few } from "@/components/takeaway";
import { go, num, scoped, useAsk, useS } from "@/dunkin/core";
import { city, nm } from "@/dunkin/money/parts";
import { Oops, Ranked, Wait } from "@/dunkin/parts";
import { ABOUT } from "@/dunkin/storeactions";
import { K, VIEWS, line, nothing, rows, title, worth, type Ans, type View } from "@/dunkin/storeread";

const SUB: Record<View, string> = { Everything: "A year, low ends added up. The line under each store is where to start", "Order less": "A year, past what the middle store buys. Check portions and throwaways first", "Ask for more": "A year after food cost, if three hours came up to stores like it", People: "A year, the low end, after the sales you'd likely lose" };
const names = (L: string[]) => L.map(nm).join(", ");
export function ByStore() {
  useS(); const q = useAsk<Ans>("dunkin_store_read", {}), [v, setV] = React.useState<View>("Everything"), full = q.d, here = scoped().map((s) => s.code).join();
  const d = React.useMemo(() => { const keep = new Set(here.split(",")); return full && full.stores ? { ...full, stores: Object.fromEntries(Object.entries(full.stores).filter(([c]) => keep.has(c))) } : full; }, [full, here]);
  if (!d) return <Page title="Store by store">{q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={60} /><Wait h={520} /></>}</Page>;
  if (d.none || !d.stores) return <Page title="Store by store"><Card title="Worked out tomorrow morning" sub="It is made each day at 8:23 AM Central" /></Page>;
  const n = Object.keys(d.stores).length, R = rows(d, v), none = nothing(d), why = (k: string) => Object.entries(d.stores).filter(([, s]) => s.why === k).map(([c]) => c), pay = why("clock"), broke = why("broke"), ot = why("overtime");
  const say = few(R.map((r) => ({ k: r.code, v: r.usd })), (a, of) => a + " of " + of + " stores hold half of it");
  return <Page title="Store by store" sub={"Something to do at " + num(rows(d, "Everything").length) + " of " + num(n) + " stores. Tap one for the steps"} info={ABOUT(d)}>
    <Card title={v === "Everything" ? "Where the most dollars are" : v === "People" ? "Trim hours, or spread the overtime" : v} say={say} sub={SUB[v]} data-view={v}>
      <div className="mb-3"><Chips label="Which moves" o={[...VIEWS]} v={v} on={(x) => setV(x as View)} n={(x) => rows(d, x as View).length} /></div>
      <Ranked key={v} word="stores" empty="Nothing clear here" rows={R.map((r) => ({ k: r.code, name: nm(r.code), sub: city(r.code) + ". " + title(r.first) + (v === "Everything" && r.n > 1 ? ", and " + (r.n - 1) + " more" : ""), t: r.n === 1 && v !== "Everything" ? worth(r.first)[0] : K(r.usd), v: r.usd, more: [["Start with", line(r.first)]], run: () => go("store", r.code) }))} /></Card>
    <Card title="Where we'd wait, or leave it alone"><div>
      {pay.length ? <Fold l="Hours wait for payroll" n={pay.length}><p className="text-[15px] leading-snug text-fu-body">{names(pay)}. A manager clock runs around the clock there. Payroll has to say what it is first.</p></Fold> : null}
      {broke.length ? <Fold l="Hours wait until we know why sales fell" n={broke.length}><p className="text-[15px] leading-snug text-fu-body">{names(broke)}.</p></Fold> : null}
      {ot.length ? <Fold l="Ask who works past 40 hours" n={ot.length}><p className="text-[15px] leading-snug text-fu-body">{names(ot)}. Overtime runs high, and labor is over stores like them, but not for long enough to say trim.</p></Fold> : null}
      <Fold l="Nothing clear to change" n={none.length}><p className="text-[15px] leading-snug text-fu-body">{none.length ? names(none) + ". Some are new or open 24 hours, or their stock isn't on file, so there is less to hold them against." : "Every store has something."}</p></Fold></div></Card>
  </Page>;
}
