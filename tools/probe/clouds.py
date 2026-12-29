"""Where is the top of the clouds? Satellite pictures against the land, twelve days, and what the cloud height layer says."""
import urllib.request,json,sys,time,gzip,math,datetime as D
from concurrent.futures import ThreadPoolExecutor
O=sys.argv[1]+'/'; now=D.datetime.now(D.timezone.utc); say=lambda *a:print(*a,flush=True)
def get(u,n=None,t=60,tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Woelkchen/2.0 (github.com/melecmat/woelkchen)','Accept-Encoding':'gzip','Origin':'https://melecmat.github.io'}),timeout=t) as r:
                b=r.read(); b=gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b
                if n: open(O+n,'wb').write(b)
                return b,dict(r.headers)
        except Exception as e: err=e; time.sleep(2+4*k)
    say('FAIL',u[:160],err); return None,{}
mc=lambda a,o:(6378137*math.radians(o),6378137*math.asinh(math.tan(math.radians(a))))
BOX={'can':(27.4,-18.3,29.3,-13.2),'alp':(45.4,5.6,50.6,18.6)}
def wms(l,t,n,box,px,fmt='image/png'):
    x0,y0=mc(box[0],box[1]); x1,y1=mc(box[2],box[3]); return get(f'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers={l}&styles=&crs=EPSG:3857&bbox={x0:.0f},{y0:.0f},{x1:.0f},{y1:.0f}&width={px}&height={int(px*(y1-y0)/(x1-x0))}&format={fmt}&time={t}',n)

A={'zugspitze':(47.1,10.6,47.8,11.6),'dolomiten':(46.2,11.4,46.9,12.4),'praded':(49.85,16.9,50.35,17.6),'teneriffa':(27.95,-16.98,28.62,-16.08)}
json.dump(A,open(O+'areas.json','w')); T=[now.replace(minute=0,second=0,microsecond=0)-D.timedelta(hours=1+3*k) for k in range(8*12)]
def one(a): n,t,l=a; return wms(l,t.strftime('%Y-%m-%dT%H:%M:%SZ'),f"{l.split(':')[1]}~{n}~{t:%m%d%H}.png",A[n],72)[0] is not None
J=[(n,t,l) for n in A for t in T for l in('msg_fes:clm','msg_fes:cth')]
with ThreadPoolExecutor(6) as ex: r=list(ex.map(one,J)); say('pictures',sum(r),'of',len(r))
