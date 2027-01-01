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

## Dec 31, 8:20 PM: everything on the dashboard, four jobs running side by side

- Supplyit: November and December are loaded for all 47 stores (`sup_order_lines` 71,163 rows, `sup_invoices` 376). Custom date ranges in the export are not reliable yet (typing honors the start date only): the vendor-sites job is fixing that before going further back.
- National DCP: November and December for store 306321 (`dcp_item_history`); `dunkin_orc('dcp_items')` now returns real `price_moves`.
- New functions for the app: `dunkin_sellthrough()` (donuts and Munchkins delivered next to rung up), `dunkin_donut_grid()`, `dunkin_donut_prices()`.
- The security advisor flags `orc_num`, `csv_col`, `us_num`, `us_date` for having no fixed search path. Left that way on purpose: they are pure helpers that touch no tables, and giving `csv_col` a fixed search path stops Postgres from inlining it, which made the Supplyit tidy step time out.
- Running in parallel, each on its own branch: `history` (Crunchtime back 18 months and `dunkin_years`), `sites` (owns `site-look`: syncs the repo copy, Supplyit custom dates and older months, Oracle "My Reports"), `schedule` (the Schedule page; does not deploy), `views5` (the app builder: delivered and rung up, donut prices, DCP price changes; the only one that deploys).

## Dec 31, 8:45 PM: six jobs side by side, who owns what

Merged since the last note: `views5` (Donuts > Delivered and rung up, Donuts > Prices, one-read store grid, National DCP two months). Live.

Running, each in its own clone and branch; none of them deploys, the coordinator merges and does one build and deploy from main:
- `history` (fd-history): Crunchtime back 18 months, `dunkin_years`; also checking whether Crunchtime gives order or invoice line detail.
- `sites` (fd-sites): sole owner of `site-look` and of every read on Oracle, National DCP and Supplyit. Supplyit older months, Oracle "My Reports" (per-store hourly sales, Speed of Service with its unit and past days, Menu Item Waste, discounts and over/short), National DCP invoice lines for the two holiday boxes.
- `schedule` (fd-schedule): the Schedule page.
- `people` (fd-people): Settings > People, `members.role` (owner | member), `dunkin_me()`, edge function `admin-users`. Its migration goes in first.
- `email` (fd-email): daily and weekly emailed reports, edge function `email-reports`, tables email_settings / email_prefs / email_log, "Emails" page. Sends nothing until the owner adds `RESEND_API_KEY` and turns the master switch on. No timers.
- `gap` (fd-gap): runs down the donut and Munchkin gap from the register side and extends `dunkin_sellthrough`.

Owner's targets on file: food cost 28% of sales (not confirmed whether it includes paper: show both).

Queued for the end, in this order: speed of service over time, the insights pass (gaps, savings, upside), then last of all an assessment of how reliable the daily pulls are.

## Dec 31, 8:55 PM: Schedule page merged

- Branch `schedule` merged. Migration `20261231203000_schedules.sql` is applied: table `schedules` and `dunkin_schedule_get / _list / _save`.
- The app now writes one thing: a store's week, through `dunkin_schedule_save` into `schedules` (an upsert of that store and week, nothing else). Everything else is still read-only.
- Names typed on a schedule stay in the database and the browser: they are never sent to a model, logged, or put in the repo.

## Dec 31, 9:25 PM: all nine jobs were stopped at once and restarted fresh

Between 8:57 and 9:08 PM every background job was stopped (logged as a stop from the owner's side; not intended). Nothing saved was lost: the database, the pushed branches and each job's folder were intact, and no program was left running. Stopped jobs cannot be resumed, so nine fresh ones were started at 9:20 PM, each briefed on what was already done and told to commit, push and send a note at every milestone.

Who owns what now (one reader per vendor sign-in; nobody else calls that site):
- Builder and only deployer: /home/claude/flattop-dunkin-app, branch `views6`. First job: check and deploy the Schedule page (merged, never deployed), then the other pages as they are merged, then a Years view from `dunkin_years`.
- Settings and people: /home/claude/fd-people, branch `people` (roles and `admin-users` are in; the page is half built).
- Emailed reports: /home/claude/fd-email, branch `email` (tables applied, `email-reports` deployed, Emails page built; see the last section).
- Donut gap: /home/claude/fd-gap, branch `gap` (`dunkin_sellthrough2` is applied; findings not yet reported).
- Crunchtime code, sales and mix detail load, `dunkin_years`, order lines: /home/claude/fd-history, branch `history`.
- Crunchtime labor and hours load: /home/claude/fd-ctloader2 (no code, no commits).
- `site-look` code and ALL Oracle reading: /home/claude/fd-sites, branch `sites` (v15 deployed; branch was never pushed before the stop).
- Supplyit month loads: /tmp/real/dunkin/suploader/ (only reader of Supplyit).
- National DCP month loads for store 306321: /tmp/real/dunkin/dcploader/ (only reader of National DCP; that sign-in cannot be renewed by us).

Limits: Crunchtime at most four requests in flight in total (two per job), everyone drops to one on a 429. Oracle one request at a time. No timers anywhere.
## Dec 31, 9:30 PM: the gap on Delivered and rung up, run down (branch `gap`)

- `dunkin_sellthrough()` is untouched and still answers. `dunkin_sellthrough2()` has every one of its fields under the same name with the same math, and on top: pieces rung up under other buttons (fancies on their own buttons, other box sizes, Munchkin tins and buckets), pieces rung up free on an offer, what is left after every button in pieces and at the kitchen's price, the buttons counted with the pieces in one, the names left out, each delivered product and whether it has a button here, the middle store, the smallest packs next to what was rung up (`smallest`), deliveries with no register lines on file (`not_compared`), and whether the register's lines add up to the day's net sales (`register`). Two files in `supabase/migrations`, both applied; each matches the database (same md5 of the function body).
- The tab (Donuts > Delivered and rung up) reads `dunkin_sellthrough2()`. If that can't answer it reads `dunkin_sellthrough()` and shows what it showed before.
- How a register name is read: "N Donut(s)", "1 Specialty Donut" and "N Munchkin(s)" are N pieces. D-Variety and F-Variety lines at $0 are the flavor picked, not a piece (there are far fewer of them than pieces). F- lines with a price are a fancy on its own button. Any other name with "Munchkin" and a number is that many pieces. Lines starting 999 are discounts: they carry dollars, never pieces.
- `ct_items_day.part` is true when a line is a child of another line on the check (a modifier, or a piece of a combo). It is false on every row on file: Crunchtime's feed sent no parent line numbers, so modifiers sit beside items as lines of their own.
- Checked, and how: the register's lines add up to each store's net sales for the day. The kitchen's day is the selling day: stores closed on Christmas have orders dated the day before and the day after and none that day, and Crunchtime's own copy of one store's Supplyit orders shows the same pieces on the same date. One delivered piece is one piece: Crunchtime carries the same lines with unit "Ea" and a pack of 1. No credits or returns: no order line is below zero and every invoice adjustment is a fee. Oracle's item mix lists the same donut, Munchkin and fancy buttons and no combo that holds a donut, and it shows discounts attached to the item, so a free donut is a donut rung up with a discount line.
- Not on file, so not known: a count of what was thrown out (Supplyit's waste screen is empty; Oracle has a "Menu Item Waste" report that nobody has pulled), pieces given away without ringing them up, moves between stores, item lines before Dec 24, and which flavor each rung-up piece was.
- The smallest packs math is an estimate and says so on the page. It is not a target and not a count of anything thrown out.

## Dec 31, 9:50 PM: Schedule, Settings and the new Delivered and rung up are live (branch `views6`)

- One deploy with everything merged so far: the Schedule page (first time live), Settings (People and Account), Donuts > Delivered and rung up on `dunkin_sellthrough2()`, and National DCP > Price changes with its new wording.
- Schedule, checked on the real `dunkin_schedule_get`, `_list` and `dunkin_hours` answers with made-up people, at 390 and 1280, light and dark (also 360, 768, 1024 and 1440 for the sheet): a box on the sheet now grows taller instead of cutting off what is typed (two shifts sit on two lines), boxes are 16px on a phone so tapping one does not zoom the page, and Day totals no longer runs past its card on a small phone or a tablet.
- The save was proven against the database inside a transaction that was rolled back: what the page sends (store, week, rows of a name and seven boxes) saves, comes back the same, and a second save replaces the first. Refused with a reason: a week that is not a Sunday, a store that is not on file, a row without seven boxes, a box that is not text, rows that are not a list. Someone who is not on the members list gets nothing. `schedules` is empty afterwards.
- National DCP > Price changes: each month's number is labeled as the average paid per case (the month's total divided by the cases shipped), with the line "When a price changes partway through a month, that month shows a blend." Three months are on file for the one store read, so a row says which two months it compares.
- Settings: drawn with the people job's own script (`app/test/settings.draw.ts`, made-up people, nothing sent to the real function) on this build: 106 pictures, no problems. Nothing was created, reset, changed or removed on the live `admin-users` function.
- To publish: build, take the old bundle out of `site/assets` by name, copy `app/dist/.` over `site/`, copy `site/` to a new folder and deploy that folder.
## Dec 31, late: emailed reports (branch `email`)

- Two reports by email, as for the Dave's stores: a daily one (the latest complete day next to the same weekday a week earlier) and a weekly one (the last full week, Monday to Sunday, next to the week before). Both are drawn on the server from tables on file. No browser, no AI model, and no outside service except Resend when something is sent.
- Nothing has been sent and nothing can be yet: `RESEND_API_KEY` is not set and the master switch is off. **Nothing runs on a timer.** What a schedule will take is in `docs/email_schedule.md` (its SQL is not applied).
- Database (migration `20270101060000_email_reports.sql`, applied Dec 31, 9:21 PM Central, same md5 as the file): `email_settings` (one row; `sending_on` false, from `Flattop Reports <reports@flattop.ai>`), `email_prefs` (who is switched on), `email_log` (what was sent, by `user_id` only: no address is ever stored). Row security on, no policies, nothing granted to `anon` or `authenticated`. `email_daily_data(day)` and `email_weekly_data(week end)` return the numbers and can be run by the service role only.
- Function `email-reports` (verify_jwt on, origin `https://flattop-dunkin.netlify.app` only; the repo copy is what is deployed). The caller must be signed in and in `members`. Actions: `state`, `preview` (works with no key), `set_pref`, `test` (to the caller's own address only, taken from their token on the server); owners only: `set_pref_for`, `set_sending`, `send_now` (refuses unless the key is set and sending is on; one email per person, kind and report date; `dry: true` works it out and sends nothing). `index.ts` wires it, `core.ts` holds the rules, `daily.ts` and `weekly.ts` draw the emails, `look.ts` is how they look.
- Page: Emails, its own item in the sidebar (`app/src/dunkin/pages/Emails.tsx`). Live previews of both, "Email me the daily report (and the weekly one on Mondays)", "Send me a test", and for owners the master switch (asks before turning on), who gets them, Send now (says who first) and the recent sends. Merged but not deployed to Netlify from this branch.
- Rules the emails keep: real numbers only, and a missing one reads "Not in yet" with the reason; every comparison names what it is compared with and counts only stores with a number on both sides; store totals only; the one target is food cost at 28%, and only where both suppliers' bills are on file. A week is added up only when all seven days are in.
- The donut block uses the first rule (`dunkin_sellthrough`: 1, 6 and 12 donuts, specialty donut, Munchkins 1 to 50) with its note word for word. The fuller split on the Donuts page (`dunkin_sellthrough2`) is not in the email.
- Check it: `deno test supabase/functions/email-reports/core_test.ts` (every refusal and every action against a fake database and a stand-in mail service), and `(cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/emails.draw.ts /tmp/emails-shots` (the page on a phone and a laptop, light and dark). Neither sends anything or reaches the real project.
- For Sheel, in order: 1. add `RESEND_API_KEY` under Edge Functions > Secrets in Supabase (the key the Dave's product uses, or a new one from the same Resend account); 2. open Emails and press "Send me a test"; 3. switch on who should get them; 4. turn the master switch on; 5. press "Send the daily report now" when you want one to go.

## Dec 31, 10:20 PM: Emails, Stores > Years and the kitchen screen card are live (branch `views7`)

- One deploy: the Emails page (first time live), a new Stores > Years tab, the reworked Today so far card, and a line on the Schedule page.
- Stores > Years (`app/src/dunkin/pages/Years.tsx`) reads `dunkin_years('months')` and `dunkin_years('stores')`. Month by month: sales on the days on file ("14 of 31 days on file"), the same month a year before with its own day count, and the change only on dates that are on file in both years, store by store. By store for this month, 3 months or 12 months, with the total added up from the stores in view (a state adds up to its own stores). The four numbers on top are the latest month on the dates both years have, and say how many days that is. Months are not split by state (the function gives all stores or one store). Nothing is judged.
- Today so far: "Speed of service today" is now "Time on the kitchen screen today", with "Until cleared (expediter)" and "Prep screen". Oracle stores both in hours (0.1215 is 7 minutes 17 seconds); the page shows minutes and seconds. A zero from Oracle reads "None", with a line saying what that means.
- Emails: drawn with the email job's script on this build (52 pictures, every check passed) and looked at as a member and as an owner at 390 and 1280, light and dark. Nothing was sent and the live function was not called. Found and fixed: on a phone the preview cut off the right side of the email (the card is narrower than a phone's inbox and the frame hid what ran past it). The email is now drawn at a small phone's width (375) and shown smaller. The script now checks each piece of the email against the frame's edge. The email's own layout needs about 355 wide, which real phone inboxes have.
- Emails also now shows words and "Try again" if the function's answer is not the settings or a preview, instead of the error screen.
- Schedule: "Anyone with access can save a store's week." sits under Save.

## Dec 31, 10:30 PM: Schedule 2, the database side (branch `schedule2-data`)

- Migration `20270101043000_schedule2_data.sql`, applied 10:25 PM Central (each function in the database has the same md5 as the file). Additive: table `schedule_rosters`, helpers `sched_holiday` and `sched_person` (closed to the page), and four functions for the page. How each number is built, and words the page can quote, are in `docs/schedule_data.md`.
- `dunkin_schedule_demand(store, week)`: for each of the seven days, what the store usually does hour by hour: the average of the most recent same weekdays on file before the week (at most eight, none more than 13 weeks older than the newest, holidays left out), with the days used listed. A holiday is built from the same holiday a year earlier when that is on file by the hour. Also the same week a year earlier, what an hour of labor cost over the latest 28 days on file, and the store's own transactions and sales per labor hour and labor as a percent of sales.
- `dunkin_schedule_actual(store, week)`: hours clocked, overtime hours, cost, net sales and transactions for the days of that week that are over. Store totals only.
- `dunkin_roster_get(store)` and `dunkin_roster_save(store, people, settings)`: the people a store schedules (name, role, most hours a week, minor, when they can work, a note) and its settings (its own transactions per person per hour, its role names, its usual week). The save is the second thing the app writes: an upsert of that one store's row. Names stay in that table and the operator's browser, like a schedule's.
- A day counts only once it is over (Central time). Transactions are always checks counted by the hour they were rung; the registers' own daily count runs about 2% lower and is never mixed in.
- Proven on the project inside rolled-back transactions with made-up people (save, replace, another store untouched, bad input refused, non-members refused), and with the public key (permission denied on all of it). Nothing was left behind: `schedule_rosters` is empty.
- Not built, and what it would take: overtime against hours actually worked per person. The clock-in feed already answers by employee number and the pull throws that part away; keeping it needs the owner to change the "store totals only" rule, one table of hours by employee number (no names, no pay) and a typed employee number on a roster person. See the doc.
- Oracle by quarter-hour (`orc_store_quarter`) exists but had no rows yet. The demand function does not read it: Oracle counts about 4% more transactions than Crunchtime on the same days, so all three reads would have to move together. See the doc.

## Dec 31, 11:55 PM: every day on file can be picked; Years on the second function; four weeks of kitchen screen times (branch `views7`, second deploy)

- `dunkin_history()` was already limited to the last 60 calendar days, so it was never going to grow to 18 months, but for the same reason a day further back could not be picked at all. Migration `history_window` (applied through the approval card) changed it to the latest 35 days ON FILE plus `days` (every day on file with how many stores have sales and labor) and `from`, and added `dunkin_history_days(p_from, p_to)` for an older stretch of up to 62 days. Measured: 508 KB and about 235 ms before; about 410 KB now; about 565 KB with the window full. An older stretch is 55 ms for three weeks.
- The app (`core.ts`): the first read fills the latest weeks and the list of every day on file. Picking a day outside what has been read asks `dunkin_history_days` for the four weeks before it and the week after, keeps them, and every page adds up as for a recent day. If that read fails the page goes back to the latest day and says so. It still works on the old function shape (no `days`): then only the days read can be picked.
- The day picker: days that aren't on file can't be picked; the arrows and the month arrows step over them; a line in the calendar names what is missing ("Not on file yet: Dec 1 to Dec 16, 2026, and Jan 1 to Nov 26, 2026. Past days are still loading."); an arrow step that passes over a missing stretch says so under the top bar. A picked day in another year than the latest day shows its year ("Wed, Dec 10, 2025").
- Stores > Years reads `dunkin_years` v2: same stores and same days for every change, "Last month" beside this month, 3 months and 12 months, the month in progress says through which day, a store counts on a day from $100, and a "Store by month" grid (sales change on a year before, or labor share). It says once that only July 2026 and later can ever have a year before. In the first week of a month the four numbers on top are the last whole month.
- Today so far > kitchen screen card: "Today" (as before) or "4 weeks" from `dunkin_orc_kitchen` for the four weeks ending the day picked: each store's middle day on the expediter and prep screens, days under 5 minutes, and the function's reading in plain words (reads as a service time / screen cleared late / no expediter time).
- NOT done on purpose: the "by store" list on Today so far does not follow the day picked yet. `dunkin_orc_days` doubles one to three stores on most days and does not mark them yet, and its all-stores rows carry no kitchen times. It waits for the "doubled" mark and corrected figure the Oracle job is adding.
- Data: "Days on file from Crunchtime" lists every day on file (35 at a time) with the store counts from the function.

## Jan 1, 2027, 12:40 AM: Today so far follows the day picked; a store's day by quarter-hour (branch `views8`)

- Today > Today so far now has the day picker in the top bar. Two cards follow it: "Sales by store" and "Time on the kitchen screen" (which switches to its 4 weeks). A line at the top says so and jumps to either card. Every other card on the tab is one reading of today and carries a gray tag that says so.
- Sales by store (`ByStore` in `app/src/dunkin/pages/SoFar.tsx`) reads `dunkin_orc_days(day, day)`. A switch on the card goes between "Latest reading" (today so far, as before) and the day picked. It starts on the latest reading unless an earlier day is already picked, and moves to the day as soon as one is picked on the tab. For the day: net sales, checks and average check for every store with sales, a total, and how many stores had sales. A store Oracle counted twice has the line "Oracle counted this store twice that day; shown corrected" under its name (the function already halves it). A store with no Crunchtime sales to check against says "Not checked yet"; when that is most of the day it is said once above the table instead. Stores with no sales and no checks are left out and counted in "N of M stores had sales". When the same weekday a year before is on file it shows beside, with a gray change that counts only stores with a number in both years; when it is not, one line says it isn't on file yet. A day Oracle doesn't have says "Not loaded yet" and which days are on file.
- A store's page has a new card, "Through the day, every 15 minutes", from `dunkin_orc_quarters(day, store)`: transactions or sales by quarter-hour, the busiest 15 minutes and the busiest hour (any 60 minutes), and a line that these are Oracle's numbers while the top of the page is Crunchtime's. It names the day. On a day that is not on file it says "Not loaded yet", which days are on file, and offers the nearest one. Labor cost by quarter-hour is in the same answer and is not shown yet.
- Text fields: the rule that keeps them at 16px (so an iPhone does not zoom the page) now applies by screen width as well as by touch. Measured on the sign-in page in an iPhone emulation on WebKit and Chromium: 16px before and after (the touch rule already applied there); at 390 wide with a mouse: 15px before, 16px after. The search box is 17px.
- Seen at 390 wide and fixed: the "View as" picker was cut to "All stor..." on every page with the day picker (its arrow now gives way on a narrow phone); the 7 days / weekday / By hour switch on the home page ran past its card; store names in the heat maps were cut mid-letter with no dots; "Fri 25" sat on one line above the busy hours grid while the other days took two. The delivery app bars (Today so far, Items > How it was paid) were green and are now blue: nothing is judged, so gray and blue only.
- Checked with `/tmp/real/dunkin/shot10.py` on the real answers of both functions (saved under `/tmp/real/dunkin/ans/`, never committed): every page at 390 and 1280, the new cards also in dark, no page scrolls sideways, no text field under 16px at 390. The Emails and Settings drawing scripts and the schedule checks pass on this build.
## Schedule, version 2 (branch `schedule2`, not deployed from this branch)

The Schedule page is now a calendar you build a week in, on top of the same saved week as before.

- **What is saved has not changed.** Table `schedules`, through `dunkin_schedule_get / _list / _save`: rows of a name and seven texts, Sunday first. The calendar reads each text into shifts with the first version's reader and writes a day back as clean text that the same reader reads to the same shifts ("6am-2pm", "4:30am-11am", "7pm-5am", "6am-10am, 4pm-8pm"). A box the calendar never touches stays letter for letter as typed, so a week saved by the first version opens unchanged. A box the reader can't read is never rewritten: it shows as a "Not read" card and is fixed in the Sheet view.
- **Four views of one week**, switched with one control: Week (people down, days across, a card a shift; tap a box to add, drag a card to another day or person, Alt to copy), Day (a timeline from the store's first usual hour to its last, overnight included; drag a bar to move it, drag an end to stretch it, quarter hours), Sheet (the first version's text grid, with paste from a spreadsheet) and Print (one landscape page). On a touch screen a tap opens a sheet from the bottom with start and end steppers, that person's usual shifts, copy to other days and remove. Every change can be undone (the bar at the bottom, the arrows, Ctrl+Z).
- **Reads** (all written by the `schedule2-data` job; how each number is built is in `docs/schedule_data.md`): `dunkin_schedule_demand` (usual transactions and sales by hour for each weekday, the store's pay for an hour, its usual share), `dunkin_schedule_actual` (hours clocked, overtime, sales and transactions for days already worked, store totals) and `dunkin_roster_get`. **Writes**: the week on Save, as before, and the store's roster and settings through `dunkin_roster_save` (people, his own "transactions one person handles in an hour", added roles, the usual week). When one of these functions is missing or fails, that part of the page says "Not set up yet" and the rest works.
- **Nothing is judged.** People needed is the hour's usual transactions divided by the manager's own number, to the nearest whole person; "thin" is a whole person short and "heavy" a whole person over, said in words. No red or green anywhere on the page, focus rings included. Warnings (over 40 and close to it, under 10 hours between a close and an open, a shift over 10 hours, outside a person's usual hours, over their maximum, on twice at once) are lines and quiet marks; none stops a save. Labor cost is an estimate and says what it is built from: scheduled hours times the store's hourly labor from clock-ins.
- **Names** stay in the store's own rows and the browser. Nothing in the page logs or sends them. The tests and the drawing script use made-up people only.
- Code: `app/src/dunkin/schedule/` (`model.ts` is the arithmetic with no screen in it; `state.ts` the reads, the save and the undo steps; `WeekView`, `DayView`, `SheetView`, `Sheets`, `Roster`, `Planner`). The page itself is `app/src/dunkin/pages/Schedule.tsx`; the first version's reader is still `app/src/dunkin/schedule.ts`.
- Check it: `node app/test/schedule.test.ts` (the first version's 19 checks), `node app/test/schedule2.test.ts` (text out and back for every quarter-hour start and length, overnight, snapping, each warning, people needed, labor, planned and worked), and `(cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/schedule.draw.ts /tmp/schedule-shots`, which drives the built page with made-up people on a phone, a laptop and a wide screen, light and dark (set `WIDE_CHECK=1` for a 360 phone, a tablet and a 1024 laptop too), and fails on a sideways scroll, a long dash, a raw value, a page error, or any red or green. Nothing it does reaches the real project.
- `app/tsconfig.json` has `allowImportingTsExtensions`, so the arithmetic can be run by plain `node` in the tests.
- Not done: dragging with a finger (a tap opens the sheet instead), quarter-hour detail under the Day view (`dunkin_orc_quarters` exists for past days), and per-person worked hours, which the owner does not keep.

### Jan 1, 2027: Supplyit tidy step now handles only what is new

- `sup_refresh()` used to re-read every Supplyit reading and rewrite every row on each run (about 370 MB of scratch space a run, and growing). Two "No space left on device" errors on scratch files showed in the database log that night (from check queries, not from the loads), so the step was changed before it got heavier.
- Now a one-row table, `sup_refresh_state`, remembers the last reading handled. Each run reads at most 100 newer readings, oldest first, and answers `more: true` when others are left: call it again until `more` is false. First run after the change: 33 readings, 52,005 order lines, about 80 MB of scratch space.
- A row is filed only when the store written in the row is the store that was chosen on the page (`LocationCode` on orders, `CustomerCode` on invoices). Rows of another store are left out and counted in `skipped_other_store`; they stay in `raw_pulls`.
- `sup_refresh_rewind(p_to)` moves the mark back (never forward) to read again from a reading id. After it, call `sup_refresh()` until `more` is false, because a newer reading must win.
- Rule for everyone checking the database: one heavy function per statement, a store or a short date range where it takes one, never a statement that expands every reading in `raw_pulls` at once.

## Jan 1, 2027, 2:00 AM: Schedule 2 checked and live; labor cost on a store's quarter-hours (branch `views8`, second deploy)

- The visual scheduler (branch `schedule2`, merged) is deployed for the first time. On this build: `node app/test/schedule.test.ts` (19) and `node app/test/schedule2.test.ts` (25) pass; `app/test/schedule.draw.ts` with `WIDE_CHECK=1` drew 247 pictures with no problems (phone, laptop and wide, light and dark, plus a 360 phone, a tablet and a 1024 laptop).
- Seen on one store's REAL `dunkin_schedule_demand` and `dunkin_schedule_actual` answers (three weeks, saved outside the repo; the people on screen are the script's made-up ones, and no saved `rows` or `people` were read): Week, Day, the labor panel and Planned and worked, at 390 and 1280, light and dark. Each day says how many days it is built from; New Year's Day says it is built from ordinary Fridays; the week in progress shows four days worked and three "Not worked yet". The phone bottom sheet (change, add, copy to other days) and the roster drawer were looked at on the made-up store at 390 and 1280.
- The roster save was proven on the project inside one transaction that was rolled back, with exactly what the page sends (kept by the drawing script with `KEEP_SENT=<file>`, made-up people): 12 people and the store's own number save and read back the same; a second save with 14 people, an added role and a usual week replaces the first and reads back the same; no other store's row exists inside the transaction. Afterwards `schedule_rosters` has 0 rows and the test member is gone.
- Put back near Save: "Anyone with access can save a store's week." Fixed on a phone: the week picker cut its own label ("..., sav"); it now leaves "saved" to the status line right under it.
- Left as built, and worth the owner's eye: shifts are colored by role (yellow, purple, blue, gray, pink). No red and no green, and nothing is judged by a color, but it is more than gray and blue.
- A store's "Through the day, every 15 minutes" card has a third choice, Labor cost: Oracle's store labor cost by quarter-hour (a store total, no names), the day's labor as a share of net sales, the hours with the most and the least labor for their sales, and a table of every hour with its sales, its labor cost and labor as a share of sales ("no sales" where an hour had none). Touching the chart says the hour's share in words. It says that Crunchtime's labor dollars at the top of the page are kept differently and can differ.

## Jan 1, 2027: Home, worth a look in dollars, ranks, food cost next to the line, one page per store (branch `more`)

- **Where the app opens**: Home (`app/src/dunkin/pages/Home.tsx`), first in the sidebar and in the phone's bottom bar (Home, Today, Stores, Labor, More; Items moved into More). Today is unchanged. An address with no page in it opens Home.
- **Home > Overview**: the day and the 7 days ending on it, against a week earlier and a year earlier; the short "Worth a look" list; the stores that moved most against a year ago, each with what moved it (checks or the average check); food cost for the month next to the 28% line; what is not in yet.
  - "A year ago" is the same weekdays, 364 days back. Every comparison is the same stores on the same days on both sides, with the number of stores. When either side touches a holiday (Thanksgiving and its week, Dec 24, 25, 31, Jan 1, July 4) the page says so and gives the same-date figure as a second reading.
  - For one state the day's year-ago figure is not split yet (the function carries it for all stores only); the 7 days are.
- **Home > Worth a look**: every row with its store, its dollars, its dates and, on a tap, how it was worked out. Most dollars a week first; rows under $100 a week are folded into one line (the list's own cut, not a target). Rows are never added up: some are estimates and some are upper limits.
- **Home > Ranks**: every store ranked by sales against a year ago, sales, labor share, overtime hours or food bought, each row with the numbers that drive its place and the middle store. An order, not a grade.
- **Home > Food cost**: the owner's food cost view. Food alone and food with paper, both next to 28%, for the month picked; month by month; by store. Not colored until the owner says what the 28% counts. "Bought, not used" stays on it until month-end stock counts adjust it.
- **One store** (`app/src/dunkin/pages/Store.tsx`, `#/store/<number>`): where the store stands and why in one line, what is worth a look there, then sales, checks and average check, labor, food cost, donuts delivered and rung up, vendor prices that stepped, cash with voids and comps, the kitchen screen. Opens from every row on Home. The older day view is one tap away (`#/stores/<number>`). To make "Open store" in the store panel land here, change `go("stores", s.code)` to `go("store", s.code)` in `parts.tsx` (not done: that file is shared).
- **Words and math** for every row live in `app/src/dunkin/worth.ts`. Nothing is computed there except adding up the stores in view, ranks and the dollars over the 28% line (percent over the line times the month's sales).

### The database side (migration `20270101090000_dunkin_worth.sql`, applied; both bodies have the same md5 as the file)

- `dunkin_worth(p_day)`: head (the comparisons above), items, missing, one row a store for 28 days, and how many stores each rule judged. No target is used. Rules, each a store against its own last four weeks:
  - labor: labor dollars as a share of sales in the 7 days, when higher than in each of its four weeks before. Dollars = the share above its own four-week share, times the 7 days' sales.
  - overtime: an hour or more, and more than in each of its weeks before. Dollars are an estimate of the extra half-time: half the store's straight-time cost an hour (labor dollars / (regular hours + 1.5 x overtime hours)) times the hours.
  - voids, comps: the labor rule on their share of sales.
  - over or short: only days a deposit was keyed (a day with none reads as short by the whole day's cash, which is not cash missing), the 28 days before the day picked. Listed when short on more than half of seven or more keyed days, and short in total.
  - missing: no sales on the day but sales on two or more of the seven before; marked open and never a day of sales; sales and no clock-ins; no deposit keyed in 28 days.
- `dunkin_worth_more('donuts')`: from `dunkin_sellthrough2()`: stores whose share of delivered donuts or Munchkins rung up is in the lowest quarter. Dollars are an estimate and an upper limit: the pieces it would have rung up at the middle store's share, at the kitchen's price.
- `dunkin_worth_more('prices')` is applied but NOT read by any page: vendor prices have one source, `dunkin_prices` (the Prices page's function), so Home, the store page and Prices can never show two numbers for one thing. Home takes its "Vendor prices stepped up" row from `steps` and `basket`, and "The bills show two price lists" from `lists`; the store page asks `dunkin_prices('steps', null, <store>)`.
- Food cost comes from `dunkin_food` as it stands.

### How the pages read (so the database is never asked for everything at once)

Home reads `dunkin_worth` first (sales, labor and cash: nothing from the bills, about half a second), then one answer at a time, each only after the one before: donuts, then the food cost months. Food cost by store and vendor prices are read from the bills only when the Worth a look tab, the Food cost tab or the food rank is opened, and are kept for the visit. The store page reads the short list, donuts, then that store's own food cost and price steps (both small), then the kitchen screen.

### Check it

`(cd app && npm run build) && NODE_PATH=$(npm root -g) npx tsx app/test/home.draw.ts <answers folder> <pictures folder> <store numbers>`: draws Home (every tab, one state, a day back, a row opened) and the store page on a phone and a laptop, light and dark, from saved answers, and fails on a sideways scroll, a long dash, a raw value, a page error, an unanswered request, two reads at once, or the bills being read before the list is opened. No answers are kept in the repo.

## Jan 1, 2027, 3:40 AM: Home, the store page and Prices are live; all-store food cost is switched off for now (branch `views8`, third deploy)

- Merged from main and deployed for the first time: Home (Overview, Worth a look, Ranks, Food cost; the app opens there) and the one-story store page at `#/store/<number>` (branch `more`). `app/test/home.draw.ts` on this build, from the saved real answers: 44 pictures, no problems, including its read order (the short list first, one read at a time).
- **All-store food cost is OFF** (`FOOD_ALL = false` in `app/src/dunkin/worth.ts`). With 18 months of bills on file the all-store `dunkin_food` read runs past the time the app is allowed. While the switch is off no page asks for it: Home's food card, the Food cost tab and the "Food bought" rank say "Food cost is being prepared", and the food rows drop out of Worth a look. A store's own page still reads that one store's food cost. `home.draw.ts` reads the switch from the source and fails if any all-store food request is made while it is off. To turn it back on: set `FOOD_ALL = true` once the summary table the function will read is in, build, run `home.draw.ts`, deploy.
- **Prices** (`app/src/dunkin/pages/Prices.tsx`, `#/prices`, in the sidebar and in More) reads `dunkin_prices` one part after another and only on that page: `basket`, then `steps` (one read for every vendor, the same one Home makes, so the two pages show the same counts and dollars), then `lists`; `item` when a product is tapped.
  - One card for each vendor: what the latest delivery day's cases (pieces, for the donut kitchen) cost against the same ones at each store's own earlier price, the biggest move between two delivery days in words, and an estimate "if it holds" from the steps on the list. The line is every delivery day; gray bars under it are how many stores had a delivery that day, so a thin day reads as thin. A vendor with no change gets one sentence.
  - "Prices that stepped and stayed": rose or fell, with was, now, the change, how many of the stores that buy it the step has reached ("at 53 of 101 stores so far"), dollars a month if it holds and, where it has not reached every store, dollars if it does. Prices are written as Home writes them (`priceOf`).
  - Tap a product: the middle price on every delivery day on file with the lowest and highest store as a band.
  - "Two price lists": what the bills show (each price, how many stores and which states), how far apart, and an estimate of the gap a month. It says it may simply be two kitchens or two warehouses.
- National DCP: the "Price changes" tab (one store, month averages) is gone; a button on that page and the old address lead to Prices. `dunkin_dcp_prices` is not on any screen: each store's own price per delivery since January already comes from `dunkin_prices('item')`.
- Data: one quiet line, "Crunchtime's own price file": what each vendor billed against the prices Crunchtime expected when the bill was entered, from `dunkin_prices('stale')`.
- The store panel's "Open store" goes to the new store page; its last card links on to the day view (`#/stores/<number>`), where the quarter-hour card is.
- Checked: every page at 390 and 1280 with `shot10.py` (no page scrolls sideways; the Prices page also in dark and with the function failing, which reads "Not in yet" with a Try again); the order of its reads printed by the script (basket, steps, lists, then item on a tap); Emails 52 and Settings 106 pictures, schedule 19 and 25 checks, the scheduler's phone set 31 pictures: all pass.

## Jan 1, 2027, 7:45 AM (UTC): month by month, food cost for every store again, how people order, offers, what a store bought from the distributor (branch `views8`, fourth deploy)

- **Stores > Years > Month by month** (`app/src/dunkin/pages/Months.tsx`, from `dunkin_orc_store_months(p_code)`): each month of the latest year against the same month a year before.
  - The group's lines use only the stores with sales in every month of both years. The page works that set out itself from `rows` (95 stores today) and says so in the card and on the table's pinned row, so a store that opened part way through can't lift a month.
  - Three lines as a percent change: sales, checks, average check. One sentence under the title is built from the numbers (which months sales were below, since when checks have been below, whether average check was above in every month).
  - "Sales per store per day": both years, so a 28-day month reads fairly next to a 31-day one.
  - A table by store: the year and each month against its own month a year before. A dash where the store had no sales in that month a year before, never a zero. Sortable; a row opens the store's page. A picker turns it to checks or average check. A phone shows the year and one month, chosen by "Month shown".
  - The foot says these are Oracle's monthly totals, how closely they match Crunchtime, that checks are counted a little differently, and how many days of the newest month are not yet compared with Crunchtime (from `unchecked_days`).
  - "Same dates" keeps the earlier Crunchtime view.
  - The store page (`#/store/<number>`) gains the store's own months (sales a day, both years) and "How people order"; they are read after the kitchen card, one after another.
- **Food cost for every store is back** (`FOOD_ALL = true` in `worth.ts`; the function now reads its summary tables). Where a store has two stock counts the page leads with what was used and names the count days; what was bought sits beside it. The store-by-store figure says plainly that it is food and paper together. Nothing is colored except food cost against the 28% line.
- **Home > Worth a look** asks vendor prices a part at a time (`steps`, then `basket`, then `lists`), never `'all'`; `home.draw.ts` fails if that order changes or two reads overlap.
- **Prices**: each vendor's card now gives the vendor's full count and dollars from `steps.totals.by_vendor` of the one all-vendor read, so the cards add up to Home's total to the dollar. The line "Worked out <time>" comes from `as_of`. An answer without `by_vendor` falls back to the listed rows and says "its N biggest rises".
- **Stores > How people order** (`Order.tsx`, `dunkin_orc_month('order_type')`): each store's share of sales or checks, or its average check, by drive-thru, mobile, eat in or carry out, delivery apps and kiosk, next to the middle store; a map of every store; says how many stores are on file for the month.
- **Items > Offers** (`Offers.tsx`, `dunkin_orc_offers`): dollars given away at the register by day and by offer, for the day picked, 7 days or 28 days; the tallest day is named in words so a one-day spike is read as one day.
- **National DCP > What a store bought** (`DcpSpend.tsx`, `dunkin_dcp_spend`): food, paper and other by month for one store at a time.
- Checked on saved real answers: every page at 390 and 1280 wide with `shot10.py` (212 looks: no page scrolls sideways, no text field under 16px on a phone, no long dash or raw value on screen); the month view's pinned row reads +6.3, +8.8, +7.2, +5.5, +5.6, +3.9, +1.2, -4.2, -10.8, +0.6, -2.3, +1.1 for January to December; `home.draw.ts` with three store pages, 52 pictures, no problems, one read at a time; Emails 52 and Settings 106 pictures; schedule 19 and 25 checks.
- Found while drawing and fixed before it went live: "How people order" kept a piece of state below an early return, which broke the page once its answer arrived.
