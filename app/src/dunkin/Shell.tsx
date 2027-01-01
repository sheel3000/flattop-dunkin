import * as React from "react";
import { Icon } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/icon-button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AccountMenu } from "@/components/AccountMenu";
import { Drawer } from "@/components/kit";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/Calendar";
import { H, R, S, STATE, dayIn, gapLine, go, mdY, pickDay, scoped, set, setDark, signOut, states, useS, wd, where } from "@/dunkin/core";
import { StorePeek, Wait } from "@/dunkin/parts";
import { GROUPS, find as findPages, first, tabsOf, type Group } from "@/dunkin/nav";

/** Settings (accounts, emails, data) sits at the bottom of the sidebar. The first four fit the phone's bottom bar; the rest are in More there */
const MAIN = GROUPS.filter((g) => g.k !== "settings"), SETTINGS = GROUPS.find((g) => g.k === "settings")!, BAR = ["home", "today", "stores", "labor"];
const open = (g: Group) => go(...first(g));
/** Which pages read one day. The day sits in the top bar, on a phone where the logo is on other pages. On Today so far two cards follow it: sales by store and the kitchen screen times */
const byDay = (p: string) => p === "home" || p === "store" || p === "today" || (p === "stores" && S.sub !== "years" && S.sub !== "order") || p === "labor" || (p === "items" && (!S.sub || S.sub === "items" || S.sub === "offers")) || (p === "donuts" && S.sub === "day");
/** All stores, or one state. Every page then adds up only those stores */
function ViewAs({ className }: { className?: string }) {
  useS(); const o = states(); if (o.length < 2) return null;
  return <Select value={S.scope.type + "|" + (S.scope.value || "")} onValueChange={(v) => { const i = v.indexOf("|"), t = v.slice(0, i), x = v.slice(i + 1); set({ scope: { type: t as any, value: x || null }, peek: null }); if (S.page === "stores" && H.by[S.sub] && !scoped().some((q) => q.code === S.sub)) go("stores"); document.getElementById("main")?.scrollTo(0, 0); }}>
    <SelectTrigger aria-label="View as" className={className}><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]"><SelectItem value="all|">All stores</SelectItem>{o.map((x) => <SelectItem key={x} value={"state|" + x}>{STATE[x] || x}</SelectItem>)}</SelectContent></Select>;
}
/** Arrows, the day, and a month to pick from. Only days that are on file can be picked */
export function DayPick() { useS(); return H.LATEST ? <Calendar start v={S.day} min={H.FROM} max={H.LATEST} days={H.all} gap={gapLine()} on={(d, step) => (step ? pickDay(d) : set({ day: d }))} /> : null; }
const Logo = ({ s = 28 }: { s?: number }) => <img src="./favicon.svg" alt="" width={s} height={s} className="rounded-[8px]" />;

function Find({ open: o, close }: { open: boolean; close: () => void }) {
  const [q, setQ] = React.useState(""), t = q.trim().toLowerCase(); React.useEffect(() => { if (o) setQ(""); }, [o]);
  const pages = findPages(q).slice(0, t ? 8 : 20), stores = H.stores.filter((s) => !t || (s.name + " " + (s.city || "") + " " + (s.state || "") + " " + (STATE[s.state || ""] || "")).toLowerCase().includes(t)).slice(0, 7);
  const run = (f: () => void) => { close(); setTimeout(f, 60); };
  return <Dialog open={o} onOpenChange={(x) => { if (!x) close(); }}><DialogContent showCloseButton={false} className="top-[12vh] w-[min(560px,calc(100vw-24px))] translate-y-0 gap-0 p-0"><DialogTitle className="sr-only">Search</DialogTitle><DialogDescription className="sr-only">Find a store or a page</DialogDescription>
    <div className="flex items-center gap-3 border-b border-border px-4"><Icon name="search" size={20} className="text-muted-foreground" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { if (stores[0] && t && !pages[0]?.l.toLowerCase().startsWith(t)) run(() => set({ peek: stores[0].code })); else if (pages[0]) run(() => go(...pages[0].at)); } }} placeholder="Find a store or a page" className="h-14 min-w-0 flex-1 bg-transparent text-[17px] text-foreground outline-none placeholder:text-fu-faint" /></div>
    <div className="max-h-[56vh] overflow-y-auto p-2">{stores.length ? <p className="px-3 pb-1 pt-2 text-[13px] text-muted-foreground">Stores</p> : null}{stores.map((s) => <button key={s.code} type="button" onClick={() => run(() => set({ peek: s.code }))} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-1.5 text-left text-[15px] text-foreground hover:bg-accent"><Icon name="store" size={18} className="shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1">{s.short}</span><span className="shrink-0 text-[14px] text-muted-foreground">{where(s)}</span></button>)}
      {pages.length ? <p className="px-3 pb-1 pt-2 text-[13px] text-muted-foreground">Pages</p> : null}{pages.map((p) => <button key={p.in + p.l} type="button" onClick={() => run(() => go(...p.at))} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-1.5 text-left text-[15px] text-foreground hover:bg-accent"><Icon name={p.i} size={18} className="shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1">{p.l}</span>{p.in ? <span className="shrink-0 text-[14px] text-muted-foreground">{p.in}</span> : null}</button>)}
      {!stores.length && !pages.length ? <p className="px-3 py-8 text-center text-muted-foreground">Nothing matches that</p> : null}</div></DialogContent></Dialog>;
}
/** More, on a phone: what isn't in the bottom bar, under the same names as the sidebar, each tab one tap away */
function MoreList({ group, page, close }: { group: string; page: string; close: () => void }) {
  useS(); const row = "flex h-11 items-center whitespace-nowrap rounded-full border px-4 text-[15px] font-medium", idle = "border-border bg-card text-foreground";
  const lists = MAIN.filter((g) => !BAR.includes(g.k)).concat([{ ...MAIN.find((g) => g.k === "labor")!, tabs: MAIN.find((g) => g.k === "labor")!.tabs.filter((t) => t.parts[0].at[0] === "schedule") }, SETTINGS]);
  return <div className="-mx-1 flex flex-col gap-4">{lists.map((g) => { const tabs = tabsOf(g).filter((t) => !(t.parts.length === 1 && t.parts[0].own)); return <section key={g.k} aria-label={g.l}><h3 className="mb-1.5 flex items-center gap-2 text-[14px] font-medium text-muted-foreground"><Icon name={g.i} size={17} />{g.l}</h3>
    <div className="flex flex-wrap gap-1.5">{tabs.map((t) => { const on = group === g.k && t.parts.some((p) => p.at[0] === page && (p.at[1] === S.sub || !!p.also?.includes(S.sub))); return <button key={t.l} type="button" aria-current={on ? "page" : undefined} onClick={() => { close(); go(...t.parts[0].at); }} className={cn(row, on ? "border-foreground bg-foreground text-card" : idle)}>{t.l}</button>; })}{g.k === "settings" ? <button type="button" onClick={() => setDark(!S.dark)} className={cn(row, idle)}>{S.dark ? "Light mode" : "Dark mode"}</button> : null}</div></section>; })}</div>;
}
export function Shell({ page, group, children }: { page: string; /** the group that is lit */ group: string; children: React.ReactNode }) {
  useS(); const [find, setFind] = React.useState(false), [more, setMore] = React.useState(false), who = (R.user && R.user.email) || "?";
  React.useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setFind(true); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  const item = (p: Group) => { const on = group === p.k; return <button key={p.k} type="button" aria-current={on ? "page" : undefined} onClick={() => open(p)} className={cn("flex h-10 w-full shrink-0 items-center gap-3 rounded-md border px-2.5 text-[15px] font-medium [@media(max-height:800px)]:h-9 transition-colors", on ? S.dark ? "border-foreground bg-foreground text-card" : "border-input bg-card text-foreground shadow-fu-card" : "border-transparent text-muted-foreground hover:bg-fu-selected hover:text-fu-body")}><Icon name={p.i} size={18.5} /><span className="flex-1 text-left">{p.l}</span></button>; };
  const pg = GROUPS.find((p) => p.k === group), inMore = !BAR.includes(group), busy = R.busy > 0;
  return <div className="flex h-full bg-background pb-[calc(52px+env(safe-area-inset-bottom)+var(--nb))] lg:pb-[var(--nb)] print:pb-0">
    <aside className="no-print hidden w-[232px] shrink-0 flex-col gap-4 overflow-y-auto [@media(max-height:800px)]:gap-3.5 px-2.5 py-3.5 lg:flex">
      <button type="button" onClick={() => go("home")} className="flex items-center gap-2.5 px-2 text-left"><Logo /><span className="min-w-0"><span className="block text-[17px] font-medium leading-tight tracking-[-0.02em] text-foreground">Flattop</span><span className="block text-[13px] leading-tight text-muted-foreground">for Dunkin' stores</span></span></button>
      <button type="button" onClick={() => setFind(true)} className="flex h-10 shrink-0 items-center gap-2.5 rounded-md border border-input bg-card px-2.5 text-[15px] [@media(max-height:800px)]:h-9 text-muted-foreground hover:bg-accent"><Icon name="search" size={18} />Search<kbd className="ml-auto font-sans text-[13px] text-fu-faint">⌘K</kbd></button>
      <div role="group" aria-label="Pages" className="flex flex-col gap-0.5">{MAIN.map(item)}</div>
      <div className="mt-auto flex flex-col gap-0.5">{item(SETTINGS)}<AccountMenu who={who} role="Signed in" dark={S.dark} onDark={() => setDark(!S.dark)} onSignOut={signOut} /></div>
    </aside>
    <div className="relative flex min-w-0 flex-1 flex-col lg:my-2 lg:mr-2 lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:bg-fu-sunken">
      <header className="no-print flex h-[60px] shrink-0 items-center gap-1.5 border-b border-border bg-card px-3 sm:gap-2 sm:px-6">{byDay(page) && S.day ? <span className="shrink-0 lg:-ml-1"><DayPick /></span> : <><span className="ml-1 lg:hidden"><Logo s={30} /></span><span className="hidden text-[15px] text-muted-foreground lg:block">{pg ? pg.l : ""}</span></>}<span className="flex-1" />
        <span className="lg:hidden"><IconButton icon="search" label="Search" onClick={() => setFind(true)} /></span><ViewAs className={cn("min-w-0 max-w-[190px] max-lg:gap-1 max-lg:px-2.5 max-[23.4rem]:px-2 [&>span]:block [&>span]:truncate [&_[data-slot=select-icon]]:shrink-0", byDay(page) && S.day ? "max-[26rem]:[&_[data-slot=select-icon]]:hidden" : "max-[23.4rem]:[&_[data-slot=select-icon]]:hidden")} /><span className="-mr-2 lg:hidden"><AccountMenu small who={who} role="" dark={S.dark} onDark={() => setDark(!S.dark)} onSignOut={signOut} /></span></header>
      {busy ? <i role="status" aria-label="Loading" className="absolute inset-x-0 top-[59px] z-30 h-[2px] animate-pulse" style={{ background: "var(--fu-blue)" }} /> : null}
      {S.note ? <p role="status" className="no-print flex items-start justify-between gap-3 border-b border-border bg-fu-track px-4 py-2 text-[14px] leading-snug text-fu-body sm:px-6"><span>{S.note}</span><button type="button" aria-label="Close this note" onClick={() => set({ note: null })} className="-my-1 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"><Icon name="x" size={16} /></button></p> : null}
      <main id="main" className="min-h-0 flex-1 overflow-y-auto">{byDay(page) && !(page === "today" && (S.sub === "sofar" || S.sub === "counter")) && S.day && !dayIn(S.day) && R.dayWait === S.day ? <div role="status" aria-label={"Loading " + wd(S.day, "long") + ", " + mdY(S.day)} className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-4 pb-28 pt-5 sm:px-6 lg:pt-7"><p className="text-[15px] text-muted-foreground">Loading {wd(S.day, "long")}, {mdY(S.day)}</p><Wait h={62} /><Wait h={360} /></div> : children}</main>
    </div>
    <nav aria-label="Main" className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[calc(env(safe-area-inset-bottom)+var(--nb))] lg:hidden">{MAIN.filter((p) => BAR.includes(p.k)).sort((x, y) => BAR.indexOf(x.k) - BAR.indexOf(y.k)).map((p) => { const on = group === p.k; return <button key={p.k} type="button" aria-current={on ? "page" : undefined} onClick={() => open(p)} className={cn("flex h-[52px] flex-1 flex-col items-center justify-center text-[13px] font-medium leading-[17px]", on ? "text-foreground" : "text-fu-axis")}><Icon name={p.i} size={21} strokeWidth={on ? 2 : 1.5} />{p.l}</button>; })}
      <button type="button" onClick={() => setMore(true)} className={cn("flex h-[52px] flex-1 flex-col items-center justify-center text-[13px] font-medium leading-[17px]", inMore ? "text-foreground" : "text-fu-axis")}><Icon name="menu" size={21} />More</button></nav>
    <Drawer open={more} onClose={() => setMore(false)} title="More"><MoreList group={group} page={page} close={() => setMore(false)} /></Drawer>
    <Find open={find} close={() => setFind(false)} /><StorePeek />
    <Drawer open={!!S.info} onClose={() => set({ info: null })} title={S.info?.t}><ul data-info className="flex flex-col gap-4 text-[15px] leading-relaxed">{(S.info?.b || []).map((x, i) => <li key={i}>{typeof x === "string" ? x : <><b className="block font-medium text-foreground">{x[0]}</b>{x[1]}</>}</li>)}</ul></Drawer>
  </div>;
}
