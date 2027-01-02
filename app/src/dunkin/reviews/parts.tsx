// What the Reviews pages share with Home and the store page: the stars, one review with its reply box, and the small cards.
//   <HomeReviews />            on Home
//   <StoreReviews code={id} /> on a store's page
//   <FoodReviews />            on Delivery, Food quality (App.tsx puts it in qualitySlot.reviews)
// Red is for one and two stars and for what is waiting, because those ask for something. Nothing else here is judged.
import * as React from "react";
import { OVER_WASH } from "@/components/charts";
import { Tips, shareOf } from "@/components/hover";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Card, Chips, See, Tag, Tile, Tiles } from "@/components/kit";
import { moved } from "@/components/takeaway";
import { inOn } from "@/dunkin/spans";
import { BLUE, ORANGE, YELLOW } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { H, db, fmtD, go, ids, md, num, useAsk, usePeriod } from "@/dunkin/core";
import { None, Ranked, Wait } from "@/dunkin/parts";
import { replyDraft } from "@/dunkin/reviews/drafts";
import { CAN_POST, googleLink } from "@/dunkin/reviews/google";
import { needs, rating, rowsFor, type Over } from "@/dunkin/reviews/model";
import { against, topicsIn, type RSpan, type Side } from "@/dunkin/reviews/span";
import { TOPICS, topicName } from "@/dunkin/reviews/topics";
import { WHY, next, stateName, waiting, type Act, type State } from "@/dunkin/reviews/work";

export const LOW = OVER_WASH, MID = "var(--fu-allowed)", HIGH = BLUE;
export const nm = (c: string) => H.by[c]?.short || c, city = (c: string) => [H.by[c]?.city, H.by[c]?.state].filter(Boolean).join(", ");
export const lowName = (k: string) => (k === "other" ? "Something else" : TOPICS.find((t) => t.k === k)?.low || k), highName = (k: string) => TOPICS.find((t) => t.k === k)?.high || k;
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
export const when = (iso: string) => { const d = dayOf(iso); return md(d) + (d.slice(0, 4) === new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }).slice(0, 4) ? "" : ", " + d.slice(0, 4)); };
export const clock = (iso: string) => md(dayOf(iso)) + ", " + new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
export const r1 = (v: number | null | undefined) => (v == null ? "–" : v.toFixed(1));
export const Stars = ({ n, size = 16 }: { n: number; size?: number }) => <span role="img" className="inline-flex gap-0.5" aria-label={n + (n === 1 ? " star" : " stars")}>{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" size={size} style={i <= n ? { color: n < 3 ? ORANGE : YELLOW, fill: n < 3 ? ORANGE : YELLOW } : { color: "var(--fu-line-strong)" }} />)}</span>;
/** One bar for a run of reviews: low, three, and four or five. The counts are written under it */
export function StarBar({ low, three, high, label }: { low: number; three: number; high: number; label?: string }) {
  const t = low + three + high, P = [["1 or 2 stars", low, LOW], ["3 stars", three, MID], ["4 or 5 stars", high, HIGH]] as const;
  if (!t) return <p className="text-[14px] text-muted-foreground">No reviews in that time</p>;
  return <Tips tabIndex={0} role="group" aria-label={(label ? label + ": " : "") + P.map((p) => p[1] + " with " + p[0]).join(", ")} get={(k) => { const p = P.find((x) => x[0] === k); return p ? { t: p[0], tv: num(p[1]), rows: [{ k: "Share", v: shareOf(p[1], t), c: p[2] }, { k: "All reviews", v: num(t) }] } : null; }}><span className="-my-2 flex gap-[3px]">{P.filter((p) => p[1]).map((p) => <span key={p[0]} data-i={p[0]} className="min-w-[4px] py-2" style={{ flexGrow: p[1], flexBasis: 0 }}><i data-b className="block h-3 rounded-[4px]" style={{ background: p[2] }} /></span>)}</span>
    <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted-foreground">{P.map((p) => <span key={p[0]} data-i={p[0]} data-key className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: p[2] }} /><b className="font-medium tabular-nums text-foreground">{num(p[1])}</b>{p[0]}</span>)}</span></Tips>;
}

// ---- one review
export type Rev = { id: string; code: string; stars: number; body: string | null; translated: boolean; at: string; who: string | null; link: string | null; photos: number | null; topics: string[]; reply: string | null; reply_at: string | null; reply_when: string | null; gone: string | null; state: State; by_google: boolean; note: string | null; draft: string | null; changed: string | null; by: string | null };
type Saved = { allowed?: boolean; saved?: boolean; why?: string; state?: State; note?: string | null; draft?: string | null; changed?: string | null; by?: string | null };
type Past = { rows: { at: string; was: string; state: string; changed: string[]; by: string }[] };
function History({ id }: { id: string }) { const q = useAsk<Past>("dunkin_review_history", { p_id: id }); return q.d ? <ul className="flex flex-col gap-1 text-[14px] text-muted-foreground">{q.d.rows.map((r) => <li key={r.at}>{clock(r.at)}, {r.by}: {r.changed.map((c) => (c === "state" ? stateName(r.was) + " to " + stateName(r.state).toLowerCase() : c === "note" ? "changed the note" : "changed the reply")).join(", ")}</li>)}</ul> : <p className="text-[14px] text-muted-foreground">{q.err || "Loading"}</p>; }
/** A button a thumb can hit on a phone, the usual size on a laptop */
const TALL = "h-11 px-4 sm:h-9 sm:px-3.5";
const box = "w-full resize-y rounded-md border border-input bg-fu-sunken p-3 text-[16px] leading-snug text-foreground outline-none focus:border-fu-faint sm:text-[15px]";
/** A review, and what we do about it. open: starts with the reply box showing. onChanged: the lists around it ask again */
export function Review({ r: r0, store = true, place, open: open0, onChanged }: { r: Rev; /** show which store */ store?: boolean; place?: string | null; open?: boolean; onChanged?: () => void }) {
  const [r, setR] = React.useState(r0), [open, setOpen] = React.useState(!!open0), [txt, setTxt] = React.useState(""), [note, setNote] = React.useState(r0.note || ""), [say, setSay] = React.useState(""), [bad, setBad] = React.useState(false), [busy, setBusy] = React.useState(false), [past, setPast] = React.useState(false), [went, setWent] = React.useState(false);
  React.useEffect(() => { setR(r0); setNote(r0.note || ""); }, [r0.id, r0.changed, r0.state]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (open && !txt) setTxt(r.draft || replyDraft(r)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const link = googleLink(r.link, place), id = "rv" + r.id.slice(-14), long = (r.body || "").length > 420, [full, setFull] = React.useState(false);
  const tell = (t: string, wrong = false) => { setSay(t); setBad(wrong); };
  async function save(act: Act, done: string, keep = true): Promise<boolean> {
    const to = next(r.state, act, txt, r.by_google); if (!to) return false; setBusy(true); tell("");
    let x: Saved | null = null; try { const { data, error } = await db.rpc("dunkin_review_save", { p_id: r.id, p_state: to, p_note: note, p_draft: keep ? txt : r.draft, p_seen: r.changed }); x = error ? null : (data as Saved); } catch { x = null; }
    setBusy(false); if (!x || x.allowed === false) { tell("That wasn't saved. Check your connection and try again.", true); return false; }
    if (!x.saved) { tell(WHY[x.why || ""] || WHY.state, true); if (x.why === "changed" && x.state) { setR({ ...r, state: x.state, note: x.note ?? null, draft: x.draft ?? null, changed: x.changed ?? null }); setTxt(x.draft || txt); setNote(x.note || ""); } return false; }
    setR({ ...r, state: x.state || to, note: x.note ?? null, draft: x.draft ?? null, changed: x.changed ?? r.changed, by: x.by || "you" }); tell(done); onChanged?.(); return true;
  }
  // the copy and the new tab both start inside the tap, or a browser may block them. The draft is saved after
  function copyOpen() { let ok: Promise<void>; try { ok = navigator.clipboard.writeText(txt); } catch { ok = Promise.reject(new Error("no clipboard")); } if (link) window.open(link, "_blank", "noopener"); ok.then(() => { setWent(true); save("save", "Copied. Paste it on Google, then mark it answered here."); }, () => { setWent(true); tell("Your browser blocked the copy. Select the words and copy them yourself.", true); }); }
  const done = !waiting(r.state), tags = r.topics.slice(0, 4);
  return <li data-review className="border-t border-border py-4 first:border-t-0 first:pt-1">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-muted-foreground"><Stars n={r.stars} />{store ? <button type="button" onClick={() => go("reviews", r.code)} className="-my-3 min-h-11 min-w-0 text-left font-medium text-foreground hover:underline">{nm(r.code)}</button> : null}<span>{when(r.at)}</span>{r.who ? <span className="min-w-0 [overflow-wrap:anywhere]">{r.who}</span> : null}{r.state === "new" && !r.gone && !r.by_google ? null : <span className="ml-auto inline-flex items-center gap-1.5 text-[14px]"><i className="size-2 rounded-full" style={{ background: r.gone ? "var(--fu-axis)" : r.state === "new" && r.stars < 3 ? ORANGE : r.state === "answered" ? "#18b170" : r.state === "drafted" ? BLUE : "var(--fu-line-strong)" }} />{r.gone ? "Gone from Google" : r.by_google ? "Answered on Google" : stateName(r.state)}</span>}</div>
    <p className={cn("mt-2 whitespace-pre-line text-[15px] leading-snug text-foreground [overflow-wrap:anywhere]", long && !full && "line-clamp-5")}>{r.body || <span className="text-muted-foreground">No words, only stars</span>}</p>
    {long ? <button type="button" onClick={() => setFull(!full)} className="h-11 text-[14px] font-medium text-muted-foreground hover:text-foreground">{full ? "Show less" : "Read it all"}</button> : null}
    {tags.length || r.photos || r.translated ? <p className="mt-2 flex flex-wrap gap-1.5">{tags.map((k) => <Tag key={k}>{topicName(k, r.stars)}</Tag>)}{r.photos ? <Tag icon="image">{r.photos + (r.photos === 1 ? " photo" : " photos")}</Tag> : null}{r.translated ? <Tag>Translated by Google</Tag> : null}</p> : null}
    {r.reply ? <div className="mt-3 rounded-lg bg-fu-track px-3 py-2.5 text-[14px] leading-snug text-fu-body"><b className="font-medium text-foreground">Our reply on Google</b>{r.reply_at ? ", " + when(r.reply_at) : r.reply_when ? ", " + r.reply_when : ""}<p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{r.reply}</p></div> : null}
    {r.note && !open ? <p className="mt-2 text-[14px] text-fu-body"><b className="font-medium text-foreground">Note:</b> {r.note}</p> : null}
    {r.gone || r.by_google ? null : !open ? <div className="mt-3 flex flex-wrap items-center gap-2"><Button size="sm" className={TALL} variant="outline" onClick={() => setOpen(true)}>{done ? "Open" : r.draft ? "Open the draft" : "Reply"}</Button>{done ? <Button size="sm" className={TALL} variant="ghost" disabled={busy} onClick={() => save("reopen", "Back on the list", false)}>Put back</Button> : <Button size="sm" className={TALL} variant="ghost" disabled={busy} onClick={() => save("no reply", "Marked as no reply needed", false)}>No reply needed</Button>}{say ? <span role="status" className={cn("text-[14px]", bad ? "text-fu-negative-text" : "text-muted-foreground")}>{say}</span> : null}</div>
      : <div className="mt-3 flex flex-col gap-3 rounded-xl border border-border p-3 sm:p-4">
        <div><label htmlFor={id} className="mb-1.5 flex items-center justify-between gap-3 text-[14px] text-muted-foreground"><span>A reply to start from. Change it so it sounds like you</span><span className="tabular-nums">{txt.length}</span></label><textarea id={id} rows={innerWidth < 640 ? 8 : 4} maxLength={4000} value={txt} onChange={(e) => setTxt(e.target.value)} className={box} /></div>
        <div><label htmlFor={id + "n"} className="mb-1.5 block text-[14px] text-muted-foreground">Note for your team, not for Google</label><input id={id + "n"} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={cn(box, "h-11 py-0")} /></div>
        <div className="flex flex-wrap items-center gap-2"><Button size="sm" className={TALL} disabled={!txt.trim() || busy} onClick={copyOpen}>{CAN_POST ? "Post reply" : link ? "Copy and open on Google" : "Copy reply"}</Button><Button size="sm" className={TALL} variant="outline" disabled={busy} onClick={() => save("save", "Saved")}>Save</Button>{r.state === "answered" ? null : <Button size="sm" className={TALL} variant={went ? "default" : "outline"} disabled={busy} onClick={() => save("answered", "Marked as answered")}>Mark answered</Button>}<Button size="sm" className={TALL} variant="ghost" onClick={() => { setOpen(false); tell(""); }}>Close</Button></div>
        {say ? <p role="status" className={cn("text-[14px]", bad ? "text-fu-negative-text" : "text-fu-body")}>{say}</p> : null}
        {r.changed ? <div><button type="button" aria-expanded={past} onClick={() => setPast(!past)} className="min-h-11 text-left text-[14px] text-muted-foreground hover:text-foreground">Last changed {clock(r.changed)}{r.by ? " by " + r.by : ""}</button>{past ? <History key={r.changed} id={r.id} /> : null}</div> : null}</div>}
  </li>;
}

// ---- the list, with its filters
type Answer = { total: number; counts: Record<string, number>; rows: Rev[] };
/** days: one of DAYS, or PICKED for the days in the top bar, which are then in span */
export type Want = { state: string; stars: string; topic: string; store: string; days: string; span?: { from: string; to: string } | null };
export const PICKED = "Days picked";
export const STARS = ["1 or 2", "3", "4 or 5", "Any"], DAYS: [string, number | null][] = [["30 days", 30], ["90 days", 90], ["1 year", 365], ["All on file", null]];
export const SHOW: [string, string][] = [["waiting", "To answer"], ["drafted", "Drafted"], ["answered", "Answered"], ["no reply", "No reply needed"], ["all", "All"], ["gone", "Gone from Google"]];
const starArg = (s: string) => (s === "1 or 2" ? [1, 2] : s === "3" ? [3] : s === "4 or 5" ? [4, 5] : null);
export const argsFor = (w: Want, codes: string[] | null, n: number) => ({ p_codes: w.store ? [w.store] : codes, p_stars: starArg(w.stars), p_topic: w.topic || null, p_state: w.state, p_days: DAYS.find((d) => d[0] === w.days)?.[1] ?? null, p_words: false, p_limit: n, p_offset: 0 });
const askFor = (w: Want, codes: string[] | null, n: number): [string, Record<string, any>] => (w.days === PICKED && w.span ? ["dunkin_review_list_days", { p_from: w.span.from, p_to: w.span.to, p_codes: w.store ? [w.store] : codes, p_stars: starArg(w.stars), p_topic: w.topic || null, p_state: w.state, p_limit: n }] : ["dunkin_review_list", argsFor(w, codes, n)]);
/** state chips with their counts, then the reviews. The filters around it belong to the page */
export function ReviewList({ want, codes, on, store = true, places, first = 10, word = "No review matches that" }: { want: Want; codes: string[] | null; on: (p: Partial<Want>) => void; store?: boolean; places: Record<string, string>; /** how many stand on the page before the rest are asked for */ first?: number; word?: string }) {
  const [n, setN] = React.useState(20), [few, setFew] = React.useState(true), key = JSON.stringify([want, codes]), q = useAsk<Answer>(...askFor(want, codes, n)), last = React.useRef<Answer | null>(null), was = React.useRef(key);
  if (was.current !== key) { was.current = key; if (n !== 20) setN(20); if (!few) setFew(true); } if (q.d) last.current = q.d; const d = q.d || last.current, c = d?.counts, count = (k: string) => (c ? (k === "waiting" ? c.new + c.drafted : c[k] || 0) : undefined);
  const shown = SHOW.filter(([k]) => k === want.state || k === "waiting" || k === "all" || (count(k) || 0) > 0);
  return <><div role="group" aria-label="Which ones" className="-mx-1 flex flex-wrap gap-1.5 px-1">{shown.map(([k, l]) => <button key={k} type="button" aria-pressed={want.state === k} onClick={() => on({ state: k })} className={cn("flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[14px] sm:h-9 sm:px-3 font-medium transition-colors", want.state === k ? "border-foreground bg-foreground text-card" : "border-input bg-card text-fu-body hover:bg-accent")}>{l}{count(k) == null ? null : <span className={cn("tabular-nums", want.state === k ? "opacity-70" : "text-muted-foreground")}>{num(count(k))}</span>}</button>)}</div>
    {!d ? q.err ? <None icon="alert" t={q.err} again={q.again} /> : <div role="status" aria-label="Loading" className="mt-4 h-[420px] animate-pulse rounded-lg bg-fu-track-soft" /> : <div aria-busy={!q.d} className={cn("mt-3 flex flex-1 flex-col", !q.d && "opacity-60")}>
      {d.rows.length ? <ul>{(few ? d.rows.slice(0, first) : d.rows).map((r) => <Review key={r.id} r={r} store={store} place={places[r.code]} onChanged={q.again} />)}</ul> : <None icon="check" t={want.state === "waiting" ? "Nothing waiting here" : word} />}
      {few && d.rows.length > first ? <button type="button" onClick={() => setFew(false)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">Show more of {num(d.total)}</button> : d.total > d.rows.length ? <button type="button" onClick={() => setN(Math.min(100, n + 20))} disabled={n >= 100} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground">{n >= 100 ? "Showing the newest 100 of " + num(d.total) + ". Narrow it with the filters" : "Show more of " + num(d.total)}</button> : null}</div>}</>;
}

// ---- the small cards
/** Home: Google's rating, what came in this month, what is waiting, and the three stores to look at first */
export function HomeReviews() {
  const q = useAsk<Over>("dunkin_reviews", { p_what: "overview" }), o = q.d; if (!o) return q.err ? null : <Wait h={240} />;
  const on = new Set(ids()), R = rowsFor(o, on), g = rating(o, on), low = R.reduce((t, r) => t + r.low30, 0), all = R.reduce((t, r) => t + r.n30, 0), L = needs(R, lowName);
  if (!g.stores) return <Card title="Google reviews"><None icon="clock" t="No reviews read yet" /></Card>;
  return <Card title="Google reviews" say={L.length ? num(L.length) + " of " + g.stores + (L.length === 1 ? " stores needs" : " stores need") + " a look" : null} sub={"Last 30 days, " + num(all) + " new"} right={<See onClick={() => go("reviews")} label="Open Google reviews">Open</See>} info={["Google's own rating for each store, weighted by how many reviews the store has.", ["Needs a look", "Three or more low reviews in 30 days, the same complaint three or more times in 90 days, or new reviews clearly lower than the half-year before."]]}>
    <Tiles n={2}><Tile l="Google rating" v={r1(g.avg)} d={num(g.stores) + " stores"} /><Tile l="1 or 2 stars" v={num(low)} d={all ? Math.round((100 * low) / all) + "% of new" : null} /></Tiles>
    {L.length ? <ul className="mt-2">{L.slice(0, 3).map((x) => <li key={x.row.code} className="border-t border-border first:border-t-0"><button type="button" onClick={() => go("reviews", x.row.code)} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-accent"><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{nm(x.row.code)}</b><span className="block text-[14px] leading-snug text-muted-foreground">{x.why[0]}</span></span><b className="text-[15px] font-medium tabular-nums text-foreground">{r1(x.row.rating)}</b><Icon name="chevron-right" size={17} className="shrink-0 text-fu-faint" /></button></li>)}</ul> : null}</Card>;
}
type One = { allowed: boolean; listed?: boolean; closed?: boolean | null; why?: string | null; read?: string | null; rating?: number | null; count?: number | null; stars?: number[] | null; low30?: number; n30?: number; topics?: [string, number][]; waiting?: number };
/** A store's page: its rating, half a year of stars, and what its low reviews are about */
export function StoreReviews({ code, onSettled }: { code: string; /** called once its read has answered or failed, so a page can keep to one read at a time */ onSettled?: () => void }) {
  const q = useAsk<One>("dunkin_reviews", { p_what: "store", p_store: code }), d = q.d, over = !!d || !!q.err; React.useEffect(() => { if (over) onSettled?.(); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return q.err ? null : <Wait h={200} />;
  if (!d.listed || d.closed || !d.read) return <Card title="Google reviews"><None icon="star" t={d.closed ? "Google says this store is permanently closed" : d.listed ? "Not read yet" : "No Google listing found for this store yet"} /></Card>;
  const s = d.stars || [0, 0, 0, 0, 0], n = s.reduce((a, b) => a + b, 0), avg = n ? s.reduce((t, x, i) => t + x * (i + 1), 0) / n : null;
  return <Card title="Google reviews" sub={"Read " + clock(d.read)} right={<See onClick={() => go("reviews", code)} label="Open this store's reviews">Read them</See>} info={["Google's rating is over every review the store ever had. New reviews are the last half-year, 182 days.", "Topics come from plain word rules on reviews of 1 to 3 stars."]}>
    <Tiles n={4}><Tile l="Google rating" v={r1(d.rating)} d={num(d.count) + " reviews"} /><Tile l="New reviews" v={n >= 5 ? r1(avg) : n ? "Too few" : "None"} d={n + " in half a year"} /><Tile l="Low, 30 days" v={num(d.low30)} d={"of " + num(d.n30)} bad={(d.low30 || 0) >= 3} /><Tile l="To answer" v={num(d.waiting)} d="3 stars or fewer, 90 days" /></Tiles>
    <div className="mt-4"><StarBar low={s[0] + s[1]} three={s[2]} high={s[3] + s[4]} label="Last half-year" /></div>
    {d.topics && d.topics.length ? <p className="mt-3 flex flex-wrap gap-1.5">{d.topics.map(([k, c]) => <Tag key={k}>{lowName(k) + ", " + c}</Tag>)}</p> : null}</Card>;
}
/** What guests wrote in the days picked, beside the days before and a year before. One answer holds all three */
export function useReviewSpan(/** one store only */ code = "") {
  const p = usePeriod(), q = useAsk<RSpan>("dunkin_reviews_span", { p_from: p.from, p_to: p.to, p_prev_from: p.prev.from, p_prev_to: p.prev.to, p_year_from: p.year.from, p_year_to: p.year.to }), d = q.d, on = new Set(code ? [code] : ids()), len = (a: string, z: string) => Math.round((Date.parse(z) - Date.parse(a)) / 864e5), [pick, setPick] = React.useState<Side>("prev");
  const short = { prev: len(p.prev.from, p.prev.to) < len(p.from, p.to), year: len(p.year.from, p.year.to) < len(p.from, p.to) }, has = { prev: !!d && !!against(d, on, "prev", short.prev), year: !!d && !!against(d, on, "year", short.year) }, side: Side | null = has[pick] ? pick : has.prev ? "prev" : has.year ? "year" : null;
  return { p, d, err: q.err, again: q.again, on, side, short: side ? short[side] : false, shorts: short, both: has.prev && has.year, setPick, vs: side ? p[side].label : "", cmp: d && side ? against(d, on, side, short[side]) : null };
}
/** Guests, Food quality signs: how often guests write that the food or the drink was wrong, and where. A review that says both is in both counts, so the two are never added */
export function FoodReviews() {
  const s = useReviewSpan(), d = s.d; if (!d) return s.err ? null : <Wait h={240} />;
  const T = topicsIn(d, s.on, "low", s.side, s.short), f = T.find((t) => t.k === "food"), k = T.find((t) => t.k === "drink"), L = f?.stores || [], dn = new Map((k?.stores || []).map((x) => [x.code, x.n]));
  return <Card title="What guests say about the food" say={s.cmp && f && Math.max(f.now, f.was) >= 10 ? moved(f.now, f.was, (b) => (b ? "More" : "Fewer") + " food complaints than " + inOn(s.vs)) : null} sub={"Google reviews of 1 to 3 stars, " + s.p.label} right={<See onClick={() => go("reviews", "topics")} label="Open what reviews are about">Open</See>} info={["Found by plain word rules in reviews of 1 to 3 stars: stale, cold, burnt or hard food, and drinks that were weak, too sweet or mostly ice.", s.cmp && ["Then", "The same " + num(s.cmp.stores) + " stores on matching days, " + s.vs + "."], "A review that says both is in both counts. Most guests never write a review, so this shows where to taste, not how often it goes wrong."]}>
    <Tiles n={2}>{([["Stale, cold or burnt food", f], ["Drink not right", k]] as const).map(([l, t]) => <Tile key={l} l={l} v={num(t?.n || 0)} d={s.cmp ? num(t?.was || 0) + " " + inOn(s.vs) : undefined} />)}</Tiles>
    {L.length ? <div className="mt-3"><Ranked word="stores" first={5} rows={L.map((x) => ({ k: x.code, name: nm(x.code), sub: city(x.code), side: dn.get(x.code) ? dn.get(x.code) + " on drinks" : undefined, t: num(x.n) + " on food", v: x.n, run: () => go("reviews", x.code) }))} /></div> : null}</Card>;
}
export { Chips, fmtD };
