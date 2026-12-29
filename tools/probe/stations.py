"""NASA GIBS pictures: which layer, how late, how fast, how dark."""
import urllib.request,time,sys,datetime as D,io,subprocess,math
subprocess.run([sys.executable,'-m','pip','install','-q','pillow']); from PIL import Image,ImageStat
O=sys.argv[1]; now=D.datetime.now(D.timezone.utc); m=lambda la,lo:(6378137*math.radians(lo),6378137*math.asinh(math.tan(math.radians(la))))
def one(tag,layer,la,lo,back,ep='best',half=6e5,px=512,fmt='image/jpeg'):
    x,y=m(la,lo); t=now-D.timedelta(minutes=back); t=t.replace(minute=t.minute//10*10,second=0,microsecond=0).strftime('%Y-%m-%dT%H:%M:%SZ')
    u=f'https://gibs.earthdata.nasa.gov/wms/epsg3857/{ep}/wms.cgi?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={layer}&STYLES=&FORMAT={fmt}&CRS=EPSG:3857&WIDTH={px}&HEIGHT={px}&BBOX={x-half:.0f},{y-half:.0f},{x+half:.0f},{y+half:.0f}&TIME={t}'; t0=time.time()
    try:
        with urllib.request.urlopen(u,timeout=60) as r: b=r.read(); cors=r.headers.get('Access-Control-Allow-Origin')
        i=Image.open(io.BytesIO(b)).convert('RGB'); s=ImageStat.Stat(i); print(tag,layer,back,'min',t,ep,len(b),'B',round(time.time()-t0,1),'s hell',[round(v) for v in s.mean],'streu',[round(v) for v in s.stddev],cors,flush=True); i.save(f'{O}/{tag}_{layer[:22]}_{back}_{ep}.jpg',quality=80)
    except Exception as e: print(tag,layer,back,ep,'NEIN',str(e)[:120],round(time.time()-t0,1),'s',flush=True)
for b in(40,60,80,120,240,600): one('cusco','GOES-East_ABI_GeoColor',-13.52,-71.97,b)
one('cusco','GOES-East_ABI_GeoColor',-13.52,-71.97,80,'nrt'); one('denver','GOES-East_ABI_GeoColor',39.7,-105,80); one('denver','GOES-West_ABI_GeoColor',39.7,-105,80)
for b in(40,60,80): one('cusco','GOES-East_ABI_Band13_Clean_Infrared',-13.52,-71.97,b,fmt='image/png'); one('cm','Himawari_AHI_Band13_Clean_Infrared',18.79,98.98,b,fmt='image/png')
one('cusco8','GOES-East_ABI_GeoColor',-13.52,-71.97,80,half=1.5e6); one('cusco8','GOES-East_ABI_GeoColor',-13.52,-71.97,600,half=1.5e6)
