"""A day of the European radar (rain rate and reflectivity) against airports all over Europe and the German radar. Only small extracts are kept."""
import urllib.request,urllib.parse,time,datetime as dt,os,re,json,io,concurrent.futures as cf,numpy as np,tifffile
os.makedirs('data/rv',exist_ok=True); B='https://s3.r1.cloud.eumetsat.int/openradar-24h/'; H={'Origin':'https://melecmat.github.io','User-Agent':'woelkchen-test (github.com/melecmat/woelkchen)'}
def get(u,n=3,to=60):
    for i in range(n):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=to).read()
        except Exception as e:
            if i==n-1: raise
            time.sleep(3*i+2)
n=dt.datetime.now(dt.UTC); ks=[]
for d in(n-dt.timedelta(days=1),n):
    tok=''
    while True:
        x=get(f"{B}?list-type=2&prefix={d:%Y/%m/%d}/OPERA/COMP/"+tok).decode(); ks+=re.findall(r'<Key>([^<]+)</Key><LastModified>([^<]+)',x); m=re.search(r'<NextContinuationToken>([^<]+)',x)
        if not m: break
        tok='&continuation-token='+urllib.parse.quote(m.group(1))
T=lambda k:int(dt.datetime.strptime(re.search(r'@(\d+T\d+)@',k).group(1),'%Y%m%dT%H%M').replace(tzinfo=dt.UTC).timestamp())
pub=lambda s:dt.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
for kind in('RATE','DBZH'): a=[(pub(p)-T(k))/60 for k,p in ks if k.endswith(kind+'.tiff')]; print(kind,len(a),'published after minutes, 10/50/90 %:',np.percentile(a,[10,50,90]).round(1))
e2=0.00669437999014;e=np.sqrt(e2);R=np.pi/180;qf=lambda p:(1-e2)*(np.sin(p)/(1-e2*np.sin(p)**2)-1/(2*e)*np.log((1-e*np.sin(p))/(1+e*np.sin(p))));qp=qf(np.pi/2);rq=6378137*np.sqrt(qp/2);b1=np.arcsin(qf(55*R)/qp);m1=np.cos(55*R)/np.sqrt(1-e2*np.sin(55*R)**2);Dd=6378137*m1/(rq*np.cos(b1))
def laea(la,lo): b=np.arcsin(qf(la*R)/qp);l=(lo-10)*R;Q=rq*np.sqrt(2/(1+np.sin(b1)*np.sin(b)+np.cos(b1)*np.cos(b)*np.cos(l)));return (1950000+Q*Dd*np.cos(b)*np.sin(l))/1000,(2100000-Q/Dd*(np.cos(b1)*np.sin(b)-np.sin(b1)*np.cos(b)*np.cos(l)))/1000
st=[]; a,b=n-dt.timedelta(days=1),n+dt.timedelta(days=1); obs={}
for cc in 'PL CZ SK HU AT CH FR ES PT GB IE NL BE LU DK NO SE FI EE LV LT HR SI RO IS GR'.split():
    try:
        q=json.loads(get(f'https://mesonet.agron.iastate.edu/geojson/network/{cc}__ASOS.geojson')); u=f'https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?network={cc}__ASOS&data=wxcodes&year1={a.year}&month1={a.month}&day1={a.day}&year2={b.year}&month2={b.month}&day2={b.day}&tz=Etc/UTC&format=onlycomma&latlon=no&elev=no&missing=empty&trace=empty&direct=no&report_type=3&report_type=4'
        obs[cc]=get(u,4,90).decode(); st+=[(cc,f['properties']['sid'],f['geometry']['coordinates'][1],f['geometry']['coordinates'][0]) for f in q['features'] if f['properties']['online']]; print(cc,obs[cc].count('\n')); time.sleep(2)
    except Exception as x: print(cc,repr(x)[:120])
json.dump(dict(st=st,obs=obs),open('data/metar.json','w')); la=np.array([s[2] for s in st]); lo=np.array([s[3] for s in st]); X,Y=laea(la,lo)
def pts(f,x,y,r):
    x,y=x.astype(int),y.astype(int); ok=(x>r)&(y>r)&(x<f.shape[1]-r)&(y<f.shape[0]-r); o=np.full(len(x),np.nan); x,y=x[ok],y[ok]; o[ok]=np.mean([f[y+j,x+i] for j in range(-r,r+1) for i in range(-r,r+1)],0); return o
rate=lambda d:(10**(d/10)/200)**(1/1.6)
def one(k):
    try: z=tifffile.imread(io.BytesIO(get(B+k)))[...,0]
    except Exception as x: return k,None
    dark=z<-1e5; z=np.nan_to_num(z,nan=-99.)
    if 'RATE' in k: v=np.where(dark,np.nan,np.maximum(z,0)); return k,(pts(v,X/2,Y/2,1),np.where(dark,255,np.minimum(254,np.sqrt(np.maximum(z,0))*23+.5)).astype(np.uint8)[550:1650,350:1600])
    v=np.where(dark,np.nan,np.where(z>=8,rate(np.clip(z,-20,60)),0)); w=np.where(dark,np.nan,np.where(z>=15,rate(np.clip(z,-20,60)),0)); return k,(pts(v,X,Y,2),pts(w,X,Y,2))
R1,R2,P={},{},{}
want=[k for k,_ in ks if k.endswith('RATE.tiff') and T(k)>n.timestamp()-86400]+[k for k,_ in ks if k.endswith('DBZH.tiff') and T(k)%900==0 and T(k)>n.timestamp()-86400]
with cf.ThreadPoolExecutor(6) as ex:
    for k,v in ex.map(one,want):
        if v is None: continue
        if 'RATE' in k: R1[str(T(k))]=v[0]; P['r'+str(T(k))]=v[1]
        else: R2[str(T(k))]=np.array(v)
print(len(R1),len(R2)); np.savez_compressed('data/rate_pts.npz',**R1); np.savez_compressed('data/dbz_pts.npz',**R2); np.savez_compressed('data/rate.npz',**P)
m=json.loads(get('https://api.rainviewer.com/public/weather-maps.json'))
for f in m['radar']['past']:
    for x in range(14,20):
        for y in range(8,13):
            try: open(f"data/rv/{f['time']}_{x}_{y}.png",'wb').write(get(f"{m['host']}{f['path']}/512/5/{x}/{y}/2/0_0.png"))
            except Exception as x_: pass
t1=n.replace(second=0,microsecond=0)-dt.timedelta(minutes=n.minute%5)
for k in range(17):
    a=t1-dt.timedelta(minutes=90*(k+1)-5); b=a+dt.timedelta(minutes=85)
    try: open(f'data/bs{k}.json','wb').write(get(f"https://api.brightsky.dev/radar?lat=51&lon=10.5&distance=380000&format=compressed&date={a:%Y-%m-%dT%H:%M}Z&last_date={b:%Y-%m-%dT%H:%M}Z"))
    except Exception as x: print('bs',k,repr(x)[:80])
