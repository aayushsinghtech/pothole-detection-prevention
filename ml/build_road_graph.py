# Build a compact routable graph of Bengaluru from Overture segments
import pyarrow.parquet as pq, shapely, json, math, collections, numpy as np
from shapely import wkb
X0,Y0,X1,Y1=77.53,12.905,77.695,13.065
S=pq.read_table('seg.parquet').to_pylist()
cls=['trunk','primary','secondary','tertiary','unclassified','residential']
keep={'motorway':0,'trunk':0,'primary':1,'secondary':2,'tertiary':3,'unclassified':4,'residential':5,'living_street':5}
MLAT=111320;MLON=111320*math.cos(math.radians(12.98))
def flags(s): return {v for f in (s['road_flags'] or []) for v in (f['values'] or [])}
def oneway(s):
    for a in s['access_restrictions'] or []:
        w=a['when'] or {}
        if a['access_type']=='denied' and w.get('heading') and not w.get('mode') and not w.get('using') and not w.get('vehicle'): return 1 if w['heading']=='backward' else -1
    return 0
rows=[]
for s in S:
    if s['subtype']!='road' or s['class'] not in keep: continue
    f=flags(s)
    if 'is_under_construction' in f: continue
    g=wkb.loads(s['geometry']); x,y=g.coords[0]; x2,y2=g.coords[-1]
    if not(X0<x<X1 and Y0<y<Y1 and X0<x2<X1 and Y0<y2<Y1): continue
    rows.append((s,g,keep[s['class']],f))
print('rows',len(rows))
# full graph: classes 0-4 all; residential kept visually + separately
def build(maxcls):
    use=[r for r in rows if r[2]<=maxcls]; cnt=collections.Counter()
    for s,g,c,f in use:
        for k in s['connectors']: cnt[k['connector_id']]+=1
    E=[];
    for s,g,c,f in use:
        cs=sorted(s['connectors'],key=lambda k:k['at']); ow=oneway(s); L=g.length
        cut=[k for k in cs if k['at'] in(0,1) or cnt[k['connector_id']]>1]
        if len(cut)<2: continue
        for a,b in zip(cut,cut[1:]):
            if b['at']-a['at']<1e-9: continue
            h=shapely.ops.substring(g,a['at'],b['at'],normalized=True) if (a['at'],b['at'])!=(0,1) else g
            if h.geom_type!='LineString': continue
            nm=(s['names'] or {}).get('primary') or ''
            E.append([a['connector_id'],b['connector_id'],c,ow,nm,int('is_bridge' in f),int('is_link' in f),list(h.coords)])
    return E
import shapely.ops
E=build(4)
# largest strongly connected comp + contraction of degree-2
import sys
def scc(E):
    n={};adj=collections.defaultdict(list);rad=collections.defaultdict(list)
    for e in E:
        a,b,ow=e[0],e[1],e[3]
        if ow>=0: adj[a].append(b);rad[b].append(a)
        if ow<=0: adj[b].append(a);rad[a].append(b)
    deg=collections.Counter([e[0] for e in E]+[e[1] for e in E])
    best=set()
    for st in [k for k,_ in deg.most_common(5)]:
        def r(ad):
            q=[st];s={st}
            while q:
                u=q.pop()
                for v in ad[u]:
                    if v not in s: s.add(v);q.append(v)
            return s
        c=r(adj)&r(rad)
        if len(c)>len(best): best=c
    return best
c=scc(E); E=[e for e in E if e[0] in c and e[1] in c]; print('edges',len(E),'nodes',len(c))
# contract
for _ in range(6):
    inc=collections.defaultdict(list)
    for i,e in enumerate(E): inc[e[0]].append(i);inc[e[1]].append(i)
    dead=set();new=[]
    for n,l in inc.items():
        if len(l)!=2 or l[0]==l[1]: continue
        i,j=l
        if i in dead or j in dead: continue
        a,b=E[i],E[j]
        if a[2]!=b[2] or a[4]!=b[4] or a[5]!=b[5]: continue
        def rev(e): return [e[1],e[0],e[2],-e[3],e[4],e[5],e[6],e[7][::-1]]
        if a[1]!=n: a=rev(a)
        if b[0]!=n: b=rev(b)
        if a[3]!=b[3] or a[0]==b[1]: continue
        dead|={i,j}; new.append([a[0],b[1],a[2],a[3],a[4],a[5],a[6] and b[6],a[7]+b[7][1:]])
    if not new: break
    E=[e for i,e in enumerate(E) if i not in dead]+new
print('contracted',len(E))
def simp(co,t): return list(shapely.LineString([((x-X0)*MLON,(y-Y0)*MLAT) for x,y in co]).simplify(t).coords)
nid={};names={'':0};out=[]
km=0
for a,b,cl,ow,nm,br,lk,co in E:
    if ow==-1: a,b,ow,co=b,a,1,co[::-1]
    P=simp(co,3); L=shapely.LineString(P).length; km+=L
    for n in(a,b): nid.setdefault(n,len(nid))
    names.setdefault(nm,len(names))
    q=[round(v) for v in P[0]]; fl=q[:]; px,py=q
    for x,y in P[1:]: x,y=round(x),round(y); fl+=[x-px,y-py]; px,py=x,y
    out.append([nid[a],nid[b],cl,ow,names[nm],br|(lk<<1),fl])
json.dump(dict(origin=[X0,Y0],mlon=MLON,mlat=MLAT,names=list(names),n=len(nid),edges=out),open('graph.json','w'),separators=(',',':'),ensure_ascii=False)
print('km',km/1000)
# residential backdrop
res=[]
for s,g,c,f in rows:
    if c==5:
        P=simp(g.coords,6); q=[round(v) for v in P[0]]; fl=q[:]; px,py=q
        for x,y in P[1:]: x,y=round(x),round(y); fl+=[x-px,y-py]; px,py=x,y
        res.append(fl)
json.dump(res,open('res.json','w'),separators=(',',':'))
# water + parks + metro + places
def poly(tab,pred,mina):
    o=[]
    for r in pq.read_table(tab).to_pylist():
        if not pred(r): continue
        g=wkb.loads(r['geometry']).intersection(shapely.box(X0,Y0,X1,Y1))
        for p in getattr(g,'geoms',[g]):
            if p.geom_type!='Polygon': continue
            h=shapely.Polygon([((x-X0)*MLON,(y-Y0)*MLAT) for x,y in p.exterior.coords])
            if h.area<mina: continue
            h=h.simplify(6); 
            if h.geom_type!='Polygon' or h.is_empty: continue
            o.append([(r['names'] or {}).get('primary') or '',[round(v) for xy in h.exterior.coords for v in xy]])
    return o
W=poly('water.parquet',lambda r:True,4000); P=poly('lu.parquet',lambda r:r['class'] in('park','garden','golf_course','forest','nature_reserve') or r['subtype'] in('park','protected'),8000)
M=[]
for s in S:
    if s['subtype']=='rail' and s['class']=='subway':
        g=wkb.loads(s['geometry']).intersection(shapely.box(X0,Y0,X1,Y1))
        for l in getattr(g,'geoms',[g]):
            if l.geom_type=='LineString' and not l.is_empty: M.append([round(v) for xy in simp(l.coords,5) for v in xy])
D=[]
for r in pq.read_table('div.parquet').to_pylist():
    g=wkb.loads(r['geometry']); 
    if X0<g.x<X1 and Y0<g.y<Y1 and r['names']: D.append([r['names']['primary'],r['subtype'],r['population'] or 0,round((g.x-X0)*MLON),round((g.y-Y0)*MLAT)])
json.dump(dict(water=W,parks=P,metro=M),open('base.json','w'),separators=(',',':'),ensure_ascii=False); json.dump(D,open('places.json','w'),ensure_ascii=False)
print(len(W),len(P),len(M),len(D)); print(collections.Counter(d[1] for d in D)); print([d[0] for d in D if d[1]=='macrohood'])
print([(r['names']['primary'],wkb.loads(r['geometry']).centroid.coords[0]) for r in pq.read_table('lu.parquet').to_pylist() if r['names'] and r['names']['primary'] in('M S Ramaiah Institute of Technology','Lalbagh Botanical Garden','Cubbon Park')])
