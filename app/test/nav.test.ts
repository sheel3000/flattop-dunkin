// Every address the dashboard has ever had still opens the right screen, and every link in the app, the emails and the database leads somewhere.
// Reads only the source: no browser, no answers. Run, from the repo: node app/test/nav.test.ts
import fs from "node:fs";
import path from "node:path";
import { GROUPS, find, moved, placeOf } from "../src/dunkin/nav.ts";
import { WAS } from "./nav.addresses.ts";

const ROOT = path.resolve(import.meta.dirname, "../.."), SRC = path.join(ROOT, "app/src"), bad: string[] = []; let n = 0;
const ok = (is: boolean, t: string) => { n++; if (!is) bad.push(t); };
const files = (d: string, end: RegExp): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name), end) : end.test(e.name) ? [path.join(d, e.name)] : []));
const app = fs.readFileSync(path.join(SRC, "App.tsx"), "utf8"), PAGES = Array.from(new Set([...app.matchAll(/\bP\.([a-z]+) = /g)].map((m) => m[1]).concat([.../const P: Record[^=]*= \{([^}]*)\}/.exec(app)![1].matchAll(/([a-z]+):/g)].map((m) => m[1]))));

const land = (a: string) => { const [p, ...r] = a.split("/"), [page, sub] = moved(p, r.join("/")), x = placeOf(page, sub, page === "money" ? !!sub : /^\d{6}$/.test(sub)); return { page, sub, x, t: [x.g.l, x.tab?.l, x.tab && x.tab.parts.length > 1 ? x.part!.l : ""].filter(Boolean).join(" > ") }; };
for (const [a, want] of Object.entries(WAS)) { const g = land(a); ok(g.t === want, "#/" + a + " lands on " + g.t + ", not " + want); ok(PAGES.includes(g.page), "#/" + a + " asks for a page App.tsx doesn't have: " + g.page); }

// the shape: about ten in the sidebar and Settings, five tabs at the most, four parts at the most, and no screen in two places
ok(GROUPS.length <= 12, GROUPS.length + " groups"); const seen = new Set<string>();
for (const g of GROUPS) { ok(g.tabs.length <= 5, g.l + " has " + g.tabs.length + " tabs"); for (const t of g.tabs) { ok(t.parts.length <= 4, t.l + " has " + t.parts.length + " parts"); for (const p of t.parts) for (const s of [p.at[1], ...(p.also || [])]) { const k = p.at[0] + "/" + s; ok(!seen.has(k), k + " is listed twice"); seen.add(k); } } }

// every tab a page has of its own is in a group, so none is lost when a page gains one
for (const f of files(path.join(SRC, "dunkin/pages"), /\.tsx$/)) { const s = fs.readFileSync(f, "utf8"), m = /SubTabs page="([a-z]+)"/.exec(s); if (!m) continue; const keys = [...s.matchAll(/(?:TABS = |tabs = |tabs=\{)\[(\{ k: [^\]]*)\]/g)].flatMap((x) => [...x[1].matchAll(/k: "([a-z]*)"/g)].map((y) => y[1])); ok(keys.length > 0, path.basename(f) + ": its tabs couldn't be read"); for (const k of keys) ok(seen.has(m[1] + "/" + k) || WAS[m[1] + "/" + k] != null, "#/" + m[1] + "/" + k + " (" + path.basename(f) + ") is in no group in nav.ts"); }

// every link: go("page", "tab"), { page, sub }, and #/page/tab in the app, the emails and the database
const links = new Map<string, string>(), add = (a: string, f: string) => { if (!links.has(a)) links.set(a, path.relative(ROOT, f)); };
for (const f of files(SRC, /\.tsx?$/)) { if (f.endsWith("nav.ts")) continue; const s = fs.readFileSync(f, "utf8"); if (/import \{[^}]*\bgo\b[^}]*\} from "@\/dunkin\/core"/.test(s)) for (const m of s.matchAll(/\bgo\("([a-z]+)"(?:, ("([a-z]+)"|[^)]+))?/g)) add(m[1] + (m[3] ? "/" + m[3] : m[2] ? "/*" : ""), f); for (const m of s.matchAll(/page: "([a-z]+)"(?:, sub: (?:"([a-z]+)"|([a-z]+)))?/g)) add(m[1] + (m[2] ? "/" + m[2] : m[3] ? "/*" : ""), f); }
for (const f of [...files(SRC, /\.tsx?$/), ...files(path.join(ROOT, "supabase"), /\.(ts|sql)$/)]) for (const m of fs.readFileSync(f, "utf8").matchAll(/#\/([a-z]+)(?:\/([a-z]+)?)?(?=["'`) ,.]|$)/gm)) if (!f.endsWith("nav.ts")) add(m[1] + (m[2] ? "/" + m[2] : ""), f);
for (const [a, f] of links) { const [p, s] = a.split("/"), g = land(s === "*" ? p : a); ok(PAGES.includes(g.page), f + ": #/" + a + " leads to no page"); if (s && s !== "*") ok(WAS[a] != null || seen.has(a), f + ": #/" + a + " is not a tab"); }

// the search still knows the old names
// a row of tabs, and a row of parts, is never wider than a small phone: 328 px between the edges, with about 7.3 px a letter and the gaps the page uses
for (const g of GROUPS) { const w = g.tabs.reduce((t, b) => t + b.l.length * 7.3, 0) + 13 * (g.tabs.length - 1); ok(w <= 328, g.l + "'s tabs are about " + Math.round(w) + " px wide"); for (const t of g.tabs) if (t.parts.length > 1) { const p = t.parts.reduce((n, x) => n + x.l.length * 7.1 + 12, 6); ok(p <= 328, g.l + ", " + t.l + ": its parts are about " + Math.round(p) + " px wide"); } }
const FIRST: [string, string][] = [["DCP", "National DCP"], ["National DCP", "National DCP"], ["stock", "Stock"], ["orders", "Orders"], ["prices", "Prices"], ["items", "Items"], ["delivery", "Delivery"], ["schedule", "Schedule"], ["emails", "Emails"], ["data", "Data"], ["donuts", "Donuts"], ["today so far", "Today so far"], ["food cost", "Food cost"], ["people", "People"], ["reviews", "Reviews"], ["google", "Google page"], ["questions", "Questions"], ["how they order", "How they order"], ["inventory", "Stock"], ["doordash", "Delivery"], ["Delivered and rung up", "Left over"], ["ranks", "Ranks"], ["streaks", "Streaks"], ["superstar", "Store plans"]];
for (const [q, l] of FIRST) ok(find(q)[0]?.l === l, "searching " + q + " finds " + (find(q)[0]?.l || "nothing") + " first, not " + l);
ok(find("").length === GROUPS.length, "an empty search lists " + find("").length + " of " + GROUPS.length + " groups"); ok(!find("zzz").length, "nonsense finds something");

if (process.env.SAY) { for (const a of Object.keys(WAS)) console.log("#/" + a.padEnd(30) + land(a).t); console.log("\nlinks in the app, emails and database:\n" + [...links].map(([a, f]) => "  #/" + a + "  " + f).sort().join("\n")); }
console.log(n + " checks, " + links.size + " links"); if (bad.length) { console.log(bad.length + " problems:\n" + bad.join("\n")); process.exit(1); } console.log("no problems");
