src=open('exam.py').read().split("if True:\n    Z=prep('register')")[0]
exec(src)
Z=prep('register')
g=collections.Counter()
for z in Z:
    for x,y in zip(z['ev'],z['ev'][1:]):
        p=plan(z,x);g[((p-x).days if p else None,(y-x).days)]+=1
print('planned gap, real gap',g.most_common(14))
def plan(z,x):  # after the test: the truck's real next day, as a store would know from the holiday schedule
    i=z['dd'].index(x);return z['dd'][i+1] if i+1<len(z['dd']) else None
T=table(Z);show('AFTER THE TEST: real truck days',T);boot(T,['guide','avg4','avg8','no_shelf','placebo'])
show('no holiday trucks, real days',[t for t in T if not any(t['x']<=h<t['y'] for h in HOL)])
for r in('own','avg4','guide','count'): loop(Z,r,A)
ZB=prep('book');TB=table(ZB);show('BOOK real days',TB)
pickle.dump((T,TB),open('after_T.pkl','wb'))
