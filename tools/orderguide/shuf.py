src=open('exam.py').read().split("if True:\n    Z=prep('register')")[0]
exec(src)
from dev8x import reg
Z=prep('register')
def go(shuf,w,slow,seed):
    rnd=random.Random(seed);X=[];Y=[]
    for z in Z:
        dd=z['dd'];q=[z['H'].q.get(a,0) for a in dd[:-1]];u=[z['use'](a,b) for a,b in zip(dd,dd[1:])]
        sl=sum(1 for a in q if a>0)/len(q)<.8
        if sl!=slow: continue
        if shuf: rnd.shuffle(q)
        s=[a-b for a,b in zip(q,u)]
        for i in range(w,len(s)):X.append(sum(s[i-w:i]));Y.append(s[i])
    return reg(X,Y)[0]
for slow in(False,True):
    for w in(1,2,3): 
        sh=sorted(go(1,w,slow,k) for k in range(40));print('bought now and then' if slow else 'bought most trucks','last',w,'trucks: real',go(0,w,slow,0),'shuffled [%.3f %.3f]'%(sh[1],sh[-2]))
