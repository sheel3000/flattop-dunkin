// Where everything lives: the sidebar's groups, the tabs in each, and the parts of a tab. The one place that decides it.
// A page keeps its own address (#/orders, #/dcp/open, #/donuts/rung): a group only gathers addresses, so a link written before the grouping still lands right.
// To add a page or a tab: put its address under a tab here. Until it is, nothing leads to it, and app/test/nav.test.ts says so.
// No imports that run, so the checks (app/test/nav.test.ts) can read this file as it is.
import type { IconName } from "@/components/ui/icons";

/** A page and what follows it in the address: ["dcp", "open"] is #/dcp/open */
export type At = [page: string, sub: string];
/** One screen. also: other endings that open the same screen. own: shown only when the page itself offers it (an owner's list of people) */
export type Part = { l: string; at: At; also?: string[]; own?: boolean; /** other names to find it by */ words?: string };
export type Tab = { l: string; parts: Part[] };
/** was: the titles its pages had on their own. They give way to the group's name; a title that says more (a finding, a day picked, a store) stays */
export type Group = { k: string; l: string; i: IconName; tabs: Tab[]; was: string[] };

const one = (l: string, page: string, sub = "", words?: string): Tab => ({ l, parts: [{ l, at: [page, sub], words }] });
export const GROUPS: Group[] = [
  { k: "home", l: "Home", i: "home", was: ["Home"], tabs: [one("Overview", "home"), one("Next 7 days", "home", "ahead", "forecast expected sales ahead month lands"), one("Worth a look", "home", "worth", "attention unusual")] },
  { k: "todo", l: "To do", i: "check", was: ["To do", "Superstar", "Store by store"], tabs: [one("My list", "todo", "", "to do tasks reminders follow up needs me chase"),
    { l: "Store plans", parts: [{ l: "Every store", at: ["superstar", ""], words: "superstar stores plan five areas in shape labor sales reviews ordering waste score best worst" }, { l: "Most dollars", at: ["bystore", ""], words: "store by store what to do each store order less ask for more overtime trim hours monday actions" }] },
    { l: "Who's on it", parts: [{ l: "Store plans", at: ["superstar", "track"], words: "told answered done follow up escalate tracking" }, { l: "To-dos", at: ["todo", "stores"], words: "every store tasks late overdue who is on it follow ups" }] },
    one("The week", "todo", "week", "routine calendar what is due which day truck schedule order count payroll")] },
  { k: "today", l: "Today", i: "calendar", was: ["Today", "Items"], tabs: [one("The day", "today", "", "overview yesterday sales"), { l: "Today so far", parts: [{ l: "Sales", at: ["today", "sofar"], words: "live registers kitchen screen sales so far" }, { l: "Menu items", at: ["items", "menu"], words: "menu items today so far" }] }, one("The counter", "today", "counter", "drive-thru quarter-hour")] },
  { k: "money", l: "Find money", i: "sparkle", was: ["Find money"], tabs: [one("Findings", "money", "", "insights savings by finding"),
    { l: "Causes", parts: [{ l: "Menu prices", at: ["money", "check"], words: "what drives sales prices and visits drivers average check menu prices raise lost visits traffic" }, { l: "Drive-thru speed", at: ["money", "speed"], words: "what drives sales drivers slow waiting kitchen screen service time" }, { l: "Overnight", at: ["money", "overnight"], words: "what drives sales drivers open all night 24 hours midnight hours" }] },
    one("Slow hours", "money", "slow", "afternoon promos promotions marketing happy hour quiet 2 to 6 pm break even"), one("Questions", "money", "questions", "ask answers notes floating managers")] },
  { k: "profit", l: "Profit", i: "wallet", was: ["Profit", "By menu item", "Goals", "Results"], tabs: [
    { l: "By store", parts: [{ l: "Every store", at: ["profit", ""], words: "profit left after food and labor margin keep by store" }, { l: "Over time", at: ["profit", "time"], words: "profit month by month one store" }, { l: "Rent and fees", at: ["profit", "numbers"], words: "royalty ad fund rent payroll tax taxes fees" }] },
    { l: "By menu item", parts: [{ l: "Every item", at: ["itemprofit", ""], words: "profit margin recipe cost menu item what an item costs keeps latte sandwich donut" }, { l: "By store", at: ["itemprofit", "stores"], words: "who sells more stores same size sell more push item" }, { l: "Offers and prices", at: ["itemprofit", "prices"], words: "offers and prices below cost meal deal price rise since july sizes upsell extras oat milk" }] }, one("Goals", "goals", "", "targets budget month pace ahead behind sales labor food goal"), one("Results", "results", "", "did it work money back fixed on it moved proof outcome")] },
  { k: "stores", l: "Stores", i: "store", was: ["Stores", "Home"], tabs: [{ l: "Table", parts: [{ l: "Numbers", at: ["stores", ""], words: "table every store" }, { l: "Open hours", at: ["stores", "hours"], words: "hours open close opening closing times 24 hours overnight all night" }] }, one("Over time", "stores", "days"),
    { l: "Compare", parts: [{ l: "By topic", at: ["stores", "compare"], words: "compare highest lowest" }, { l: "Ranks", at: ["home", "ranks"], words: "ranking best worst" }] },
    { l: "Vs last year", parts: [{ l: "By month", at: ["stores", "years"], words: "years months year ago same stores new stores comps" }, { l: "Streaks", at: ["stores", "streaks"], words: "comp comps weeks in a row slipping same stores" }] }] },
  { k: "sales", l: "Sales", i: "chart-capsule", was: ["Items", "Delivery", "Stores"], tabs: [
    { l: "Items", parts: [{ l: "Items", at: ["items", ""], also: ["items"], words: "what sold top items" }, { l: "Categories", at: ["items", "categories"], words: "menu category" }, { l: "Add-ons", at: ["items", "addons"], words: "add-ons upsell attach drink with food donut ask bigger cups suggestive selling" }] },
    { l: "Offers", parts: [{ l: "Given away", at: ["items", "offers"], words: "discounts given away coupons" }, { l: "What they bring", at: ["items", "bring"], words: "offers bring visits meal deal worth it promotions" }] },
    { l: "Order and pay", parts: [{ l: "How they order", at: ["stores", "order"], words: "how people order drive-thru mobile app kiosk channels" }, { l: "How they pay", at: ["items", "paid"], words: "how it was paid payments cards cash tender" }] },
    { l: "Delivery", parts: [{ l: "App sales", at: ["delivery", ""], words: "delivery apps doordash uber eats grubhub" }, { l: "Is it on", at: ["delivery", "on"], words: "doordash uber eats turned off switched off tablet outage not on app missing alert closed on the app" }, { l: "What you keep", at: ["delivery", "keeps"], words: "delivery commission payouts chargebacks fees" }] }] },
  { k: "labor", l: "Labor", i: "clock", was: ["Labor", "Schedule"], tabs: [one("Overview", "labor", "", "hours clock-ins labor over time this week"), one("Overtime", "labor", "overtime", "part-timer hire"), one("Busy hours", "labor", "hours"), one("Schedule", "schedule", "", "shifts staff roster")] },
  { k: "buying", l: "Buying", i: "truck", was: ["Orders", "Prices", "National DCP", "Stock", "Home", "Over-ordered", "To claim"], tabs: [
    { l: "Orders", parts: [{ l: "What came", at: ["orders", ""], words: "deliveries vendors" }, { l: "What to order", at: ["orders", "guide"], words: "order guide suggested national dcp next truck" }, { l: "One store", at: ["dcp", "bought"], words: "national dcp ndcp what a store bought spend item history" }] },
    { l: "Bills", parts: [{ l: "National DCP", at: ["dcp", ""], words: "dcp ndcp invoices credits distributor" }, { l: "Unpaid", at: ["dcp", "open"], words: "still open dcp ndcp past due" }, { l: "To claim", at: ["claims", ""], words: "bills check billed twice credit owed back vendor mistakes claim refund fees" }] },
    { l: "Prices", parts: [{ l: "Changes", at: ["prices", ""], words: "price changes vendor prices went up" }, { l: "Price list", at: ["dcp", "prices"], words: "national dcp ndcp catalog" }] },
    { l: "Stock", parts: [{ l: "On the books", at: ["stock", ""], words: "book stock counts inventory" }, { l: "Running count", at: ["stock", "running"], also: ["products", "stores"], words: "running stock inventory on hand products by store" }] },
    { l: "Food cost", parts: [{ l: "Against 28%", at: ["home", "food"], words: "food cost 28% cogs bills" }, { l: "Over-ordered", at: ["use", ""], words: "should have used over ordering order less too much recipes waste bacon portions expected usage shrink" }] }] },
  { k: "donuts", l: "Donuts", i: "chef-hat", was: ["Donuts"], tabs: [
    { l: "Overview", parts: [{ l: "Billed", at: ["donuts", ""], also: ["day"], words: "donuts supplyit kitchen billed by day" }, { l: "By store", at: ["donuts", "stores"], words: "donuts stores week invoice" }] },
    { l: "Orders", parts: [{ l: "Suggested", at: ["donuts", "suggest"], words: "suggested donut order forecast what to order" }, { l: "What came", at: ["donuts", "orders"], words: "donut orders order sheet standing order supplyit packs" }] },
    { l: "Left over", parts: [{ l: "Compare", at: ["donuts", "rung"], words: "delivered and rung up donuts left over waste munchkins sell through" }, { l: "Count", at: ["donuts", "count"], words: "count the case count what's left closing count morning opening donuts close" }, { l: "Pilot", at: ["donuts", "pilot"], words: "donut pilot who counted sold by kind waste" }, { l: "Sell it", at: ["donuts", "back"], words: "money back donuts too good to go leftover bags" }] },
    { l: "Prices", parts: [{ l: "Price list", at: ["donuts", "products"], words: "donuts products and fees" }, { l: "One piece", at: ["donuts", "prices"], words: "donut prices price for one piece" }, { l: "Earnings", at: ["donuts", "earn"], words: "what they earn donut cost profit margin what a donut costs sells for kept munchkin" }] }] },
  { k: "guests", l: "Guests", i: "star", was: ["Google reviews", "Reviews", "Delivery", "What to fix"], tabs: [{ l: "Reviews", parts: [{ l: "Overview", at: ["reviews", ""], words: "google stars rating" }, { l: "By store", at: ["reviews", "stores"], words: "reviews rating" }, { l: "Topics", at: ["reviews", "topics"], words: "reviews complaints" }, { l: "Google page", at: ["reviews", "google"], words: "google maps listing business profile presence rank near me search coffee hours wrong website phone seo" }] },
    one("To fix", "reviews", "fix", "what to fix review actions complaints improve who to talk to crew rude slow wrong orders"), one("To answer", "reviews", "inbox", "reviews reply inbox"), one("Food quality", "delivery", "quality", "food quality signs returns voids supplier credits")] },
  { k: "settings", l: "Settings", i: "settings", was: ["Settings", "Emails", "Data", "Superstar"], tabs: [
    { l: "Accounts", parts: [{ l: "People", at: ["settings", ""], also: ["people"], own: true, words: "access members owner" }, { l: "Your account", at: ["settings", "account"], own: true, words: "password sign out" }] },
    { l: "Messages", parts: [{ l: "Emails", at: ["emails", ""], words: "daily weekly report" }, { l: "Texts", at: ["superstar", "messages"], words: "texts managers weekly reminder escalation sending off preview" }] }, one("Data", "data", "", "sources days on file feeds")] },
];
/** Addresses that are no longer a screen of their own, and the one that took over. #/sales was the first name of Today, before there was a Sales group: it still opens Today */
const MOVED: Record<string, At> = { sales: ["today", ""], "dcp/moves": ["prices", ""], buying: ["orders", ""], guests: ["reviews", ""] };
export const moved = (page: string, sub: string): At => MOVED[page + (sub ? "/" + sub : "")] || (page === "sales" ? ["today", sub] : [page, sub]);

export const first = (g: Group): At => g.tabs[0].parts[0].at;
/** #/store/<code> is a store's own page; these pages also have a screen for one thing (a store, a finding), which sits in the group with no tab picked */
const ONE: Record<string, string> = { store: "stores", stores: "stores", money: "money", reviews: "guests" };
export type Place = { g: Group; tab?: Tab; part?: Part };
/** Where an address lives. thing: it names one store or one finding, so no tab is picked */
export function placeOf(page: string, sub: string, thing = false): Place {
  const all = GROUPS.flatMap((g) => g.tabs.flatMap((tab) => tab.parts.map((part) => ({ g, tab, part })))).filter((x) => x.part.at[0] === page), hit = all.find((x) => x.part.at[1] === sub || x.part.also?.includes(sub));
  if (hit) return hit;
  if (ONE[page] && (thing || page === "store")) return { g: GROUPS.find((g) => g.k === ONE[page])! };
  return all.find((x) => !x.part.at[1]) || { g: GROUPS[0] };
}
/** Every screen by name for the search: what it is called, the group it is in, and the names it had before */
export type Found = { l: string; in: string; i: IconName; at: At; words: string; /** the part's own name */ own?: string; /** the tab it opens, for the first part of one */ tab?: string };
export function find(q: string): Found[] {
  const t = q.trim().toLowerCase();
  if (!t) return GROUPS.map((g) => ({ l: g.l, in: "", i: g.i, at: first(g), words: "" }));
  const all = GROUPS.flatMap((g): Found[] => [{ l: g.l, in: "", i: g.i, at: first(g), words: "" }, ...g.tabs.flatMap((b) => b.parts.map((p, i): Found => ({ l: b.parts.length > 1 && i ? p.l : b.l, in: g.l + (b.parts.length > 1 && i ? ", " + b.l : ""), i: g.i, at: p.at, own: p.l.toLowerCase(), tab: b.parts.length > 1 && !i ? b.l : undefined, words: (b.l + " " + p.l + " " + (p.words || "")).toLowerCase() })))]);
  const rank = (x: Found) => { const l = x.l.toLowerCase(); return l === t || x.own === t ? 0 : l.startsWith(t) ? 1 : l.includes(t) ? 2 : x.words.split(" ").some((w) => w.startsWith(t)) ? 3 : x.words.includes(t) ? 4 : 9; };
  // a group and its first tab can share a name and an address: once is enough
  // the first part of a tab goes by the tab's name, unless it was the part that was asked for: "National DCP" in Bills
  const named = (x: Found): Found => { const l = x.l.toLowerCase(), by = (n: string) => (n === t ? 0 : n.startsWith(t) ? 1 : n.includes(t) ? 2 : 3); return x.tab && x.own && by(x.own) < by(l) ? { ...x, l: GROUPS.flatMap((g) => g.tabs).flatMap((b) => b.parts).find((p) => p.at === x.at)!.l, in: x.in + ", " + x.tab } : x; };
  return all.map(named).map((x) => ({ x, r: rank(x) })).filter((o) => o.r < 9).sort((a, b) => a.r - b.r).map((o) => o.x).filter((x, i, L) => L.findIndex((y) => y.at.join("/") === x.at.join("/")) === i);
}
