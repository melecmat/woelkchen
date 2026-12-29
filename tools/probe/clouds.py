"""Twelve days of cloud cover: satellite mask and airports against the models, for the Canaries and for the Alps with Czechia."""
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
AP={'GCXO':(28.4827,-16.3415),'GCTS':(28.0445,-16.5725),'GCLP':(27.9319,-15.3866),'GCLA':(28.6265,-17.7556),'GCFV':(28.4527,-13.8638),'GCRR':(28.9455,-13.6052),'LOWI':(47.2602,11.344),'LOWS':(47.7933,13.0043),'LOWW':(48.1103,16.5697),'LOWK':(46.6425,14.3377),'LOWG':(46.9911,15.4396),'LOWL':(48.2332,14.1875),'LSZH':(47.4647,8.5492),'LSGG':(46.2381,6.109),'LSZB':(46.9141,7.4971),'LSGS':(46.2196,7.3267),'LSZS':(46.5341,9.8841),'EDDM':(48.3538,11.7861),'EDJA':(47.9888,10.2395),'EDNY':(47.6713,9.5115),'EDDN':(49.4987,11.0669),'LKPR':(50.1008,14.26),'LKTB':(49.1513,16.6944),'LKMT':(49.6963,18.1111),'LKKV':(50.203,12.915),'LIPB':(46.4602,11.3264),'LIPZ':(45.5053,12.3519),'LIMC':(45.6306,8.7281),'LJLJ':(46.2237,14.4576),'EDDS':(48.6899,9.222)}
G=[(f'c{i}',round(27.75+.18*(i%7),3),round(-17.0+.16*(i//7),3)) for i in range(35)]+[(f'a{i}',round(46.2+.75*(i%6),3),round(6.4+1.35*(i//6),3)) for i in range(54)]
P=[(k,*v) for k,v in AP.items()]+G; json.dump(P,open(O+'points.json','w')); json.dump(BOX,open(O+'box.json','w'))
def om(a):
    m,i=a; q=P[i:i+30]; get('https://api.open-meteo.com/v1/forecast?latitude='+','.join(str(p[1]) for p in q)+'&longitude='+','.join(str(p[2]) for p in q)+f'&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high&past_days=12&forecast_days=1&timezone=GMT&models={m}',f'om_{m}_{i//30}.json')
for m in('best_match','ecmwf_ifs','ecmwf_ifs025','icon_seamless','gfs_seamless','meteofrance_seamless','ukmo_seamless'):
    for i in range(0,len(P),30): om((m,i)); time.sleep(6)
s=now-D.timedelta(days=12); st='&'.join(f'station={k}' for k in AP)
get(f'https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?{st}&data=skyc1&data=skyc2&data=skyc3&data=skyl1&data=skyl2&data=skyl3&data=tmpc&year1={s.year}&month1={s.month}&day1={s.day}&year2={(now+D.timedelta(days=1)).year}&month2={(now+D.timedelta(days=1)).month}&day2={(now+D.timedelta(days=1)).day}&tz=Etc/UTC&format=onlycomma&latlon=no&report_type=3&report_type=4','ceil.csv',t=180)
T=[]; q=now.replace(minute=0,second=0,microsecond=0)-D.timedelta(hours=1); q=q.replace(hour=q.hour//2*2)
while q>s: T.append(q); q-=D.timedelta(hours=2)
def one(a): t,b=a; r=wms('msg_fes:clm',t.strftime('%Y-%m-%dT%H:%M:%SZ'),f"clm_{b}_{t.strftime('%m%d%H')}.png",BOX[b],{'can':170,'alp':330}[b]); return r[0] is not None
with ThreadPoolExecutor(3) as ex: r=list(ex.map(one,[(t,b) for t in T for b in BOX])); say('masks',sum(r),'of',len(r))
b,h=wms('msg_fes:clm',now.replace(hour=16,minute=0,second=0,microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ'),'x.png',BOX['can'],170); say({k:v for k,v in h.items() if 'llow' in k or 'ength' in k or 'ache' in k})
q=now.replace(minute=0,second=0,microsecond=0)-D.timedelta(hours=1)
for l in('mtg_fd:ir105_hrfi','mtg_fd:rgb_fog','mtg_fd:rgb_cloudtype','mtg_fd:rgb_geocolour'):
    for t in(13,16,q.hour): wms(l,now.replace(hour=t,minute=0,second=0,microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ'),f"pic_{l.split(':')[1]}_{t}.png",(27.9,-17.0,28.65,-16.05),420)
