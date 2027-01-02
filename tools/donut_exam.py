#!/usr/bin/env python3
"""Donut orders: the real test, as docs/donut_test_plan.md says. It only tests. Nothing places, changes or sends an order.

  donut_exam.py orders --from D --to D --warm-from D --warm-to D --out FILE [--lead 1] [--novisits] [--peek]
      works out every order in a local copy of the tables. For each morning everything later is deleted first and put back after (--peek leaves it in: leak test 1). Prints no result.
  donut_exam.py score FILE --out LINES.csv [--from D --to D] [--novisits FILE] [--peek FILE] [--lead2 FILE]
      holds the orders against what came and what was rung up.

The copy needs: donut_register_days (with picks_a, picks_b), sup_order_lines, donut_group_days, ct_sales_day, ct_addons_hour, sup_order_templates, kept_answers 'donut_packs', fdt (visits forecasts by morning),
sell (dollars a store and day), states, and the rules' own functions, word for word (checked before anything runs).
"""
import argparse, collections, datetime as dt, json, math, os, subprocess, sys, tempfile
import numpy as np
MD5 = dict(donut_expect="7f1dbd2b", donut_order_rows="3196b1ec", donut_kinds="1b137832", donut_mix="c9529e54", donut_split="67fb01f9", donut_short="fc8ca557", donut_special="cfe3ad1a", donut_trim="4f37acf6", donut_trim_off="373fd195")
SEED, UNREAD, GS, ASKED = 20270101, {"Chocolate Frosted", "Strawberry Frosted", "Choc Frosted Cake", "Da Donut", "Bud's Special"}, ("Munchkins", "Donuts"), 2
P = argparse.ArgumentParser(); S = P.add_subparsers(dest="cmd", required=True)
a = S.add_parser("orders"); a.add_argument("--db", default="exam"); a.add_argument("--host", default="/tmp/sgpg"); a.add_argument("--port", default="5877"); a.add_argument("--from", dest="a", required=True); a.add_argument("--to", dest="b", required=True); a.add_argument("--only3", action="store_true")
a.add_argument("--warm-from", required=True); a.add_argument("--warm-to", required=True); a.add_argument("--out", required=True); a.add_argument("--lead", type=int, default=1); a.add_argument("--novisits", action="store_true"); a.add_argument("--peek", action="store_true"); a.add_argument("--draft", action="store_true", help="December only: version 3 isn't frozen yet")
l = S.add_parser("live", help="turns the saved mornings (docs/donut_test_plan.md, exam 3) into a file that score reads"); l.add_argument("file"); l.add_argument("--lead", type=int, default=1); l.add_argument("--out", required=True)
b = S.add_parser("score"); b.add_argument("file"); b.add_argument("--out"); b.add_argument("--from", dest="a"); b.add_argument("--to", dest="b"); b.add_argument("--novisits"); b.add_argument("--peek"); b.add_argument("--lead2"); b.add_argument("--json"); b.add_argument("--brief", action="store_true"); b.add_argument("--handed", action="store_true", help="prints the main rule again if a part of what wasn't rung up had been handed out before it could be sold")
A = P.parse_args(); day = dt.date.fromisoformat; back = lambda d, n: (day(d) - dt.timedelta(n)).isoformat()

# ---------------------------------------------------------------- orders
def psql(sql):
    r = subprocess.run(["psql", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-h", A.host, "-p", A.port, "-U", "postgres", "-d", A.db], input=sql, text=True, capture_output=True)
    if r.returncode: sys.exit("database: " + r.stderr[-2000:])
    return r.stdout
def orders():
    L = A.lead; got = dict(l.split("|") for l in psql("select proname, left(md5(pg_get_functiondef(oid)), 8) from pg_proc where pronamespace = 'public'::regnamespace and proname in (%s)" % ",".join("'" + k + "'" for k in MD5)).split())
    bad = {k: got.get(k) for k in MD5 if got.get(k) != MD5[k]}
    if bad and not (A.draft and set(bad) <= {"donut_trim", "donut_trim_off"} and A.a >= "2026-12-03"): sys.exit("the rules are not the frozen ones: " + str(bad))
    days = psql("select distinct day from donut_register_days where day <= '%s' and location_code <> 'stub' order by 1" % A.b).split(); tmp = tempfile.mkdtemp(); os.chmod(tmp, 0o777); keep = "sum(dusd) / sum(dn) - sum(dcost) / sum(dcame)"
    if A.only3: days = [x for x in days if x >= A.a]
    money = {k: float(x) for k, x in (l.split("|") for l in psql("""with w as (select * from sell where day between '%s' and '%s' and donut_special(day) is null)
      select 'D' || c, %s from w group by c having sum(dn) > 0 and sum(dcame) > 0 union all select 'M', sum(musd) / sum(mn) - sum(mcost) / sum(mcame) from w union all select 'D', %s from w""" % (A.warm_from, A.warm_to, keep, keep)).split())}
    q = ["delete from donut_expects; delete from donut_tests; delete from donut_suggestions; drop table if exists cs_; create table cs_(c text, v numeric); update donut_suggest_set set v = %d where k = 'visits_forecast';" % (0 if A.novisits else 1)]
    q += ["insert into cs_ values ('%s', %r);" % (k[1:], v) for k, v in money.items() if k[0] == "D" and len(k) > 1]; mt = money["M"] / 0.44
    cols = "location_code, day, grp, lead, live, known_to, days_known, same_days, visits, per100, expect, move, move_why, last_sold, mid_sold, sold_low, sold_high, lefts, sold_out_days, sold_out_same, counts, usual_day, usual, standing, kinds, smallest, price"
    exp = lambda x, y: "insert into donut_expects (%s) select e.c, e.day, e.grp, %d, false, e.known_to, e.days_known, e.same_days, e.visits, e.per100, e.expect, e.move, e.move_why, e.last_sold, e.mid_sold, e.sold_low, e.sold_high, e.lefts, e.sold_out_days, e.sold_out_same, e.counts, e.usual_day, e.usual, e.standing, e.kinds, e.smallest, e.price from donut_expect('%s', '%s', %d) e;" % (cols, L, x, y, L)
    if A.peek: q.append(exp(days[0], days[-1]))
    for n, D in enumerate(days):
        if A.peek and D < A.a: continue
        k, made, fe = back(D, L + 1), back(D, L), "%s/e%d.csv" % (tmp, n); q.append("begin;")
        if not A.peek:
            q += ["delete from %s where day > '%s';" % (t, k) for t in ("donut_register_days", "sup_order_lines", "donut_group_days", "ct_sales_day", "ct_addons_hour", "donut_expects")] + ["delete from fdt where made > '%s';" % made]
            q.append("insert into donut_register_days (location_code, day, donuts, munchkins, picked, picks) values ('stub', '%s', 0, 0, 0, '{}');" % D)
            if not A.only3: q += [exp(D, D), "\\copy (select %s from donut_expects where day = '%s') to '%s' csv" % (cols, D, fe)]
        if D >= A.a:
            q.append("select jsonb_build_object('v3', 1, 'day', '%s', 'g', t.grp, 'c', t.c, 'n', t.days, 'same', t.same, 'mid', t.mid, 'share', t.share, 'most', t.most, 'base', t.base, 'why', t.why, 'less', t.less, 'more', t.more, 'sheet', t.kinds) from donut_trim('%s', '%s') t order by t.c, t.grp;" % (D, k, D))
        if D >= A.a and not A.only3:
            # version 2: the live job's own steps (donut_suggest_make), for one morning
            row = lambda tm, st: "select r.*, e.usual_day ud, e.usual, e.move, e.same_days, e.smallest small, e.counts, e.sold_out_same > 0 or e.sold_out_days >= donut_set('sold_out_often') * least(28, greatest(e.days_known, 1)) keep_ from donut_order_rows('%s', '%s', %s, %s) r join donut_expects e on e.location_code = r.c and e.day = r.day and e.grp = r.grp and e.lead = r.lead and not e.live where r.lead = %d" % (D, D, tm, st, L)
            q.append("create temp table o on commit drop as select *, row_number() over (order by c)::int i from (%s) q where grp = 'Donuts';" % row(1, "donut_set('step_down')"))
            q.append("create temp table f on commit drop as select i, case when keep_ or (donut_special(day) is not null and coalesce(move, 0) > -20) then usual when counts >= donut_set('counts_needed') then 0 else usual * (1 - donut_set('step_down')) end fl from o;")
            kinds = lambda cs: "select k.i, k.pieces, (select jsonb_object_agg(p, q) from (select x->>'product' p, sum((x->>'suggested')::numeric) q from jsonb_array_elements(k.lines) x group by 1) z) ks from donut_kinds((select jsonb_agg(jsonb_build_object('i', o.i, 'c', o.c, 'ud', o.ud, 'day', o.day, 'mean', o.expect, 'spread', o.spread, 'cs', %s, 'floor', f.fl)) from o join f using (i) left join cs_ on cs_.c = o.c), '%s') k" % (cs, k)
            mon = "coalesce(cs_.v, %r)" % money["D"]; q += ["create temp table kp on commit drop as %s;" % kinds("donut_set('short_donuts')"), "create temp table km on commit drop as %s;" % kinds(mon)]
            for t, tm, st in (("mp", 1, "donut_set('step_down')"), ("mm", mt, "donut_set('step_down')"), ("m3", mt, 0.3), ("m0", mt, 1)):
                q.append("create temp table %s on commit drop as with a as materialized (select *, row_number() over (order by c)::int i, case when donut_special(day) is not null and coalesce(move, 0) > -20 then greatest(need, usual) else need end tt from (%s) q where grp = 'Munchkins') select a.*, s.pieces, (select jsonb_object_agg(p, q) from (select x->>'product' p, sum((x->>'suggested')::numeric) q from jsonb_array_elements(s.lines) x group by 1) z) ks from a join donut_split((select jsonb_agg(jsonb_build_object('c', c, 'g', grp, 'ud', ud, 't', tt, 'day', day) order by i) from a), '%s') s using (i);" % (t, row(tm, st), k))
            q += ["update donut_register_days set picks = coalesce(picks_a, '{}');", "create temp table ka on commit drop as %s;" % kinds(mon)]   # half A only, for the question on flavors
            q.append("select jsonb_build_object('day', '%s', 'g', 'Donuts', 'c', o.c, 'usual', o.usual, 'ud', o.ud, 'small', o.small, 'same', o.same_days, 'page', kp.pieces, 'money', km.pieces, 'ks', km.ks, 'kh', ka.ks) from o left join kp using (i) left join km using (i) left join ka using (i) order by o.c;" % D)
            q.append("select jsonb_build_object('day', '%s', 'g', 'Munchkins', 'c', mm.c, 'usual', mm.usual, 'ud', mm.ud, 'small', mm.small, 'same', mm.same_days, 'page', mp.pieces, 'money', mm.pieces, 'm30', m3.pieces, 'm0', m0.pieces, 'ks', mm.ks) from mm left join mp using (c) left join m3 using (c) left join m0 using (c) order by mm.c;" % D)
        q.append("rollback;")
        if not A.peek and not A.only3: q.append("\\copy donut_expects (%s) from '%s' csv" % (cols, fe))
    out = [json.loads(l) for l in psql("\n".join(q)).split("\n") if l.startswith("{")]; js = lambda w: json.loads(psql(w).strip() or "null") or []; f0 = back(A.a, 60)
    facts = js("select jsonb_agg(jsonb_build_array(c, r.day, donut_special(r.day), dusd, dn, musd, mn, dcame, dcost, mcame, mcost, donuts, munchkins)) from sell join donut_register_days r on r.location_code = c and r.day = sell.day where r.day <= '%s'" % A.b)
    came = {}
    for g, c, d, k in js("select jsonb_agg(jsonb_build_array(g, c, d, ks)) from (select g, c, d, jsonb_object_agg(p, q) ks from (select donut_group(category) g, location_code c, day d, product p, sum(invoiced) q from sup_order_lines where donut_group(category) is not null and invoiced > 0 and day between '%s' and '%s' group by 1, 2, 3, 4) x group by 1, 2, 3) y" % (f0, A.b)): came[g + "|" + c + "|" + d] = k
    picks = {x[0] + "|" + x[1]: x[2] for x in js("select jsonb_agg(jsonb_build_array(location_code, day, jsonb_build_object('b', picks_b, 'rate', picked / nullif(donuts, 0)))) from donut_register_days where picks_b is not null and location_code <> 'stub' and day <= '%s'" % A.b)}
    pks = js("select jsonb_object_agg(p, k) from (select product p, max(coalesce((select (answer->l.product_code->>'pack')::numeric from kept_answers where k = 'donut_packs'), case category when 'Munchkins' then 120 when 'Fancies' then 6 else 12 end)) k from sup_order_lines l where donut_group(category) is not null group by 1) q")
    group = {g + "|" + c + "|" + d: [q0, s, h] for c, d, g, q0, s, h in js("select jsonb_agg(jsonb_build_array(location_code, day, grp, delivered, standing, changed)) from donut_group_days where day between '%s' and '%s'" % (f0, A.b))}
    sp = {x[0]: x[1] for x in js("select jsonb_agg(jsonb_build_array(d, donut_special(d))) from (select distinct day d from donut_group_days where day between '%s' and '%s') q where donut_special(d) is not null" % (f0, A.b))}
    json.dump(dict(args={k: v for k, v in vars(A).items() if k != "cmd"}, prints=got, keep=money, rows=[x for x in out if "v3" not in x], v3=[x for x in out if "v3" in x], facts=facts, came=came, picks=picks, packs=pks, group=group, mids=js("select jsonb_agg(jsonb_build_array(location_code, day, grp, mid_sold, smallest, same_days)) from donut_expects"), special=sp, states=js("select jsonb_object_agg(c, s) from states")), open(A.out, "w"))
    print("orders worked out:", len(out), "rows,", len({r["day"] for r in out}), "days")

# ---------------------------------------------------------------- score
def tq(p, k):
    """t quantile, by adding up the curve"""
    x = np.linspace(0, 200, 2000001); y = (1 + x * x / k) ** (-(k + 1) / 2); c = np.cumsum((y[1:] + y[:-1]) / 2) * (x[1] - x[0]); return float(np.interp((p - 0.5) * 2 * c[-1], c, x[1:]))
TQ = {}
def rng(v, c, d):
    """the average of v; the range redrawn by store and day, and the plain one by day; at 95% (lo, hi) and at the raised bar (xlo, xhi), the wider each time"""
    C, ci = np.unique(c, return_inverse=True); D, di = np.unique(d, return_inverse=True); n = np.zeros((len(C), len(D))); t = n.copy(); np.add.at(n, (ci, di), 1); np.add.at(t, (ci, di), v)
    g = np.random.default_rng(SEED); w1 = g.multinomial(len(C), np.ones(len(C)) / len(C), 4000); w2 = g.multinomial(len(D), np.ones(len(D)) / len(D), 4000)
    m = ((w1 @ t) * w2).sum(1) / np.maximum(((w1 @ n) * w2).sum(1), 1e-9); dm = t.sum(0) / n.sum(0); k = len(D) - 1; se = float(dm.std(ddof=1) / np.sqrt(len(D))) if k > 0 else 0.0; o = dict(mean=float(v.mean()), days=dm)
    for nm, al in (("", 0.05), ("x", 0.05 / ASKED)):
        if k > 0 and (al, k) not in TQ: TQ[al, k] = tq(1 - al / 2, k)
        b = np.percentile(m, [100 * al / 2, 100 - 100 * al / 2]); h = TQ[al, k] * se if se else 0.0; o[nm + "lo"] = float(min(b[0], dm.mean() - h)); o[nm + "hi"] = float(max(b[1], dm.mean() + h)); o[nm + "redrawn"] = b; o[nm + "plain"] = (dm.mean() - h, dm.mean() + h)
    return o
def draws(g, mu, tot, cap, sw, n=200):
    """n days of flavors around mu, adding up to tot, never over cap"""
    x = np.maximum(0, g.normal(mu, np.sqrt((sw * mu) ** 2 + mu), (n, len(mu)))) + 1e-6; x *= (tot / x.sum(1))[:, None]
    if cap is not None:
        for _ in range(60):
            o = np.maximum(0, x - cap).sum(1)
            if o.max() < 0.01: break
            x = np.minimum(x, cap); w = np.where(cap - x > 1e-9, x + 0.01, 0); x += w / np.maximum(w.sum(1), 1e-9)[:, None] * o[:, None]
    return x
def fill(q, pk, tot):
    """split a total in full packs the way q is split: one pack each, then to the kind furthest under its share"""
    o = {p: pk.get(p, 12) for p in q}; n = {p: 1 for p in q}; t = sum(o.values())
    while t < tot - 5.9: p = max(q, key=lambda p: q[p] / (pk.get(p, 12) * (n[p] + 0.5))); n[p] += 1; o[p] += pk.get(p, 12); t += pk.get(p, 12)
    return o
def off(q0, pk, keep, least):
    """donut_trim_off in the database, line for line: whole packs, never past either limit, never the last pack of a kind, first from the kind with the most packs"""
    t = sum(q0.values()); o = dict(q0); cum = 0
    for i, q, p in sorted(((i, q, p) for p, q in q0.items() for i in range(2, int(q // pk(p)) + 1)), key=lambda x: (-x[0], -x[1], x[2])):
        cum += pk(p)
        if cum > t - max(keep, least * t) + 0.001: break
        o[p] -= pk(p)
    return o
def trims(ck, v, G, pk):
    """every rule that trims the order that comes. Too little on file: no change"""
    q = {p: float(x) for p, x in ck.items()}; t = sum(q.values()); same = dict(v3=q, v3f=q, allp=q, shr=q)
    if not v or v["n"] < 10 or v["same"] < 2: return same
    mid, n, k, share, most = (float(v[x] or 0) for x in ("mid", "n", "same", "share", "most"))
    same.update(allp=off(q, pk, 0, 0.8), shr=off(q, pk, share * t, 0.8))
    if G == "Munchkins": same.update(v3=off(q, pk, 1.05 * mid, 0.8), v3f=off(q, pk, 1.05 * mid, 0))
    if G == "Donuts" and n >= 14 and most < 0.7: same["v3"] = off(q, pk, 0, 0.9)
    elif G == "Donuts" and float(v["more"] or 0) and q: a = dict(q); a[max(a, key=a.get)] += float(v["more"]); same["v3"] = a   # which kind is the store's call; here its biggest
    return same
def score():
    J = json.load(open(A.file)); SP = J["special"]; F = {(x[0], x[1]): x for x in J["facts"]}; lo, hi = A.a or J["args"]["a"], A.b or J["args"]["b"]; w0, w1 = J["args"]["warm_from"], J["args"]["warm_to"]; say = print; lines = []; RES = {}; V3 = {(x["g"], x["c"], x["day"]): x for x in J["v3"]}; others = {n: json.load(open(getattr(A, n))) for n in ("novisits", "peek", "lead2") if getattr(A, n)}
    say("fingerprints:", J["prints"]); say("bar for passing: the low end of the %.2f%% range (%d questions asked)" % (100 - 5 / ASKED, ASKED))
    for G in GS:
        ix = dict(Donuts=(3, 4, 7, 8, 11), Munchkins=(5, 6, 9, 10, 12))[G]; pk = 12 if G == "Donuts" else 120; rows = [r for r in J["rows"] if r["g"] == G and lo <= r["day"] <= hi]; have = {(r["c"], r["day"]): r for r in rows}; dd = sorted({x["day"] for x in J["v3"] if lo <= x["day"] <= hi}); out = collections.Counter(); K, AP, few = [], [], 0
        f = lambda c, d: (lambda x: None if x is None else dict(usd=x[ix[0]], n=x[ix[1]], came=x[ix[2]], cost=x[ix[3]], sold=x[ix[4]], sp=x[2]))(F.get((c, d))); mids = {(x[0], x[1]): x[3:] for x in J["mids"] if x[2] == G}
        up = collections.defaultdict(lambda: [0, 0]); wp = [0, 0, 0, 0]
        for (c, d), x in F.items():
            if x[2] or not x[ix[1]] or not x[ix[2]]: continue
            if lo <= d <= hi: up[c][0] += x[ix[0]]; up[c][1] += x[ix[1]]
            if w0 <= d <= w1: wp = [wp[0] + x[ix[0]], wp[1] + x[ix[1]], wp[2] + x[ix[3]], wp[3] + x[ix[2]]]
        ALL = sum(v[0] for v in up.values()) / sum(v[1] for v in up.values()); wpr, wco = (wp[0] / wp[1], wp[2] / wp[3]) if wp[1] and wp[3] else (ALL, sum(x[ix[3]] for x in F.values() if x[ix[2]]) / sum(x[ix[2]] for x in F.values() if x[ix[2]])); cen = (wpr - wco) / wpr
        mid = lambda c, d, s: (lambda m: None if not m or m[0] is None or not m[1] else m[1] + max(0, math.ceil((m[0] * (1 + s) - m[1]) / pk - 1e-6)) * pk)(mids.get((c, d)))
        W = [(c, d, x) for (c, d) in F for x in (f(c, d),) if w0 <= d <= w1 and not x["sp"] and x["sold"] and x["came"] and mid(c, d, 0)]
        sps = {s: sum(wco * (x["came"] - mid(c, d, s / 100)) - wpr * max(0, min(x["sold"], x["came"]) - mid(c, d, s / 100)) for c, d, x in W) for s in range(0, 85, 5)}; spare = max(sps, key=sps.get) if W else 20
        past = collections.defaultdict(list)
        for (c, d) in sorted(F): past[c].append(d)
        for c in sorted({c for c, d in F}):
            for d in dd:
                x, r, v = f(c, d), have.get((c, d)), V3.get((G, c, d)); ck = J["came"].get("|".join((G, c, d)))
                if x is None or not x["sold"]: out["no register items on file"] += 1; continue
                if not x["came"] or not ck: out["no delivery on file"] += 1; continue
                if J.get("saved") is not None and not all(J["saved"].get("|".join((G, c, d))) or [None]): out["no price saved that morning"] += 1; continue
                wk = next((J["group"]["|".join((G, c, back(d, 7 * i)))][0] for i in (1, 2) if back(d, 7 * i) not in SP and J["group"].get("|".join((G, c, back(d, 7 * i))))), None)
                if not v or v["n"] < 10 or v["same"] < 2: few += 1
                r = r if r and (r["money"] is not None or J.get("saved")) else None; or_ = lambda x: x["came"] if x is None else x
                sh = [min(1, y["sold"] / y["came"]) for y in (f(c, e) for e in past[c] if e <= back(d, 1 + J["args"]["lead"])) if y["came"] and y["sold"]]; small = sum(J["packs"].get(p, pk) for p in ck); gd = J["group"]["|".join((G, c, d))]
                own = min(x["came"], small + max(0, math.ceil((x["came"] * np.percentile(sh, 100 * cen) - small) / pk - 1e-6)) * pk) if len(sh) >= 10 else x["came"]; T = trims(ck, v, G, lambda p: float(J["packs"].get(p, pk))); tot = sum(ck.values()); z = lambda k: None if not rows else (r or {}).get(k) if r else x["came"]   # no old forecast in this file: its lines are left out
                row = dict(c=c, d=d, sp=x["sp"], came=x["came"], sold=x["sold"], cost=x["cost"] / x["came"], price=up[c][0] / up[c][1] if up[c][1] else ALL, usual=z("usual"), page=z("page"), money=z("money"), m30=z("m30"), m0=z("m0"), mid20=None if not rows else x["came"] if mid(c, d, 0.2) is None else mid(c, d, 0.2), mids=None if not rows else x["came"] if mid(c, d, spare / 100) is None else mid(c, d, spare / 100), week=wk or x["came"], small=small, share=own, tk=T["v3"], fk=T["v3f"], ck=ck, r=r, why=(v or {}).get("why", "few days"),
                    same=(v or {}).get("same", 0), hist=1 if v and v["n"] >= 10 and v["same"] >= 2 else 0); row.update({k: x["came"] + sum(T[k].values()) - tot for k in T}); row.update(dict(zip(("price", "cost"), J["saved"]["|".join((G, c, d))])) if J.get("saved") else {}); (AP if x["sp"] else K).append(row)
        if not K: say(G, "nothing to score", dict(out)); continue
        c, d = np.array([e["c"] for e in K]), np.array([e["d"] for e in K]); V = {k: np.array([float(e[k]) if e[k] is not None else np.nan for e in K]) for k in ("came", "sold", "cost", "price", "usual", "page", "money", "m30", "m0", "mid20", "mids", "week", "share", "small", "v3", "v3f", "allp", "shr", "same", "hist")}
        S0 = np.minimum(V["sold"], V["came"]); V["answer"] = np.ceil(S0 / pk) * pk; n_ = len(set(c)); cst = (V["cost"] * V["came"]).sum() / V["came"].sum(); so = V["sold"] >= 0.95 * V["came"]; res = {}

        V["flat"] = V["usual"] * V["money"].sum() / V["usual"].sum(); V["flat3"] = V["came"] * V["v3"].sum() / V["came"].sum(); V["flat3f"] = V["came"] * V["v3f"].sum() / V["came"].sum()
        gain = lambda q, x=0.0, more=0.0, cf=1.0, pf=1.0: cf * V["cost"] * (V["came"] - q) - (pf * V["price"] + more) * np.maximum(0, (S0 + x * (V["came"] - S0)) - q)
        say("\n==== %s: %d store-days, %d stores, %d days (%s to %s), named days apart, %d day%s ahead" % (G, len(K), n_, len(set(d)), min(d), max(d), J["args"]["lead"], "" if J["args"]["lead"] == 1 else "s")); say("left out:", dict(out), "| too little history, so no change: %d" % few, "| same weekdays on file:", dict(sorted(collections.Counter(V["same"].astype(int).tolist()).items())))
        say("net price %.4f, cost %.4f, one missed loses %.4f | fixed spare from the warm-up days %d%% (%d store-days) | the store's own share at the %.1fth in a hundred | main rule: %s" % (ALL, cst, ALL - cst, spare, len(W), 100 * cen, dict(collections.Counter(e["why"] for e in K))))
        say("%-30s %7s %6s %6s %6s %8s %8s   %8s %17s %11s" % ("a store and day", "order", "left", "short", "days", "paid", "rung up", "gain", "95% range", "stores + / -"))
        for k, nm in (("v3", "MAIN RULE"), ("v3f", "the same, no limit of a fifth"), ("shr", "share of its order, limited"), ("allp", "every pack the limits allow"), ("money", "version 2, store's money"), ("page", "version 2, as on the page"), ("m30", "version 2 held to 30%"), ("m0", "version 2 not held"), ("came", "as it came"), ("usual", "usual order"), ("week", "same weekday last week"), ("mids", "last 8 + fixed spare, no limit"), ("mid20", "last 8 + 20%, no limit"), ("flat3", "main rule's cut everywhere"), ("flat3f", "its no-limit cut everywhere"), ("flat", "version 2's cut everywhere"), ("share", "store's own share, no limit"), ("answer", "(told the answer)")):
            if np.isnan(V[k]).any() or (G == "Donuts" and k in ("v3f", "m30", "m0", "flat3f")): continue
            q = V[k]; v = gain(q); z = rng(v, c, d); by = {s: float(v[c == s].mean()) for s in set(c)}; ms = np.maximum(0, S0 - q); res[k] = dict(z, better=sum(x > 0.005 for x in by.values()), worse=sum(x < -0.005 for x in by.values()), by=by, v=v)
            say("%-30s %7.1f %6.1f %6.1f %5.0f%% %8.2f %8.2f   %+8.2f  %+7.2f to %+6.2f  %4d /%3d" % (nm, q.mean(), np.maximum(0, q - S0).mean(), ms.mean(), 100 * (ms > 0).mean(), (q * V["cost"]).mean(), (np.minimum(q, S0) * V["price"]).mean(), z["mean"], z["lo"], z["hi"], res[k]["better"], res[k]["worse"]))
        RES[G] = {}
        for R, nm, flat, lk in (("v3", "MAIN RULE", "flat3", "tk"), ("v3f", "NO LIMIT OF A FIFTH", "flat3f", "fk"), ("money", "VERSION 2", "flat", None)):
            if R not in res: continue
            M = res[R]; v = M["v"]; say("\n-- %s, %s" % (nm, G)); moved = int((V[R] != V["came"]).sum()); say("  changes %d of %d store-days; on those alone %+.2f" % (moved, len(K), v[V[R] != V["came"]].mean() if moved else 0)); rep = RES[G][R] = {k: M[k] for k in ("mean", "lo", "hi", "xlo", "xhi", "better", "worse")}
            say("  95%% redrawn %+.2f to %+.2f, plain by day %+.2f to %+.2f | the bar: %+.2f to %+.2f | what these days could show: about %.2f either way" % (*M["redrawn"], *M["plain"], M["xlo"], M["xhi"], (M["xhi"] - M["xlo"]) / 2))
            for k in (flat, "shr", "allp", "share", "mids", "week"):
                if k in res: z = rng(v - res[k]["v"], c, d); rep["vs_" + ("flat" if k == flat else k)] = z["mean"]; rep["lo_" + k] = z["lo"]; say("  over %-26s %+6.2f  (%+.2f to %+.2f)" % (k, z["mean"], z["lo"], z["hi"]))
            rep.update(flavors(J, G, K, V, S0, c, d, V[R], [(e[lk] if lk else e["r"]["ks"] if e["r"] else e["ck"]) for e in K]))
            drink = 0.5 * (8.37 - 1.55) * 0.7 if G == "Donuts" else 0.5 * (8.37 - 0.44 * 5) * 0.7 / 5; rep["drink"] = float(gain(V[R], 0, drink).mean()); say("  the drink goes too (%.2f more for each one missing): %+.2f" % (drink, rep["drink"])); rep["quarter"] = float(gain(V[R], 0.25).mean()); say("  part of what wasn't rung up was really wanted: " + ", ".join("%d%% %+.2f" % (100 * x, gain(V[R], x).mean()) for x in (0, 0.1, 0.25)))
            if A.handed and R == "v3":
                at = lambda x: flavors(J, G, K, V, S0 + x * (V["came"] - S0), c, d, V[R], [e[lk] for e in K], True); H = {x: at(x) for x in (0, 0.25, 0.5)}; rep["handed"] = H
                say("  HANDED OUT FIRST, of what wasn't rung up:  " + " | ".join("%d%%: everybody takes another %+.2f, half %+.2f, nobody %+.2f" % (100 * x, h["all"], h["half"], h["none"]) for x, h in H.items()))
                def gone(k, a=0.0, b=1.0):
                    if at(1.0)[k] > 0: return "never"
                    for _ in range(9): m = (a + b) / 2; a, b = (m, b) if at(m)[k] > 0 else (a, m)
                    return "%.0f%%" % (50 * (a + b))
                say("  the gain is gone when this much was handed out first: " + ", ".join("%s %s" % (w, gone(k)) for k, w in (("all", "everybody takes another"), ("half", "half"), ("none", "nobody"))))
            cell = lambda w: "%+.2f (%d)" % (v[w].mean(), w.sum()) if w.any() else "-"; D = np.unique(d); o = np.argsort(M["days"]); sl = {}; od = sorted(set(c), key=lambda s: V["came"][c == s].mean()); wk = np.array(["%d-%02d" % day(x).isocalendar()[:2] for x in d]); big = od[::-1][:3]
            sl.update({"without week of " + min(d[wk == w]): float(v[wk != w].mean()) if (wk != w).any() else float("nan") for w in np.unique(wk)}); sl.update({"without " + s: float(v[c != s].mean()) for s in big}); sl["without the 3 biggest"] = float(v[~np.isin(c, big)].mean()); rep["solid"] = all(x > 0 for k, x in sl.items() if "week" in k or "3 big" in k)
            if not A.brief:
                say("  without the 2 best and 2 worst days " + cell(~np.isin(d, D[np.r_[o[:2], o[-2:]]])) + " | without days that may have sold out " + cell(~so) + " | only those " + cell(so) + " | from %d store-days that rang up more than came: %+.2f of the %+.2f" % ((V["sold"] > V["came"]).sum(), v[V["sold"] > V["came"]].sum() / len(v), v.mean()))
                say("  by weekday: " + ", ".join("%s %s" % (w, cell(np.array([day(x).strftime("%a") == w for x in d]))) for w in ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"))); say("  by size: " + ", ".join("%s %s" % (w, cell(np.isin(c, z))) for w, z in zip(("small", "middle", "big"), [od[i * n_ // 3:(i + 1) * n_ // 3] for i in range(3)])) + " | by state: " + ", ".join("%s %s" % (s, cell(np.array([(J["states"].get(x) or "?") == s for x in c]))) for s in sorted({J["states"].get(x) or "?" for x in c})))
                say("  " + ", ".join("%s %+.2f" % x for x in sl.items())); say("  kitchen cost -20%% %+.2f, +20%% %+.2f | price -20%% %+.2f, +20%% %+.2f" % tuple(gain(V[R], cf=a, pf=b).mean() for a, b in ((0.8, 1), (1.2, 1), (1, 0.8), (1, 1.2))))
                say("  days: " + ", ".join("%s %+.2f" % (x[5:], y) for x, y in zip(D, M["days"]))); w = sorted(M["by"].items(), key=lambda x: x[1]); say("  worst stores: " + ", ".join("%s %+.2f" % x for x in w[:8])); say("  best stores: " + ", ".join("%s %+.2f" % x for x in w[::-1][:5]))
            g = np.random.default_rng(SEED); sh = []; ratio = V[R] / V["came"]
            for _ in range(200):
                sh.append((gain(V["came"] * ratio[g.permutation(len(K))]) - res[flat]["v"]).mean())
            rep["shuffled"] = float(np.mean(sh)); z0 = res["came"]; say("  LEAK TESTS  2 days shuffled, over the same cut everywhere %+.2f (unshuffled %+.2f) | 3 told the answer %+.2f | 4 as it came against itself %.2f (%.2f to %.2f)" % (rep["shuffled"], rep["vs_flat"], res["answer"]["mean"], z0["mean"], z0["lo"], z0["hi"]))
            def oth(n):
                X = others[n]
                if R == "money": N = {(r["c"], r["day"]): r["money"] for r in X["rows"] if r["g"] == G}; return np.array([float(N[e["c"], e["d"]]) if N.get((e["c"], e["d"])) is not None else np.nan for e in K])
                N = {(x["c"], x["day"]): x for x in X["v3"] if x["g"] == G}; return np.array([e["came"] + sum(trims(e["ck"], N.get((e["c"], e["d"])), G, lambda p: float(J["packs"].get(p, pk)))[R].values()) - sum(e["ck"].values()) for e in K])
            if "novisits" in others and R == "money": q = oth("novisits"); ok = ~np.isnan(q); rep["novisits"] = float(gain(q)[ok].mean()); say("  with the visits forecast off: %+.2f (%d store-days)" % (rep["novisits"], ok.sum()))
            if "lead2" in others: q = oth("lead2"); ok = ~np.isnan(q); rep["lead2"] = float(gain(q)[ok].mean()); say("  two days ahead: %+.2f (%d store-days; one day ahead on the same ones %+.2f)" % (rep["lead2"], ok.sum(), v[ok].mean()))
            if "peek" in others: q = oth("peek"); rep["peek"] = int((np.abs(q - V[R]) > 0.5).sum() + np.isnan(q).sum()); say("  LEAK TEST 1  leaving the future in place changes %d of %d orders" % (rep["peek"], len(K)))
            if R != "money":   # the same number of packs off, at stores and days drawn at random among those that have one to spare
                left = V["hist"] * np.maximum(0, np.minimum(V["came"] - V["small"], (0.2 if R == "v3" else 1) * V["came"])) // pk; pool = np.repeat(np.arange(len(K)), left.astype(int)); m = int(round(np.maximum(0, V["came"] - V[R]).sum() / pk)); rd = []
                for _ in range(200): rd.append(gain(V["came"] - pk * np.bincount(g.choice(pool, min(m, len(pool)), replace=False), minlength=len(K))))
                rep["random"] = float(np.mean(rd)); rep["lo_random"] = rng(v - np.mean(rd, axis=0), c, d)["lo"]; rep["over_random"] = M["mean"] - rep["random"]; say("  the same %d packs off at random stores and days: %+.2f, so knowing where is worth %+.2f" % (m, rep["random"], rep["over_random"]))
            leak = rep["shuffled"] <= 0.5 and res["answer"]["mean"] > 2 * max(M["mean"], 0) and z0["lo"] == z0["hi"] == 0 and rep.get("peek", 0) == 0; must = ("flat", "share", "mids") if R == "money" else ("shr", "allp")
            T = [("low end at the raised bar above zero", M["xlo"] > 0), ("better at more of the stores it changes than worse", M["better"] > M["worse"]), ("above zero if the drink goes too", rep["drink"] > 0), ("above zero if half take another flavor", rep["half"] > 0), ("above zero if a quarter of what wasn't rung up was wanted", rep["quarter"] > 0), ("leak tests hold", leak), ("above zero without any one week, and without the 3 biggest", rep["solid"])]
            if R == "money": T = [("beats the last 8 + fixed spare, the same cut everywhere and the store's own share", min(rep.get("vs_" + k, 0) for k in must) > 0)] + ([("above zero with the visits forecast off", rep["novisits"] > 0)] if "novisits" in rep else []) + T
            bad = [w for w, t in (("makes less than the order as it came", M["mean"] <= 0), ("worse at more stores than better", M["worse"] >= M["better"]), ("a leak test fails", not leak)) if t]
            for w, t in T: say("  [%s] %s" % ("yes" if t else "NO", w))
            main = (G, R) == ("Munchkins", "v3"); rep["verdict"] = "NOT SHOWN, under 25 days" if J.get("saved") and len(set(d)) < 25 else "FAIL: " + "; ".join(bad) if bad else "PASS" if all(t for _, t in T) else "NOT SHOWN"; say("  %s, %s, %s: %s" % ("CLAIM A, ordering fewer makes more money" if main else "for reading, can't pass or rescue anything", nm, G, rep["verdict"]))
            if main:
                b = {"the share rule": ("vs_shr", "lo_shr"), "every pack the limits allow": ("vs_allp", "lo_allp"), "the same packs off at random": ("over_random", "lo_random")}; rep["claim_b"] = rep["verdict"] == "PASS" and all(rep[y] > 0 for _, y in b.values())
                say("  CLAIM B, this is the rule to use: %s  (needs the low end above zero over each: %s)" % ("yes" if rep["claim_b"] else "NO" + (", the gain comes from the limits and any simple way does as well" if rep["verdict"] == "PASS" else ""), ", ".join("%s %+.2f, low end %+.2f" % (k, rep[x], rep[y]) for k, (x, y) in b.items())))
        if G == "Donuts" and "money" in res and any(e["r"] for e in K): splits(J, [e for e in K if e["r"]], np.array([min(e["sold"], e["came"]) for e in K if e["r"]]))
        if AP: say("\nNAMED DAYS, apart: " + "; ".join("%s %s: came %.0f, sold %.0f, " % (x[5:], E[0]["sp"], *(np.mean([e[k] for e in E]) for k in ("came", "sold"))) + ", ".join("%s %.0f %+.2f" % (nm, np.mean([e[k] for e in E]), np.mean([e["cost"] * (e["came"] - e[k]) - e["price"] * max(0, min(e["sold"], e["came"]) - e[k]) for e in E])) for k, nm in (("v3", "main rule"), ("money", "version 2")) if all(e[k] is not None for e in E)) + " (%d)" % len(E) for x, E in ((x, [e for e in AP if e["d"] == x]) for x in sorted({e["d"] for e in AP}))))
        lines += [",".join(map(str, (G, e["c"], e["d"], e["sp"] or "", k, e[k], e["came"], e["sold"], round(e["cost"], 5), round(e["price"], 5)))) for e in K + AP for k in ("came", "v3", "v3f", "shr", "allp", "money", "page", "m30", "m0", "week", "mids", "mid20", "share", "usual") if e[k] is not None]
    if A.out: open(A.out, "w").write("group,store,day,named_day,rule,order,came,rung_up,cost_a_piece,net_price_a_piece\n" + "\n".join(lines) + "\n")
    if A.json: json.dump(RES, open(A.json, "w"), default=float)
def judge(J, G, K):
    """what each kind is likely to sell: half B's picks for a day it was there, for the kinds that can be read; the rest, and all Munchkins, as they came"""
    n, off = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter); al, ao = collections.Counter(), collections.Counter()
    for e in K:
        x = J["picks"].get(e["c"] + "|" + e["d"])
        for p in e["ck"]: off[e["c"]][p] += 1
        for p, w in ((x or {}).get("b") or {}).items():
            if p not in UNREAD and G == "Donuts": n[e["c"]][p] += w * (x["rate"] or 0 if p in ("Coffee Roll", "Fritter") else 1)
    for s in n:
        for p, w in n[s].items(): al[p] += w
        for p, w in off[s].items(): ao[p] += w * sum(n[s].values()) / max(off[s].values())
    thin = {s for s in {e["c"] for e in K} if sum(n[s].values()) < 50}; read = {p for p in al if al[p] >= 50}
    def want(s, Q):
        a = np.array([(al[p] / ao[p] if s in thin else n[s][p] / max(1, off[s][p])) if p in read and ao[p] else 0.0 for p in Q]); q = np.array([float(Q[p]) for p in Q]); rd = np.array([p in read for p in Q]); m = q / q.sum(); return np.where(rd, q[rd].sum() / q.sum() * a / a.sum(), m) if a.sum() > 0 else m
    return want, thin
def flavors(J, G, K, V, S0, c, d, q, ks, quiet=False):
    g = np.random.default_rng(SEED); want, thin = judge(J, G, K); lost, asord = [], []; sw = 0.165 if G == "Donuts" else 0.3
    for j, e in enumerate(K):
        cap = np.array([float(v) for v in e["ck"].values()]); h = np.array([float(ks[j].get(p, 0)) for p in e["ck"]])
        if (h >= cap).all(): lost.append(0.0); asord.append(0.0); continue
        lost.append(np.maximum(0, draws(g, np.maximum(want(e["c"], e["ck"]) * S0[j], 0.05), S0[j], cap, sw) - h).sum(1).mean()); asord.append(np.maximum(0, draws(g, np.maximum(cap / cap.sum() * S0[j], 0.05), S0[j], cap, sw) - h).sum(1).mean())
    base = np.maximum(0, S0 - q); rep = {}
    for src, L in (("if picks are a fair sample", lost), ("if kinds sell the way they are ordered", asord)):
        if G == "Munchkins" and L is lost: continue
        o = []
        for w, nm in ((1, "all"), (0.5, "half"), (0, "none")):
            z = rng(V["cost"] * (V["came"] - q) - V["price"] * (base + (1 - w) * np.maximum(0, np.array(L) - base)), c, d); rep[nm] = min(rep.get(nm, 1e9), z["mean"]); o.append("%s %+.2f (%+.2f to %+.2f)" % (nm, z["mean"], z["lo"], z["hi"]))
        if not quiet: print("  WITH FLAVORS IN, take another: %s  [estimate, %s]" % (" | ".join(o), src))
    return rep
def splits(J, K, S0):
    """the second question: three splits of one total, the rule's from half A, judged on half B"""
    g = np.random.default_rng(SEED); want, thin = judge(J, "Donuts", K); pk = J["packs"]; X = collections.defaultdict(list)
    for j, e in enumerate(K):
        us = J["came"].get("|".join(("Donuts", e["c"], e["r"]["ud"] or ""))); kh = {p: float(v) for p, v in (e["r"]["kh"] or {}).items() if v}
        if not us or not kh: continue
        T = sum(kh.values()); U = {p: float(us.get(p, 0)) or pk.get(p, 12) for p in kh}; y = draws(g, np.maximum(want(e["c"], U) * S0[j], 0.05), S0[j], None, 0.165)
        for nm, sp in (("ours", kh), ("the store's", fill(U, pk, T)), ("the same of each", fill({p: 1.0 * pk.get(p, 12) for p in kh}, pk, T))): X[nm].append(np.maximum(0, y - np.array([float(sp[p]) for p in kh])).sum(1).mean())
        X["T"].append(T); X["S"].append(S0[j]); X["c"].append(e["c"]); X["d"].append(e["d"])
    T, S = np.array(X["T"]), np.array(X["S"]); b0 = np.maximum(0, S - T); cs, ds = np.array(X["c"]), np.array(X["d"]); print("\n-- FLAVORS (its own question, an estimate): pieces missing a store and day, each split at version 2's total of %.0f, %d store-days, %d stores judged by all stores' picks" % (T.mean(), len(T), len(thin)))
    for nm in ("ours", "the store's", "the same of each"): x = np.array(X[nm]); print("  %-18s nobody takes another %5.1f, half %5.1f, all %5.1f" % (nm, x.mean(), (b0 + 0.5 * np.maximum(0, x - b0)).mean(), b0.mean()))
    df = np.array(X["the store's"]) - np.array(X["ours"]); z = rng(df, cs, ds); by = [df[cs == s].mean() for s in set(cs)]; print("  ours misses %.1f fewer than the store's split (%.1f to %.1f), better at %d of %d stores" % (z["mean"], z["lo"], z["hi"], sum(x > 0 for x in by), len(by)))
def live():
    """the saved mornings as score reads them. The file is what this gives: select jsonb_build_object('tests', (select jsonb_agg(to_jsonb(x) - 'known') from donut_live_test x where version = V), 'facts', rows as in orders(), 'came', 'packs', 'group', 'special', 'states', all as in orders())"""
    J = json.load(open(A.file)); T = [x for x in J["tests"] if x["lead"] == A.lead]; rows = {}; v3 = []; saved = {}; days = sorted({x["day"] for x in T}); share = {}
    for x in T:
        k = (x["grp"], x["location_code"], x["day"])
        if x["rule"] == "main": L = x["lines"]; v3.append(dict(v3=1, day=x["day"], g=x["grp"], c=x["location_code"], n=L["days"], same=L["same"], mid=L["mid"], share=L["share"], most=L["most"], more=L["more"], base=L.get("base"), why=L["why"])); saved["|".join(k)] = [x["price"], x["cost"]]
        else: rows.setdefault(k, dict(day=x["day"], g=x["grp"], c=x["location_code"], money=None, kh=None, ks=None, ud=None))[dict(usual="usual", v2="page").get(x["rule"], x["rule"])] = x["pieces"]
    J.update(args=dict(a=days[0], b=days[-1], warm_from="1900-01-01", warm_to="1900-01-01", lead=A.lead), prints="as saved with each morning", rows=list(rows.values()), v3=v3, saved=saved, mids=[], picks={}); json.dump(J, open(A.out, "w")); print(len(v3), "main rows,", len(days), "days")
orders() if A.cmd == "orders" else live() if A.cmd == "live" else score()
