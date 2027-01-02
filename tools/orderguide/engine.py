import datetime as dt, math, collections, statistics as st, random
D=dt.timedelta
def deliveries(L):
    """store -> sorted list of delivery days (merged by day, a real truck: $800 or more)"""
    t=collections.defaultdict(float)
    for (c,p),v in L.items():
        for day,q,pk,pr in v: t[c,day]+=q*pr
    out=collections.defaultdict(list)
    for (c,day),x in t.items():
        if x>=800: out[c].append(day)
    for c in out: out[c].sort()
    return out,t
def nextdays(days,now,n=2):
    """expected next n delivery days after `now` from the last 6 weeks' weekdays (a weekday is used if 4+ of the last 6 weeks had it)"""
    w=collections.Counter(d.weekday() for d in days if now-D(42)<d<=now)
    wd=sorted(k for k,v in w.items() if v>=4) or [w.most_common(1)[0][0]] if w else []
    out=[];d=now
    while len(out)<n and wd:
        d+=D(1)
        if d.weekday() in wd: out.append(d)
    return out
def ls(xs,ys):
    n=len(xs);mx=sum(xs)/n;my=sum(ys)/n
    sxx=sum((x-mx)**2 for x in xs)
    return sum((x-mx)*(y-my) for x,y in zip(xs,ys))/sxx if sxx else 0
