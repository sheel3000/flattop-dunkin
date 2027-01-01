// Every address the dashboard has ever had still opens the right screen, and every link in the app, the emails and the database leads somewhere.
// Reads only the source: no browser, no answers. Run, from the repo: node app/test/nav.test.ts
import fs from "node:fs";
import path from "node:path";
import { GROUPS, find, moved, placeOf, setPages, tabsOf } from "../src/dunkin/nav.ts";

const ROOT = path.resolve(import.meta.dirname, "../.."), SRC = path.join(ROOT, "app/src"), bad: string[] = []; let n = 0;
const ok = (is: boolean, t: string) => { n++; if (!is) bad.push(t); };
const files = (d: string, end: RegExp): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name), end) : end.test(e.name) ? [path.join(d, e.name)] : []));
const app = fs.readFileSync(path.join(SRC, "App.tsx"), "utf8"), PAGES = Array.from(new Set([...app.matchAll(/\bP\.([a-z]+) = /g)].map((m) => m[1]).concat([.../const P: Record[^=]*= \{([^}]*)\}/.exec(app)![1].matchAll(/([a-z]+):/g)].map((m) => m[1]))));
setPages(PAGES);

/** Where each old address lands: group > tab > part. A store or a finding sits in its group with no tab picked */
const WAS: Record<string, string> = {
  "home": "Home > Overview", "home/worth": "Home > Worth a look", "home/ranks": "Home > Ranks", "home/food": "Buying > Food cost",
  "money": "Find money > Findings", "money/labor": "Find money", "today": "Today > The day", "today/counter": "Today > The counter", "today/sofar": "Today > Today so far", "sales": "Today > The day",
  "stores": "Stores > Table", "stores/table": "Stores > Table", "stores/days": "Stores > Over time", "stores/compare": "Stores > Compare", "stores/years": "Stores > Years", "stores/order": "Sales > How people order", "stores/100001": "Stores", "store/100001": "Stores",
  "labor": "Labor > This week", "labor/week": "Labor > This week", "labor/overtime": "Labor > Overtime", "labor/hours": "Labor > Busy hours", "schedule": "Labor > Schedule", "schedule/100001_2030-01-06": "Labor > Schedule",
  "items": "Sales > Items > Items", "items/items": "Sales > Items > Items", "items/menu": "Sales > Items > Menu items today", "items/categories": "Sales > Items > Categories", "items/paid": "Sales > How it was paid", "items/offers": "Sales > Offers",
  "delivery": "Sales > Delivery apps > App sales", "delivery/keeps": "Sales > Delivery apps > What you keep", "delivery/quality": "Guests > Food quality signs",
  "orders": "Buying > Orders", "stock": "Buying > Stock > Book stock", "stock/running": "Buying > Stock > Running stock", "stock/products": "Buying > Stock > Running stock", "stock/stores": "Buying > Stock > Running stock",
  "prices": "Buying > Prices > Price changes", "dcp": "Buying > National DCP > Invoices", "dcp/open": "Buying > National DCP > Still open", "dcp/bought": "Buying > National DCP > One store", "dcp/prices": "Buying > Prices > Price list", "dcp/moves": "Buying > Prices > Price changes",
  "donuts": "Donuts > Overview > All days", "donuts/day": "Donuts > Overview > One day", "donuts/stores": "Donuts > Overview > By store", "donuts/rung": "Donuts > Delivered and rung up", "donuts/products": "Donuts > Prices and fees > Products and fees", "donuts/prices": "Donuts > Prices and fees > Prices by month", "donuts/back": "Donuts > Money back",
  "data": "Settings > Data", "emails": "Settings > Emails", "settings": "Settings > Accounts > People", "settings/people": "Settings > Accounts > People", "settings/account": "Settings > Accounts > Your account",
};
if (PAGES.includes("reviews")) Object.assign(WAS, { "reviews": "Guests > Reviews", "reviews/inbox": "Guests > To answer", "reviews/stores": "Guests > By store", "reviews/topics": "Guests > Topics", "reviews/100001": "Guests" });
const land = (a: string) => { const [p, ...r] = a.split("/"), [page, sub] = moved(p, r.join("/")), x = placeOf(page, sub, page === "money" ? !!sub : /^\d{6}$/.test(sub)); return { page, sub, x, t: [x.g.l, x.tab?.l, x.tab && x.tab.parts.length > 1 ? x.part!.l : ""].filter(Boolean).join(" > ") }; };
for (const [a, want] of Object.entries(WAS)) { const g = land(a); ok(g.t === want, "#/" + a + " lands on " + g.t + ", not " + want); ok(PAGES.includes(g.page), "#/" + a + " asks for a page App.tsx doesn't have: " + g.page); }

// the shape: about nine in the sidebar and Settings, five tabs at the most, three parts at the most, and no screen in two places
ok(GROUPS.length <= 10, GROUPS.length + " groups"); const seen = new Set<string>();
for (const g of GROUPS) { ok(tabsOf(g).length > 0, g.l + " has no tabs"); ok(g.tabs.length <= 5, g.l + " has " + g.tabs.length + " tabs"); for (const t of g.tabs) { ok(t.parts.length <= 3, t.l + " has " + t.parts.length + " parts"); for (const p of t.parts) for (const s of [p.at[1], ...(p.also || [])]) { const k = p.at[0] + "/" + s; ok(!seen.has(k), k + " is listed twice"); seen.add(k); } } }

// every tab a page has of its own is in a group, so none is lost when a page gains one
for (const f of files(path.join(SRC, "dunkin/pages"), /\.tsx$/)) { const s = fs.readFileSync(f, "utf8"), m = /SubTabs page="([a-z]+)"/.exec(s); if (!m) continue; const keys = [...s.matchAll(/(?:TABS = |tabs = |tabs=\{)\[(\{ k: [^\]]*)\]/g)].flatMap((x) => [...x[1].matchAll(/k: "([a-z]*)"/g)].map((y) => y[1])); ok(keys.length > 0, path.basename(f) + ": its tabs couldn't be read"); for (const k of keys) ok(seen.has(m[1] + "/" + k) || WAS[m[1] + "/" + k] != null, "#/" + m[1] + "/" + k + " (" + path.basename(f) + ") is in no group in nav.ts"); }

// every link: go("page", "tab"), { page, sub }, and #/page/tab in the app, the emails and the database
const links = new Map<string, string>(), add = (a: string, f: string) => { if (!links.has(a)) links.set(a, path.relative(ROOT, f)); };
for (const f of files(SRC, /\.tsx?$/)) { if (f.endsWith("nav.ts")) continue; const s = fs.readFileSync(f, "utf8"); if (/import \{[^}]*\bgo\b[^}]*\} from "@\/dunkin\/core"/.test(s)) for (const m of s.matchAll(/\bgo\("([a-z]+)"(?:, ("([a-z]+)"|[^)]+))?/g)) add(m[1] + (m[3] ? "/" + m[3] : m[2] ? "/*" : ""), f); for (const m of s.matchAll(/page: "([a-z]+)"(?:, sub: (?:"([a-z]+)"|([a-z]+)))?/g)) add(m[1] + (m[2] ? "/" + m[2] : m[3] ? "/*" : ""), f); }
for (const f of [...files(SRC, /\.tsx?$/), ...files(path.join(ROOT, "supabase"), /\.(ts|sql)$/)]) for (const m of fs.readFileSync(f, "utf8").matchAll(/#\/([a-z]+)(?:\/([a-z]+)?)?(?=["'`) ,.]|$)/gm)) if (!f.endsWith("nav.ts")) add(m[1] + (m[2] ? "/" + m[2] : ""), f);
for (const [a, f] of links) { const [p, s] = a.split("/"), g = land(s === "*" ? p : a); ok(PAGES.includes(g.page), f + ": #/" + a + " leads to no page"); if (s && s !== "*") ok(WAS[a] != null || seen.has(a), f + ": #/" + a + " is not a tab"); }

// the search still knows the old names
const FIRST: [string, string][] = [["DCP", "National DCP"], ["National DCP", "National DCP"], ["stock", "Stock"], ["orders", "Orders"], ["prices", "Prices"], ["items", "Items"], ["delivery", "Delivery apps"], ["schedule", "Schedule"], ["emails", "Emails"], ["data", "Data"], ["donuts", "Donuts"], ["today so far", "Today so far"], ["food cost", "Food cost"], ["people", "Accounts"], ["how people order", "How people order"], ["inventory", "Stock"], ["doordash", "Delivery apps"], ["Delivered and rung up", "Delivered and rung up"]];
for (const [q, l] of FIRST) ok(find(q)[0]?.l === l, "searching " + q + " finds " + (find(q)[0]?.l || "nothing") + " first, not " + l);
ok(find("").length === GROUPS.length, "an empty search lists " + find("").length + " of " + GROUPS.length + " groups"); ok(!find("zzz").length, "nonsense finds something");

if (process.env.SAY) { for (const a of Object.keys(WAS)) console.log("#/" + a.padEnd(30) + land(a).t); console.log("\nlinks in the app, emails and database:\n" + [...links].map(([a, f]) => "  #/" + a + "  " + f).sort().join("\n")); }
console.log(n + " checks, " + links.size + " links"); if (bad.length) { console.log(bad.length + " problems:\n" + bad.join("\n")); process.exit(1); } console.log("no problems");
