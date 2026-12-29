"""Which symbol does an hour deserve? Forecasts made one day before against measured sunshine and rain (DWD), four seasons."""
import urllib.request,json,sys,time,gzip
O=sys.argv[1]+'/'; say=lambda *a:print(*a,flush=True)
def get(u,n,t=90):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Woelkchen/2.0 (github.com/melecmat/woelkchen)','Accept-Encoding':'gzip'}),timeout=t) as r:
                b=r.read(); b=gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b; open(O+n,'wb').write(b); return b
        except Exception as e: err=e; m=err.read()[:300] if hasattr(err,'read') else ''; time.sleep(65 if getattr(err,'code',0)==429 else 4)
    say('FAIL',n,err,m); return None
S=[(48.16,11.54),(47.80,11.01),(48.02,7.83),(48.69,9.22),(49.50,11.05),(50.03,8.52),(50.86,7.16),(52.47,13.40),(53.63,9.99),(51.44,12.24),(54.18,12.08),(53.71,7.15),(50.43,12.95),(47.72,10.33),(47.68,9.19)]
W=[('2026-04-05','2026-04-14'),('2026-07-05','2026-07-14'),('2026-10-05','2026-10-14'),('2026-12-14','2026-12-27')]
M='ecmwf_aifs025_single,ecmwf_ifs025,icon_seamless,ukmo_seamless,gfs_seamless,meteofrance_seamless,gem_seamless,best_match'
json.dump(dict(S=S,W=W,M=M.split(',')),open(O+'plan.json','w'))
la=','.join(str(s[0]) for s in S); lo=','.join(str(s[1]) for s in S)
for k,(a,b) in enumerate(W):
    for v in('weather_code','cloud_cover','cloud_cover_low','cloud_cover_mid','cloud_cover_high','precipitation','precipitation_probability','wind_gusts_10m'):
        r=get(f'https://previous-runs-api.open-meteo.com/v1/forecast?latitude={la}&longitude={lo}&timezone=GMT&hourly={v}_previous_day1&models={M}&start_date={a}&end_date={b}',f'pr_{k}_{v}.json'); say(k,v,r and len(r)); time.sleep(12)
    for i,s in enumerate(S): get(f'https://api.brightsky.dev/weather?lat={s[0]}&lon={s[1]}&max_dist=12000&date={a}&last_date={b}T23:00&tz=UTC',f'bs_{k}_{i}.json')
get('https://api.open-meteo.com/v1/forecast?latitude=28.2366&longitude=-16.8408&timezone=GMT&past_days=2&forecast_days=7&hourly=weather_code,cloud_cover,precipitation,precipitation_probability,wind_gusts_10m&daily=weather_code,precipitation_probability_max,precipitation_sum&models='+M,'here.json')
