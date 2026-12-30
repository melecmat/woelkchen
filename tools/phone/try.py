"""The Tour tab on a virtual phone: open it, share a Mapy.cz link and a GPX file, back button, satellite."""
import subprocess,time,json,urllib.request,re,os,websocket
P='de.melec.woelkchen'; S='shots/'; say=lambda *a:print(*a,flush=True)
def adb(*a,t=60):
    try: return subprocess.run(['adb',*a],capture_output=True,timeout=t).stdout.decode('utf8','replace')
    except subprocess.TimeoutExpired: return 'TIMEOUT'
sh=lambda *a,t=60:adb('shell',*a,t=t); shot=lambda n:open(f'{S}ph_{n}.png','wb').write(subprocess.run(['adb','exec-out','screencap','-p'],capture_output=True).stdout)
class Page:
    def __init__(s):
        s.n=0; err=None
        for _ in range(40):
            try:
                pid=sh('pidof',P).strip(); adb('forward','tcp:9222',f'localabstract:webview_devtools_remote_{pid}'); l=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json',timeout=4)); s.w=websocket.create_connection([x for x in l if 'app/index.html' in x['url']][0]['webSocketDebuggerUrl'],timeout=60,suppress_origin=True); return
            except Exception as e: err=e; time.sleep(1.5)
        raise RuntimeError(repr(err))
    def js(s,code):
        s.n+=1; s.w.send(json.dumps({'id':s.n,'method':'Runtime.evaluate','params':{'expression':code,'awaitPromise':True,'returnByValue':True}}))
        while True:
            m=json.loads(s.w.recv())
            if m.get('id')==s.n: r=m['result']; return r['result'].get('value') if 'exceptionDetails' not in r else 'JS ERROR '+str(r['exceptionDetails'].get('exception',{}).get('description'))[:300]
    def until(s,cond,sec,what=''):
        t=time.time()
        while time.time()-t<sec:
            if s.js(f'!!({cond})') is True: say(f'{what}: after {time.time()-t:.1f} s'); return True
            time.sleep(.5)
        say(f'{what}: NOT within {sec} s'); return False
T="document.querySelector('#tour iframe').contentWindow"; t='__T.__tour'
def grabT(p): return p.js(f"window.__T={T};!!__T.__tour")
def tap(p,sel,frame=False):
    x,y=p.js(f"(()=>{{const r={'__T.' if frame else ''}document.querySelector('{sel}').getBoundingClientRect();return [(r.left+r.width/2)*devicePixelRatio,(r.top+r.height/2)*devicePixelRatio]}})()"); sh('input','tap',str(int(x)),str(int(y)))
def pack(q):
    A='0ABCD2EFGH4IJKLMN6OPQRST8UVWXYZ-1abcd3efgh5ijklmn7opqrst9uvwxyz.'; o=''
    for la,lo in q:
        for v in(round((lo+180)/360*2**28),round((la+90)/180*2**28)): o+=A[48|(v>>24)&15]+''.join(A[(v>>(6*k))&63] for k in(3,2,1,0))
    return o
info=lambda p:p.js("JSON.stringify({tour:__T.__tour.R&&__T.__tour.R.r.name,src:__T.__tour.R&&__T.__tour.R.r.src,pts:__T.__tour.R&&__T.__tour.R.r.p.length,stats:__T.document.querySelector('#stats').innerText.replace(/\\n/g,' '),read:__T.document.querySelector('#read').innerText,sky:__T.document.querySelector('#sky').innerText,obs:__T.__tour.wx&&__T.__tour.wx.src,err:__T.__tour.M&&__T.__tour.M.err})")
def step(f):
    try: say('\n##',f.__name__); f()
    except Exception as e: say('STEP FAILED',f.__name__,repr(e)[:400]); shot('fail_'+f.__name__)
g={}
def opening():
    sh('settings','put','system','time_12_24','24'); sh('cmd','locale','set-app-locales',P,'--locales','de-DE'); sh('am','start','-S','-W','-n',P+'/.MainActivity'); p=Page(); p.until("window.W&&window.App",30,'page'); say(p.js("navigator.userAgent.match(/Chrome.[0-9]+/)[0]"))
    p.js("W.prefs.places=[{id:'ks',name:'Karlova Studánka',sub:'Tschechien',cc:'CZ',lat:50.0733,lon:17.3056}];W.prefs.sel='ks';W.save();App.refresh&&App.refresh();0"); p.until("App.F&&App.F.p.name==='Karlova Studánka'",60,'forecast'); time.sleep(3); shot('home')
    p.js("App.go('tour')"); p.until(f"{T}&&{T}.__tour",20,'frame'); grabT(p); p.until(f"{t}.M&&__T.document.querySelector('#wait').hidden",90,'Tour shows weather'); p.until(f"{t}.wx.full",50,'everything there'); time.sleep(2); shot('tour'); say(info(p)); say(p.js(f"JSON.stringify({t}.M.st.map(s=>[s.name,s.z,s.t,+s.m.toFixed(1)]))"))
    say('pictures in 3 s while turning',p.js(f"new Promise(ok=>{{let n=0;const a=performance.now(),k=__T.__tour,f=()=>{{n++;k.draw();performance.now()-a<3000?__T.requestAnimationFrame(f):ok(n)}};f()}})")); say('step in time takes ms',p.js(f"(()=>{{const a=performance.now();for(let i=1;i<6;i++){t}.setTime({t}.S.start+1);return Math.round((performance.now()-a)/5)}})()"))
def mapy():
    p=Page(); grabT(p); u='https://mapy.com/en/turisticka?planovani-trasy&rc='+pack([(50.0733,17.3056),(50.0831,17.2311)])+'&rs=coor&rs=coor&ri=&ri=&mrp=%7B%22c%22%3A132%7D&xc=%5B%5D'; say(u); sh('am','start','-a','android.intent.action.SEND','-t','text/plain','--es','android.intent.extra.TEXT',f"'Tour {u}'",'-n',P+'/.MainActivity'); time.sleep(7); shot('mapy'); ok=p.until(f"{t}.R&&{t}.R.q&&{t}.R.r.name!=='Teide Probe'&&__T.document.querySelector('#wait').hidden",75,'tour from the link'); time.sleep(3); shot('mapy_after')
    if not ok: sh('input','keyevent','4'); time.sleep(6); shot('mapy_closed')
    p.until(f"{t}.wx.full",50,'everything there'); time.sleep(6); shot('mapy_tour'); grabT(p); p.until(f"{t}&&{t}.M&&{t}.R&&{t}.R.q",40,'still there'); time.sleep(4); say(info(p),'context lost:',p.js("(()=>{const c=__T.document.querySelector('#map canvas');return (c.getContext('webgl2')||c.getContext('webgl')).isContextLost()})()")); shot('mapy_tour2')
    say('EMPTY',p.js('__T.__tour.empty()'),'anew',p.js("__T.sessionStorage.getItem('anew')")); sh('input','swipe','500','500','700','520','300'); time.sleep(3); shot('mapy_turn')
def file():
    open('t.gpx','w').write('<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Teide Probe</name><trkseg>'+''.join(f'<trkpt lat="{28.2235+i*.0011}" lon="{-16.6265-i*.0004+(i%2)*.0006}"/>' for i in range(44))+'</trkseg></trk></gpx>')
    adb('push','t.gpx','/sdcard/Download/probe.gpx'); sh('content','call','--uri','content://media','--method','scan_volume','--arg','external_primary'); time.sleep(3); q=sh('content','query','--uri','content://media/external/file','--projection','_id:_display_name','--where',"\"_display_name='probe.gpx'\""); i=re.search(r'_id=(\d+)',q); say(q.strip()); 
    r=sh('am','start','-a','android.intent.action.VIEW','-t','application/gpx+xml','-d',f'content://media/external/file/{i.group(1)}','--grant-read-uri-permission','-n',P+'/.MainActivity'); say(r.strip()[:300]); p=Page(); grabT(p); p.until(f"{t}.R&&{t}.R.r.name==='Teide Probe'&&{t}.R.q&&__T.document.querySelector('#wait').hidden",90,'tour from the file'); p.until(f"{t}.wx.full",50,'everything there'); time.sleep(2); say(info(p)); shot('file')
    tap(p,'#prof',True); time.sleep(2); shot('scrub'); sh('input','swipe','500','500','800','560','400'); time.sleep(2); shot('turned')
def sheet_and_back():
    p=Page(); grabT(p); [time.sleep(3) for _ in range(50) if p.js("new Promise(ok=>{let n=0;const f=()=>{n++;requestAnimationFrame(f)};f();setTimeout(()=>ok(n),1500)})")<25]; tap(p,'#pick',True); p.until("document.body.classList.contains('covered')",40,'sheet open'); time.sleep(2); shot('sheet'); say('nav hidden',p.js("document.body.classList.contains('covered')")); sh('input','keyevent','4'); p.until("__T.document.querySelector('#sheet').hidden",30,'sheet closed by back'); say('tab',p.js('document.body.dataset.tab')); sh('input','keyevent','4'); p.until("document.body.dataset.tab==='home'",30,'then home')
def history():
    p=Page(); p.js("App.go('home')"); p.until("App.F&&(W.peek('y:'+W.pk(App.place()))||{}).list",60,'clouds of the last day'); time.sleep(2); p.js("document.querySelector('#hours').closest('.card').scrollIntoView({block:'start'});0"); time.sleep(1); shot('hours'); w,h=[int(x) for x in re.findall(r'\d+',sh('wm','size'))[:2]]; r=p.js("(()=>{const r=document.querySelector('#hours').getBoundingClientRect();return (r.top+60)*devicePixelRatio})()"); sh('input','swipe',str(int(w*.2)),str(int(r)),str(int(w*.9)),str(int(r)),'250'); time.sleep(1.5); shot('hours_back'); say('scrolled from now by',p.js("Math.round(document.querySelector('#hours').scrollLeft-document.querySelector('#hours').dataset.now)")); p.js("document.querySelector('#daily').scrollIntoView({block:'start'});0"); time.sleep(1); tap(p,'.day[data-day=\\"1\\"]'); time.sleep(1.5); shot('days')
    p.js("App.go('tour')"); time.sleep(1); grabT(p); p.until(f"{t}.M.sees.length>4",60,'pictures of the last day in the Tour'); say(p.js(f"(()=>{{const a=performance.now();{t}.setTime(Math.floor(Date.now()/36e5)-6);return Math.round(performance.now()-a)+' ms, '+__T.document.querySelector('#t2').textContent+' | '+__T.document.querySelector('#cloudline').textContent}})()")); time.sleep(2); shot('tour_back'); tap(p,'#nowB',True); time.sleep(1.5); say('now again:',p.js("__T.document.querySelector('#nowB').hidden"),p.js("__T.document.querySelector('#t2').textContent"))
CALM="new Promise(ok=>{let n=0;const f=()=>{n++;requestAnimationFrame(f)};f();setTimeout(()=>ok(n),1500)})"
def calm(p):
    for i in range(40):
        n=p.js(CALM)
        if n>=25: break
        time.sleep(2)
    say('frames in 1.5 s:',n,'after',i,'looks')
def sea():
    p=Page(); calm(p); p.js("window.__lt=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>__lt.push(Math.round(e.duration)))).observe({entryTypes:['longtask']});0"); p.js("App.go('home');W.prefs.places=[{id:'sy',name:'List auf Sylt',sub:'',cc:'DE',lat:55.017,lon:8.44}];W.prefs.sel='sy';W.save();App.refresh();0"); p.until("App.F&&App.F.p.id==='sy'&&!!document.querySelector('#sea')",90,'sea card'); p.js("document.querySelector('#sea').scrollIntoView({block:'start'});0"); time.sleep(1.5); shot('sea'); say(p.js("document.querySelector('#sea').innerText.replace(/\\n+/g,' ').slice(0,420)")); say('long tasks of the page, ms:',p.js("__lt.sort((a,b)=>b-a).slice(0,8).join(' ')")); calm(p); tap(p,'#seaT'); time.sleep(2.5); say('hours open:',p.js("!document.querySelector('#seaH').hidden")); p.js("document.querySelector('#seaH').scrollIntoView({block:'center'});0"); time.sleep(1); shot('sea_hours')
def light():
    p=Page(); p.js("App.go('tour')"); time.sleep(1); grabT(p); p.until(f"{t}.R&&{t}.R.q&&__T.document.querySelector('#wait').hidden",90,'weather for the tour'); calm(p); p.js(f"(()=>{{const d=new Date();d.setHours(24,0,0,0);{t}.setTime(d/36e5+9.5);return 0}})()"); time.sleep(6); shot('light'); say(p.js("['#t2','#sunp','#sunl'].map(q=>__T.document.querySelector(q).innerText.replace(/\\n/g,' ')).join(' | ')"))
def restart():
    sh('am','start','-S','-W','-n',P+'/.MainActivity'); p=Page(); p.until("window.App&&App.F",40,'forecast'); p.js("App.go('tour')"); time.sleep(1); p.until(f"{T}&&{T}.__tour",20,'frame'); grabT(p); p.until(f"{t}.R&&{t}.R.q&&__T.document.querySelector('#wait').hidden",40,'last tour back from the phone memory'); time.sleep(2); say(info(p)); shot('again')
def offline():
    sh('svc','wifi','disable'); sh('svc','data','disable'); time.sleep(3); sh('am','start','-S','-W','-n',P+'/.MainActivity'); time.sleep(6); p=Page(); p.js("App.go('tour')"); time.sleep(1); p.until(f"{T}&&{T}.__tour",20,'frame'); grabT(p); p.until(f"{t}.R&&{t}.R.q",60,'tour without network'); time.sleep(3); shot('offline'); say(p.js("__T.document.querySelector('#t2').innerText")); sh('svc','wifi','enable'); sh('svc','data','enable'); time.sleep(8)
def satellite():
    p=Page(); p.js("App.go('radar')"); p.until('window.Radar&&Radar.map',30,'map'); time.sleep(3); tap(p,'#radarMode [data-m=sat]'); p.until("Radar.frames.length&&Radar.frames.every(f=>f.im)",70,'satellite pictures'); time.sleep(2); shot('sat'); say(p.js("document.querySelector('#mapPanel').innerText.replace(/\\n/g,' ')"))
M=open('tools/phone/mode.txt').read().split()
for f in(opening,light,sea,history,file,sheet_and_back,restart,offline,satellite,mapy):
    if f.__name__ in M or 'all' in M: step(f)
say('\nmemory',re.findall(r'TOTAL PSS:\s+\d+|Graphics:\s+\d+',sh('dumpsys','meminfo',P)))
say('crashes:',[l for l in adb('logcat','-d').split('\n') if 'FATAL EXCEPTION' in l][:5])
