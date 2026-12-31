import * as React from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/icon-button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AccountMenu } from "@/components/AccountMenu";
import { Drawer } from "@/components/kit";
import { cn } from "@/lib/utils";
import { R, S, dayName, dayShort, go, place, set, setDark, signOut, useS } from "@/dunkin/core";
import { StorePeek } from "@/dunkin/parts";

type P = { k: string; l: string; i: IconName };
export const NAV: P[] = [{ k: "sales", l: "Sales", i: "home" }, { k: "items", l: "Items", i: "chart-capsule" }, { k: "labor", l: "Labor", i: "clock" }, { k: "stock", l: "Stock", i: "layers" }, { k: "orders", l: "Orders", i: "truck" }];
const DATA: P = { k: "data", l: "Data", i: "folder" }, ALL = NAV.concat([DATA]), TABS = ["sales", "items", "labor", "orders"];
const Logo = ({ s = 28 }: { s?: number }) => <img src="./favicon.svg" alt="" width={s} height={s} className="rounded-[8px]" />;

function Find({ open: o, close }: { open: boolean; close: () => void }) {
  const [q, setQ] = React.useState(""), t = q.trim().toLowerCase(); React.useEffect(() => { if (o) setQ(""); }, [o]);
  const pages = ALL.filter((p) => !t || p.l.toLowerCase().includes(t)), stores = (R.over?.by_store || []).filter((s) => !t || (s.name + " " + place(s)).toLowerCase().includes(t)).slice(0, 7);
  const run = (f: () => void) => { close(); setTimeout(f, 60); };
  return <Dialog open={o} onOpenChange={(x) => { if (!x) close(); }}><DialogContent showCloseButton={false} className="top-[12vh] w-[min(560px,calc(100vw-24px))] translate-y-0 gap-0 p-0"><DialogTitle className="sr-only">Search</DialogTitle><DialogDescription className="sr-only">Find a store or a page</DialogDescription>
    <div className="flex items-center gap-3 border-b border-border px-4"><Icon name="search" size={20} className="text-muted-foreground" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { if (stores[0] && t) run(() => set({ peek: stores[0].name })); else if (pages[0]) run(() => go(pages[0].k)); } }} placeholder="Find a store or a page" className="h-14 min-w-0 flex-1 bg-transparent text-[17px] text-foreground outline-none placeholder:text-fu-faint" /></div>
    <div className="max-h-[56vh] overflow-y-auto p-2">{stores.length ? <p className="px-3 pb-1 pt-2 text-[13px] text-muted-foreground">Stores</p> : null}{stores.map((s) => <button key={s.code + s.name} type="button" onClick={() => run(() => set({ peek: s.name }))} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-1.5 text-left text-[15px] text-foreground hover:bg-accent"><Icon name="store" size={18} className="shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1">{s.name}</span><span className="shrink-0 text-[14px] text-muted-foreground">{place(s)}</span></button>)}
      {pages.length ? <p className="px-3 pb-1 pt-2 text-[13px] text-muted-foreground">Pages</p> : null}{pages.map((p) => <button key={p.k} type="button" onClick={() => run(() => go(p.k))} className="flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-[15px] text-foreground hover:bg-accent"><Icon name={p.i} size={18} className="text-muted-foreground" />{p.l}</button>)}
      {!stores.length && !pages.length ? <p className="px-3 py-8 text-center text-muted-foreground">Nothing matches that</p> : null}</div></DialogContent></Dialog>;
}
export function Shell({ page, children }: { page: string; children: React.ReactNode }) {
  useS(); const [find, setFind] = React.useState(false), [more, setMore] = React.useState(false), who = (R.user && R.user.email) || "?", day = R.over?.day;
  React.useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setFind(true); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  const item = (p: P) => { const on = page === p.k; return <button key={p.k} type="button" aria-current={on ? "page" : undefined} onClick={() => go(p.k)} className={cn("flex h-10 w-full shrink-0 items-center gap-3 rounded-md border px-2.5 text-[15px] font-medium [@media(max-height:800px)]:h-9 transition-colors", on ? S.dark ? "border-foreground bg-foreground text-card" : "border-input bg-card text-foreground shadow-fu-card" : "border-transparent text-muted-foreground hover:bg-fu-selected hover:text-fu-body")}><Icon name={p.i} size={18.5} /><span className="flex-1 text-left">{p.l}</span></button>; };
  const pg = ALL.find((p) => p.k === page), inMore = !TABS.includes(page), busy = R.busy > 0;
  return <div className="flex h-full bg-background pb-[calc(52px+env(safe-area-inset-bottom)+var(--nb))] lg:pb-[var(--nb)] print:pb-0">
    <aside className="no-print hidden w-[232px] shrink-0 flex-col gap-4 overflow-y-auto [@media(max-height:800px)]:gap-3.5 px-2.5 py-3.5 lg:flex">
      <button type="button" onClick={() => go("sales")} className="flex items-center gap-2.5 px-2 text-left"><Logo /><span className="min-w-0"><span className="block text-[17px] font-medium leading-tight tracking-[-0.02em] text-foreground">Flattop</span><span className="block text-[13px] leading-tight text-muted-foreground">for Dunkin' stores</span></span></button>
      <button type="button" onClick={() => setFind(true)} className="flex h-10 shrink-0 items-center gap-2.5 rounded-md border border-input bg-card px-2.5 text-[15px] [@media(max-height:800px)]:h-9 text-muted-foreground hover:bg-accent"><Icon name="search" size={18} />Search<kbd className="ml-auto font-sans text-[13px] text-fu-faint">⌘K</kbd></button>
      <div role="group" aria-label="Pages" className="flex flex-col gap-0.5">{NAV.map(item)}</div>
      <div className="mt-auto flex flex-col gap-0.5">{item(DATA)}<AccountMenu who={who} role="Signed in" dark={S.dark} onDark={() => setDark(!S.dark)} onSignOut={signOut} /></div>
    </aside>
    <div className="relative flex min-w-0 flex-1 flex-col lg:my-2 lg:mr-2 lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:bg-fu-sunken">
      <header className="no-print flex h-[60px] shrink-0 items-center gap-1.5 border-b border-border bg-card px-3 sm:gap-2 sm:px-6"><span className="ml-1 lg:hidden"><Logo s={30} /></span><span className="hidden text-[15px] text-muted-foreground lg:block">{pg ? pg.l : ""}</span>
        <span className="ml-1.5 min-w-0 truncate text-[15px] font-medium text-foreground lg:hidden" title="The day the sales are for">{dayShort(day)}</span><span className="flex-1" /><span className="hidden text-[15px] text-muted-foreground lg:block">{day ? "Sales day: " + dayName(day) : "No day loaded yet"}</span>
        <span className="lg:hidden"><IconButton icon="search" label="Search" onClick={() => setFind(true)} /></span><span className="-mr-2 lg:hidden"><AccountMenu small who={who} role="" dark={S.dark} onDark={() => setDark(!S.dark)} onSignOut={signOut} /></span></header>
      {busy ? <i role="status" aria-label="Loading" className="absolute inset-x-0 top-[59px] z-30 h-[2px] animate-pulse" style={{ background: "var(--fu-blue)" }} /> : null}
      <main id="main" className="min-h-0 flex-1 overflow-y-auto">{children}</main>
    </div>
    <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[calc(env(safe-area-inset-bottom)+var(--nb))] lg:hidden">{TABS.map((t) => { const p = ALL.find((x) => x.k === t)!; return <button key={t} type="button" aria-current={page === t ? "page" : undefined} onClick={() => go(t)} className={cn("flex h-[52px] flex-1 flex-col items-center justify-center text-[13px] font-medium leading-[17px]", page === t ? "text-foreground" : "text-fu-axis")}><Icon name={p.i} size={21} strokeWidth={page === t ? 2 : 1.5} />{p.l}</button>; })}
      <button type="button" onClick={() => setMore(true)} className={cn("flex h-[52px] flex-1 flex-col items-center justify-center text-[13px] font-medium leading-[17px]", inMore ? "text-foreground" : "text-fu-axis")}><Icon name="menu" size={21} />More</button></nav>
    <Drawer open={more} onClose={() => setMore(false)} title="More"><div className="-mx-2 grid grid-cols-2 gap-2">{ALL.filter((p) => !TABS.includes(p.k)).map((p) => <button key={p.k} type="button" onClick={() => { setMore(false); go(p.k); }} className="flex h-[76px] flex-col justify-between rounded-lg border border-border bg-card p-3 text-left text-[15px] font-medium text-foreground"><Icon name={p.i} size={21} className="text-muted-foreground" />{p.l}</button>)}<button type="button" onClick={() => setDark(!S.dark)} className="flex h-[76px] flex-col justify-between rounded-lg border border-border bg-card p-3 text-left text-[15px] font-medium text-foreground"><Icon name={S.dark ? "sun" : "moon"} size={21} className="text-muted-foreground" />{S.dark ? "Light mode" : "Dark mode"}</button></div></Drawer>
    <Find open={find} close={() => setFind(false)} /><StorePeek />
    <Drawer open={!!S.info} onClose={() => set({ info: null })} title={S.info?.t}><ul className="flex flex-col gap-4 text-[15px] leading-relaxed">{(S.info?.b || []).map((x) => <li key={x}>{x}</li>)}</ul></Drawer>
  </div>;
}
