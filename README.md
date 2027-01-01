# Flattop for Dunkin' stores

First look, Dec 31, 2026. Everything is read-only: nothing is ever changed in Crunchtime, Oracle, Supplyit or National DCP.

- Page: https://flattop-dunkin.netlify.app (Netlify site `flattop-dunkin`, id `8e160538-1679-4ae4-96eb-18fd5eb5aaeb`). Store numbers show only after sign-in, and only to people in the `members` table.
- Database: Supabase project `dunkin` (`aivtwfnbawtiprbtsgma`). Tables `ct_locations`, `ct_sales_day`, `ct_feeds`, `ct_pulls`, `members`: row security on, no policies; the page reads through `dunkin_overview()`.
- Functions: `crunchtime-pull` (store list + one day's sales totals; body `{"back": days}`), `crunchtime-test` (field names and counts only).
- Credentials live only in the project's secrets (`CRUNCHTIME_*`). Never in chat or in this repo.

## What Crunchtime answered (key tested Dec 31)

Works: stores (115, 108 open; IL and IN mostly), vendors (30), sales totals by day, sales by daypart, items sold check by check, stock on hand, orders and bills, clock-ins and hours.
Not yet: stock counts, deliveries received and schedules (nothing came back at the stores tried; may be the date or a missing permission), sales forecast (refused: the login is not linked to the stores for that feed).

Gross minus net equals sales tax. Over/short and bank deposits look unfilled in Crunchtime, so the page leaves them out.

## Rules

Read-only. Few requests (one a store a day for sales; stop on a 429). Staff names never go to an AI model. No real numbers on a public page. Oracle is Dunkin' Brands' tenant: no reads there without Bud's okay.

## To do

Daily pull on a timer; replace the one-off test word on the two functions with a proper secret; other feeds into tables; Supplyit key from Jera; Oracle API account from Dunkin' IT.

## Dec 31, later: tabs and Oracle reader

- Page now has tabs: Sales, Items (top items, sales by hour), Labor (store totals only), Stock, Orders, Data. Each reads `dunkin_tab(tab)`.
- New tables: `ct_vendors`, `ct_items_day`, `ct_hours_day`, `ct_stock`, `ct_orders`, `ct_labor_day`. One read each for Dec 30 (orders: created Dec 31).
- Crunchtime pages hold at most 100 rows.
- WARNING: the orders feed without a store code answers for every store on the Crunchtime site (8,000+ stores that are not ours). A trigger on `ct_orders` drops any row whose store is not in `ct_locations`, and the other stores' rows were removed. To do: ask for orders one store at a time so other stores' orders never leave Crunchtime.
- Stock is Crunchtime's running figure, not a count: about one line in seven is below zero.
- `oracle-look`: read-only look at Oracle MICROS through the Kernel login named "oracle" (status, explore). Needs `KERNEL_API_KEY` in this project's secrets.

## Dec 31, 4:15 PM: first looks at Oracle and National DCP (through Kernel)

- `site-look` (replaces `oracle-look`, which is still deployed and can be removed): status, explore, get. Sites: oracle, ndcp.
- Oracle (login "oracle"): lands on simphony-home.dunk.oraclerestaurants.com/portal/. Menu: Reports (Dashboard, My Reports, Guest Checks, Library), People, Configuration, Labor Management, Reports and Check Search. The Library lists 420 reports in 25 categories from GET /reports/v1/reports/browseReports (Daily Operations, Income Audit by Discount / Major Group / Tender, No Sale Transactions, Open Checks, Order Channel Sales, Processed Transactions and more). About 12 minutes after the first look the saved login showed the Sign In page again: Oracle's session is short. Kernel says it can re-sign-in; not triggered (Sheel's call).
- National DCP (login "ndcp"): Customer Login goes to natdcp.com. Pages: /MyNDCP, /order-and-delivery-resources (three delivery PDFs), /services, /credit_request_form, ndcpmarketplace.com. /MyNDCP calls GET ndcp-zend.natdcp.com/api/getpcaddress (the list of stores) and draws the rest inside a blank frame the reader cannot see into yet.
- Crunchtime already carries NDCP and Supplyit orders (vendor names "NDCP" and "CML - Supplyit" on the orders feed).

## Dec 31, 4:30 PM: Oracle and National DCP, second pass

- Oracle: Kernel re-signed in on request (`site-look` mode relogin; Sheel said yes) and looks now save the refreshed session back (`save: true`). The report library is in `docs/oracle_reports.md`: 420 reports, 262 open to this login. Worth pulling first: Order Channel Sales and Operations, Income Audit by Tender / Discount / Major Group, Speed of Service, No Sale Transactions, NEW HOURLY SALES, Menu Item Waste, Over/Short Report.
- National DCP: My NDCP draws its tool in a frame served by ndcp-zend.natdcp.com (opens after /MyNDCP has loaded). Pages: /orderguides, /orders/tracking, /orders/inquiry (Order #, PO Number, Order Date, Type, Ship Via, Ship Date, Order Amount, Order Status), /invoices (Invoice #, Profit Center, PO Number, Order Type, Invoice Date, Desc, Amount, Due, Payment, Check, Check Date; filters for paid/unpaid and credit memos), /itemhistory (by category, item and ship dates), /catalog (about 60 categories). 105 stores in its picker. Not in Crunchtime: paid/unpaid and check details, credit memos, item purchase history by ship date, the catalog.
- Never opened: order guides' ordering buttons, cart, checkout, payment. The reader refuses them.
## The app (Dec 31, evening)

The page is now a React app in `app/`, built on Flattop's own shell and Ingot components (sidebar on a laptop, bottom tabs and a More sheet on a phone, the same cards, bars, fonts and colors). Pages: Sales, Items, Labor, Stock (Categories, Products, Stores), Orders, Data. Tapping a store opens everything on file for it. It reads the same two database calls as before (`dunkin_overview`, `dunkin_tab`) and writes nothing.

- Work on it: `cd app && npm install && npm run dev`. Check it: `npx tsc --noEmit -p . && npx vite build`.
- `site/` holds the built files that are live, plus `netlify.toml`. To publish: build, copy `app/dist/*` over `site/` (keep `netlify.toml`), deploy `site/` to the Netlify site above.
- No sample numbers anywhere: what is not loaded says so. No targets are set, so nothing is colored red or green as a judgment.

## Dec 31, 4:50 PM: sample pulls

- Oracle, Order Channel Sales and Operations (report 15): opening it runs four POSTs to /reports/v1/reports/generate/15/{id} (allowed by name in the reader: it runs a report, changes nothing). The main answer is JSON with the whole table (order channel, location, revenue center; net sales, checks, average check, share of total), about 233 rows for the most recent business day, all locations. Give the page about 30 seconds.
- National DCP, /invoices: a plain table, 213 rows for the first store: Profit Center, Invoice #, PO Number, Order #, Order Type (Std Order Shipment, OS&D Credit, Debit Memo Request, Credit Memo Request), Invoice Date, Desc, Amount, Due, Payment and check date.
- National DCP, picking another store posts to /api/changepc, which the reader stops (the word "change"). It only changes which store the session shows. Allow it by name before reading other stores or item history.

## Dec 31, 5:15 PM: Oracle, National DCP and more Crunchtime in the database

- `site-look` v7: named exceptions now live in table `look_allow` (Oracle "generate", DCP "changepc"); `keep` stores what was read in `raw_pulls`; `each` walks a picker; `more_urls` reads a list of pages. `tidy_refresh()` (SQL, run by hand after a pull) builds `dcp_invoices`, `dcp_catalog` and `orc_live` from `raw_pulls`.
- `crunchtime-more`: `detail` (sales by menu category, payment types, discounts, paid outs, by account, into `ct_mix_detail`) and `orders` asked one store at a time. `crunchtime-gl`: account names into `ct_gl`.
- `dunkin_more(p_what)` for the app: live, mix, dcp, catalog, orders_week.
- Oracle's session lasts roughly 12 to 20 minutes; ask Kernel to re-sign in (mode relogin) right before an Oracle pull.
- Oracle's order channels are not set up (only "Default" and a blank one), so the Order Channel report is useful for today's sales by store, not for a drive-thru / app / delivery split. Delivery apps show up in Crunchtime's payment types instead.
- Migrations applied today (full text in the project's migration history): dunkin_first_tables, dunkin_tabs, look_allow, raw_pulls_and_more, tidy_from_raw, dunkin_more.

## Dec 31, 6:00 PM: everything explored so far, pulled

- Crunchtime: weekly stock counts exist on Saturdays (`ct_counts`, Dec 19 and Dec 26, 94 stores) through `crunchtime-try` + `counts_refresh()`. Recipes answer (4,000 kept raw, not tidied). Vendor prices answer for every market on the site, including other franchisees': the raw rows were removed and that feed is not used. Deliveries received, schedules, budgets and transfers return nothing; the sales forecast is refused for this login.
- Oracle (kept raw, flattened by `orc_flat(what)`): tender (includes cash), major group, speed of service by store, plus today's sales by store. Sales mix and order channel sales mix are bigger than the 1.5 MB cap and were cut: not usable yet. Discount, over/short, hourly, system sales and processed transactions came back empty at default settings.
- National DCP: its store list has 105 stores; 94 match Crunchtime's; 12 of our stores are not on that DCP login and 10 of its stores are not in Crunchtime. Item history needs a search per store and category (not read yet). The delivery tracker showed nothing scheduled.
- `dunkin_extra(p_what)` for the app: tender, groups, speed, counts.

## Dec 31, 6:20 PM: cut-off reports, DCP search, first look at Supplyit

- **What each system is for** (from the operator who orders): Supplyit is for donut ordering (the central kitchen, "Unified CML"); National DCP is for ordering everything else.
- **The reader** (`site-look`) is at version 12 on the project. The copy in this repo is still version 7: sync it before the next change. New since v7: sites come from the table `look_sites` (oracle, ndcp, supplyit); `~` partial-label clicks; `settle`; `fill_text`; `set_checks` and `tick` for report choices; `post_form` (asks a report form for its answer and reads the CSV or page it names, never by email); dates are chosen on the page's own calendar; windows a site opens are read and closed; page links never include addresses of people.
- **Oracle**: Sales Mix (1,076 items) and Order Channel Sales Mix now fit (display-only parts are dropped before keeping). Daily Operations (report 1) is the useful one: order types (drive-thru, mobile, eat in, delivery apps), sales and checks by quarter-hour, dayparts, tenders, hours by job. So the drive-thru / app / delivery split does exist there, under "order type", not "order channel". Discount, hourly, over/short, system sales and processed transactions stay empty even with a 45-second wait: they want a date or store chosen first.
- **National DCP item history**: works. A category or a word of 3+ letters is required (no "everything" search), and dates only register when picked on its calendar (typing them is ignored). One store (306321) read for all 61 categories, last 30 days: 171 items. Every store for every category is 94 x 61 searches at about 10 seconds each: a queued job, not a one-off.
- **Supplyit** (Kernel login `supplyit`; store console reached by Relocate, which `look_allow` names): 47 of our stores are on it (46 are in Crunchtime). Its exports work and nothing had to be typed: each export's "Column Specification" box already holds a full layout (orders 31 columns, invoices 14). They only answered with one column before because the reader sent the box's line breaks the wrong way; it now sends them as a browser does. Kept raw as `sup_dec` and `sup_lists`: December order lines for all 47 stores (product, standing order, store change, kitchen change, ordered, billed, unit price), weekly invoices with each day's order and each fee (delivery, software, fuel, surcharge), plus November for ten stores. One export per store: choosing several stores in one export did not respond. "Previous Month" means a different month per store around midnight (ten stores keep Central time, the rest UTC): check the dates that come back. Summary reports are PDF or Excel only. Waste, inventories and the journal are empty.
- **National DCP signed the Kernel login out** around 6:55 PM (the site loops on redirects; Kernel still says signed in and cannot sign in again by itself). Sheel has to sign in again on Kernel's `ndcp` login before more item history can be read. November for the sample store was not read.
- **Applied 7:40 PM** (from Sheel's computer, where the approval card shows): `orc_rows_and_dcp_items` and `supplyit_tables`. Tidy tables `orc_rows` (1,173 rows), `dcp_item_history` (171), `sup_order_lines` (42,701), `sup_invoice_items` (2,395), `sup_invoices` (228), `sup_stores` (47). The app reads `dunkin_orc(today | mix | dcp_items)` and `dunkin_donuts(overview | day | store)`. After new pulls run `select public.orc_refresh()`, `select public.dcp_items_refresh()`, `select public.sup_refresh()` (each as its own statement; the Supplyit one reads about 40,000 kept rows and must not sit inside a migration: it timed one out). A kept pull named `dcp_items_<store>_<YYYYMM>` is that calendar month.
- **The reader** is at version 14 on the project; the copy in this repo is still version 7.

## Jan 1, 2027: Crunchtime history, purchases, counts and three functions for the app (branch `history`)
- How to load: `docs/crunchtime_load.md` (every feed, the exact request, the script, how to tell a range is whole, the stop rules). Functions as deployed: `crunchtime-pull` version 7, `crunchtime-more` version 4. Everything loaded is noted by store and day (or month) in `ct_history_log`, so any load can be stopped and continued.
- New feeds in `crunchtime-more`: orders and bills by month, with every line of every bill (`ct_orders`, `ct_order_lines`), and stock counts by day (`ct_counts`). The orders feed wants its days as MM/DD/YYYY; it is always asked one own store at a time.
- COUNTS, READ THIS BEFORE COMPARING DAYS: counts loaded by `crunchtime-more` (every Saturday except the two below) hold counted lines only. The two Saturdays loaded earlier through `crunchtime-try` and `counts_refresh()` (Dec 19 and Dec 26, 2026) also hold the lines Crunchtime keeps under no storage place (`storage = 'UNASGN'`). Those are book quantities that are never counted (donuts received and never taken out), close to half the rows and a large share of the "count value". Compare days only with `storage <> 'UNASGN'`; `dunkin_food` already does.
- For the app, all member-gated and read-only, each explained at the top of its migration: `dunkin_years(p_what, p_store)` (months, weeks and stores against a year earlier; second version), `dunkin_food(p_what, p_store)` (purchases, food and paper over net sales by store and month, adjusted for counted stock where two month-end counts exist, next to the target), `dunkin_prices(p_what, p_vendor, p_store, p_item)` (vendor prices from the bill lines, each store against itself: basket by delivery day, steps, one item, price lists, expected price file).
- What gave nothing when asked again (one own store): deliveries received, schedules, transfers between stores, budgets, labor targets (all 404); sales forecast (refused for this login); stock adjustments hold only the rounding from posting a count; store product prices are a set-up file, not a price history. The vendor price list feed is not asked: it answers for the whole Crunchtime site.
- Crunchtime now and then answers one request with status 400 and "Not accepting requests until further notice". It is not a 429; the same request answers on the next try. The load script prints it when it happens.
- Later the same day, so that the app's calls stay light (each explained at the top of its migration):
  - `dunkin_food` reads two small tables, `ct_food_month` and `ct_count_totals`, filled by `food_month_refresh(month)`. Before, it read every bill line on each call.
  - `dunkin_prices` for every store hands back answers kept in `ct_prices_answers` by `prices_refresh()` (for all vendors together and for each vendor); "as_of" says when they were worked out. One store and one product are still worked out on the spot. `steps.totals` has `by_vendor` and two `_if_all` sums; the totals are the sum of the vendors' rounded rows.
  - `ct_days_on_file()` says which days count as on file, one way for `dunkin_years` ("whole", "last_month") and `dunkin_food` ("days"): at least 80% of the month's busiest day's stores have sales, or the load's notes say nearly every store was asked and answered (Christmas).
  - AFTER A LOAD OF BILLS OR COUNTS BY HAND: `select public.food_month_refresh(date '2026-12-01');` for each month touched, and `select public.prices_refresh();`. Sales need nothing.
- THE WEEKLY STOCK "COUNTS" ARE NOT SHELF COUNTS. They are Crunchtime's own book quantities: every line is marked "by exception", the same stores' stock value climbs in a straight line month after month, and paper goods rise by exactly what was delivered. So `dunkin_food` (fourth version) gives "used" as null with a "used_note", and food cost is what was bought. `ct_counts` and `ct_count_totals` are kept as they are. `dunkin_extra('counts')` still shows those values as stock and needs the same caution.
- The gate: a word made inside the database sits in the vault (`night_gate`) and `night_gate_ok(p_word)` says whether a word is the right one. Nothing uses them yet: the three functions still have the one-off gate word while the history loads run.
- The nightly read is WRITTEN AND NOT ON: `supabase/nightly/` (its SQL, the three functions with the new gate, the switch) and the section "The nightly read" in `docs/crunchtime_load.md`. No timer exists.
