import { Money } from "@/dunkin/pages/Money";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { R, boot, signOut, useS } from "@/dunkin/core";
import { Shell } from "@/dunkin/Shell";
import { SignIn, Splash } from "@/dunkin/SignIn";
import { Settings } from "@/dunkin/pages/Settings";
import { Emails } from "@/dunkin/pages/Emails";
import { Home } from "@/dunkin/pages/Home";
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
import { Data } from "@/dunkin/pages/Data";
import { Prices } from "@/dunkin/pages/Prices";
import { Delivery, qualitySlot } from "@/dunkin/pages/Delivery";
import { Reviews } from "@/dunkin/pages/Reviews";
import { FoodReviews } from "@/dunkin/reviews/parts";

const P: Record<string, React.ComponentType> = { today: Today, stores: Stores, dcp: Dcp, donuts: Donuts, items: Items, labor: Labor, schedule: Schedule, stock: Stock, orders: Orders, data: Data };
boot();
P.settings = Settings;
P.emails = Emails;
P.prices = Prices;
P.delivery = Delivery;
P.home = Home;
P.money = Money;
P.store = Store;
P.reviews = Reviews; qualitySlot.reviews = FoodReviews;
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
  const page = !/^#\/[a-z]/.test(location.hash) || !P[S.page] ? "home" : S.page, C = P[page];
  return <Shell page={page}><Guard key={page + (page === "stores" || page === "store" ? S.sub : "") + S.scope.type + S.scope.value}><C key={page + (page === "store" ? S.sub : "") + S.scope.type + S.scope.value} /></Guard></Shell>;
}
