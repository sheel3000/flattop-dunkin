import json,glob,re,datetime as dt,collections,pickle,sys
T='/tmp/claude-tool-results/41e3656a-11eb-5952-9771-b829da57fbad/'
def rows(f):
    s=json.load(open(f))['result']
    i=s.index('>\n[')+2; j=s.rindex(']\n</untrusted')+1
    return json.loads(s[i:j])
def d(s,y=2026):
    if len(s)==6: return dt.date(2000+int(s[:2]),int(s[2:4]),int(s[4:]))
    m=int(s[:2]); return dt.date(y,m,int(s[2:]))
def lines(fs,year=lambda m:2026):
    L=collections.defaultdict(list) # (store,product)->[(day,cases,pack,price)]
    for f in fs:
        for r in rows(f):
            for x in r['s'].split(';'):
                p,pk,v=x.split('|')
                for z in v.split(','):
                    a,q,pr=z.split(':'); day=d(a,year(int(a[:2]))) if len(a)==4 else d(a)
                    L[r['c'],p].append((day,float(q),float(pk),float(pr)))
    return L
