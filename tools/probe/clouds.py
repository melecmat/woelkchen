"""Are the clouds of the Tour right? Models, airports and satellite for one area, now and over the day."""
import urllib.request,json,re,sys,time,gzip,datetime as D
from concurrent.futures import ThreadPoolExecutor
O=sys.argv[1]+'/'; now=D.datetime.now(D.timezone.utc); say=lambda *a:print(*a,flush=True)
def get(u,n=None,t=60):
    for k in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Woelkchen/2.0 (github.com/melecmat/woelkchen)','Accept-Encoding':'gzip','Origin':'https://appassets.androidplatform.net'}),timeout=t) as r:
                b=r.read(); b=gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b
                if n: open(O+n,'wb').write(b)
                return b,dict(r.headers)
        except Exception as e: err=e; time.sleep(1.5)
    say('FAIL',u[:200],err,err.read()[:300] if hasattr(err,'read') else ''); return None,{}
P=[(28.24,-16.84),(28.16,-16.79),(28.35,-16.85),(28.27,-16.64),(28.36,-16.70),(28.05,-16.57),(28.12,-16.73),(28.41,-16.54),(28.48,-16.34),(28.20,-17.0),(28.45,-16.9),(28.3,-16.45)]
la=','.join(f'{p[0]}' for p in P); lo=','.join(f'{p[1]}' for p in P)
for m in('best_match','ecmwf_ifs025','ecmwf_ifs','icon_seamless','gfs_seamless','meteofrance_seamless','ukmo_seamless','knmi_seamless','gem_seamless'):
    b,h=get(f'https://api.open-meteo.com/v1/forecast?latitude={la}&longitude={lo}&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation&past_days=1&forecast_days=2&timezone=GMT&models={m}',f'om_{m}.json')
LV=[1000,975,950,925,900,850,800,700,600,500,400,300]
for m in('best_match','ecmwf_ifs025','icon_seamless','gfs_seamless'):
    get(f'https://api.open-meteo.com/v1/forecast?latitude={la}&longitude={lo}&cell_selection=sea&hourly='+','.join(f'{v}_{l}hPa' for l in LV for v in('relative_humidity','geopotential_height','cloud_cover'))+f'&past_days=1&forecast_days=2&timezone=GMT&models={m}',f'pr_{m}.json')
for i,p in enumerate(P[:6]): get(f'https://api.met.no/weatherapi/locationforecast/2.0/complete?lat={p[0]}&lon={p[1]}',f'met_{i}.json')
b,h=get('https://aviationweather.gov/api/data/metar?ids=GCXO,GCTS,GCLA,GCGM,GCLP,GCFV,GCRR&format=json&hours=30','metar.json')
if b:
    for m in json.loads(b)[:200]:
        if m['icaoId'] in('GCXO','GCTS'): say(m['rawOb'][:110])
b,h=get('https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetCapabilities',t=120)
if b:
    s=b.decode('utf8','replace')
    for m in re.finditer(r'<Layer queryable="(\d)"[^>]*>\s*<Name>([^<]*)</Name>\s*<Title>([^<]*)</Title>(.*?)</Layer>',s,re.S):
        if re.search(r'mtg|msg_fes|cloud|cth|clm',m[2]+m[3],re.I): d=re.search(r'<Dimension name="time"[^>]*default="([^"]*)"[^>]*>([^<]*)<',m[4]); say('LAYER',m[1],m[2],'|',m[3],'|',d and d[1],d and d[2][-50:])
import math
mc=lambda a,o:(6378137*math.radians(o),6378137*math.asinh(math.tan(math.radians(a))))
def wms(l,t,n,box=(27.6,-17.6,28.9,-15.8),px=700,fmt='image/png'):
    x0,y0=mc(box[0],box[1]); x1,y1=mc(box[2],box[3]); return get(f'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers={l}&styles=&crs=EPSG:3857&bbox={x0:.0f},{y0:.0f},{x1:.0f},{y1:.0f}&width={px}&height={int(px*(y1-y0)/(x1-x0))}&format={fmt}&time={t}',n)
z=lambda q,s=10:(q.replace(minute=q.minute//s*s,second=0,microsecond=0)).strftime('%Y-%m-%dT%H:%M:%SZ')
for hh in(9,11,13,15,16,17): q=now.replace(hour=hh,minute=0); q<now-D.timedelta(minutes=20) and wms('mtg_fd:rgb_geocolour',z(q),f'geo_{hh}.png')
def info(l,p,t,sty=''):
    x,y=mc(*p); d=1500; b,h=get(f'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetFeatureInfo&layers={l}&query_layers={l}&styles=&crs=EPSG:3857&bbox={x-d*3:.0f},{y-d*3:.0f},{x+d*3:.0f},{y+d*3:.0f}&width=101&height=101&i=50&j=50&info_format=application/json&time={t}')
    try: return [round(v,1) if isinstance(v,(int,float)) else v for v in json.loads(b)['features'][0]['properties'].values()],h.get('Access-Control-Allow-Origin')
    except Exception as e: return (b or b'')[:160]
for l in('msg_fes:cth','msg_fes:clm','mtg_fd:clm','mtg_fd:cth'):
    for back in(20,35,50): q=z(now-D.timedelta(minutes=back),15 if 'msg' in l else 10); r=info(l,P[0],q); say('INFO',l,q,r)
    wms(l,z(now-D.timedelta(minutes=50),15),'map_'+l.replace(':','_')+'.png')
