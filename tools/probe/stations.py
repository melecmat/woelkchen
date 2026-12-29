"""Are there more open station networks for the mountains? Prints size, CORS and shape."""
import urllib.request,json,sys,time,datetime as D,gzip
def get(u,n=None):
    r=urllib.request.Request(u,headers={'User-Agent':'Woelkchen/2.0 (test; github.com/melecmat/woelkchen)','Origin':'https://melecmat.github.io','Accept-Encoding':'gzip'})
    try:
        with urllib.request.urlopen(r,timeout=30) as f: b=f.read(); z=len(b); b=gzip.decompress(b) if f.headers.get('Content-Encoding')=='gzip' else b; print('OK',u,z,len(b),'CORS',f.headers.get('Access-Control-Allow-Origin'),f.headers.get('Content-Type')); return b
    except Exception as e: print('NEIN',u,e,getattr(e,'code','')); return None
T=D.datetime.now(D.timezone.utc); d=T.strftime('%Y%m%d'); O=sys.argv[1]
for n,u in dict(lwd='https://wiski.tirol.gv.at/lawine/produkte/ogd.geojson',bzst='https://daten.buergernetz.bz.it/services/meteo/v1/stations',bzse='https://daten.buergernetz.bz.it/services/meteo/v1/sensors?sensor_code=LT',chmeta=f'https://opendata.chmi.cz/meteorology/climate/now/metadata/meta1-{d}.json').items():
    b=get(u)
    if b: open(f'{O}/st_{n}.json','wb').write(b); print('   ',b[:700].decode('utf8','replace').replace('\n',' '))
b=get('https://opendata.chmi.cz/meteorology/climate/now/data/'); 
if b:
    import re; l=re.findall(r'href="(10m-[^"]+)"',b.decode()); l=[x for x in l if d in x]; print(len(l),l[:3],l[-2:])
    for x in l[:1]+[q for q in l if '11723' in q or '11766' in q][:2]:
        c=get('https://opendata.chmi.cz/meteorology/climate/now/data/'+x)
        if c: open(f'{O}/st_ch_{x}','wb').write(c); print('   ',c[:600].decode())
