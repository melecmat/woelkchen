"""Collects data for a question about the world: which models are good where, and which radar is there. usage: fetch.py"""
import json,urllib.request,gzip,time,os,datetime as dt,concurrent.futures as cf
def raw(u,n=None):
    r=urllib.request.Request(u,headers={'User-Agent':'Woelkchen/1.1 (private weather app)','Accept-Encoding':'gzip','Origin':'https://melecmat.github.io','Referer':'https://melecmat.github.io/'}); t=time.time(); d=urllib.request.urlopen(r,timeout=90); b=d.read(n) if n else d.read(); s=len(b)
    if d.headers.get('Content-Encoding')=='gzip': b=gzip.decompress(b)
    print(f"{d.status} {s}B {time.time()-t:.1f}s cors={d.headers.get('Access-Control-Allow-Origin')} type={d.headers.get('Content-Type')} len={d.headers.get('Content-Length')} {u[:170]}",flush=True); return b
def tr(n,u,k=3):
    for i in range(k):
        try: b=raw(u); open('data/'+n,'wb').write(b); return b
        except Exception as e: print('FAIL',n,repr(e)[:160],getattr(e,'read',lambda:b'')()[:200],flush=True); time.sleep(8)
os.makedirs('data',exist_ok=True)
# --- radar
for tag,api in(('rv','https://api.rainviewer.com/public/weather-maps.json'),('lw','https://api.librewxr.net/public/weather-maps.json')):
    b=tr(tag+'.json',api)
    if not b: continue
    m=json.loads(b); h=m.get('host') or 'https://api.librewxr.net'; past=m['radar']['past']; print(tag,h,len(past),'frames, last',past[-1],'age min',round((time.time()-past[-1]['time'])/60,1),'nowcast',len(m['radar'].get('nowcast',[])))
    for x in range(8):
        for y in range(1,7): tr(f'{tag}_cov_{x}_{y}.png',f'{h}/v2/coverage/0/256/3/{x}/{y}/0/0_0.png',1); 
    for x in range(4):
        for y in range(4): tr(f'{tag}_t2_{x}_{y}.png',f"{h}{past[-1]['path']}/512/2/{x}/{y}/2/0_0.png",1)
    for x in(16,17): tr(f'{tag}_eu_{x}.png',f"{h}{past[-1]['path']}/512/5/{x}/10/2/0_0.png",1)
    tr(f'{tag}_c.png',f"{h}{past[-1]['path']}/256/5/49.6000/17.2000/2/0_0.png",1)
now=dt.datetime.now(dt.UTC)
for u in('https://s3.r1.cloud.eumetsat.int/openradar-24h/?list-type=2&max-keys=60',f"https://s3.r1.cloud.eumetsat.int/openradar-24h/?list-type=2&max-keys=400&prefix={now:%Y/%m/%d}/OPERA/",f"https://s3.r1.cloud.eumetsat.int/openradar-24h/?list-type=2&delimiter=/&prefix={now:%Y/%m/%d}/"): tr(f'opera_{len(u)}.xml',u,1)
for u in('https://librewxr.net/','https://raw.githubusercontent.com/JoshuaKimsey/LibreWXR/main/README.md','https://raw.githubusercontent.com/JoshuaKimsey/LibreWXR/main/docs/source-survey.md','https://raw.githubusercontent.com/JoshuaKimsey/LibreWXR/main/docs/coverage.md','https://api.librewxr.net/'): tr('doc_'+u.rstrip('/').split('/')[-1],u,1)
# --- models
P={'bangkok':('VTBS',13.69,100.75),'singapore':('WSSS',1.36,103.99),'jakarta':('WIII',-6.12,106.65),'manila':('RPLL',14.51,121.02),'hanoi':('VVNB',21.22,105.8),'kualalumpur':('WMKK',2.74,101.7),
 'lima':('SPJC',-12.02,-77.11),'cusco':('SPZO',-13.54,-71.94),'bogota':('SKBO',4.70,-74.14),'saopaulo':('SBGR',-23.43,-46.47),'buenosaires':('SAEZ',-34.82,-58.54),'mexicocity':('MMMX',19.43,-99.07),'santiago':('SCEL',-33.39,-70.79),'quito':('SEQM',-0.12,-78.35),'tenerife':('GCTS',28.04,-16.57),'tokyo':('RJTT',35.55,139.78)}
M='best_match,ecmwf_aifs025_single,ecmwf_ifs,icon_seamless,gfs_seamless,ukmo_seamless,meteofrance_seamless,gem_seamless,jma_seamless,cma_grapes_global'
E=dt.date.today(); Z=E-dt.timedelta(days=1); A=Z-dt.timedelta(days=99)
def one(k):
    s,la,lo=P[k]
    for v in('temperature_2m','precipitation'): tr(f'fc_{k}_{v}.json',f"https://previous-runs-api.open-meteo.com/v1/forecast?latitude={la}&longitude={lo}&timezone=GMT&hourly={v},{','.join(f'{v}_previous_day{l}' for l in(1,3,5))}&models={M}&start_date={A}&end_date={Z}")
def met(k):
    s=P[k][0]; tr(f'ob_{k}.csv',f'https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station={s}&data=tmpc&data=wxcodes&year1={A.year}&month1={A.month}&day1={A.day}&year2={E.year}&month2={E.month}&day2={E.day}&tz=Etc/UTC&format=onlycomma&latlon=no&elev=no&missing=empty&trace=empty&direct=no&report_type=3&report_type=4')
json.dump(P,open('data/places.json','w'))
with cf.ThreadPoolExecutor(3) as ex: a=[ex.submit(one,k) for k in P]; [met(k) or time.sleep(2) for k in P]; [x.result() for x in a]
