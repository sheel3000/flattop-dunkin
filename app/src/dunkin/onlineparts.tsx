// What the app check and the Google check say, on other pages: a red line on Home only while an app looks switched off, and a card for one store under Selling. The full pages are pages/AppsOn.tsx and pages/GooglePage.tsx.
import * as React from "react";
import { Card, Insight, See } from "@/components/kit";
import { APP, clock, forStore as appsFor, offNow, only, type Watch } from "@/dunkin/appwatch";
import { H, go, ids, md, num, useAsk, useS, wd } from "@/dunkin/core";
import { forStore as googleFor, type GP } from "@/dunkin/googlepage";

/** Nothing at all unless a store went quiet on an app and hasn't come back */
export function AppsAlert() {
  useS(); const w = useAsk<Watch>("dunkin_app_watch", {}).d, L = w?.stores ? offNow(only(w, new Set(ids()))) : []; if (!L.length) return null;
  const a = L[0], name = H.by[a.code]?.short || a.code;
  return <Card data-apps-alert><Insight icon="alert" tone="bad" t={L.length === 1 ? APP[a.app] + " looks switched off at " + name : "Delivery apps look switched off at " + num(new Set(L.map((x) => x.code)).size) + " stores"} sub={L.length === 1 ? "No order since " + wd(a.from) + ", " + md(a.from) + ", " + clock(a.h) + ". About " + num(a.missed) + " would have come" : "Hours with no order when many should have come"} onClick={() => go("delivery", "on")} /></Card>;
}
/** One store: what is wrong on the delivery apps and on Google. Nothing when nothing is */
export function StoreOnline({ code }: { code: string }) {
  const w = useAsk<Watch>("dunkin_app_watch", {}).d, g = useAsk<GP>("dunkin_google_page", {}).d, A = w?.stores ? appsFor(w, code) : [], G = g?.pages ? googleFor(g, code) : []; if (!A.length && !G.length) return null;
  return <Card title="Can guests find it?" sub="On the delivery apps and on Google. Tap one for what to do" data-online={code} right={<See onClick={() => go("delivery", "on")} label="Every store: is it on the delivery apps">Every store</See>}><div>
    {A.map((x) => <Insight key={x.t} icon={x.bad ? "alert" : "truck"} tone={x.bad ? "bad" : undefined} t={x.t} sub={x.s} onClick={() => go("delivery", "on")} />)}{G.map((x) => <Insight key={x.t + x.s} icon="store" t={x.t} sub={x.s} onClick={() => go("reviews", "google")} />)}</div></Card>;
}
