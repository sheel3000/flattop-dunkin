// The small weather and holiday pieces the pages share: a line under the page's title, the days a comparison stands on, a store's week ahead, and what such days moved with.
// Each draws nothing until its answer is in, and nothing at all when the read fails: weather is context, never the page.
import * as React from "react";
import { BLUE } from "@/components/charts";
import { Tips } from "@/components/hover";
import { Card, Seg, Tag } from "@/components/kit";
import { Icon, type IconName } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { H, S, addD, codesArg, mdY, md, num, range, useAsk, useS, wd } from "@/dunkin/core";
import { None, Wait } from "@/dunkin/parts";
import { bigDays, cardWords, dayWords, degrees, iconOf, names, sky, span, type Effects, type WDay, type Weather, type WIcon } from "@/dunkin/weather";

const ICON: Record<WIcon, IconName> = { snow: "snow", rain: "rain", sun: "sun", cold: "thermometer", calendar: "calendar" };
const AHEAD = 7, SOURCE: [string, string] = ["Source", "NOAA's daily record from the nearest weather station, the Weather Service's own report for the newest days, and its forecast for the week ahead. Read once a day, about 4:30 AM."];
/** The five weeks to the day picked, and the week after it, for the stores in view. One read, shared by everything on the page */
export function useWeather(ok = true, code?: string): { by: Record<string, WDay>; d: Weather | null; err: string } {
  useS(); const { d, err } = useAsk<Weather>("dunkin_weather", ok && S.day ? { p_from: addD(S.day, -35), p_to: addD(S.day, AHEAD + 1), p_codes: code ? [code] : codesArg() } : null);
  return { by: React.useMemo(() => Object.fromEntries((d?.days || []).map((x) => [x.day, x])), [d]), d, err };
}
/** What a chart's card adds about a day: ": Snow, 4 in., at 31 stores", or nothing */
export const fact = (by: Record<string, WDay>, day: string) => { const w = cardWords(by[day]); return w ? ": " + w : ""; };
const when = (d: string) => wd(d) + ", " + md(d);

/** One line: what the day on screen was like, and the next days worth knowing about */
export function DayLine({ ok = true, bare }: { ok?: boolean; /** inside a card that names the day and the holidays itself: only the weather of the days ahead */ bare?: boolean }) {
  const { by, d } = useWeather(ok), x = by[S.day], latest = S.day === H.LATEST;
  if (!d || (!x && !latest)) return null;
  // a day ahead is worth a word when it has a name or weather at five stores or more. An offer that runs for days is named on its first
  const few = Math.min(5, x?.n || 1), now = dayWords(x), ran = new Set(names(x)), next: [string, WDay, string][] = [];
  if (latest) for (const q of range(addD(S.day, 1), AHEAD + 1).map((z) => by[z])) { if (!q) continue; const w = [bare || q.part === "near" ? "" : q.holiday, !bare && q.brand && !ran.has(q.brand) ? q.brand : "", (sky(q)?.n ?? 0) >= few ? sky(q)!.t : ""].filter(Boolean); if (q.brand) ran.add(q.brand); if (w.length && next.length < 3) next.push([q.day, q, w.join(". ")]); }
  if (!(now && !bare) && !next.length) return null;
  const row = (day: string, q: WDay | undefined, w: string, on: boolean) => <p key={day} className="flex min-w-0 items-start gap-2.5"><Icon name={ICON[bare && q ? sky(q)?.i || "sun" : iconOf(q)]} size={18} className={cn("mt-px shrink-0", on ? "text-muted-foreground" : "text-fu-faint")} /><span className="min-w-0"><span className={cn("text-foreground", on && "font-medium")}>{when(day)}</span> <span className={on ? "text-fu-body" : "text-muted-foreground"}>{w}</span></span></p>;
  if (bare) return <div data-weather-line className="mt-1.5 flex flex-col gap-1.5 text-[15px] leading-snug">{next.map(([day, q, w]) => row(day, q, w, false))}</div>;
  return <div data-weather-line className="flex flex-col gap-x-8 gap-y-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-[15px] leading-snug shadow-fu-card sm:px-5 lg:flex-row lg:flex-wrap">{now ? row(S.day, x, now, true) : null}{next.map(([day, q, w]) => row(day, q, w, false))}</div>;
}

/** Under "What changed": the days it is held against that were not ordinary ones (the day itself is in the line above). Said, never given as the cause */
export function DayReasons({ day, ok = true }: { day: string; ok?: boolean }) {
  const { by, d } = useWeather(ok), last = addD(day, -364), yq = useAsk<Weather>("dunkin_weather", ok && d ? { p_from: last, p_to: last, p_codes: codesArg() } : null), y = yq.d?.days?.[0];
  const L: [string, WDay | undefined][] = [[when(addD(day, -7)), by[addD(day, -7)]], [wd(last) + ", " + mdY(last), y]], on = L.filter(([, x]) => dayWords(x));
  if (!on.length) return null;
  return <div data-day-reasons className="mt-3 border-t border-border pt-3"><p className="text-[14px] text-muted-foreground">Held against</p><ul className="mt-1 grid gap-x-10 gap-y-1 text-[15px] leading-snug lg:grid-cols-2">{on.map(([l, x]) => <li key={l} className="flex min-w-0 items-start gap-2"><Icon name={ICON[iconOf(x)]} size={17} className="mt-0.5 shrink-0 text-fu-faint" /><span className="min-w-0"><span className="text-foreground">{l}</span> <span className="text-muted-foreground">{dayWords(x)}</span></span></li>)}</ul></div>;
}

/** A store's next seven days: high and low, rain or snow, and the holiday */
export function StoreWeather({ code, ok = true }: { code: string; ok?: boolean }) {
  const { d, by, err } = useWeather(ok, code), days = range(addD(S.day, 1), AHEAD).map((q) => by[q]).filter((q) => q && (q.hi != null || names(q).length));
  if (!ok || err) return null;
  if (!d) return <Wait h={170} />;
  if (!days.length) return null;
  const near = d.station, ahead = days.some((q) => q.ahead);
  return <Card data-store-weather title={ahead ? "The week ahead" : "The week after"} sub={md(days[0].day) + " to " + md(days[days.length - 1].day)} tags={ahead ? <Tag>Forecast</Tag> : undefined} info={[near && ["Where", near.name + ", " + num(near.miles) + " miles from the store."], SOURCE, ["Amounts", "Inches of rain or snow are forecast about three days out. After that only the chance is given."]]}>
    <ol className="grid gap-2 max-sm:divide-y max-sm:divide-border sm:grid-cols-7">{days.map((q) => { const s = sky(q), word = s ? s.t : q.ahead && (q.chance ?? 0) >= 20 ? q.chance + "% chance" : ""; return <li key={q.day} className="flex min-w-0 items-center gap-3 max-sm:py-1.5 sm:flex-col sm:items-start sm:gap-1 sm:rounded-[12px] sm:bg-fu-track sm:px-3 sm:py-2.5">
      <span className="w-[84px] shrink-0 text-[14px] text-muted-foreground sm:w-auto">{when(q.day)}</span><Icon name={ICON[s ? s.i : (q.chance ?? 0) >= 20 ? "rain" : "sun"]} size={20} className="shrink-0 text-fu-body" />
      <span className="whitespace-nowrap text-[17px] font-medium tabular-nums tracking-[-0.02em] text-foreground">{q.hi == null ? "" : degrees(q.hi)}{q.lo == null ? null : <span className="font-normal text-muted-foreground"> {degrees(q.lo)}</span>}</span>
      <span className="min-w-0 text-[13px] leading-snug text-fu-body max-sm:ml-auto max-sm:text-right">{[q.holiday || q.brand, word].filter(Boolean).join(". ")}</span></li>; })}</ol></Card>;
}

/** The same for one day, small: for a card that has its own number on each day */
export function WeatherOf({ d: q, name }: { d: WDay | undefined; /** the holiday, said even with no weather on file */ name?: string }) {
  if (!q) return name ? <span className="mt-1 block text-[13px] leading-snug text-fu-body">{name}</span> : null;
  const s = sky(q), word = s ? s.t : q.ahead && (q.chance ?? 0) >= 20 ? q.chance + "% chance" : "", t = [q.holiday || q.brand || name, word].filter(Boolean).join(". ");
  return <span data-weather-of className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] leading-snug text-fu-body">{q.hi == null ? null : <><Icon name={ICON[s ? s.i : (q.chance ?? 0) >= 20 ? "rain" : "sun"]} size={15} className="shrink-0" /><span className="tabular-nums">{degrees(q.hi)}{q.lo == null ? "" : " " + degrees(q.lo)}</span></>}{t ? <span className="min-w-0 sm:basis-full">{t}</span> : null}</span>;
}

type Bar = { k: string; l: string; s: string; v: number; lo: number; hi: number; n: string; faint?: boolean; before?: string | null };
const pct = (v: number) => (Math.abs(v) < 0.05 ? "0.0%" : (v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1) + "%");
/** Bars either side of a middle line, each with its range as a thin line. One blue for up, gray for down: shown, not judged */
function Moves({ L }: { L: Bar[] }) {
  const lo = Math.min(0, ...L.map((b) => b.lo)), hi = Math.max(0, ...L.map((b) => b.hi)), W = hi - lo || 1, x = (v: number) => ((v - lo) / W) * 100;
  return <Tips as="ol" get={(k) => { const b = L.find((q) => q.k === k); return b ? { t: b.l, tv: pct(b.v), rows: [{ k: "Range", v: pct(b.lo) + " to " + pct(b.hi) }], s: [b.n, b.before] } : null; }}>{L.map((b) => <li key={b.k} data-i={b.k} data-bar-row className="border-t border-border py-2.5 first:border-t-0"><span className="flex items-baseline justify-between gap-3 text-[15px]"><span className="min-w-0 text-foreground">{b.l}</span><b className={cn("shrink-0 font-medium tabular-nums", b.faint ? "text-muted-foreground" : "text-foreground")}>{b.faint ? "No clear change" : pct(b.v)}</b></span>
    <span className="relative mt-1.5 block h-2.5 rounded-full bg-fu-track-soft"><i data-b className="absolute inset-y-0 rounded-[4px]" style={{ left: x(Math.min(0, b.v)) + "%", width: Math.max(0.6, (Math.abs(b.v) / W) * 100) + "%", background: b.v < 0 ? "var(--fu-axis)" : BLUE, opacity: b.faint ? 0.45 : 1 }} /><i className="absolute top-1/2 h-px bg-foreground" style={{ left: x(b.lo) + "%", width: ((b.hi - b.lo) / W) * 100 + "%" }} /><i className="absolute inset-y-[-3px] w-px bg-fu-line-strong" style={{ left: x(0) + "%" }} /></span>
    <span className="mt-1 block text-[13px] text-muted-foreground">{b.s}</span></li>)}</Tips>;
}
/** Stores > Years: what weather and holidays moved with, at every store over the days on file */
export function WeatherEffects() {
  useS(); const { d, err } = useAsk<Effects>("dunkin_weather_effects", {}), [what, setWhat] = React.useState("Visits"), [all, setAll] = React.useState(false), v = what === "Visits" ? "visits" : "sales";
  if (!d) return err ? null : <Wait h={380} />;
  const W = (d.weather || []).filter((e) => e.k !== "plain"), big = bigDays(d.holidays || [], v), shown = all ? big : big.slice(0, 8), f = W[0];
  if (!W.length) return null;
  return <Card data-weather-effects title="Weather and holidays" sub="Against a store's usual day" tags={S.scope.type === "state" ? <Tag icon="store">All stores</Tag> : undefined} right={<Seg o={["Visits", "Sales"]} v={what} on={setWhat} />} info={[
      ["Moves with", "These are days that went together, not proof that one caused the other."], ["Usual day", "The middle one of the same weekday in the five weeks before and the five after, holidays left out. That takes weekday, season and trend out."],
      f ? ["On file", mdY(f.from_day) + " to " + mdY(f.to_day) + ", " + num(d.stores) + " stores. Visits are checks."] : "", ["The thin line", "For weather, where the true figure most likely sits, 19 times in 20, worked out over separate days because stores share their weather. For a holiday, the middle half of the stores."],
      ["Weather", "One kind a day, the biggest first. A store that hardly sold that day is left out, so a storm that shut stores reads lighter here than it was."], ["Holidays", "Only the ones that moved by 5% or more in the latest year. Stores that closed are left out."], SOURCE]}>
    <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
      <div className="min-w-0"><p className="text-[14px] text-muted-foreground">Weather. The thin line is the likely range</p><Moves L={W.map((e) => ({ k: e.k, l: e.name, v: e[v], lo: v === "visits" ? e.v_lo : e.s_lo, hi: v === "visits" ? e.v_hi : e.s_hi, s: num(e.days) + " separate days", n: num(e.store_days) + " store days", faint: v === "visits" ? !e.clear : e.s_lo < 0 && e.s_hi > 0 }))} /></div>
      <div className="min-w-0"><p className="text-[14px] text-muted-foreground">Holidays, latest year. The thin line is the middle half of the stores</p>{shown.length ? <Moves L={shown.map((h) => ({ k: h.day, l: h.name, v: h[v], lo: v === "visits" ? h.v_lo : h.sales, hi: v === "visits" ? h.v_hi : h.sales, s: mdY2(h.day) + (h.before ? ", and " + pct(h.before[v]) + " the year before" : "") + (h.shut > 9 ? ", " + h.shut + " stores shut" : ""), n: num(h.stores) + " stores" }))} /> : <None t="None moved by 5% or more" />}
        {big.length > 8 ? <button type="button" onClick={() => setAll(!all)} className="h-11 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + big.length}</button> : null}</div></div></Card>;
}
const mdY2 = (d: string) => md(d) + ", " + d.slice(0, 4);
