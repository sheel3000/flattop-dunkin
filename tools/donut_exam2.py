#!/usr/bin/env python3
"""Exam 2 of docs/donut_test_plan.md: the same rule, the same scoring (tools/donut_exam.py, unchanged), with what was rung up read from Oracle. It only tests. Nothing places, changes or sends an order.

  donut_exam2.py sql FROM TO ...     prints the four queries whose answers fill the copy (pairs of days; rows only, no results)
  donut_exam2.py load --db exam2 --template exam --price E1.json LINES KITCHEN REGISTER WEEKS ... --low LOW.json     fills a local copy. Prints row counts only
  donut_exam2.py join A.json B.json --out BOTH.json     the two stretches as one file
  donut_exam2.py read BOTH.json LOW.json --peek BOTH_PEEK.json --out LINES.csv     the one look: donut_exam.py score for both together and for each stretch, the handed-out table, and the result without days with oddly few Munchkins

What is different from exam 1, and nothing else:
- Rung up: orc_items_day, by button. Names of sizes are the same as Crunchtime's, so register_pieces() reads them. Family Fancy is a piece a button. Flavor lines (Bakery Modifier) are never pieces.
- A store-day counts only if its week was read and the kitchen delivered. Left out, to learn from and to score: days whose pieces of everything per check are under 0.6 or over 1.6 times that store's middle in that stretch (Oracle sometimes doubles a day).
  That is decided on everything the store sold, never on donuts or Munchkins.
- A store-week counts only if Oracle's answer is whole: for donuts and for fancies, each day, the family's own total in the raw answer, the lines under it, and what was filed are the same number. Otherwise the week is left out and counted.
- Shown beside the result, never instead of it: without store-days that rang up under half the store's usual Munchkins a check, in case lines were missing that no total shows.
- Price: each store's own net price a piece in exam 1's days, October 25 to December 2, from exam 1's own input file. A store without one: all stores together. Cost: what the kitchen charged that day.
"""
import argparse, collections, csv, datetime as dt, json, os, subprocess, sys, tempfile
P = argparse.ArgumentParser(); S = P.add_subparsers(dest="cmd", required=True)
a = S.add_parser("sql"); a.add_argument("days", nargs="+")
a = S.add_parser("load"); a.add_argument("--db", required=True); a.add_argument("--template", default="exam"); a.add_argument("--price", required=True); a.add_argument("--low", required=True); a.add_argument("files", nargs="+")
a = S.add_parser("read"); a.add_argument("file"); a.add_argument("low"); a.add_argument("--peek"); a.add_argument("--out", required=True)
a = S.add_parser("join"); a.add_argument("files", nargs=2); a.add_argument("--out", required=True)
A = P.parse_args(); PG = "psql -q -At -v ON_ERROR_STOP=1 -h /tmp/sgpg -p 5877 -U postgres".split()
def sql():
    w = " or ".join("day between '%s' and '%s'" % (x, y) for x, y in zip(A.days[::2], A.days[1::2])); k = "k as materialized (select product_code, product, category, row_number() over (order by product_code, product, category) i from (select distinct product_code, product, category from sup_order_lines where (%s) and donut_group(category) is not null) q)" % w
    print("-- 1 lines\nwith %s select (select jsonb_agg(jsonb_build_array(i, product_code, product, category)) from k) k, string_agg(l.location_code||','||to_char(l.day,'YYMMDD')||','||k.i||','||coalesce(l.starting,0)||','||coalesce(l.cust_adj,0)||','||coalesce(l.invoiced,0)||','||coalesce(l.unit_price::text,''), ';') s from sup_order_lines l join k using (product_code, product, category) where %s" % (k, w))
    print("-- 2 kitchen\nselect jsonb_build_object('gd', (select jsonb_agg(jsonb_build_array(location_code,day,grp,standing,changed,delivered,kinds,smallest,dollars)) from donut_group_days where %s)) a" % w)
    print("""-- 3 register
with w as materialized (select w.location_code c, w.week_end - 7 + k as day, w.week_end > date '2026-06-01' late, w.pieces[k] p, o.checks from orc_items_week w cross join generate_series(1, 7) k left join orc_store_day o on o.location_code = w.location_code and o.day = w.week_end - 7 + k where w.location_code in (select code from sup_stores)),
m as (select c, late, percentile_cont(0.5) within group (order by p / checks) mid from w where checks > 0 and p > 0 group by 1, 2),
q as (select i.location_code c, i.day, sum(i.qty * r.pieces) filter (where r.grp = 'Donuts') d, sum(i.qty * r.pieces) filter (where r.grp = 'Munchkins') m from orc_items_day i cross join lateral register_pieces(case when i.family = 'Fancy' then 'F-' || i.item else i.item end, 1) r where %s group by 1, 2)
select jsonb_build_object('reg', (select jsonb_agg(jsonb_build_array(w.c, w.day, coalesce(q.d, 0), coalesce(q.m, 0), coalesce(w.p / nullif(w.checks, 0) / m.mid not between 0.6 and 1.6, w.p > 0), w.checks)) from w left join m using (c, late) left join q on q.c = w.c and q.day = w.day where %s), 'unread', (select jsonb_object_agg(item, q) from (select item, sum(qty) q from orc_items_day where item ~* 'munchkin' and family not in ('Bakery Modifier') and item !~* 'empty|straw|toy' and not exists (select 1 from register_pieces(item, 1)) and (%s) group by 1) z)) a""" % (w, w.replace("day between", "w.day between"), w))
    print("""-- 4 whole weeks, 15 answers at a time: offset 0, 15, 30 ... until it gives none
with x as (select t->>'text' txt, t->>'sent' sent from raw_pulls w cross join lateral jsonb_array_elements(w.body->'texts') t where w.id in (select distinct raw_id from orc_items_week order by 1 limit 15 offset 0) and t->>'text' like '{"reportId":13150,%%' and t->>'sent' ~ '"selectionSystemTypes":\\[""\\]'),
h as materialized (select txt::jsonb#>'{topicReport,0,data,rawData}' d, (select location_code from orc_locations where location_id::text = substring(sent from '"locationIdList":\\[\\["([0-9]+)"\\]\\]')) c, substring(sent from '"selectionValues":\\[\\["(\\d{4}-\\d{2}-\\d{2})"\\]\\]')::date e from x),
f as (select c, e, trim(f#>>'{attr,col-0}') fam, k, (f#>>array['attr', 'col-' || k])::numeric tot, (select coalesce(sum((i#>>array['attr', 'col-' || k])::numeric), 0) from jsonb_array_elements(f->'children') i) s from h cross join lateral jsonb_array_elements(d) f cross join generate_series(1, 7) k where trim(f#>>'{attr,col-0}') in ('Donuts', 'Fancy')),
g as (select f.*, (select coalesce(sum(qty), 0) from orc_items_day o where o.location_code = f.c and o.day = f.e - 7 + f.k and o.family = f.fam) filed from f)
select jsonb_build_object('weeks', (select jsonb_agg(jsonb_build_array(c, e, whole)) from (select c, e, bool_and(tot = s and tot = filed) and count(*) filter (where fam = 'Donuts') >= 7 whole from g group by 1, 2) z)) a""" % ())
def raw(p):
    t = json.load(open(p))["result"]; return json.JSONDecoder().raw_decode(t[t.index("[{"):])[0][0]
def prices(p):
    u = collections.defaultdict(lambda: [0, 0, 0, 0])
    for x in json.load(open(p))["facts"]:
        if x[2] or not "2026-10-25" <= x[1] <= "2026-12-02": continue
        for k in (x[0], "all"): u[k] = [a + float(b or 0) for a, b in zip(u[k], x[3:7])]
    return {k: (v[0] / v[1], v[2] / v[3]) for k, v in u.items() if v[1] and v[3]}
def load():
    D = tempfile.mkdtemp(); os.chmod(D, 0o755); dd = lambda s: "20%s-%s-%s" % (s[:2], s[2:4], s[4:]); j, g, r = (raw(f) for f in A.files[:3]); K = {str(x[0]): x[1:] for x in j["k"]}; pr = prices(A.price)
    wf = open(D + "/ol.csv", "w"); w = csv.writer(wf); n = 0
    for l in j["s"].split(";"): c, d, k, st, ad, iv, up = l.split(","); pc, p, cat = K[k]; w.writerow([c, "", dd(d), "", p, pc, cat, st, ad, 0, 0, iv, up, "2027-01-01"]); n += 1
    G = {(x[0], x[1], x[2]): x for x in g["a"]["gd"]}; csv.writer(open(D + "/gd.csv", "w")).writerows(g["a"]["gd"]); whole = collections.defaultdict(bool)
    for c, e, yes in (y for f in A.files[3:] for y in raw(f)["a"]["weeks"] or []): whole[c, e] = whole[c, e] or bool(yes)
    end = lambda d: (dt.date.fromisoformat(d) + dt.timedelta((5 - dt.date.fromisoformat(d).weekday()) % 7)).isoformat(); R = r["a"]["reg"]; torn = [x for x in R if not whole[x[0], end(x[1])]]; odd = [x for x in R if x[4] and whole[x[0], end(x[1])]]; ok = [x for x in R if not x[4] and whole[x[0], end(x[1])]]
    use = collections.defaultdict(list)
    for x in ok: use[x[0], x[1] > "2026-06-01"].append(x[3] / x[5] if x[5] else 0)
    mid = {k: sorted(v)[len(v) // 2] for k, v in use.items()}; json.dump(["|".join(x[:2]) for x in ok if x[5] and x[3] / x[5] < 0.5 * mid[x[0], x[1] > "2026-06-01"]], open(A.low, "w")); csv.writer(open(D + "/reg.csv", "w")).writerows([c, d, a, b, 0, "{}"] for c, d, a, b, *_ in ok); zf = open(D + "/sell.csv", "w"); z = csv.writer(zf)
    for c, d, a, b, *_ in ok:
        q = pr.get(c) or pr["all"]; x, y = G.get((c, d, "Donuts")), G.get((c, d, "Munchkins")); z.writerow([c, d, a * q[0], a, b * q[1], b, x[5] if x else 0, x[8] if x else 0, y[5] if y else 0, y[8] if y else 0])
    zf.close(); wf.close()   # without this the last lines of both files never reach the copy (found after exam 2's first run)
    subprocess.run(PG + ["-c", "drop database if exists " + A.db, "-c", "create database %s template %s" % (A.db, A.template)], check=True, stderr=subprocess.DEVNULL)
    subprocess.run(PG + ["-d", A.db], text=True, check=True, input="""truncate sup_order_lines, ct_addons_hour, fdt, donut_expects, donut_tests, donut_suggestions, donut_register_days, sell, donut_group_days;
\\copy sup_order_lines from '%(D)s/ol.csv' csv
\\copy donut_register_days(location_code,day,donuts,munchkins,picked,picks) from '%(D)s/reg.csv' csv
\\copy donut_group_days(location_code,day,grp,standing,changed,delivered,kinds,smallest,dollars) from '%(D)s/gd.csv' csv
\\copy sell from '%(D)s/sell.csv' csv
update donut_register_days set picks_a = '{}', picks_b = null;
analyze;""" % dict(D=D))
    got = subprocess.run(PG + ["-d", A.db, "-c", "select (select count(*) from sup_order_lines), (select count(*) from donut_register_days), (select count(*) from sell), (select count(*) from donut_group_days)"], check=True, capture_output=True, text=True).stdout.strip(); assert got == "%d|%d|%d|%d" % (n, len(ok), len(ok), len(G)), "the copy is not whole: " + got
    print("lines", n, "| kitchen store-days", len(G), "| register store-days", len(ok), "| left out: odd", len(odd), "store-days, week not whole", len(torn), "| buttons with Munchkins in the name and no number:", r["a"].get("unread") or "none", "| stores", len({x[0] for x in ok}), "| days", len({x[1] for x in ok}), "| stores with a price of their own", len(set(pr) & {x[0] for x in ok}))
def join():
    X, Y = (json.load(open(f)) for f in A.files); assert X["prints"] == Y["prints"]; X["args"]["b"] = Y["args"]["b"]
    for k in ("rows", "v3", "mids"): X[k] += Y[k]
    X["facts"] = list({(x[0], x[1]): x for x in X["facts"] + Y["facts"]}.values())
    for k in ("came", "picks", "packs", "group", "special"): X[k] = {**X[k], **Y[k]}
    have = {x["day"] for x in X["v3"]}; print("days", len(have), min(have), "to", max(have)); json.dump(X, open(A.out, "w"))
def read():
    here = os.path.dirname(os.path.abspath(__file__)); low = set(json.load(open(A.low))); J = json.load(open(A.file)); days = sorted({x["day"] for x in J["v3"]}); cut = [d for d in days if d < "2026-06-01"][-1]; part = ((days[0], days[-1], "BOTH STRETCHES TOGETHER, the result"), (days[0], cut, "SPRING on its own"), (next(d for d in days if d > cut), days[-1], "SUMMER on its own")); R = {}
    for a, b, nm in part:
        print("\n" + "#" * 20, nm, a, "to", b, flush=True); t = tempfile.mktemp(); q = [sys.executable, here + "/donut_exam.py", "score", A.file, "--from", a, "--to", b, "--json", t, "--handed"] + (["--peek", A.peek] if A.peek else []) + (["--out", A.out] if nm.startswith("BOTH") else ["--brief"]); subprocess.run(q, check=True); R[nm] = json.load(open(t))["Munchkins"]["v3"]; sys.stdout.flush()
    g = lambda keep: (lambda v: "%+.2f (%d store-days)" % (sum(v) / len(v), len(v)))([float(x["cost_a_piece"]) * (float(x["came"]) - float(x["order"])) - float(x["net_price_a_piece"]) * max(0, min(float(x["rung_up"]), float(x["came"])) - float(x["order"])) for x in csv.DictReader(open(A.out)) if x["group"] == "Munchkins" and x["rule"] == "v3" and not x["named_day"] and keep(x)])
    few = lambda x: x["store"] + "|" + x["day"] in low; print("\n" + "#" * 20, "EXAM 2, Munchkins, main rule"); print("all", g(lambda x: True), "| without store-days under half the store's usual Munchkins a check", g(lambda x: not few(x)))
    m = [(nm, v["mean"], v["lo"], v["hi"], v["verdict"]) for nm, v in R.items()]
    for x in m: print("%-40s %+.2f (%+.2f to %+.2f)  %s" % x)
    both, sp, su = m; ok = both[4] == "PASS" and sp[1] > 0 and su[1] > 0; print("EXAM 2, CLAIM A:", "PASS" if ok else both[4] if both[4] != "PASS" else "IN ONE SEASON ONLY: no saving is claimed"); print("42 days, but two stretches: that is two seasons seen once each, not 42 separate ones. The range only knows the days.")
dict(sql=sql, load=load, join=join, read=read)[A.cmd]()
