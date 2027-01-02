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
  { k: "home", l: "Home", i: "home", was: ["Home"], tabs: [one("Overview", "home"), { l: "Superstar", parts: [{ l: "Every store", at: ["superstar", ""], words: "superstar stores plan five areas in shape labor sales reviews ordering waste score best worst" }, { l: "Who's on it", at: ["superstar", "track"], words: "told answered done follow up escalate tracking" }, { l: "Messages", at: ["superstar", "messages"], words: "texts managers weekly reminder escalation sending off preview" }] }, one("Next 7 days", "home", "ahead", "forecast expected sales ahead month lands"), one("Worth a look", "home", "worth"), one("Ranks", "home", "ranks", "ranking best worst")] },
  { k: "todo", l: "To do", i: "check", was: ["To do"], tabs: [one("My list", "todo", "", "to do tasks reminders follow up needs me chase"), one("Every store", "todo", "stores", "tasks late overdue who is on it follow ups"), one("The week", "todo", "week", "routine calendar what is due which day truck schedule order count payroll")] },
  { k: "today", l: "Today", i: "calendar", was: ["Today", "Items"], tabs: [one("The day", "today", "", "overview yesterday sales"), { l: "Today so far", parts: [{ l: "Sales so far", at: ["today", "sofar"], words: "live registers kitchen screen" }, { l: "Menu items today", at: ["items", "menu"], words: "so far" }] }, one("The counter", "today", "counter", "drive-thru quarter-hour")] },
  { k: "money", l: "Find money", i: "sparkle", was: ["Find money", "Store by store"], tabs: [{ l: "Findings", parts: [{ l: "By finding", at: ["money", ""], words: "insights savings" }, { l: "Store by store", at: ["bystore", ""], words: "what to do each store order less ask for more overtime trim hours monday actions" }] }, one("Questions", "money", "questions", "ask answers notes floating managers"),
    one("Slow hours", "money", "slow", "afternoon promos promotions marketing happy hour quiet 2 to 6 pm break even"),
    { l: "What drives sales", parts: [{ l: "Prices and visits", at: ["money", "check"], words: "drivers average check menu prices raise lost visits traffic" }, { l: "Drive-thru speed", at: ["money", "speed"], words: "drivers slow waiting kitchen screen service time" }, { l: "Overnight", at: ["money", "overnight"], words: "drivers open all night 24 hours midnight hours" }] }] },
  { k: "profit", l: "Profit", i: "wallet", was: ["Profit", "By menu item", "Goals", "Results"], tabs: [
    { l: "By store", parts: [{ l: "Every store", at: ["profit", ""], words: "profit left after food and labor margin keep by store" }, { l: "Over time", at: ["profit", "time"], words: "profit month by month one store" }, { l: "Royalty, rent and taxes", at: ["profit", "numbers"], words: "royalty ad fund rent payroll tax fees" }] },
    { l: "By menu item", parts: [{ l: "Every item", at: ["itemprofit", ""], words: "profit margin recipe cost menu item what an item costs keeps latte sandwich donut" }, { l: "Who sells more", at: ["itemprofit", "stores"], words: "stores same size sell more push item" }, { l: "Offers and prices", at: ["itemprofit", "prices"], words: "offers below cost meal deal price rise since july sizes upsell extras oat milk" }] }, one("Goals", "goals", "", "targets budget month pace ahead behind sales labor food goal"), one("Results", "results", "", "did it work money back fixed on it moved proof outcome")] },
  { k: "stores", l: "Stores", i: "store", was: ["Stores"], tabs: [{ l: "Table", parts: [{ l: "Every store", at: ["stores", ""], words: "table" }, { l: "Hours", at: ["stores", "hours"], words: "open close opening closing times 24 hours overnight all night" }] }, one("Over time", "stores", "days"), one("Compare", "stores", "compare"), one("Years", "stores", "years", "months year ago same stores new stores comps"), one("Streaks", "stores", "streaks", "comp comps weeks in a row slipping same stores")] },
  { k: "sales", l: "Sales", i: "chart-capsule", was: ["Items", "Delivery", "Stores"], tabs: [
    { l: "Items", parts: [{ l: "Items", at: ["items", ""], also: ["items"], words: "what sold top items" }, { l: "Categories", at: ["items", "categories"], words: "menu category" }, { l: "Add-ons", at: ["items", "addons"], words: "add-ons upsell attach drink with food donut ask bigger cups suggestive selling" }] },
    { l: "Offers", parts: [{ l: "Given away", at: ["items", "offers"], words: "discounts given away coupons" }, { l: "What they bring", at: ["items", "bring"], words: "offers bring visits meal deal worth it promotions" }] }, one("How it was paid", "items", "paid", "payments cards cash tender"), one("How people order", "stores", "order", "drive-thru mobile app kiosk channels"),
    { l: "Delivery apps", parts: [{ l: "App sales", at: ["delivery", ""], words: "delivery doordash uber eats grubhub" }, { l: "What you keep", at: ["delivery", "keeps"], words: "delivery commission payouts chargebacks fees" }] }] },
  { k: "labor", l: "Labor", i: "clock", was: ["Labor", "Schedule"], tabs: [one("Overview", "labor", "", "hours clock-ins labor over time this week"), one("Overtime", "labor", "overtime"), one("Busy hours", "labor", "hours"), one("Schedule", "schedule", "", "shifts staff roster")] },
  { k: "buying", l: "Buying", i: "truck", was: ["Orders", "Prices", "National DCP", "Stock", "Home", "Over-ordered"], tabs: [
    { l: "Orders", parts: [{ l: "What came", at: ["orders", ""], words: "deliveries vendors" }, { l: "What to order", at: ["orders", "guide"], words: "order guide suggested national dcp next truck" }] },
    { l: "Prices", parts: [{ l: "Price changes", at: ["prices", ""], words: "vendor prices went up" }, { l: "Price list", at: ["dcp", "prices"], words: "national dcp ndcp catalog" }, { l: "To claim", at: ["claims", ""], words: "bills check billed twice credit owed back vendor mistakes claim refund fees" }] },
    { l: "National DCP", parts: [{ l: "Invoices", at: ["dcp", ""], words: "dcp ndcp credits distributor" }, { l: "Still open", at: ["dcp", "open"], words: "dcp ndcp unpaid past due" }, { l: "One store", at: ["dcp", "bought"], words: "dcp ndcp what a store bought spend item history" }] },
    { l: "Stock", parts: [{ l: "Book stock", at: ["stock", ""], words: "counts inventory" }, { l: "Running stock", at: ["stock", "running"], also: ["products", "stores"], words: "inventory on hand products by store" }] },
    { l: "Food cost", parts: [{ l: "Against 28%", at: ["home", "food"], words: "food cost 28% cogs bills" }, { l: "Over-ordered", at: ["use", ""], words: "should have used over ordering order less too much recipes waste bacon portions expected usage shrink" }] }] },
  { k: "donuts", l: "Donuts", i: "chef-hat", was: ["Donuts"], tabs: [
    { l: "Overview", parts: [{ l: "Billed", at: ["donuts", ""], also: ["day"], words: "donuts supplyit kitchen billed by day" }, { l: "By store", at: ["donuts", "stores"], words: "donuts stores week invoice" }] },
    { l: "Orders", parts: [{ l: "Suggested", at: ["donuts", "suggest"], words: "suggested donut order forecast what to order" }, { l: "What came", at: ["donuts", "orders"], words: "donut orders order sheet standing order supplyit packs" }] },
    { l: "Delivered and rung up", parts: [{ l: "Compare", at: ["donuts", "rung"], words: "donuts left over waste munchkins sell through" }, { l: "Count the case", at: ["donuts", "count"], words: "count what's left closing count morning opening donuts close" }, { l: "Pilot", at: ["donuts", "pilot"], words: "donut pilot who counted sold by kind waste" }] },
    { l: "Prices and fees", parts: [{ l: "Products and fees", at: ["donuts", "products"], words: "donuts" }, { l: "Price for one piece", at: ["donuts", "prices"], words: "donut prices" }, { l: "What they earn", at: ["donuts", "earn"], words: "donut cost profit margin what a donut costs sells for kept munchkin earn" }] },
    one("Money back", "donuts", "back", "donuts too good to go leftover bags")] },
  { k: "guests", l: "Guests", i: "star", was: ["Google reviews", "Reviews", "Delivery"], tabs: [{ l: "Reviews", parts: [{ l: "Overview", at: ["reviews", ""], words: "google stars rating" }, { l: "What to fix", at: ["reviews", "fix"], words: "review actions complaints improve who to talk to crew rude slow wrong orders" }] }, one("To answer", "reviews", "inbox", "reviews reply inbox"), one("By store", "reviews", "stores", "reviews rating"), one("Topics", "reviews", "topics", "reviews complaints"), one("Food quality signs", "delivery", "quality", "returns voids supplier credits")] },
  { k: "settings", l: "Settings", i: "settings", was: ["Settings", "Emails", "Data"], tabs: [
    { l: "Accounts", parts: [{ l: "People", at: ["settings", ""], also: ["people"], own: true, words: "access members owner" }, { l: "Your account", at: ["settings", "account"], own: true, words: "password sign out" }] },
    one("Emails", "emails", "", "daily weekly report"), one("Data", "data", "", "sources days on file feeds")] },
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
export type Found = { l: string; in: string; i: IconName; at: At; words: string; /** the part's own name */ own?: string };
export function find(q: string): Found[] {
  const t = q.trim().toLowerCase();
  if (!t) return GROUPS.map((g) => ({ l: g.l, in: "", i: g.i, at: first(g), words: "" }));
  const all = GROUPS.flatMap((g): Found[] => [{ l: g.l, in: "", i: g.i, at: first(g), words: "" }, ...g.tabs.flatMap((b) => b.parts.map((p, i): Found => ({ l: b.parts.length > 1 && i ? p.l : b.l, in: g.l + (b.parts.length > 1 && i ? ", " + b.l : ""), i: g.i, at: p.at, own: p.l.toLowerCase(), words: (b.l + " " + p.l + " " + (p.words || "")).toLowerCase() })))]);
  const rank = (x: Found) => { const l = x.l.toLowerCase(); return l === t || x.own === t ? 0 : l.startsWith(t) ? 1 : l.includes(t) ? 2 : x.words.split(" ").some((w) => w.startsWith(t)) ? 3 : x.words.includes(t) ? 4 : 9; };
  // a group and its first tab can share a name and an address: once is enough
  return all.map((x) => ({ x, r: rank(x) })).filter((o) => o.r < 9).sort((a, b) => a.r - b.r).map((o) => o.x).filter((x, i, L) => L.findIndex((y) => y.at.join("/") === x.at.join("/")) === i);
}
