"""How good was each model at Munich over the last 90 days? Forecasts as issued 1/3/5/7 days ahead
(Open-Meteo previous-runs API) against real DWD station measurements (Bright Sky)."""
import json,urllib.request,gzip,datetime as dt,time,sys
from concurrent.futures import ThreadPoolExecutor
T0=time.time()
def get(u,n=0):
  try: return get1(u)
  except Exception as e:
    if n<4 and (getattr(e,'code',0)==429 or 'timed out' in repr(e)): time.sleep(22); return get(u,n+1)
    raise
def get1(u):
    r=urllib.request.Request(u,headers={'User-Agent':'Woelkchen/1.0 (private weather app)','Accept-Encoding':'gzip'})
    d=urllib.request.urlopen(r,timeout=40); b=d.read()
    return json.loads(gzip.decompress(b) if d.headers.get('Content-Encoding')=='gzip' else b)
MODELS=['best_match','ecmwf_aifs025_single','ecmwf_ifs','icon_seamless','gfs_seamless','ukmo_seamless']
LEADS=[1,2,3,4,5,6,7]
end=dt.date.today()-dt.timedelta(days=1); start=end-dt.timedelta(days=89)
res={}
for name,lat,lon in [('Munich',48.1632,11.5429),('Dresden',51.1280,13.7543),('Hamburg',53.6332,9.9881)]:
    obsT={};obsP={}
    d=start
    while d<=end:
        e=min(d+dt.timedelta(days=15),end+dt.timedelta(days=1))
        j=get(f'https://api.brightsky.dev/weather?lat={lat}&lon={lon}&date={d}&last_date={e}&tz=UTC')
        for w in j['weather']:
            t=w['timestamp'][:13]
            obsT[t]=w['temperature']; obsP[t]=w['precipitation']
        d=e
    src=j['sources'][0]; print(name,'station:',src['station_name'],src['distance'],'m', len(obsT))
    fc={}
    def one(m):
        v=','.join(f'{x}_previous_day{l}' for x in('temperature_2m','precipitation') for l in LEADS)
        try:
            h=get(f'https://previous-runs-api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&timezone=GMT&hourly={v}&models={m}&start_date={start}&end_date={end}')['hourly']
        except Exception as ex:
            print(m,'ERR',repr(ex), getattr(ex,'read',lambda:b'')()[:200],round(time.time()-T0),flush=True); return
        tt=[t[:13] for t in h['time']]
        for l in LEADS:
            fc[m,l]={t:(a,b) for t,a,b in zip(tt,h[f'temperature_2m_previous_day{l}'],h[f'precipitation_previous_day{l}'])}
        print('got',m,round(time.time()-T0),flush=True)
    with ThreadPoolExecutor(2) as ex: list(ex.map(one,MODELS))
    combos={m:[m] for m in MODELS}
    combos['SHIPPED MIX']=['ecmwf_aifs025_single','ecmwf_ifs','icon_seamless','ukmo_seamless','gfs_seamless']
    for c,ms in combos.items():
        row=[]
        for l in LEADS:
            e=[];rain=[]
            days={}
            for t,o in obsT.items():
                vs=[fc[m,l][t] for m in ms if (m,l) in fc and t in fc[m,l] and fc[m,l][t][0] is not None]
                if not vs or (len(ms)>1 and len(vs)<2): continue
                T=sum(v[0] for v in vs)/len(vs); ps=[v[1] for v in vs if v[1] is not None]
                if o is not None: e.append(T-o)
                if ps and obsP.get(t) is not None:
                    q=days.setdefault(t[:10],[0,0,0]); q[0]+=sum(ps)/len(ps); q[1]+=obsP[t]; q[2]+=1
            full=[q for q in days.values() if q[2]>=23]
            if len(e)<1200: row.append(None); continue
            mae=sum(map(abs,e))/len(e); bias=sum(e)/len(e)
            h=sum(q[0]>=1 and q[1]>=1 for q in full);f=sum(q[0]>=1 and q[1]<1 for q in full);mi=sum(q[0]<1 and q[1]>=1 for q in full)
            csi=h/(h+f+mi) if h+f+mi else None
            row.append((round(mae,2),round(bias,2),round(csi,2) if csi is not None else None,len(full)))
        res[name,c]=row
        print(f'{c:34s}',' | '.join('   --            ' if r is None else f'T {r[0]:.2f} ({r[1]:+.2f}) R {r[2]}' for r in row))
print('\nMean over the three cities, temperature MAE / rainy-day score, lead days',LEADS)
for c in dict.fromkeys(k[1] for k in res):
    out=[]
    for i in range(len(LEADS)):
        x=[res[n,c][i] for n in('Munich','Dresden','Hamburg') if (n,c) in res and res[n,c][i]]
        out.append('  --        ' if len(x)<3 else f'{sum(a[0] for a in x)/3:.2f} / {sum(a[2] or 0 for a in x)/3:.2f}')
    print(f'{c:34s}',' | '.join(out))
