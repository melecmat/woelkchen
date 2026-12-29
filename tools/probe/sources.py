"""Which sources answer, how, and how good are they? Results are read back from the probe branch."""
import urllib.request,urllib.error,json,re,sys,os,time,datetime as D,gzip
from concurrent.futures import ThreadPoolExecutor
O=sys.argv[1]+'/'; UA={'User-Agent':'Woelkchen/2.0 (github.com/melecmat/woelkchen)','Origin':'https://appassets.androidplatform.net','Accept-Encoding':'gzip'}
def get(u,n=None,t=60,tries=2):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=t) as r:
                b=r.read(); b=gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b
                h={x:r.headers.get(x) for x in('Content-Type','Access-Control-Allow-Origin','Cache-Control','Last-Modified','Expires') if r.headers.get(x)}
                if n: open(O+n,'wb').write(b)
                return b,h
        except Exception as e:
            err=e; time.sleep(2)
    print('FAIL',u[:170],err, (err.read()[:200] if hasattr(err,'read') else '')); return None,{}
def say(*a): print(*a,flush=True)
now=D.datetime.now(D.timezone.utc)
def sat():
    b,h=get('https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetCapabilities',t=120); 
    if b:
        s=b.decode('utf8','replace'); say('EUM caps',len(s),h); say('fees',re.findall(r'<(?:Fees|AccessConstraints)>(.*?)</',s,re.S)[:4])
        for m in re.finditer(r'<Layer queryable[^>]*>\s*<Name>((?:mtg|msg)[^<]*)</Name>\s*<Title>([^<]*)</Title>(.*?)</Layer>',s,re.S):
            d=re.search(r'<Dimension name="time"[^>]*default="([^"]*)"[^>]*>([^<]*)<',m[3]); say('LAYER',m[1],'|',m[2],'|',d and d[1],d and d[2][-60:])
    t=(now-D.timedelta(minutes=30)); t=t.replace(minute=t.minute//10*10,second=0,microsecond=0)
    for l in('mtg_fd:rgb_geocolour','mtg_fd:rgb_truecolour','mtg_fd:ir105_hrfi','mtg_fd:vis06_hrfi','msg_fes:rgb_eview','msg_fes:ir108'):
        for k in(0,1,3,6):
            q=(t-D.timedelta(minutes=10*k)).strftime('%Y-%m-%dT%H:%M:%SZ'); u=f'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers={l}&styles=&crs=EPSG:3857&bbox=0,5000000,2000000,7000000&width=768&height=768&format=image/jpeg&time={q}'
            t0=time.time(); b,h=get(u,f"eum_{l.split(':')[1]}_{k}.jpg",tries=1); say('MAP',l,q,b and len(b),b and b[:3],h,round(time.time()-t0,1),'s')
    for l in('GOES-East_ABI_GeoColor','GOES-West_ABI_GeoColor','Himawari_AHI_Band13_Clean_Infrared','GOES-East_ABI_Band13_Clean_Infrared'):
        for k in(40,70,120):
            q=(now-D.timedelta(minutes=k)); q=q.replace(minute=q.minute//10*10,second=0,microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ')
            for lv in(7,6):
                b,h=get(f'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{l}/default/{q}/GoogleMapsCompatible_Level{lv}/4/7/{5 if "GOES-E" in l else 1 if "GOES-W" in l else 14}.png',tries=1); say('GIBS',l,lv,q,b and len(b),h)
def terrain():
    import math
    def xy(la,lo,z): n=2**z; return int((lo+180)/360*n),int((1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n)
    for n,la,lo in(('zug',47.42,10.98),('zermatt',45.98,7.66),('teide',28.27,-16.64),('praded',50.08,17.23),('cusco',-13.52,-71.97),('chiang',18.8,98.92)):
        for z in(10,11,12):
            x,y=xy(la,lo,z); b,h=get(f'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',f'mh_{n}_{z}.webp',tries=1); say('MH',n,z,x,y,b and len(b),h)
        x,y=xy(la,lo,10); b,h=get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/{x}/{y}.png',f'aws_{n}_10.png',tries=1); say('AWS',n,b and len(b),h)
def obs():
    b,h=get('https://dataset.api.hub.geosphere.at/v1/station/current/tawes-v1-10min/metadata','tawes_meta.json'); say('TAWES meta',b and len(b),h)
    ids=[s['id'] for s in json.loads(b)['stations'] if s.get('is_active')] if b else []
    b,h=get('https://dataset.api.hub.geosphere.at/v1/station/current/tawes-v1-10min?parameters=TL,TP,FF,FFX,RR&station_ids='+','.join(ids),'tawes_now.json'); say('TAWES now',len(ids),b and len(b),h)
    for u,n in(('https://data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv','ch_now.csv'),('https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv','ch_meta.csv'),('https://aviationweather.gov/api/data/metar?bbox=45.5,6,48.5,14&format=json','metar_alps.json'),('https://api.brightsky.dev/current_weather?lat=47.42&lon=10.98','bs_zug.json'),('https://api.brightsky.dev/sources?lat=47.42&lon=10.98&max_dist=60000','bs_src.json'),('https://mesonet.agron.iastate.edu/api/1/currents.json?network=AT__ASOS','iem_at.json')):
        b,h=get(u,n); say('OBS',n,b and len(b),h)
    # history: hourly temperatures of Austrian stations, 12 days
    a=(now-D.timedelta(days=12)).strftime('%Y-%m-%dT00:00'); e=now.strftime('%Y-%m-%dT%H:00'); m=json.load(open(O+'tawes_meta.json'))['stations'] if ids else []
    m=sorted([s for s in m if s.get('is_active')],key=lambda s:-s['altitude']); pick=m[:45]+m[45::4]; ps=[s['id'] for s in pick][:110]
    for i in range(0,len(ps),12):
        get(f'https://dataset.api.hub.geosphere.at/v1/station/historical/tawes-v1-10min?parameters=TL,TP,FF&start={a}&end={e}&station_ids='+','.join(ps[i:i+12]),f'hist_{i//12}.json',t=120); time.sleep(1.2)
    json.dump([s for s in pick][:110],open(O+'hist_st.json','w'))
    return pick[:110]
LV=[1000,975,950,925,900,850,800,700,600,500]
def om(st,name,hv,extra=''):
    for i in range(0,len(st),10):
        g=st[i:i+10]; get('https://api.open-meteo.com/v1/forecast?timezone=GMT&past_days=12&forecast_days=1&latitude='+','.join(str(s['lat']) for s in g)+'&longitude='+','.join(str(s['lon']) for s in g)+(('&elevation='+','.join(str(s['altitude']) for s in g)) if 'altitude' in g[0] else '')+'&hourly='+hv+extra,f'{name}_{i//10}.json',t=120); time.sleep(3)
AP={'GCXO':(28.4827,-16.3415,632),'GCTS':(28.0445,-16.5725,64),'GCLP':(27.93,-15.39,24),'LPMA':(32.70,-16.77,58),'LOWI':(47.26,11.34,581),'LOWS':(47.79,13.0,430),'LOWK':(46.64,14.34,448),'LOWG':(46.99,15.44,340),'LOWL':(48.23,14.19,298),'LOWW':(48.11,16.57,183),'EDDM':(48.35,11.79,453),'EDJA':(47.99,10.24,633),'EDNY':(47.67,9.51,417),'LSZH':(47.46,8.55,432),'LSZB':(46.91,7.50,509),'LSGS':(46.22,7.33,482),'LSZS':(46.53,9.88,1707),'LSGG':(46.24,6.11,430),'LIPB':(46.46,11.33,240),'LIMC':(45.63,8.72,234),'LKMT':(49.70,18.11,257),'LKTB':(49.15,16.69,237),'LKPR':(50.10,14.26,380),'LFLB':(45.64,5.88,238),'SPZO':(-13.54,-71.94,3310),'VTCC':(18.77,98.96,316)}
def clouds():
    a=now-D.timedelta(days=12); st=[dict(id=k,lat=v[0],lon=v[1]) for k,v in AP.items()]; json.dump(AP,open(O+'ap.json','w'))
    b,h=get('https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?'+'&'.join('station='+k for k in AP)+f'&data=tmpc&data=dwpc&data=skyc1&data=skyc2&data=skyc3&data=skyl1&data=skyl2&data=skyl3&data=vsby&year1={a.year}&month1={a.month}&day1={a.day}&year2={now.year}&month2={now.month}&day2={now.day}&tz=Etc/UTC&format=onlycomma&missing=null&trace=null&report_type=3&report_type=4','ceil.csv',t=180); say('IEM',b and len(b))
    om(st,'prof',','.join(f'{v}_{l}hPa' for l in LV for v in('relative_humidity','geopotential_height','temperature','cloud_cover'))+',temperature_2m,dew_point_2m,cloud_cover_low,cloud_cover_mid,cloud_cover')
for f in(sat,terrain): 
    try: f()
    except Exception as e: say('ERR',f.__name__,repr(e))
try:
    p=obs(); om(p,'omst','temperature_2m,wind_speed_10m,cloud_cover_low,'+','.join(f'{v}_{l}hPa' for l in(925,850,800,700,600) for v in('temperature','geopotential_height')))
except Exception as e: say('ERR obs',repr(e))
try: clouds()
except Exception as e: say('ERR clouds',repr(e))
say('done')
