// Guests > Reviews > What to fix: every store with something clear in its reviews, worst first, and whether last week's and last month's first thing got better. Reads dunkin_review_acts(): see reviews/actparts.tsx for the card each row opens.
import * as React from "react";
import { Card, Chips, Fold, Insight, Page, Seg, Tag, Tile, Tiles } from "@/components/kit";
import { go, num, scoped, useAsk, useS } from "@/dunkin/core";
import { None, Oops, Ranked, Turn, Wait } from "@/dunkin/parts";
import { ABOUT, ICON } from "@/dunkin/reviews/actparts";
import { LOW, city, nm } from "@/dunkin/reviews/parts";
import { DO, MONTH, ST, WEEK, addDay, checks, daysTo, lowOf, md, rows, topicsIn, type Ans } from "@/dunkin/reviews/acts";

const names = (L: string[]) => L.map(nm).join(", "), PER = 10;
function Checked({ d }: { d: Ans }) {
  const [v, setV] = React.useState("Since last month"), week = v === "Since last week", [at, setAt] = React.useState(0), L = checks(d, week), T = week ? WEEK : MONTH, n = (t: string) => L.filter((x) => x.at === t).length, ago = addDay(d.day, week ? -7 : -30);
  const say = !L.length ? null : week ? (n(WEEK[0]) ? num(n(WEEK[0])) + " of " + num(L.length) + " stores got the same complaint again" : null) : num(n(MONTH[2])) + " of " + num(L.length) + " stores got better";
  return <Card title="Did it get better?" say={say} sub={"The first thing to fix on " + md(ago) + (week ? ", and what came in since" : ", then and now")} right={<Seg o={["Since last week", "Since last month"]} v={v} on={(x) => { setV(x); setAt(0); }} />} data-checks
    info={[week ? "Each store's first thing to fix a week ago, and the new complaints about that same thing in the 7 days since." : "Each store's first thing to fix a month ago: complaints about it in the 30 days to then, against the last 30. Better or worse means two complaints or more.", ["Read it with care", "A store is on this list because it had a bad month, so some get better by themselves. And no new complaint in a week is a good sign, not proof: most stores get no more than one review a week."], ["The record", d.kept_from && d.kept_from <= ago ? "What this page said that morning." : "The page began keeping its own record on " + (d.kept_from ? md(d.kept_from) : "its first morning") + ". Until that is old enough, this is worked out from the dates on the reviews, by the same rules."]]}>
    {L.length ? <><Tiles n={3}>{T.map((t) => <Tile key={t} l={t} v={num(n(t))} />)}</Tiles>
      <div className="mt-2">{L.slice(at * PER, (at + 1) * PER).map((x) => <Insight key={x.code} icon={ICON[x.k]} t={nm(x.code)} sub={lowOf(x.k) + ". " + x.say} tag={<Tag>{x.at}</Tag>} tone={x.bad ? "bad" : undefined} onClick={() => go("reviews", x.code)} />)}</div>
      {L.length > PER ? <Turn at={at} per={PER} n={L.length} on={setAt} className="mt-2" /> : null}</> : <None icon="check" t="No store had anything clear then" />}</Card>;
}
export function ReviewFix() {
  useS(); const q = useAsk<Ans>("dunkin_review_acts", {}), [v, setV] = React.useState("Everything"), full = q.d, here = scoped().map((s) => s.code).join();
  const d = React.useMemo(() => { const keep = new Set(here.split(",")); return full && full.stores ? { ...full, stores: Object.fromEntries(Object.entries(full.stores).filter(([c]) => keep.has(c))), left_out: (full.left_out || []).filter((c) => keep.has(c)) } : full; }, [full, here]);
  if (!d) return <Page title="What to fix">{q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={60} /><Wait h={520} /></>}</Page>;
  if (d.none || !d.stores) return <Page title="What to fix"><Card title="Worked out tomorrow morning" sub="It is made each day at 8:26 AM Central" /></Page>;
  const T = topicsIn(d), k = T.find((t) => DO[t.k].short === v)?.k || "", R = rows(d, k), N = Object.keys(d.stores).length, all = rows(d).length, E = Object.entries(d.stores), one = E.filter(([, s]) => s.acts.length && !s.acts.some((a) => a.clear)).map(([c]) => c), quiet = E.filter(([, s]) => !s.acts.length).map(([c]) => c), talk = E.filter(([, s]) => s.talk).sort((a, b) => b[1].talk!.n - a[1].talk!.n || b[1].talk!.n90 - a[1].talk!.n90);
  return <Page title="What to fix" sub={"From Google reviews, " + daysTo(d.day, 30) + ". Tap a store for the steps"} info={ABOUT(d)}>
    <Card title={k ? lowOf(k) : "Where to start"} say={num(k ? R.length : all) + " of " + num(N) + (k ? " stores have a clear problem with it" : " stores have something clear to fix")} sub={R.length ? (k ? DO[k].title + ". " : "") + num(R[0].a.c) + " of " + num(R[0].of) + ": that many of its reviews in 30 days complain about it. Was: the 30 days before" : undefined} data-view={k || "all"}>
      {T.length > 1 ? <div className="mb-3"><Chips label="About what" o={["Everything", ...T.map((t) => DO[t.k].short)]} v={k ? v : "Everything"} on={setV} n={(x) => (x === "Everything" ? all : T.find((t) => DO[t.k].short === x)!.n)} /></div> : null}
      <Ranked key={k} word="stores" color={LOW} empty="Nothing clear here" rows={R.map((r) => ({ k: r.code, name: nm(r.code), sub: k ? city(r.code) : DO[r.a.k].title, side: "was " + num(r.a.m), t: num(r.a.c) + " of " + num(r.of), v: r.a.c, more: [["About", lowOf(r.a.k) + (r.more ? ", and " + r.more + " more" : "")], ["In the 3 months before", num(r.a.p)], ["Against those", ST[r.a.st || "same"]]], run: () => go("reviews", r.code) }))} /></Card>
    {talk.length ? <Card title="Talk to the crew here" sub="Complaints about people pile up at these stores" info={["Three or more in 30 days, or five or more in 3 months, and above the middle store. If these complaints fell evenly on every store, one or two stores would get there by luck.", "It is about a store and a shift, never about one person. The store's page has the days, the reviews and how to go about it fairly."]}><div>{talk.map(([c, s]) => <Insight key={c} icon="user" t={nm(c)} sub={[city(c), s.talk!.n90 + " in 3 months"].filter(Boolean).join(". ")} v={num(s.talk!.n)} vsub="in 30 days" onClick={() => go("reviews", c)} />)}</div></Card> : null}
    <Checked d={d} />
    <Card title="Nothing clear to fix"><div>
      <Fold l="Single complaints, not a pattern yet" n={one.length}><p className="text-[15px] leading-snug text-fu-body">{one.length ? names(one) + "." : "None."}</p></Fold>
      <Fold l="No complaint with a clear reason in 30 days" n={quiet.length}><p className="text-[15px] leading-snug text-fu-body">{quiet.length ? names(quiet) + ". Many of these got one review or none, so that isn't the same as happy guests." : "None."}</p></Fold>
      {d.left_out?.length ? <Fold l="No Google reviews to read" n={d.left_out.length}><p className="text-[15px] leading-snug text-fu-body">{names(d.left_out)}. Closed, not open yet, or not listed on Google. Guests, Reviews, By store says which.</p></Fold> : null}</div></Card>
  </Page>;
}
