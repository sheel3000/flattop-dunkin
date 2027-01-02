from load import *; from engine2 import *
L,P,S,F,U,B=pickle.load(open('exam.pkl','rb'));DV,t=deliveries(L)
a=dt.date(2026,8,30)
sm=[(c,x,round(v,2)) for (c,x),v in t.items() if x>=a and v<800]
print('small bills $0<x<800',len(sm),'stores',len({s[0] for s in sm}),collections.Counter(s[0] for s in sm).most_common(8),'on a truck day',sum(1 for c,x,v in sm if x in DV[c]),'usd',sum(s[2] for s in sm))
sm2=[s for s in sm if s[1] not in DV[s[0]] and s[2]>5];print('on other days',len(sm2),'usd',sum(s[2] for s in sm2),collections.Counter(s[0] for s in sm2).most_common(8))
# off-day trucks
off=0;tr=0;hol=[dt.date(2026,9,7),dt.date(2026,11,26),dt.date(2026,12,25),dt.date(2027,1,1)];ofs=collections.Counter()
for c,ds in DV.items():
    w=collections.Counter(x.weekday() for x in ds if x>=a);n=len([x for x in ds if x>=a]);main={k for k,v in w.items() if v>=.35*n/(2 if n>25 else 1)}
    for x in ds:
        if x<a: continue
        tr+=1
        if x.weekday() not in main and not any(abs((x-h).days)<=7 for h in hol): off+=1;ofs[c]+=1
print('trucks',tr,'off day outside holidays',off,ofs.most_common(8))
print('per week cadence',collections.Counter(len([x for x in ds if dt.date(2026,10,4)<=x<dt.date(2026,11,22)])//7 for ds in DV.values()))
food={p for p in P if P[p]['cat'] in('DD Food COGS','DD Paper COGS')}
R=[];tot=collections.defaultdict(lambda:[0,0,0,0])
ser=collections.defaultdict(list)
for (c,p),v in L.items():
    if p not in food: continue
    H=Hist(v);ds=[x for x in DV.get(c,[]) if x>=dt.date(2026,10,4)]
    if len(ds)<10: continue
    q=[H.q.get(x,0) for x in ds]
    if sum(1 for x in q if x>0)<.75*len(q): continue
    pr=H.pr[max(H.pr)];
    for i in range(8,len(q)):
        pass
    m=st.mean(q);f=m-math.floor(m);fl=2*f*(1-f);sw=st.mean(abs(x-m) for x in q)
    r=tot[c];r[0]+=sw*pr;r[1]+=fl*pr;r[2]+=m*pr;r[3]+=1
rows_=[(c,(r[0]-r[1])/r[2],r[0]/r[2],r[1]/r[2],r[2],r[3]) for c,r in tot.items()]
rows_.sort(key=lambda x:-x[1]);print('stores',len(rows_));
print('swing share of $ median %.3f; whole-pack part %.3f; beyond %.3f'%tuple(st.median(x[i] for x in rows_) for i in(2,3,1)))
for x in rows_[:8]+rows_[-5:]: print(x[0],'beyond %.3f swing %.3f floor %.3f truck$ %.0f products %d'%x[1:])
from dev8x import reg
print('beyond vs truck $',reg([math.log(x[4]) for x in rows_],[x[1] for x in rows_]),'swing vs truck $',reg([math.log(x[4]) for x in rows_],[x[2] for x in rows_]))
# two halves agree?
