import { Badge } from "@/components/ui/badge";
import { Card, Page } from "@/components/kit";
import { R, num, useS } from "@/dunkin/core";
import { None, Stats } from "@/dunkin/parts";

export function Data() {
  useS(); const d = R.over!, feeds = d.feeds || [], ok = feeds.filter((f) => f.works).length, st = d.stores, states = st ? Object.entries(st.states || {}).map(([s, n]) => s + " " + n).join(", ") : "";
  const at = d.pulled ? new Date(d.pulled) : null;
  return <Page title="Data" sub="What each Crunchtime feed gives us. Read-only: nothing is ever changed in Crunchtime">
    <Stats items={[["Stores in Crunchtime", num(st?.all), states || undefined], ["Open stores", num(st?.active)], ["Feeds that work", feeds.length ? ok + " of " + feeds.length : "Not in"], ["Last read", at ? at.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Not in", at ? at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : undefined]]} />
    <Card title="What Crunchtime gives us" sub="Read-only. Nothing is ever changed in Crunchtime.">{feeds.length ? <div className="lg:columns-2 lg:gap-x-8">{feeds.map((f) => <div key={f.feed} className="break-inside-avoid border-b border-border py-3.5">
      <p className="flex items-start justify-between gap-3"><b className="text-[15px] font-medium text-foreground">{f.feed}</b>{f.works ? <Badge variant="success">Works</Badge> : <Badge>Not yet</Badge>}</p>
      {f.note ? <p className="mt-0.5 text-[14px] leading-snug text-muted-foreground">{f.note}</p> : null}
      {(f.fields || []).length ? <p className="mt-2 flex flex-wrap gap-1">{(f.fields || []).map((x) => <code key={x} className="rounded-md bg-fu-track px-1.5 py-0.5 font-fu-mono text-[12px] text-fu-body [overflow-wrap:anywhere]">{x}</code>)}</p> : null}</div>)}</div> : <None t="Nothing loaded yet." />}</Card>
  </Page>;
}
