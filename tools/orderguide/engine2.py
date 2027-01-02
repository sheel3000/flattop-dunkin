from engine import *
LEAD=2
def cumv(S,c,a,b): # visits a<=day<b, actual
    s=0;x=a
    while x<b: s+=S.get((c,x),(0,0))[0]; x+=D(1)
    return s
def fv(F,S,c,made,a,b):
    """forecast visits a<=day<b as said on `made`; (beyond 14 days: none)"""
    f=F.get((c,made)); 
    if not f: return None
    s=0;x=a
    while x<b:
        i=(x-made).days
        if i>=len(f) or f[i] is None: return None
        s+=f[i]; x+=D(1)
    return s
class Hist:
    """What a store bought of a product, in packs, by delivery day"""
    def __init__(s,v): 
        s.pack=collections.Counter(x[2] for x in v).most_common(1)[0][0]
        s.q=collections.defaultdict(float); s.pr={}
        for day,q,pk,pr in v: s.q[day]+=q*pk/s.pack; s.pr[day]=pr*s.pack/pk if pk else pr
def guide(H,days,c,t,t2,S,F,cvp,z,W=10,lead=LEAD,hist=None):
    """what to order for delivery day t lasting until t2. hist: packs by day (actual or replayed). Uses only days before t-lead for visits, forecast for the rest."""
    q=hist if hist is not None else H.q
    now=t-D(lead)
    past=[x for x in days if x<t and x>=t-D(7*W)]
    if len(past)<5: return None
    # level before each past delivery and before t
    X=[0];Y=[0];v=0;b=0
    for i,x in enumerate(past):
        nx=past[i+1] if i+1<len(past) else t
        b+=q.get(x,0)
        if nx<=now: v+=cumv(S,c,x,nx)
        else:
            f=fv(F,S,c,now,max(now,x),nx)
            if f is None: return None
            v+=cumv(S,c,x,max(now,x))+f if x<now else f
        X.append(v);Y.append(b)
    r=ls(X,Y)
    if r<=0: return None
    res=[y-r*x for x,y in zip(X,Y)]
    left=res[-1]-min(res)
    need=fv(F,S,c,now,t,t2)
    if need is None: return None
    use=r*need
    spare=z*use*math.sqrt(cvp**2+0.041**2)
    raw=use+spare-left
    return dict(rate=r,use=use,left=left,spare=spare,raw=raw,q=max(0,math.ceil(raw-0.05)))
def actual_path(H,days,use,end):
    """opening shelf so the store's own deliveries never ran out; shelf just before each delivery. use(a,b)=packs used"""
    lv=0;low=0;B=[]
    for i,x in enumerate(days):
        nx=days[i+1] if i+1<len(days) else end
        B.append(lv); lv+=H.q.get(x,0)-use(x,nx); low=min(low,lv)
    return [b-low for b in B],-low
