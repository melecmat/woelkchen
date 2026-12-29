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

def xy(la,lo,z): n=2**z; return int((lo+180)/360*n),int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n)
A={'teneriffa':(27.95,-16.98,28.62,-16.08),'grancanaria':(27.70,-15.88,28.20,-15.32),'lapalma':(28.42,-18.05,28.88,-17.68),'zugspitze':(47.1,10.6,47.8,11.6),'praded':(49.85,16.9,50.35,17.6),'dolomiten':(46.2,11.4,46.9,12.4)}
json.dump(A,open(O+'areas.json','w'))
for n,(a0,o0,a1,o1) in A.items():
    X0,Y1=xy(a0,o0,10); X1,Y0=xy(a1,o1,10)
    for x in range(X0,X1+1):
        for y in range(Y0,Y1+1): get(f'https://tiles.mapterhorn.com/10/{x}/{y}.webp',f'dem_{x}_{y}.webp',tries=2)
T=[now.replace(hour=h,minute=0,second=0,microsecond=0)-D.timedelta(days=d) for d in range(0,12) for h in(9,11,13,15,17)]; T=[t for t in T if t<now-D.timedelta(minutes=30)]
def one(a):
    n,t,l=a; b=A[n]; p=int((b[3]-b[1])*111.3*math.cos(math.radians(b[0]))/.5); return wms(l,t.strftime('%Y-%m-%dT%H:%M:%SZ'),f"{l.split(':')[1]}~{n}~{t:%m%d%H}.png",b,p)[0] is not None
J=[(n,t,'mtg_fd:rgb_geocolour') for n in A for t in T if not(n in('zugspitze','praded','dolomiten') and t.hour in(9,17))]+[(n,t,'msg_fes:cth') for n in('teneriffa','zugspitze') for t in T if t.hour in(11,15)]
with ThreadPoolExecutor(6) as ex: r=list(ex.map(one,J)); say('pictures',sum(r),'of',len(r))
LV=[1000,975,950,925,900,850,800,700,600,500]; q=[(28.27,-16.9),(28.0,-15.8),(28.65,-18.05),(47.45,11.1),(50.08,17.25),(46.55,11.9)]
for m in('best_match','ecmwf_ifs025'):
    get('https://api.open-meteo.com/v1/forecast?latitude='+','.join(str(p[0]) for p in q)+'&longitude='+','.join(str(p[1]) for p in q)+'&hourly=cloud_cover_low,'+','.join(f'{v}_{l}hPa' for l in LV for v in('relative_humidity','geopotential_height','cloud_cover','temperature'))+f'&past_days=12&forecast_days=1&timezone=GMT&models={m}',f'prof_{m}.json')
for l in('msg_fes:cth','msg_fes:clm','msg_iodc:clm'): get(f'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetLegendGraphic&layer={l}&format=image/png',f"legend_{l.replace(':','_')}.png"); get(f'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetStyles&layers={l}',f"style_{l.replace(':','_')}.xml",tries=1)
t=(now-D.timedelta(minutes=45)); t=t.replace(minute=t.minute//15*15,second=0,microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ')
for n,b in(('cusco',(-14,-72.5,-13,-71.4)),('chiang',(18.3,98.4,19.3,99.5)),('nepal',(27.5,86.4,28.2,87.2)),('kapverden',(14.7,-24.6,15.2,-24.1)),('norwegen',(61.3,8,61.9,9)),('patagonien',(-51.2,-73.4,-50.7,-72.6))):
    for l in('msg_fes:clm','msg_iodc:clm'): t0=time.time(); r=wms(l,t,f"edge~{n}~{l.split(':')[0]}.png",b,48); say(n,l,r[0] and len(r[0]),round(time.time()-t0,1),'s')
