// The gallery's first half: every picture docs/look.md lists, on numbers made up for this page. Nothing here is from a store. /kit.html, ?dark for the dark theme
import * as React from "react";
import { Columns, Trend } from "@/components/charts";
import { Card, Tag, Tile, Tiles } from "@/components/kit";
import { Against, Dumbbell, HeatSum, Share, Strips } from "@/components/look";
import { few, lead, moved, past } from "@/components/takeaway";
import { Move, Ranked } from "@/dunkin/parts";
import { k, num, p1, usd } from "@/lib/format";

const MADE = <Tag>Made-up numbers</Tag>, open = () => {}, DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const walk = (seed: number, n: number, at: number, wob: number, drift = 0) => { let s = seed; return Array.from({ length: n }, (_, i) => { s = (s * 9301 + 49297) % 233280; return Math.round((at + drift * i + (s / 233280 - 0.5) * wob + Math.sin(i / 2.4) * wob * 0.35) * 10) / 10; }); };
const STREETS = ["1 Example Ave", "22 Sample St", "303 Placeholder Rd", "4 Test Blvd", "515 Made-up Ln", "66 Pretend Pkwy", "7 Nowhere Ct", "88 Somewhere Dr", "909 Anyplace Way", "10 Mockup Plaza", "111 Dummy Ave", "12 Specimen St"];
const day = (i: number) => "Mar " + (i + 1), H = ({ t }: { t: string }) => <h3 className="-mb-2 mt-2 text-[14px] font-medium text-muted-foreground">{t}</h3>;
export function Look() {
  const labor = [22.4, 21.8, 22.9, 22.1, 21.6, 23.2, 26.8], sales = walk(7, 28, 5200, 900, 12), ly = walk(19, 28, 4800, 800, 6), lo = sales.map((v, i) => 4700 + i * 10 - 300), hi = lo.map((v) => v + 1100), food = [34.1, 31.2, 29.6, 28.4, 27.9, 27.1, 26.6, 26.2, 25.8, 25.1, 24.4, 23.8], hours = ["5 AM", "6 AM", "7 AM", "8 AM", "9 AM", "10 AM", "11 AM", "12 PM"], busy = [40, 92, 148, 171, 140, 96, 74, 66], box = (r: number, c: number) => (r === 2 && c === 1 ? null : Math.round(busy[r] * [0.9, 0.94, 0.97, 1, 1.18, 0.86, 0.68][c] + ((r * 7 + c * 13) % 9)));
  const trucks = [9100, 2400, 1500, 900, 800, 700, 650, 600].map((v, i) => ({ k: STREETS[i], v }));
  return <div data-look className="mx-auto flex max-w-[1240px] flex-col gap-4 bg-background p-4 text-foreground">
    <H t="Takeaway on a card, one line across, tiny lines with an end" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Labor by day" say={lead(labor.map((v, i) => ({ k: LONG[i], v })), (d) => "Labor ran highest on " + d.k, { pct: true })} tags={MADE} info={["Made up"]}><Columns name="Labor" fmt={p1} latest={false} usual={{ v: 22.4, n: "Usual" }} data={labor.map((v, i) => ({ l: DAYS[i], t: LONG[i], v }))} /></Card>
      <Card title="Labor by day, a near tie" say={lead(labor.slice(0, 6).map((v, i) => ({ k: LONG[i], v })), (d) => "Labor ran highest on " + d.k, { pct: true })} sub="No clear gap, so the plain title stays" tags={MADE}><Columns name="Labor" fmt={p1} latest={false} usual={{ v: 22.4, n: "Usual" }} data={labor.slice(0, 6).map((v, i) => ({ l: DAYS[i], t: LONG[i], v }))} /><div className="mt-4"><Tiles n={2}><Tile l="Net sales" v="$5,612" chg={<Move v={4.2} />} d="on last year" trend={sales.slice(-14)} trendL="Last 14 days" /><Tile l="Checks" v="548" chg={<Move v={-1.1} />} d="on last year" trend={ly.slice(-14)} trendL="Last 14 days" /></Tiles></div></Card>
    </div>
    <H t="Trend: names on the lines, a range, a stretch to point at" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Net sales by day" say={moved(sales.reduce((t, v) => t + v, 0), ly.reduce((t, v) => t + v, 0), (up) => "Sales are " + (up ? "up" : "down") + " on last year")} tags={MADE}><Trend named fmt={k} exact={usd} labels={sales.map((_, i) => day(i))} series={[{ n: "This year", v: sales }, { n: "Last year", v: ly, dash: true, color: "var(--fu-axis)" }]} span={{ a: 11, z: 13, t: "Snow" }} /></Card>
      <Card title="Net sales by day" tags={MADE}><Trend named fmt={k} exact={usd} labels={sales.map((_, i) => day(i))} band={{ n: "Normal range", lo, hi }} series={[{ n: "Sales", v: sales }]} /><Trend height={170} fmt={p1} labels={sales.map((_, i) => day(i))} usual={{ v: 23, n: "Usual" }} series={[{ n: "Labor", v: walk(5, 28, 23, 4) }]} /></Card>
    </div>
    <H t="Against: this next to usual, a target or last year" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Friday so far" tags={MADE}><Against own un="Usual Friday" rows={[{ k: "s", name: "Net sales", v: 5612, t: "$5,612", was: 5260, wt: "$5,260", run: open }, { k: "c", name: "Checks", v: 548, t: "548", was: 571, wt: "571", run: open }, { k: "d", name: "Donuts", v: 310, t: "310", was: null, wt: "" }]} /></Card>
      <Card title="Food cost" say={past([31.2, 26.4, 28].map((v) => ({ k: "", v })), 28, (n, of) => n + " of " + of + " stores is over the 28% line")} tags={MADE}><Against judge="down" un="28% line" rows={[{ k: "a", name: STREETS[0], v: 31.2, t: "31.2%", was: 28, wt: "" }, { k: "b", name: STREETS[1], v: 26.4, t: "26.4%", was: 28, wt: "" }, { k: "c", name: STREETS[2], v: 28, t: "28.0%", was: 28, wt: "" }]} /></Card>
    </div>
    <H t="Dumbbell: then to now, or the middle store to this one" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Average check by store" tags={MADE}><Dumbbell an="Last year" bn="This year" rows={STREETS.slice(0, 10).map((s, i) => { const a = 9.1 + ((i * 37) % 11) / 10, b = a + [0.62, 0.41, 0.3, 0.22, 0.02, -0.01, -0.12, -0.2, -0.35, -0.5][i]; return { k: s, name: s, a, b: i === 7 ? null : b, at: "$" + a.toFixed(2), bt: "$" + b.toFixed(2), run: open }; })} /></Card>
      <Card title="Labor against the middle store" tags={MADE}><Dumbbell judge="down" tol={0.5} an="Middle store" bn="This store" word="days" rows={LONG.map((d, i) => ({ k: d, name: d, a: 22.5, b: labor[i], at: "22.5%", bt: p1(labor[i]) }))} /></Card>
    </div>
    <H t="Ranked: named lines between the rows, and where to act" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Food cost by store" tags={MADE}><Ranked word="stores" max={40} lines={[{ at: 28, t: "28% line", act: "over the 28% line" }, { at: 26.85, t: "Middle store 26.9%" }]} rows={food.map((v, i) => ({ k: STREETS[i], name: STREETS[i], v, t: p1(v), run: open }))} /></Card>
      <Card title="Left over by store" say={few(trucks, (n, of) => (n === 1 ? "One store makes" : n + " of " + of + " stores make") + " up half of it")} tags={MADE}><Ranked word="stores" whole={{ n: "All stores" }} rows={trucks.map((r) => ({ k: r.k, name: r.k, v: r.v, t: usd(r.v) }))} /></Card>
    </div>
    <H t="Share: parts of a whole, names on the bar" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Where sales came from" tags={MADE}><Share label="Sales by channel" parts={[{ k: "Drive-thru", v: 61200, t: "$61K" }, { k: "Front counter", v: 22400, t: "$22K" }, { k: "Mobile order", v: 9100, t: "$9.1K" }, { k: "Delivery", v: 4300, t: "$4.3K" }, { k: "Kiosk", v: 1200, t: "$1.2K" }]} /></Card>
      <Card title="Where the donuts went" tags={MADE}><Share label="Donuts" hot="Left over" parts={[{ k: "Rung up", v: 412, t: "412" }, { k: "Left over", v: 131, t: "131" }, { k: "Not explained", v: 38, t: "38", rest: true }]} /></Card>
    </div>
    <H t="HeatSum: a grid with totals, its busiest box named" />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Checks by hour" tags={MADE}><HeatSum name="Checks" h={30} head={60} cols={DAYS} colL={LONG} rows={hours.map((h) => ({ k: h, l: h }))} v={box} fmt={num} onPick={open} /></Card>
      <Card title="Labor by weekday" tags={MADE}><HeatSum name="Of sales" most="Highest" totals={false} head={140} cols={DAYS.slice(0, 5)} colL={LONG} rows={STREETS.slice(0, 4).map((s) => ({ k: s, l: s }))} v={(r, c) => 20 + ((r * 5 + c * 3) % 9) * 0.8 + r * 0.31 + c * 0.13} fmt={p1} box={(v) => v.toFixed(0) + "%"} /></Card>
    </div>
    <H t="Strips: the same small picture for many stores" />
    <Card title="Sales by store, last 14 days" tags={MADE}><Strips name="Net sales" un="Usual day" fmt={usd} labels={Array.from({ length: 14 }, (_, i) => day(i))} rows={STREETS.map((s, i) => { const v: (number | null)[] = walk(i * 31 + 3, 14, 3000 + i * 260, 900); if (i === 3) v[5] = null; return { k: s, name: s, v, t: usd(v[13]!), usual: i === 4 ? null : 3050 + i * 250, sub: i === 4 ? "No usual yet" : undefined, run: open }; })} /></Card>
  </div>;
}
