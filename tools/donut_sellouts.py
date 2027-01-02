#!/usr/bin/env python3
"""Do donuts run out? docs/donut_sellouts.md: what evenings say against the day's own morning. It only looks.

  donut_sellouts.py ORDER_LINES.csv FROM TO HOURS_FILE ... [--names]

HOURS_FILE: one line an hour, store;YYMMDD;hour;visits;donuts;munchkins;flavor=picks|flavor=picks (the query is in docs/donut_sellouts.md). ORDER_LINES: the kitchen's lines as tools/donut_exam2.py files them.
"""
import argparse, collections, csv, datetime as dt, json, sys
import numpy as np
P = argparse.ArgumentParser(); P.add_argument("lines"); P.add_argument("a"); P.add_argument("b"); P.add_argument("files", nargs="+"); P.add_argument("--own", action="store_true"); P.add_argument("--only"); P.add_argument("--without"); A = P.parse_args()
NAMED = {"2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31"}; UNREAD = {"Chocolate Frosted", "Strawberry Frosted", "Choc Frosted Cake", "Da Donut", "Bud's Special"}
EARLY, LATE, FULL, EASY, SEED = 11, 15, 0.95, 0.70, 20270101
H = collections.defaultdict(list); came = collections.defaultdict(lambda: collections.Counter())
for f in A.files:
    t = json.load(open(f))["result"]; s = json.JSONDecoder().raw_decode(t[t.index("[{"):])[0][0]["s"]
    for l in s.split("\n"):
        c, d, h, v, n, m, p = l.split(";"); d = "20%s-%s-%s" % (d[:2], d[2:4], d[4:])
        if A.a <= d <= A.b and d not in NAMED and (not A.only or c in A.only.split(",")) and (not A.without or c not in A.without.split(",")): H[c, d].append((int(h), int(v), float(n), {k: float(x) for k, x in (y.split("=") for y in p.split("|") if y)}))
for c, _, d, _, p, pc, cat, st, ad, _, _, iv, pr, _ in csv.reader(open(A.lines)):
    if cat in ("Donuts", "Donuts: Custom", "Fancies") and float(iv) > 0 and A.a <= d <= A.b: came[c, d][p] += float(iv)
D = {}
for (c, d), R in H.items():
    if not came.get((c, d)): continue
    last = max([h for h, v, *_ in R if v >= 3] or [0]); e = [r for r in R if r[0] < EARLY]; l = [r for r in R if LATE <= r[0] <= last]; fl = lambda X: sum((collections.Counter(x[3]) for x in X), collections.Counter())
    D[c, d] = dict(ve=sum(r[1] for r in e), vl=sum(r[1] for r in l), de=sum(r[2] for r in e), dl=sum(r[2] for r in l), v=sum(r[1] for r in R), sold=sum(r[2] for r in R), came=sum(came[c, d].values()), pe=fl(e), pl=fl(l), p=fl(R))
D = {k: x for k, x in D.items() if x["ve"] >= 20 and x["vl"] >= 20 and x["sold"] > 0}; days = sorted({d for _, d in D}); stores = sorted({c for c, _ in D}); print("%d store-days, %d stores, %d days %s to %s" % (len(D), len(stores), len(days), days[0], days[-1]))
# ---- 1: the whole case
T = {c: {k: sum(x[k] for (s, _), x in D.items() if s == c) for k in ("ve", "vl", "de", "dl", "v", "sold")} for c in stores}; full, easy, both = [], [], []
for (c, d), x in D.items():
    o = {k: T[c][k] - x[k] for k in T[c]}
    if min(o.values()) <= 0 or x["de"] < 10: continue
    exp = x["vl"] * x["de"] / x["ve"] * (o["dl"] / o["vl"]) / (o["de"] / o["ve"]); s = (x["dl"] + 2) / (exp + 2); sh = x["sold"] / x["came"]; both.append((sh, s)); (full if sh >= FULL else easy if sh <= EASY else []).append(s)
f, e = np.array(full), np.array(easy); auc = (f[:, None] < e[None, :]).mean() + 0.5 * (f[:, None] == e[None, :]).mean(); mark = np.percentile(e, 10)
print("\n1. THE CASE. full days %d, easy days %d. evening against its own morning: full %.2f, easy %.2f (middle)" % (len(f), len(e), np.median(f), np.median(e))); print("   the full day has the weaker evening %.0f times in 100 (needs 75) | with 1 easy day in 10 called by mistake, %.0f%% of full days are called (needs 50)" % (100 * auc, 100 * (f < mark).mean()))
B = np.array(both)
for a, b in ((0, .5), (.5, .6), (.6, .7), (.7, .8), (.8, .9), (.9, 1), (1, 9)):
    w = (B[:, 0] >= a) & (B[:, 0] < b); print("   rang up %3.0f to %3.0f%%: %4d store-days, evening %.2f" % (100 * a, 100 * min(b, 9.99), w.sum(), np.median(B[w, 1]) if w.any() else float("nan")))
# ---- 2: flavors
PK = collections.defaultdict(lambda: np.zeros(4)); AL = collections.defaultdict(lambda: np.zeros(5)); FR = collections.defaultdict(lambda: np.zeros(2))   # by store and flavor: picks, visits on days it came, early, late
for (c, d), x in D.items():
    a = np.array([sum(x["p"].values()), x["sold"], sum(x["pe"].values()), sum(x["pl"].values()), x["v"]], float); AL[c] += a
    for p in came[c, d]:
        if p in UNREAD: continue
        PK[c, p] += (x["p"][p], x["v"], x["pe"][p], x["pl"][p]); FR[p] += (x["pe"][p], x["pl"][p])
tot = sum(AL.values()); rows = []
for (c, d), x in D.items():
    a = AL[c] - np.array([sum(x["p"].values()), x["sold"], sum(x["pe"].values()), sum(x["pl"].values()), x["v"]], float); ro = (T[c]["vl"] - x["vl"]) / max(1, T[c]["ve"] - x["ve"]); adj = (x["vl"] / x["ve"]) / ro if ro else 1
    if a[0] < 100 or a[2] <= 0: continue
    for p, q in came[c, d].items():
        k = PK[c, p] - (x["p"][p], x["v"], x["pe"][p], x["pl"][p]) if p not in UNREAD else None
        if k is None or FR[p][0] < 50 or k[1] <= 0 or k[0] < 5: continue
        want = k[0] / k[1] * x["v"] * a[1] / a[0]; r = a[3] / a[2]
        if A.own: fr = FR[p] - (k[2] + x["pe"][p], k[3] + x["pl"][p]); r *= (fr[1] / fr[0]) / ((tot[3] - AL[c][3]) / (tot[2] - AL[c][2])) if fr[0] > 20 else 1   # the flavor's own evening at all other stores
        rows.append((c, d, p, q / want, x["pe"][p] * r * adj, x["pl"][p], want, q))
cs, ds, ps = (np.array([r[i] for r in rows]) for i in range(3)); ti, ex, ob, wa, cm = (np.array([r[i] for r in rows], float) for i in range(3, 8)); cut = np.quantile(ti, [0.2, 0.4, 0.6, 0.8]); g = np.searchsorted(cut, ti); rng = np.random.default_rng(SEED); W = rng.multinomial(len(days), np.ones(len(days)) / len(days), 4000)
def five(g, say=None):
    O, E = (np.array([[z[(g == i) & (ds == d)].sum() for i in range(5)] for d in days]) for z in (ob, ex)); r = O.sum(0) / E.sum(0); b = (W @ O) / (W @ E); gap = 1 - r[0] / r[4]; bg = 1 - b[:, 0] / b[:, 4]
    if say: print(say)
    return r, gap, np.percentile(bg, [2.5, 97.5])
r, gap, ra = five(g, "\n2. FLAVORS. %d store-days of a flavor, five equal groups by how tight it came%s" % (len(rows), ", each flavor against its own evening at other stores" if A.own else ""))
for i in range(5): w = g == i; print("   %-9s came %.1f times what it usually sells (middle), evening picks %.2f of expected (%d seen, %.0f expected)" % (("tightest", "2", "3", "4", "loosest")[i], np.median(ti[w]), r[i], ob[w].sum(), ex[w].sum()))
print("   gap tightest to loosest %.0f%% (needs 20), 95%% range %.0f to %.0f%%, steps out of order %d (at most 1)" % (100 * gap, 100 * ra[0], 100 * ra[1], sum(r[i] > r[i + 1] for i in range(4))))
# tightness borrowed from another day of the same store and flavor, and the other part: today's tightness against that flavor's own middle there
ix = collections.defaultdict(list)
for i, (c, p) in enumerate(zip(cs, ps)): ix[c, p].append(i)
ot, rel = ti.copy(), ti.copy()
for v in ix.values(): v = np.array(v); ot[v] = ti[np.roll(v, max(1, len(v) // 2))]; rel[v] = ti[v] / np.median(ti[v])
r2, g2, a2 = five(np.searchsorted(np.quantile(ot, [0.2, 0.4, 0.6, 0.8]), ot)); print("   borrowed from another day: gap %.0f%% (%.0f to %.0f%%) (needs under 5)" % (100 * g2, 100 * a2[0], 100 * a2[1]))
r3, g3, a3 = five(np.searchsorted(np.quantile(rel, [0.2, 0.4, 0.6, 0.8]), rel)); print("   the same store and flavor, its tighter days against its looser ones: " + ", ".join("%.2f" % x for x in r3) + ": gap %.0f%% (%.0f to %.0f%%)" % (100 * g3, 100 * a3[0], 100 * a3[1]))
for a, b in ((0, .5), (.5, .75), (.75, 1), (1, 1.25), (1.25, 1.5), (1.5, 2), (2, 3), (3, 99)):
    w = (ti >= a) & (ti < b); print("   came %.2f to %.2f times: %5d, evening %.2f of expected" % (a, b, w.sum(), ob[w].sum() / max(ex[w].sum(), 1e-9)))
