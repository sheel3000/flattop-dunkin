// What to fix, from a store's Google reviews: <StoreReviewActs code={id} /> on a store's page and on its reviews. One read, dunkin_review_acts(), worked out at 8:26 each morning by counting. The words are in acts.ts, every store is in
// pages/ReviewFix.tsx. The reviews themselves are asked for only when someone opens them, by the function the reviews pages already use, and show only in the browser of the person signed in.
// Nobody is named, counted or ranked. Complaints are about a store and a time of day; a name shows only inside the guest's own words.
import * as React from "react";
import { Button } from "@/components/ui/button-clean";
import { Icon, type IconName } from "@/components/ui/icons";
import { Card, Fold, Insight, See, Seg, Tag, type Why } from "@/components/kit";
import { go, num, useAsk } from "@/dunkin/core";
import { None, Oops, Wait } from "@/dunkin/parts";
import { AddTodo, Quiet } from "@/dunkin/storeactions";
import { Review, clock, type Rev } from "@/dunkin/reviews/parts";
import { DO, FAIR, FEW, MOVE, SAYS, ST, addDay, against, clears, counted, daysTo, headline, highOf, lowOf, lower, md, monthSay, readFirst, singles, standing, task, together, weekActs, weekLine, weekSay, writtenOn, type Act, type Ans, type SActs, type Said } from "@/dunkin/reviews/acts";

export const ICON: Record<string, IconName> = { people: "user", wait: "clock", order: "invoice", food: "chef-hat", drink: "thermometer", out: "layers", money: "wallet", app: "credit-card", clean: "sparkle", hours: "store" };
const TALL = (innerWidth < 640 ? { "--h": "44px" } : {}) as React.CSSProperties;
export const ABOUT = (d: Ans): Why[] => ["Complaints are Google reviews with 1 or 2 stars, sorted into topics by plain word rules. The Topics page counts 3 stars too, so its numbers can be a little higher. One review can be in two topics.",
  ["When it makes the list", "Two complaints about the same thing in 30 days, or one in 30 days and three in four months. One complaint alone is not a pattern."],
  ["Worse or better", "Its own month against the 3 months before: at least one and a half complaints away from its usual month, and half as many again. Anything less is no clear change."],
  ["Small numbers", "Most stores get one or two reviews a month, so luck plays a part, and a store picked for a bad month often has a better one next by itself."],
  ["Who reads what", "We only count. No outside AI reads a review, nothing is sent to anyone, and nobody who works here is counted or ranked."],
  ["Made", "Each morning at 8:26 AM Central, from the days to " + md(d.day) + ". Each store is read every third day, so the newest days can still fill in."]];

type Found = { total: number; rows: Rev[] };
/** The reviews themselves, asked for when opened. says: which ones point at somebody, those first */
function Read({ code, topic, from, to, says }: { code: string; topic: string; from: string; to: string; says?: Said[] }) {
  const q = useAsk<Found>("dunkin_review_list_days", { p_from: from, p_to: to, p_codes: [code], p_stars: [1, 2], p_topic: topic, p_state: "all", p_limit: 20 }), d = q.d;
  if (!d) return q.err ? <None icon="alert" t={q.err} again={q.again} /> : <div role="status" aria-label="Loading" className="h-[160px] animate-pulse rounded-lg bg-fu-track-soft" />;
  const at = new Map(readFirst(says || []).map((s, i) => [s.id, { i, s }])), L = d.rows.slice().sort((a, b) => (at.get(a.id)?.i ?? 99) - (at.get(b.id)?.i ?? 99));
  return L.length ? <div className="flex flex-col">{L.map((r) => { const s = at.get(r.id)?.s.says; return <div key={r.id} className="border-t border-border pt-3 first:border-t-0 first:pt-1">{s ? <Tag icon="user">{SAYS[s]}</Tag> : null}<ul><Review r={r} store={false} /></ul></div>; })}</div> : <None t="Nothing there any more" />;
}
export const Steps = ({ L }: { L: string[] }) => <ol className="flex flex-col gap-2">{L.map((t, i) => <li key={t} className="flex gap-3 text-[15px] leading-snug text-foreground"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-fu-track text-[13px] font-medium tabular-nums text-fu-body">{i + 1}</span><span className="min-w-0 pt-0.5">{t}</span></li>)}</ol>;
/** One complaint: what, how many, which way. A tap opens the steps, the reviews and the button */
function Fix({ code, a, s, d, week }: { code: string; a: Act; s: SActs; d: Ans; week?: boolean }) {
  const n = week ? a.c7 : a.c, from = addDay(d.day, week ? -6 : -29);
  return <div data-fix={a.k} className="border-t border-border first:border-t-0"><Insight icon={ICON[a.k] || "star"} t={lowOf(a.k)} sub={week ? weekLine(a) : against(a, d.mid[a.k] || 0)} tag={week || !a.st ? undefined : ST[a.st]} tone={!week && a.st === "worse" ? "bad" : undefined} v={num(n)} vsub={"of " + num(week ? s.n7 : s.n30) + ((week ? s.n7 : s.n30) === 1 ? " review" : " reviews")}>
    <div className="flex flex-col gap-4 pt-1">
      <div><p className="mb-2 text-[15px] font-medium text-foreground">{a.clear ? "What to do this week" : "If it comes up again"}</p><Steps L={DO[a.k].steps} /></div>
      {week ? null : <p className="text-[14px] leading-snug text-muted-foreground">{a.clear ? standing(a, d.of) : "One complaint is not a pattern. Read it, and leave it at that unless another comes."}</p>}
      {a.k === "people" && s.talk && !week ? <p className="text-[14px] leading-snug text-muted-foreground">The reviews are below, under Who to talk to.</p> : <Fold l={n === 1 ? "Read the review" : "Read the " + n + " reviews"}><Read code={code} topic={a.k} from={from} to={d.day} says={a.k === "people" ? s.talk?.rows || s.said : undefined} /></Fold>}
      {a.clear ? <div><AddTodo code={code} w={task(a, s, d.day)} made={d.day} /></div> : null}</div></Insight></div>;
}
/** Complaints about people pile up: when they were written, what they say, who was on, and how to be fair about it */
function Talk({ code, t, d }: { code: string; t: NonNullable<SActs["talk"]>; d: Ans }) {
  const say = together(t.rows), named = t.rows.filter((r) => r.says).length, L = t.rows.slice().sort((a, b) => b.at.localeCompare(a.at));
  return <section data-talk aria-label="Who to talk to" className="mt-4 border-t border-border pt-4">
    <h3 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">Who to talk to</h3>
    <p className="mt-1 text-[15px] leading-snug text-fu-body">Start with the whole shift. {t.n} {t.n === 1 ? "guest" : "guests"} complained about people in 30 days and {t.n90} in 3 months. The middle store had {d.mid_people[0] || "none"} in 30 days and {d.mid_people[1] || "none"} in 3 months.</p>
    <p className="mt-4 text-[14px] font-medium text-foreground">When they were written</p>
    <ul className="mt-1.5 flex flex-wrap gap-1.5">{L.map((r) => <li key={r.id}><Tag>{writtenOn(r.at)}</Tag></li>)}</ul>
    <p className="mt-2 text-[14px] leading-snug text-muted-foreground">{say ? say + " " : ""}Guests often write later than they visit, so ask about the shift before too.</p>
    <div className="mt-3"><Fold l={"Read " + (t.n === 1 ? "it" : "them") + (named ? ". " + named + (named === 1 ? " says" : " say") + " who or what job" : "")} n={t.n}><Read code={code} topic="people" from={addDay(d.day, -29)} to={d.day} says={t.rows} /></Fold>
      <div className="border-t border-border py-3">{d.sched?.length ? <div className="flex flex-wrap gap-2">{d.sched.map((w) => <Button key={w} size="lg" style={TALL} variant="secondary" onClick={() => go("schedule", code + "_" + w)}>See who was on, {md(w)} to {md(addDay(w, 6))}</Button>)}</div> : <p className="text-[15px] leading-snug text-fu-body">No schedule is saved here for those days. Look at the one you use to see who was on. <button type="button" className="min-h-11 font-medium text-foreground underline decoration-fu-line-strong underline-offset-4 sm:min-h-0" onClick={() => go("schedule", code + "_" + addDay(d.day, -new Date(d.day + "T12:00:00Z").getUTCDay()))}>Open the schedule</button></p>}</div></div>
    <div className="rounded-lg bg-fu-track px-3 py-2.5"><p className="text-[14px] font-medium text-foreground">Before you talk to anyone</p><ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-[14px] leading-snug text-fu-body">{FAIR.map((x) => <li key={x}>{x}</li>)}</ul></div>
  </section>;
}
/** What to fix, and who to talk to */
export function StoreReviewActs({ code, all = true }: { code: string; /** shows the way to every store */ all?: boolean }) {
  const q = useAsk<Ans>("dunkin_review_acts", { p_store: code }), d = q.d, s = d?.stores?.[code], [v, setV] = React.useState("This month"), week = v === "This week";
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={220} />;
  if (d.none || !d.allowed || !s) return null; // no Google listing: the reviews card says so
  const L = week ? weekActs(s) : clears(s), one = week ? [] : singles(s), few = week && s.n7 < FEW, back = week ? s.week : s.month, n = s.said?.filter((r) => r.says) || [];
  return <Card title="What to fix, from reviews" say={headline(s, week)} sub={daysTo(d.day, week ? 7 : 30) + ": " + counted(s, week)} right={<><Seg o={["This week", "This month"]} v={v} on={setV} />{all ? <See onClick={() => go("reviews", "fix")} label="What to fix at every store">Every store</See> : null}</>} info={ABOUT(d)} data-acts={code}><div>
    {few ? <Quiet icon="info" t={s.n7 ? "Too few to read anything into" : "Nothing came in"} s={s.n7 ? "A week needs " + FEW + " reviews or more to mean something. Read what came in, and work from the month." : "Work from the month's list."} /> : null}
    {L.map((a) => <Fix key={v + a.k} code={code} a={a} s={s} d={d} week={week} />)}
    {!week && !L.length ? <Quiet icon="check" t={s.acts.length ? "No complaint came twice this month" : s.l30 ? "They don't say what went wrong" : "No low stars in 30 days"} s={s.acts.length ? "One complaint is not a pattern. Read it, and look again next month." : s.l30 ? num(s.l30) + (s.l30 === 1 ? " low review" : " low reviews") + ", with no words or none our rules know." : s.n30 ? "Nothing to change." : "No reviews came in either."} /> : null}
    {back ? <Quiet icon={"since" in back ? (back.since ? "alert" : "check") : back.st === "worse" ? "trending-up" : back.st === "better" ? "check" : "minus"} t={(week ? "A week ago: " : "A month ago: ") + lower(lowOf(back.k))} s={"since" in back ? weekSay(back, s.n7) + "." : MOVE[back.st] + ": " + monthSay(back) + "."} /> : null}
    {s.praise && !week ? <Quiet icon="star" t={"What guests praise: " + lower(highOf(s.praise[0]))} s={"In " + s.praise[1] + " of " + s.g90 + " good reviews since " + md(addDay(d.day, -89)) + "." + (L.length ? " Start the talk with that." : "")} /> : !week && s.g90 ? <Quiet icon="star" t={num(s.g90) + (s.g90 === 1 ? " good review" : " good reviews") + " since " + md(addDay(d.day, -89))} s={"No one thing stands out in them." + (L.length ? " Start the talk there all the same." : "")} /> : null}
    {one.length ? <Fold l={one.length === 1 ? "A single complaint, not a pattern yet" : "Single complaints, not a pattern yet"} n={one.length}>{one.map((a) => <Fix key={a.k} code={code} a={a} s={s} d={d} />)}</Fold> : null}</div>
    {s.talk && !week ? <Talk code={code} t={s.talk} d={d} /> : n.length && !week ? <Fold l={SAYS[n.some((r) => r.says === "name") ? "name" : "job"]} n={n.length}><p className="mb-2 text-[14px] leading-snug text-muted-foreground">{FAIR[0]} {FAIR[1]}</p><Read code={code} topic="people" from={addDay(d.day, -29)} to={d.day} says={s.said} /></Fold> : null}</Card>;
}
