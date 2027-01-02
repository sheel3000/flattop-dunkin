src=open('exam.py').read().split("if True:\n    Z=prep('register')")[0]
exec(src)
def loopc(Z,sp,err,rat='live'):
    n=s=sd=lf=od=ow=0;rnd=random.Random(3);per=collections.defaultdict(float);pn=collections.defaultdict(set)
    for z in Z:
        ev=[x for x in z['dd'] if x>=A];H=z['H'];lv=z['sh'][ev[0]];own=lv
        pk=[d_ for d_ in z['days'] if d_<ev[0]][-8:]
        if len(pk)<8: continue
        r=sum(H.q.get(a,0) for a in pk)/cumv(S,z['c'],pk[0],ev[0])
        cv=math.sqrt(CV[z['p']]**2+.041**2)
        for x,y in zip(ev,ev[1:]):
            m=x-D(2);f=fv(F,S,z['c'],m,x,y);f0=fv(F,S,z['c'],m,m,x)
            if f is None: continue
            # counted two days before the truck: what is there then = shelf at the truck + what those two days use
            now=lv+z['use'](m,x) if m>=z['dd'][0] else lv
            have=max(0,now*(1+rnd.gauss(0,err))-r*f0)
            q=up(r*f*(1+(sp if sp is not None else 2*cv))-have)
            e=lv+q-z['use'](x,y);n+=1;s+=e<-.05;sd+=max(0,-e)*z['price'];lv=max(0,e);lf+=lv*z['price'];od+=q*z['price']
            own+=H.q.get(x,0)-z['use'](x,y);ow+=own*z['price']
    return 'short %.2f%% short$ %.2f left$ %.2f (own %.2f) order$ %.2f n %d'%(100*s/n,sd/n,lf/n,ow/n,od/n,n)
Z=prep('register')
for a in [(None,.15),(.15,.15),(.2,.15),(.25,.15),(.2,0),(.2,.3)]: print('register',a,loopc(Z,*a))
Z2=prep('book');print('book',(.2,.15),loopc(Z2,.2,.15))
# shelf dollars a store
g=collections.defaultdict(float);k=collections.Counter()
for z in Z:
    e=[z['sh'][x]+z['H'].q.get(x,0)-z['use'](x,y) for x,y in zip(z['ev'],z['ev'][1:])];g[z['c']]+=st.mean(e)*z['price'];k[z['c']]+=1
print('left before the next truck, a store $',sorted(round(v) for v in g.values()),'median',st.median(g.values()),'products',st.median(k.values()))
