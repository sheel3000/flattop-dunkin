import { Money } from "@/dunkin/pages/Money";
import { DRIVES, Drivers } from "@/dunkin/pages/Drivers";
import { SlowHours } from "@/dunkin/pages/SlowHours";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { H, R, S, boot, signOut, useS } from "@/dunkin/core";
import { placeOf, type At } from "@/dunkin/nav";
import { PlaceCtx, type Here } from "@/components/places";
import { Shell } from "@/dunkin/Shell";
import { Checked } from "@/dunkin/checkparts";
import { Toaster } from "@/components/ui/toaster-clean";
import { SignIn, Splash } from "@/dunkin/SignIn";
import { Settings } from "@/dunkin/pages/Settings";
import { Emails } from "@/dunkin/pages/Emails";
import { Home } from "@/dunkin/pages/Home";
import { Food } from "@/dunkin/pages/Food";
import { Store } from "@/dunkin/pages/Store";
import { Today } from "@/dunkin/pages/Today";
import { Stores } from "@/dunkin/pages/Stores";
import { Dcp } from "@/dunkin/pages/Dcp";
import { Donuts } from "@/dunkin/pages/Donuts";
import { Items } from "@/dunkin/pages/Items";
import { Labor } from "@/dunkin/pages/Labor";
import { Schedule } from "@/dunkin/pages/Schedule";
import { Stock } from "@/dunkin/pages/Stock";
import { Orders } from "@/dunkin/pages/Orders";
import { OrderGuide } from "@/dunkin/pages/OrderGuide";
import { Data } from "@/dunkin/pages/Data";
import { Use } from "@/dunkin/pages/Use";
import { ItemProfit } from "@/dunkin/pages/ItemProfit";
import { Prices } from "@/dunkin/pages/Prices";
import { Claims } from "@/dunkin/pages/Claims";
import { Delivery } from "@/dunkin/pages/Delivery";
import { qualitySlot } from "@/dunkin/pages/Quality";
import { Profit } from "@/dunkin/pages/Profit";
import { Reviews } from "@/dunkin/pages/Reviews";
import { FoodReviews } from "@/dunkin/reviews/parts";
import { GooglePage } from "@/dunkin/pages/GooglePage";
import { ReviewFix } from "@/dunkin/pages/ReviewFix";
import { Todo } from "@/dunkin/pages/Todo";
import { Goals } from "@/dunkin/pages/Goals";
import { Results } from "@/dunkin/pages/Results";
import { ByStore } from "@/dunkin/pages/ByStore";
import { Superstar } from "@/dunkin/pages/Superstar";

const P: Record<string, React.ComponentType> = { today: Today, stores: Stores, dcp: Dcp, donuts: Donuts, items: Items, labor: Labor, schedule: Schedule, stock: Stock, orders: Orders, data: Data };
boot();
P.settings = Settings;
P.emails = Emails;
P.prices = Prices;
P.claims = Claims;
P.use = Use;
/** Buying > Orders: what came (Orders) and what to order (OrderGuide), under one address */
P.orders = () => (S.sub === "guide" ? <OrderGuide /> : <Orders />);
P.itemprofit = ItemProfit;
P.delivery = Delivery;
/** Food cost kept the address it had as a tab of Home (#/home/food) when it moved to Buying */
P.home = () => (S.sub === "food" ? <Food /> : <Home />);
/** What drives sales sits in Find money, on a page of its own */
P.money = () => (S.sub === "slow" ? <SlowHours /> : DRIVES.includes(S.sub) ? <Drivers /> : <Money />);
P.profit = Profit;
P.store = Store;
P.todo = Todo;
P.goals = Goals;
P.results = Results;
P.bystore = ByStore;
/** The five areas of every store, who was told, and the messages (#/superstar/<store> is one store's plan, to print) */
P.superstar = Superstar;
P.reviews = () => (S.sub === "fix" ? <ReviewFix /> : S.sub === "google" ? <GooglePage /> : <Reviews />); qualitySlot.reviews = FoodReviews;
/** The page's group, its tabs and the parts of the open one. Nothing when the address names one store or one finding: that screen has its own title and its own way back */
function hereOf(page: string, sub: string): { k: string; here: Here | null } {
  const { g, tab, part } = placeOf(page, sub, page === "money" ? !!sub : !!H.by[sub]), is = (at: At, on: boolean) => ({ page: at[0], sub: at[1], on });
  return { k: g.k, here: tab && part ? { title: g.l, was: g.was, tab: tab.l, tabs: g.tabs.map((t) => ({ ...is((t === tab ? part : t.parts[0]).at, t === tab), l: t.l, also: (t === tab ? part : t.parts[0]).also })), parts: tab.parts.length > 1 ? tab.parts.map((p) => ({ ...is(p.at, p === part), l: p.l, also: p.also, own: p.own })) : [] } : null };
}
class Guard extends React.Component<{ children: React.ReactNode }, { e: any }> {
  state = { e: null as any };
  static getDerivedStateFromError(e: any) { return { e }; }
  render() { return this.state.e ? <div className="mx-auto flex max-w-[520px] flex-col items-start gap-4 px-6 py-20"><h1 className="text-[21px] font-medium text-foreground">This page couldn't be drawn</h1><p className="text-[15px]">The other pages still work. Try another page, or reload this one.</p><Button onClick={() => location.reload()}>Reload</Button><p className="text-[14px] text-muted-foreground">{String(this.state.e?.message || this.state.e)}</p></div> : this.props.children; }
}
export function App() {
  const S = useS();
  React.useLayoutEffect(() => { document.documentElement.dataset.theme = S.dark ? "dark" : "light"; }, [S.dark]);
  if (!R.ready) return <Splash />;
  if (!R.user) return <SignIn />;
  if (R.err && !R.over) return <Splash err={R.err} onOut={signOut} />;
  if (!R.over) return <Splash />;
  if (!R.over.allowed) return <Splash title="You're signed in" err="Your sign-in hasn't been added to this page yet. Tell Sheel, then reload." onOut={signOut} />;
  // Home is where the app opens: an address with no page in it, or a page that isn't one
  const page = !/^#\/[a-z]/.test(location.hash) || !P[S.page] ? "home" : S.page, C = P[page], { k, here } = hereOf(page, page === S.page ? S.sub : "");
  return <Shell page={page} group={k}><PlaceCtx.Provider value={here}><Checked page={page} sub={S.sub}><Guard key={page + (page === "stores" || page === "store" ? S.sub : "") + S.scope.type + S.scope.value}><C key={page + (page === "store" ? S.sub : "") + S.scope.type + S.scope.value} /></Guard></Checked></PlaceCtx.Provider><Toaster position={innerWidth < 640 ? "top-center" : "bottom-right"} /></Shell>;
}
