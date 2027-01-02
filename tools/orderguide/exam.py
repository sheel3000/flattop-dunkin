"""The order guide's test. mode dev: the weeks already looked at (a rehearsal). mode exam: the held-out weeks."""
from load import *; from engine2 import *
import json
mode=sys.argv[-1]
if mode=='dev':
    L,P,S,F=pickle.load(open('dev.pkl','rb'));U=pickle.load(open('use_dev2.pkl','rb'));B=pickle.load(open('book_dev.pkl','rb'))
    H0=dt.date(2026,8,23);REG=dt.date(2026,10,25);A=dt.date(2026,10,25);E_=dt.date(2026,11,22);HALF=dt.date(2026,11,8);CVW=dt.date(2026,10,25)
    BD=[dt.date(2026,7,25),dt.date(2026,8,29),dt.date(2026,9,26),dt.date(2026,10,31)];HOL=[]
else:
    L,P,S,F,U,B=pickle.load(open('exam.pkl','rb'));U0=pickle.load(open('use_dev2.pkl','rb'))
    H0=dt.date(2026,9,13);REG=dt.date(2026,10,25);A=dt.date(2026,11,22);E_=dt.date(2027,1,1);HALF=dt.date(2026,12,13);CVW=dt.date(2026,10,25)
    BD=[dt.date(2026,9,26),dt.date(2026,10,31),dt.date(2026,11,28),dt.date(2026,12,19),dt.date(2026,12,26)];HOL=[dt.date(2026,11,26),dt.date(2026,12,24),dt.date(2026,12,25),dt.date(2026,12,31),dt.date(2027,1,1)]
food={p for p in P if P[p]['cat'] in('DD Food COGS','DD Paper COGS')}
DV,_=deliveries(L)
# swing of use a visit: always from Oct 25 to Nov 21 (known before the held-out weeks)
tmp=collections.defaultdict(list)
for (c,p),u in (U if mode=='dev' else U0).items():
    w=[]
    for k in range(4):
        a=CVW+D(7*k);q=sum(u.get(a+D(i),0) for i in range(7));v=cumv(S,c,a,a+D(7))
        if v:w.append(q/v)
    if len(w)==4 and st.mean(w)>0:tmp[p].append(st.stdev(w)/st.mean(w))
CV={p:st.median(x) for p,x in tmp.items()}
def prep(src):
    """src register | book: what a store used, in packs, day by day"""
    out=[]
    for (c,p),v in L.items():
        if p not in food or p not in CV or CV[p]>0.2: continue
        days=DV.get(c,[]);H=Hist(v);dd=[x for x in days if H0<=x<E_]
        ev=[x for x in dd if x>=A]
        if len(ev)<3 or len(dd)<8: continue
        if sum(1 for x in days if A-D(70)<=x<A and H.q.get(x,0)>0)<(4 if mode=='dev' else 6): continue
        vis=cumv(S,c,dd[0],dd[-1]);bought=sum(H.q.get(x,0) for x in dd[:-1])
        if not vis or not bought: continue
        sh={} # relative use by day
        x=dd[0]
        if src=='register':
            u=U.get((c,p))
            if not u or sum(1 for q in u if q>=REG)<20: continue
            ru=sum(q for k,q in u.items() if k>=REG);rv=cumv(S,c,REG,E_);r=ru/rv
            if r<=0: continue
            while x<E_: sh[x]=u.get(x,0) if x>=REG else r*S.get((c,x),(0,0))[0];x+=D(1)
        else:
            b=B.get((c,p))
            if not b: continue
            seg=[]
            for a,e in zip(BD,BD[1:]):
                if a in b and e in b and b[a]>0.01 and b[e]>0.01:
                    got=sum(H.q.get(z,0) for z in H.q if a<z<=e)*H.pack; t=b[a]+got-b[e];vv=cumv(S,c,a+D(1),e+D(1))
                    if vv and t>0: seg.append((a,e,t/vv))
            if len(seg)<(2 if mode=='dev' else 3): continue
            m=st.mean(s[2] for s in seg)
            while x<E_:
                r=next((s[2] for s in seg if s[0]<x<=s[1]),seg[-1][2] if x>seg[-1][1] else m);sh[x]=r*S.get((c,x),(0,0))[0];x+=D(1)
        tot=sum(q for k,q in sh.items() if k<dd[-1])
        if tot<=0: continue
        k=bought/tot;ud={a:q*k for a,q in sh.items()}
        use=lambda a,b,ud=ud:sum(ud.get(a+D(i),0) for i in range((b-a).days))
        sl,K=actual_path(H,dd,use,E_)
        out.append(dict(c=c,p=p,H=H,days=days,dd=dd,sh=dict(zip(dd,sl)),use=use,price=H.pr[max(H.pr)],ev=ev))
    return out
def level(z,x,x2,W,lead):
    c=z['c'];now=x-D(lead);past=[y for y in z['days'] if x-D(7*W)<=y<x]
    if len(past)<5: return None
    X=[0];Y=[0];v=b=0
    for i,y in enumerate(past):
        nx=past[i+1] if i+1<len(past) else x
        b+=z['H'].q.get(y,0)
        if nx<=now: v+=cumv(S,c,y,nx)
        else:
            f=fv(F,S,c,now,max(now,y),nx)
            if f is None: return None
            v+=cumv(S,c,y,max(now,y))+f
        X.append(v);Y.append(b)
    r=ls(X,Y)
    if r<=0: return None
    res=[y-r*a for a,y in zip(X,Y)];need=fv(F,S,c,now,x,x2)
    return (r,max(0,res[-1]-sorted(res)[1]),need,Y[-1]/X[-1]) if need is not None else None
def past(z,x,n): return [z['H'].q.get(y,0) for y in z['days'] if y<x][-n:]
up=lambda v:max(0,math.ceil(v-.05)); rd=lambda v:math.floor(v+.5)
def plan(z,x):
    n=nextdays([y for y in z['days'] if y<x]+[x],x,1); return n[0] if n else None
def decide(z,x,lead,rnd,pool):
    x2=plan(z,x)
    o=level(z,x,x2,10,lead) if x2 else None
    if not o: return None
    r,left,need,ratio=o;use=r*need;cv=math.sqrt(CV[z['p']]**2+.041**2)
    a8=st.mean(past(z,x,8))
    return dict(own=z['H'].q.get(x,0),last=past(z,x,1)[0],avg4=rd(st.mean(past(z,x,4))),avg8=rd(a8),guide=up(use+cv*use-left),avg8_spare=up(a8*(1+cv)),no_shelf=rd(ratio*need),no_shelf_spare=up(use*(1+cv)),_left=left,_use=use,_cv=cv)
def table(Z,lead=2,skip=()):
    T=[]
    for z in Z:
        for x,y in zip(z['ev'],z['ev'][1:]):
            if any(x<=h<y for h in skip): continue
            q=decide(z,x,lead,None,None)
            if q: T.append(dict(c=z['c'],p=z['p'],x=x,y=y,sh=z['sh'][x],u=z['use'](x,y),pr=z['price'],q=q))
    # placebo: another store's "still there", same product, dealt at random, as a share of use
    rnd=random.Random(20270102);by=collections.defaultdict(list)
    for t in T: by[t['p']].append(t)
    for p,ts in by.items():
        s=[t['q']['_left']/t['q']['_use'] if t['q']['_use'] else 0 for t in ts];rnd.shuffle(s)
        for t,w in zip(ts,s): q=t['q'];q['placebo']=up(q['_use']*(1+q['_cv']-w))
    return T
RULES=['own','last','avg4','avg8','avg8_spare','no_shelf','no_shelf_spare','placebo','guide']
def sc(T,k):
    n=len(T);e=[t['sh']+t['q'][k]-t['u'] for t in T]
    return dict(n=n,short=100*sum(a<-.05 for a in e)/n,shortusd=sum(max(0,-a)*t['pr'] for a,t in zip(e,T))/n,left=sum(max(0,a)*t['pr'] for a,t in zip(e,T))/n,order=sum(t['q'][k]*t['pr'] for t in T)/n,miss=sum(abs(t['q'][k]-t['q']['own'])*t['pr'] for t in T)/n)
def show(name,T):
    print('\n==',name,'product-trucks',len(T),'stores',len({t['c'] for t in T}),'products',len({t['p'] for t in T}))
    for k in RULES:
        s=sc(T,k);print('  %-15s short %5.2f%%  short$ %5.2f  left$ %6.2f  order$ %6.2f  from own$ %6.2f'%(k,s['short'],s['shortusd'],s['left'],s['order'],s['miss']))
def boot(T,ks,n=1000):
    wk=lambda t:(t['x']-A).days//7
    cell=collections.defaultdict(lambda:collections.defaultdict(lambda:[0,0.0]));cnt=collections.Counter()
    for t in T:
        g=t['c'],wk(t);cnt[g]+=1
        for k in ks:
            e=t['sh']+t['q'][k]-t['u'];a=cell[g][k];a[0]+=e<-.05;a[1]+=max(0,e)*t['pr']
    cs=sorted({g[0] for g in cnt});ws=sorted({g[1] for g in cnt});rnd=random.Random(7);R=collections.defaultdict(list)
    for _ in range(n):
        C=collections.Counter(rnd.choices(cs,k=len(cs)));Wk=collections.Counter(rnd.choices(ws,k=len(ws)));N=0;ag={k:[0,0] for k in ks}
        for g,m in cnt.items():
            w=C[g[0]]*Wk[g[1]]
            if not w: continue
            N+=w*m
            for k in ks: a=cell[g][k];ag[k][0]+=w*a[0];ag[k][1]+=w*a[1]
        for k in ks:
            if k!='guide': R[k].append((100*(ag['guide'][0]-ag[k][0])/N,100*(ag['guide'][1]/ag[k][1]-1)))
    for k in ks:
        if k=='guide':continue
        a=sorted(r[0] for r in R[k]);b=sorted(r[1] for r in R[k]);i,j=int(.025*n),int(.975*n)-1
        print('  guide against %-15s short %+.2f points [%.2f, %.2f]   left %+.1f%% [%.1f, %.1f]'%(k,st.mean(a),a[i],a[j],st.mean(b),b[i],b[j]))
def loop(Z,rule,a0,err=.15):
    """six weeks on its own orders. rule guide | count (shelf counted on ordering day, 15% off) | avg4 | last"""
    n=s=sd=lf=0;rnd=random.Random(3)
    for z in Z:
        ev=[x for x in z['dd'] if x>=a0];H=z['H'];h=Hist.__new__(Hist);h.q=collections.defaultdict(float,H.q);h.pr=H.pr;h.pack=H.pack;z2=dict(z);z2['H']=h;lv=z['sh'][ev[0]];r0=None
        for x,y in zip(ev,ev[1:]):
            x2=plan(z,x);q=None
            if rule=='own': q=H.q.get(x,0)
            elif rule in('avg4','last'): q=rd(st.mean(past(z2,x,4))) if rule=='avg4' else past(z2,x,1)[0]
            else:
                o=level(z2 if rule=='guide' else z,x,x2,10,2) if x2 else None
                if o:
                    cv=math.sqrt(CV[z['p']]**2+.041**2)
                    if rule=='guide': q=up(o[0]*o[2]*(1+cv)-o[1])
                    else:
                        r0=r0 or o[0];q=up(r0*o[2]*(1+2*cv)-max(0,lv*(1+rnd.gauss(0,err))))
            if q is None:q=H.q.get(x,0)
            h.q[x]=q;e=lv+q-z['use'](x,y);n+=1;s+=e<-.05;sd+=max(0,-e)*z['price'];lv=max(0,e);lf+=lv*z['price']
    print('  six weeks on its own %-6s short %5.2f%% short$ %.2f left$ %.2f'%(rule,100*s/n,sd/n,lf/n))
if True:
    Z=prep('register');T=table(Z);show('MAIN register, 46 stores',T);boot(T,['guide','last','avg4','avg8','avg8_spare','no_shelf','no_shelf_spare','placebo'])
    show('first half',[t for t in T if t['x']<HALF]);show('second half',[t for t in T if t['x']>=HALF])
    if HOL: show('no holiday trucks',[t for t in T if not any(t['x']<=h<t['y'] for h in HOL)])
    for ld in(3,4): show('decided %d days ahead'%ld,table(Z,ld))
    for r in('own','last','avg4','guide','count'): loop(Z,r,A)
    ZB=prep('book');TB=table(ZB);show('BOOK, every store with one',TB);boot(TB,['guide','last','avg4','avg8','placebo'])
    tw={c for c in DV if sum(1 for x in DV[c] if x>=A)>1.5*(E_-A).days/7}
    show('BOOK, two trucks a week',[t for t in TB if t['c'] in tw]);show('BOOK, one truck a week',[t for t in TB if t['c'] not in tw])
    print('\nBY PRODUCT')
    ok={};g=collections.defaultdict(list)
    for t in T:g[t['p']].append(t)
    for p,ts in sorted(g.items(),key=lambda a:-sum(t['q']['own']*t['pr'] for t in a[1])):
        s={k:sc(ts,k) for k in RULES}
        good=len(ts)>=40 and s['guide']['short']<=min(s['avg4']['short'],s['avg8']['short'])+1 and s['guide']['left']<=1.1*min(s['avg4']['left'],s['avg8']['left'])
        ok[p]=good;print('%-3s %-40s n%4d short a4%5.1f a8%5.1f G%5.1f left own%6.1f a4%6.1f a8%6.1f G%6.1f'%('OK' if good else '',p+' '+P[p]['n'][:32],len(ts),s['avg4']['short'],s['avg8']['short'],s['guide']['short'],s['own']['left'],s['avg4']['left'],s['avg8']['left'],s['guide']['left']))
    good=[p for p in ok if ok[p]];print(len(good),'of',len(ok));show('products with a number',[t for t in T if ok[t['p']]])
    json.dump(good,open(mode+'_ok.json','w'));pickle.dump((T,TB,CV),open(mode+'_T.pkl','wb'))
    # trucks the shelf didn't need: what was there already covered the use to the next truck and the spare, and a pack or more still came
    x=[t for t in T if t['q']['own']>=1 and t['sh']>=t['u']*(1+t['q']['_cv'])];print('\nnot needed yet: %d of %d product-trucks with an order, $%.0f of $%.0f'%(len(x),sum(t['q']['own']>=1 for t in T),sum(t['q']['own']*t['pr'] for t in x),sum(t['q']['own']*t['pr'] for t in T)))
