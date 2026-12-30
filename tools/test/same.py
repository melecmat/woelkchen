"""Page and widget must say the same. Plays back answers kept by tools/probe/record.py and compares line by line. usage: same.py RECORDINGS CLASSPATH [place …]"""
import sys,os,json,zipfile,subprocess,threading,http.server,functools,datetime
from playwright.sync_api import sync_playwright
D,CP=sys.argv[1:3]; ONLY=sys.argv[3:]; T=json.load(open(D+'/times.json'))
sys.argv=['x','/tmp']; src=open('tools/probe/record.py').read(); ns={}; exec(src[src.index('P=['):src.index('HOURS=')],ns)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8138),functools.partial(H,directory='app/src/main/assets')); threading.Thread(target=srv.serve_forever,daemon=True).start()
PAGE="""()=>{const F=App.F,o=[],n=(x,k)=>x.toFixed(k);F.days.slice(0,7).forEach(d=>o.push(`day ${n(d.hi,1)} ${n(d.lo,1)} ${d.kind} ${d.prob||0}`));F.hours.slice(F.hi,F.hi+25).forEach(h=>o.push(`hour ${n(h.temp,1)} ${n(h.mm||0,2)} ${h.kind} ${h.prob||0}`));o.push(`now ${n(F.cur.temp,1)} ${F.cur.kind}`);return o}"""
bad=0
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':'/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}))
    for k,n,la,lo,cc,tz,lang,_ in ns['P']:
        if ONLY and k not in ONLY: continue
        c=b.new_context(viewport=dict(width=400,height=850),timezone_id=tz); c.route_from_har(f'{D}/{k}.har.zip',url='https://**/*',not_found='abort'); c.route('https://view.eumetsat.int/**',lambda r:r.abort()); c.clock.install(time=T[k]); got={}
        g=c.new_page()
        def keep(r):
            if r.url.startswith('https://api.open-meteo.com/v1/forecast') and '&latitude='+str(la) not in r.url and 'daily=' in r.url:
                try: got['alt' if 'models=' in r.url else 'main']=r.json()
                except Exception: pass
        g.on('response',keep); c.add_init_script(ns['PREFS']%json.dumps(dict(places=[dict(id=k,name=n,sub='',cc=cc,lat=la,lon=lo)],sel=k,lang=lang,model='mix'))); g.goto('http://127.0.0.1:8138/app/index.html'); g.wait_for_function('window.App&&App.F',timeout=30000); g.wait_for_timeout(5000)
        page=g.evaluate(PAGE); now=g.evaluate('Date.now()'); le=g.evaluate('App.F.learned||null'); m,alt=got['main'],got['alt']
        for j in(m,alt):
            for sec,cut in(('hourly',24),('daily',1)): j[sec]={q:v[cut:cut*8] for q,v in j[sec].items()} # the phone asks for seven days, without the day before
        m['alt']=alt; m['altModels']='a,b'; f=f'/tmp/same_{k}.json'; json.dump(dict(now=now,lat=la,lon=lo,main=m,learned=le),open(f,'w')); r=subprocess.run(['java','-cp',CP,'de.melec.woelkchen.Same',f],capture_output=True,text=True); phone=r.stdout.split('\n')[:-1]
        if r.returncode: print(r.stderr[:800])
        def near(x,y):
            x,y=x.split(),y.split(); return len(x)==len(y) and all(q==w or (q.replace('.','').replace('-','').isdigit() and abs(float(q)-float(w))<=(.11 if '.' in q else 1)) for q,w in zip(x,y))
        off=[(i,x,y) for i,(x,y) in enumerate(zip(page,phone)) if not near(x,y)]; bad+=len(off)+(len(page)!=len(phone)); print(k,len(page),len(phone),'learned' if le else 'nothing learned','all the same' if not off else off[:6]); c.unroute_all(behavior='ignoreErrors'); c.close()
    b.close()
print('DIFFERENT:' if bad else 'same everywhere',bad or '')
