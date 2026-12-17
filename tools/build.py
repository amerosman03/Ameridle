"""Run from repository root. Raw Census inputs are cached outside the site."""
import csv, hashlib, json, re, urllib.request, itertools
from pathlib import Path
import numpy as np
import shapefile
import shapely as sh
from scipy.spatial import cKDTree

cache = Path('/tmp/ameridle-data')
cache.mkdir(exist_ok=True)
sources = {
 'gaz':'kouverk/square-footage-by-city/686cfe6e2ef2b8cff20025726cacc0afb7493603/2025_Gaz_place_national.txt',
 'pop':'emmamurphy13/Assignment1_Advanced_Data/44eb30416fe250fe0559bbd1c68f44326b850292/raw_data/census/sub-est2025.csv',
 'st.zip':'skthewimp/gerrymandering/a3a0d78ce6fe158a3eef4f420c578b7d5fe4eb7b/data/us/cb_2025_us_state_500k.zip'}
for line in Path('tools/sources.sha256').read_text().splitlines():
    digest, name = line.split()
    file = cache/name
    if not file.exists():
        urllib.request.urlretrieve('https://raw.githubusercontent.com/'+sources[name], file)
    assert hashlib.sha256(file.read_bytes()).hexdigest() == digest

def save(name, data):
    Path(name).write_text(json.dumps(data, separators=(',',':'), ensure_ascii=False))

states, shapes, features = {}, {}, []
for rec in shapefile.Reader(str(cache/'st.zip')).iterShapeRecords():
    code = rec.record.STUSPS
    if code == 'DC' or int(rec.record.STATEFP)>56: continue
    states[code] = dict(name=rec.record.NAME, miles={}, places=[])
    geo = rec.shape.__geo_interface__
    shapes[code] = sh.geometry.shape(geo)
    features.append(dict(type='Feature',properties=dict(code=code), geometry=geo))
assert len(states)==50
save(cache/'raw.geojson',dict(type='FeatureCollection',features=features))

pop = {r['STATE']+r['PLACE']:int(r['POPESTIMATE2025']) for r in
       csv.DictReader(open(cache/'pop',encoding='latin1')) if r['SUMLEV']=='162'}
# 2020 Decennial Census P1, Hawaii CDPs
pop.update({'1571550':350964,'1506290':50422,'1514650':44186})
for r in csv.DictReader(open(cache/'gaz'),delimiter='|'):
    if r['USPS'] not in states: continue
    name = re.sub(r' (city and borough|city|town|village|borough|CDP|municipality|corporation|urban county|((unified|consolidated|metropolitan|metro) )?government)( \(balance\))?$','',r['NAME'])
    states[r['USPS']]['places'].append([name,float(r['INTPTLONG']),float(r['INTPTLAT']),r['GEOID']])
for code, state in sorted(states.items()):
    top = sorted((p for p in state['places'] if p[3] in pop),key=lambda p:-pop[p[3]])[:3]
    print(code,[p[0] for p in top],flush=True)
    assert len(set(p[0] for p in top))==3
    state['answers']=[p[3] for p in top]
    state['population']=[pop[p[3]] for p in top]

# Nearest points on minor great-circle arcs. Segmentize to bound search radius.
def index(poly):
    segments=[]
    for part in sh.get_parts(sh.segmentize(poly,0.025)):
        for ring in sh.get_rings(part):
            lon,lat=np.radians(sh.get_coordinates(ring)).T
            xyz=np.stack([np.cos(lat)*np.cos(lon),np.cos(lat)*np.sin(lon),np.sin(lat)],axis=1)
            segments.append(np.stack([xyz[:-1],xyz[1:]],axis=1))
    a,b=np.concatenate(segments).transpose(1,0,2)
    return a,b,cKDTree(a),np.linalg.norm(a-b,axis=1).max()

def dot(a,b):
    return np.einsum('ij,ij->i',a,b)

def refine(points, edges, best):
    # A nearer interior foot must have a nearby endpoint.
    a,b,tree,length=edges
    radius=np.hypot(best,length)+1e-12
    dist,idx=tree.query(points,distance_upper_bound=radius)
    pts=points[dist<radius]
    if not len(pts): return best
    neighbors=tree.query_ball_point(pts,radius)
    ids=np.concatenate(neighbors).astype(int)
    p=np.repeat(pts,list(map(len,neighbors)),axis=0)
    u,v=a[ids],b[ids]
    best=min(best,np.linalg.norm(p-u,axis=1).min())
    n=np.cross(u,v)
    valid=(dot(np.cross(u,p),n)>0)&(dot(np.cross(p,v),n)>0)
    if valid.any():
        sine=np.abs(dot(p,n)[valid]/np.linalg.norm(n[valid],axis=1)).min()
        best=min(best,2*np.sin(np.arcsin(sine)/2))
    return best

idx={c:index(s) for c,s in shapes.items()}
for x,y in itertools.combinations(sorted(states),2):
    a,b=sorted((idx[x],idx[y]),key=lambda k:len(k[0]))
    d=0
    if not shapes[x].intersects(shapes[y]):
        upper=b[2].query(a[0][::100])[0].min()
        d=refine(a[0],b,upper)
        d=refine(b[0],a,d)
    states[x]['miles'][y]=states[y]['miles'][x]=round(7917.6*np.arcsin(d/2),3)
# Coastal clipping removes these shared water boundaries.
for a,b in [('MI','MN'),('MI','IL'),('NY','RI')]:
    states[a]['miles'][b]=states[b]['miles'][a]=0
save('states.json',dict(sorted(states.items())))
