#!/usr/bin/env python3
"""Referenciafotók letöltése a Wikimedia Commonsról (soros, folytatható, 429-tűrő).
Használat (Mac terminál): python3 tools/fetch_photos.py [db/csoport=8] [max_mp=55] [csoport-előtag ...]"""
import json,os,re,sys,time,collections,urllib.request,urllib.error
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','reference')
cap=int(sys.argv[1]) if len(sys.argv)>1 else 8; lim=float(sys.argv[2]) if len(sys.argv)>2 else 55; pre=tuple(sys.argv[3:])
t0=time.time(); g=collections.defaultdict(list)
for x in json.load(open(os.path.join(R,'data','photos_index.json'))): g[x['group']].append(x)
jobs=[]
for k,v in g.items():
    if pre and not k.startswith(pre): continue
    v=sorted(v,key=lambda x:(x.get('prio',0),x['date'] if re.match(r'\d{4}-',x['date']) else '0'),reverse=True)
    jobs+=[(i,k,x) for i,x in enumerate(v[:cap])]
n=0
for i,k,x in sorted(jobs,key=lambda j:(j[0],j[1])):
    f=os.path.join(R,'photos',k,x['file']); os.makedirs(os.path.dirname(f),exist_ok=True)
    while not os.path.exists(f) and time.time()-t0<lim:
        try:
            b=urllib.request.urlopen(urllib.request.Request(x['thumb'],headers={'User-Agent':'hev-research/0.1 (offline script)'}),timeout=15).read()
            open(f+'.part','wb').write(b); os.replace(f+'.part',f); n+=1; time.sleep(.7)
        except urllib.error.HTTPError as e:
            if e.code==404: break
            time.sleep(min(int(e.headers.get('Retry-After') or 5),20))
        except Exception: time.sleep(2)
left=sum(not os.path.exists(os.path.join(R,'photos',k,x['file'])) for _,k,x in jobs)
print('letöltve',n,'hátravan',left,round(time.time()-t0),'s')
