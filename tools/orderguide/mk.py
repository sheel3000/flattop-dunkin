from load import *
L,P,S,F=pickle.load(open('dev.pkl','rb'));U=pickle.load(open('use_dev2.pkl','rb'));B=pickle.load(open('book_dev.pkl','rb'))
X=lines([T+f for f in ['toolu_016qYE3rzyn8sb8dy7g3PL3G-cc583e17.txt','toolu_01Vtr2D6esVMKgTURxWGWgz7-b0e7f11b.txt','toolu_01PRCN6MnZyGqWDwcVMyPbZE-9edded10.txt']])
L=dict(L)
for k,v in X.items(): L[k]=L.get(k,[])+v
for r in rows(T+'toolu_01FVZVy3UpfXCfBMNcNybspN-2f2fd03f.txt'):
    for z in r['s'].split(','): a,c,n=z.split(':');S[r['c'],d(a)]=(int(c),float(n))
for r in rows(T+'toolu_01AVFdKtAoeMGLPkxGTvHMpn-9ba29de2.txt'):
    m=dt.date.fromisoformat(r['made'])
    for z in r['s'].split(','): c,v=z.split(':');F[c,m]=[float(x) if x else None for x in v.split(' ')]
for r in rows(T+'toolu_01BtoUkSJG7fdtdTmgozp51U-1bfc1af0.txt'):
    for x in r['s'].split(';'):
        p,v=x.split('|')
        for z in v.split(','):a,q=z.split(':');B.setdefault((r['c'],p),{})[d(a)]=float(q)
U={k:dict(v) for k,v in U.items()}
for f in ['toolu_01LyJ83TnA96rMEdBQNwfm33-ff7a748d.txt','toolu_01CskTvz7RA3jT8r51Ur1ktq-705753f4.txt']:
    for r in rows(T+f):
        for x in r['s'].split(';'):
            p,v=x.split('|');U.setdefault((r['c'],p),{}).update({d(z.split(':')[0]):float(z.split(':')[1]) for z in v.split(',')})
pickle.dump((L,P,S,F,U,B),open('exam.pkl','wb'));print(max(k[1] for k in S),max(k[1] for k in F),max(x[0] for v in L.values() for x in v),max(x for v in U.values() for x in v))
