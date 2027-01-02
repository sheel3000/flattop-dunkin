// The two rows under a page's title: the tabs of its group, and the parts of the tab that is open. Which ones there are is decided in dunkin/nav.ts;
// App hands them down here, so a page never needs to know which group it sits in.
import * as React from "react";
import { host } from "@/lib/host";
import { cn } from "@/lib/utils";

/** l: words, page and sub: where it goes, own: only when the page itself offers it */
export type Spot = { l: string; page: string; sub: string; also?: string[]; own?: boolean; on: boolean };
export type Here = { /** the group's name, in place of the page's old one */ title: string; was: string[]; tab: string; tabs: Spot[]; parts: Spot[] };
export const PlaceCtx = React.createContext<Here | null>(null);
/** A small tag the app puts in every page's head: "Being checked" (dunkin/checkparts.tsx). Nothing when all is right */
export const CheckCtx = React.createContext<React.ReactNode>(null);

type Own = { k: string; l: string; n?: number };
/** One row that scrolls sideways when it has to, with a fade where there is more, and the current one in view */
function Line({ cur, label, className, children }: { cur: string; label: string; className?: string; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null), [more, setMore] = React.useState("");
  const look = () => { const e = ref.current; if (e) setMore((e.scrollLeft > 2 ? "l" : "") + (e.scrollLeft < e.scrollWidth - e.clientWidth - 2 ? "r" : "")); };
  React.useLayoutEffect(() => { const e = ref.current, on = e?.querySelector<HTMLElement>("[aria-current]"); if (e && on) e.scrollLeft = on.offsetLeft - (e.clientWidth - on.offsetWidth) / 2; look(); }, [cur]);
  React.useEffect(() => { const e = ref.current; if (!e) return; const o = new ResizeObserver(look); o.observe(e); return () => o.disconnect(); }, []);
  const mask = more ? "linear-gradient(to right, " + (more.includes("l") ? "transparent, #000 40px" : "#000 0") + ", " + (more.includes("r") ? "#000 calc(100% - 40px), transparent" : "#000 100%") + ")" : undefined;
  return <nav aria-label={label} className="-mx-4 min-w-0 sm:mx-0"><div ref={ref} data-row onScroll={look} className={cn("no-bar relative flex overflow-x-auto px-4 sm:px-0", className)} style={{ maskImage: mask, WebkitMaskImage: mask }}>{children}</div></nav>;
}
const Count = ({ n }: { n?: number }) => (n ? <span className="rounded-full bg-fu-accent-soft px-2 text-[13px] tabular-nums text-fu-accent-text">{n}</span> : null);
/** Tabs with a line under the one that is open */
export const TabLine = ({ items, label = "Sections" }: { items: { k: string; l: string; n?: number; on: boolean; run: () => void }[]; label?: string }) => <div className="relative after:absolute after:-inset-x-4 after:bottom-0 after:h-px after:bg-border sm:after:inset-x-0"><Line label={label} cur={items.find((t) => t.on)?.k ?? ""} className="gap-x-6 max-sm:gap-x-[18px] max-[23.4rem]:gap-x-[13px]">{items.map((t) => <button key={t.k} type="button" aria-current={t.on ? "page" : undefined} onClick={t.run} className={cn("relative z-10 flex h-12 shrink-0 items-center gap-2 whitespace-nowrap text-[15px] max-sm:gap-1.5 max-[23.4rem]:text-[14px] font-medium outline-offset-[-3px] transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full", t.on ? "text-foreground after:bg-foreground" : "text-muted-foreground hover:text-fu-body")}>{t.l}<Count n={t.n} /></button>)}</Line></div>;
/** The same address, whether it is written as the tab or as one of its other endings */
const same = (s: Spot, page: string, k: string) => s.page === page && (s.sub === k || !!s.also?.includes(k));
/** What goes under the title. own: the tabs the page has of its own, for their counts and for the ones only some people get */
export function Places({ here, page, own = [] }: { here: Here; page?: string; own?: Own[] }) {
  const mine = (s: Spot) => (page == null ? undefined : own.find((o) => same(s, page, o.k))), keep = (s: Spot) => !s.own || !!mine(s);
  const show = (s: Spot) => { const o = mine(s); return { k: s.page + "/" + s.sub, l: s.l, n: o?.n, on: s.on, run: () => host.go(s.page, s.sub) }; };
  const tabs = here.tabs.filter(keep).map(show), parts = here.parts.filter(keep);
  return <>{tabs.length > 1 ? <TabLine items={tabs} /> : null}{parts.length > 1 ? <nav aria-label={"Parts of " + here.tab} data-parts className={cn("no-print flex min-w-0 max-w-full self-start rounded-[10px] bg-fu-track p-[3px] max-sm:w-full", tabs.length > 1 && "-mt-1")}>{parts.map(show).map((p) => <button key={p.k} type="button" aria-current={p.on ? "true" : undefined} onClick={p.run} className={cn("flex h-9 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-4 text-[14px] font-medium transition-colors max-sm:flex-auto max-sm:px-1.5", p.on ? "bg-card text-foreground shadow-fu-card" : "text-muted-foreground hover:text-fu-body")}>{p.l}<Count n={p.n} /></button>)}</nav> : null}</>;
}
