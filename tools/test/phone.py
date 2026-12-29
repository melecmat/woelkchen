"""Uses the app on a virtual phone like a person would: first start, position, Czech, radar, models, cloud, widget, alerts. Pictures go to shots/."""
import subprocess,threading,time,json,urllib.request,re,os,websocket
P='de.melec.woelkchen'; S='shots/'
def sh(*a,t=60):
    try:
        r=subprocess.run(['adb','shell',*a],capture_output=True,text=True,timeout=t)
        if r.stderr.strip() and a[0]=='input': say('INPUT SAYS',r.stderr.strip()[:200])
        return r.stdout.strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
def shot(n): open(f'{S}dev_{n}.png','wb').write(subprocess.run(['adb','exec-out','screencap','-p'],capture_output=True).stdout)
def say(*a): print(*a,flush=True)
class Page:
    def __init__(s):
        s.n=0
        for _ in range(30):
            try:
                pid=sh('pidof',P); subprocess.run(['adb','forward','tcp:9222',f'localabstract:webview_devtools_remote_{pid}'],capture_output=True); l=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json',timeout=4)); s.w=websocket.create_connection([x for x in l if 'index.html' in x['url']][0]['webSocketDebuggerUrl'],timeout=40,suppress_origin=True); return
            except Exception as e: err=e; time.sleep(1.5)
        raise RuntimeError(repr(err))
    def js(s,code,wait=False):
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
def start(**kw): sh('am','start','-S','-W','-n',P+'/.MainActivity'); return Page()
SPOT=[48.855,16.049]
def satellites():
    while True: subprocess.run(['adb','emu','geo','fix',str(SPOT[1]),str(SPOT[0])],capture_output=True); time.sleep(1)
threading.Thread(target=satellites,daemon=True).start()
def geo(la,lo): SPOT[:]=[la,lo]; time.sleep(3)
def step(f):
    try: say('\n##',f.__name__); f()
    except Exception as e: say('STEP FAILED',f.__name__,repr(e)[:400]); shot('fail_'+f.__name__)
def tap(p,sel,fx=.5,fy=.5,hold=0):
    x,y=p.js(f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return [(r.left+r.width*{fx})*devicePixelRatio,(r.top+r.height*{fy})*devicePixelRatio]}})()"); sh('input','swipe',*[str(int(x)),str(int(y))]*2,str(hold)) if hold else sh('input','tap',str(int(x)),str(int(y)))
INFO="JSON.stringify({place:App.F&&App.F.p.name,cc:App.F&&App.F.p.cc,rain:App.F&&App.F.nc&&App.F.nc.src,state:App.F&&App.F.rain,learned:App.F&&App.F.learned&&{st:App.F.learned.st,part:App.F.learned.part},line:(document.querySelector('#rain')||{}).innerText,lang:W.lang()})"
g={}
def first_start():
    sh('settings','put','system','time_12_24','24'); geo(48.855,16.049); p=start(); p.until("document.querySelector('#wLoc')",40,'welcome'); time.sleep(2); shot('welcome'); say('chrome',p.js("navigator.userAgent.match(/Chrome.[0-9]+/)[0]"),'smooth',p.js("CSS.supports('animation-timeline','scroll()')&&CSS.supports('timeline-scope','--x')"))
    p.until('document.fonts.ready&&parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--st"))>0&&document.fonts.check("500 20px Fredoka")',30,'letters'); time.sleep(3)
    say('position switched on:',sh('cmd','location','is-location-enabled'),'| mode',sh('settings','get','secure','location_mode'),'|',sh('dumpsys','location')[:0])
    p.js("window.__log=[];const on_=window.onNative;window.onNative=(w,v)=>{if(w==='location')__log.push(Math.round(performance.now())+' '+JSON.stringify(v));return on_(w,v)};0")
    for i in range(4):
        p.js("__log.push(Math.round(performance.now())+' tap');if(!window.__c){__c=1;for(const e of ['pointerdown','click','contextmenu'])addEventListener(e,(x)=>__log.push(Math.round(performance.now())+' '+e+' '+(x.target.id||x.target.tagName)+' '+Math.round(x.clientX)+','+Math.round(x.clientY)),true)}"); tap(p,'#wLoc',hold=1500 if i==0 else 0); time.sleep(2); b=p.js("(document.querySelector('#wLoc')||{}).innerText"); say('tap',i+1,'button says',b,'| toast',p.js("document.querySelector('#toast').innerText")); shot(f'tap{i}')
        say('   ',p.js('JSON.stringify(window.__log.slice(-4))'),'| front:',re.findall(r'mCurrentFocus=(.*)',sh('dumpsys','window'))[:1])
        if b!='Use my location': break
        if i==1: say('switching the position on',sh('cmd','location','set-location-enabled','true'),sh('cmd','location','is-location-enabled')); time.sleep(4)
    p.until('App.F&&App.F.rain',60,'forecast for my position'); p.until("W.prefs.gps&&W.prefs.gps.cc",80,'name of the place'); say(p.js('JSON.stringify(window.__log)')); say(*[l[:260] for l in subprocess.run(['adb','logcat','-d','-s','Woelkchen'],capture_output=True,text=True).stdout.split('\n')][:14]); time.sleep(6); shot('here'); say(p.js(INFO))
def czech():
    sh('cmd','locale','set-app-locales',P,'--locales','cs-CZ'); time.sleep(2); p=start(); p.until('App.F&&App.F.rain',60,'forecast'); p.until('App.F.learned',60,'learned'); time.sleep(4); shot('cs'); say(p.js(INFO)); say('stored for the widget:',sh('run-as',P,'cat','shared_prefs/mix.xml')[:260])
    sh('input','swipe','540','1700','540','500','400'); time.sleep(2); shot('cs2'); say('last days',p.js("App.F.days.slice(-4).map(d=>[d.key,d.lo10,d.lo,d.hi,d.hi90].map(x=>+x?x.toFixed(1):x).join(' ')).join(' | ')"))
def radar_own():
    p=Page(); p.js("App.go('radar')"); p.until("window.Radar&&Radar.frames.some(f=>f.q)",60,'first radar picture'); p.until("Radar.frames.length>8&&Radar.frames.every(f=>f.q)",90,'all pictures with own forecast'); time.sleep(2); shot('radar_own'); say(p.js("document.querySelector('#mapPanel').innerText.replace(/\\n/g,' ')"))
    k=p.js("(()=>{const f=Radar.frames,n=f.filter(x=>x.kind==='measured').length-1;return (f[n+4].t-f[0].t)/(f.at(-1).t-f[0].t)})()"); tap(p,'#mS',k); time.sleep(1.5); shot('radar_own40'); say(p.js("document.querySelector('#mK').innerText"))
    full="Radar.frames.length>10&&Radar.frames.every(f=>f.q)"; tap(p,'#mSrc'); time.sleep(1); p.until(full+"&&/EUMETNET/.test(document.querySelector('.credit').innerText)",60,'radar of Europe'); time.sleep(2); shot('radar_eu'); say(p.js("document.querySelector('#mapPanel').innerText")); tap(p,'#mSrc'); time.sleep(1); p.until(full,60,'back to RainViewer')
    p.js("Radar.map.jumpTo({center:[-71.97,-13.52],zoom:5.6});0"); time.sleep(2); p.until(full,60,'satellite rain'); time.sleep(2); shot('radar_sat'); say(p.js("document.querySelector('.credit').innerText")); p.js("Radar.map.jumpTo({center:[18.0,49.93],zoom:6.4});0"); time.sleep(2)
    geo(50.0755,14.4378); time.sleep(50); p.js("window.__m=[];const om=window.onNative;window.onNative=(w,v)=>{if(w==='location')__m.push(JSON.stringify(v));return om(w,v)};document.querySelector('#mapHere').addEventListener('click',()=>__m.push('click'));0"); tap(p,'#mapHere'); time.sleep(30); say(p.js('__m.join(" ")')); shot('radar_me'); say('map centre after the button',p.js("JSON.stringify([Radar.map.getCenter(),W.prefs.gps.name,App.place().name])"))
def models():
    p=Page(); p.js("App.go('models')"); p.until("document.querySelector('#mc svg')",60,'chart'); time.sleep(2); shot('models'); p.js("document.querySelector('[data-v=precipitation]').click();document.querySelector('[data-q=false]').click()"); time.sleep(1); shot('models_rain')
    p.js("document.querySelector('#sc').scrollIntoView()"); p.until("document.querySelector('#kb .ranks')",90,'accuracy'); time.sleep(1); p.js("document.querySelector('#sc').scrollIntoView()"); time.sleep(1); shot('models_score'); say(p.js("document.querySelector('#kb').innerText.replace(/\\n/g,' ').slice(0,700)"))
    p.js("document.querySelector('#kv [data-x=precipitation]').click()"); p.until("document.querySelector('#sc').style.minHeight===''&&document.querySelector('#kb .ranks em')",90,'accuracy rain'); say(p.js("document.querySelector('#kb').innerText.replace(/\\n/g,' ').slice(0,500)")); p.js("Models.how()"); time.sleep(1.5); shot('how')
def hint_and_cloud():
    sh('cmd','locale','set-app-locales',P,'--locales','de-DE'); time.sleep(1); p=start(); p.until('App.F',40,'forecast'); p.js("W.prefs.places=[{id:'munich',name:'München',sub:'Bayern, Deutschland',cc:'DE',lat:48.1374,lon:11.5755}];W.prefs.sel='munich';W.save();App.refresh();0"); p.until("App.F&&App.F.p.name==='München'&&App.F.learned",90,'München learned'); time.sleep(3); shot('hint'); say('hint',p.js("document.querySelector('#hereHint').innerText.replace(/\\n/g,' ')"),p.js(INFO)); say('page days ',p.js("App.F.days.slice(0,7).map(d=>d.hi.toFixed(2)+' '+d.lo.toFixed(2)+' '+d.kind).join(' | ')"))
    for i in range(5): tap(p,'#cloudC',.46,.56); time.sleep(.35); shot(f'egg{i}'); time.sleep(4.5)
    say('frames of the cloud in 2 s',p.js("new Promise(ok=>{let n=0;const t=performance.now(),f=()=>{n++;performance.now()-t<2000?requestAnimationFrame(f):ok(n)};f()})"))
    p.js("App.go('radar')"); p.until("Radar.frames.ready",60,'German radar'); time.sleep(3); shot('radar_de')
def widgets():
    def A(*x):
        subprocess.run(['adb','logcat','-c']); sh('am','start','-S','-n',P+'/.WidgetTestActivity',*x); t=time.time()
        while time.time()-t<110 and not re.search('SIZES|no weather',subprocess.run(['adb','logcat','-d','-s','WIDGETTEST'],capture_output=True,text=True).stdout): time.sleep(2)
        time.sleep(5); say('\n'.join(l[l.index(')')+2:][:420] for l in subprocess.run(['adb','logcat','-d','-v','brief','-s','WIDGETTEST'],capture_output=True,text=True).stdout.split('\n') if re.search('SIZES|DAYS|WORLD|live|no weather',l)))
    A(); shot('widgets_live')
    for n,x in(('rain',['--es','kind','rain','--es','rain','stops']),('night',['--es','kind','clear','--ez','night','true']),('snow',['--es','kind','snow','--es','rain','wet','--ef','temp','-3']),('cs',['--es','kind','clear','--ef','temp','24','--es','lang','cs','--es','place','Znojmo','--ef','lat','48.855','--ef','lon','16.049'])): A(*x); shot('widgets_'+n)
def alerts():
    subprocess.run(['adb','root']); time.sleep(4); p=start(); p.until('App.F',40,'forecast'); p.js("Object.assign(W.prefs.alerts,{on:true,place:'sel',quiet:false});W.save()"); time.sleep(2); say('alarm',bool(re.search(P,sh('dumpsys','alarm')))); sh('am','broadcast','-n',P+'/.AlertReceiver'); time.sleep(15); say('checked',re.findall(r'checkedAt" value="(\d+)',sh('cat',f'/data/data/{P}/shared_prefs/p.xml')),sh('date','+%s'))
    tap(p,'#gearBtn'); time.sleep(2); shot('settings'); say('test alert',p.js("Native.testAlert()")); time.sleep(2); sh('cmd','statusbar','expand-notifications'); time.sleep(2); shot('shade'); sh('cmd','statusbar','collapse'); say(re.findall(r'android\.(?:title|text)=.*',sh('dumpsys','notification','--noredact'))[:6])
def home_screen():
    sh('am','start','-S','-n',P+'/.WidgetTestActivity','--ez','pin','true'); time.sleep(8); sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml'); m=re.search(r'text="Add[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x); say('add button',bool(m))
    if m: a,b,c,d=map(int,m.groups()); sh('input','tap',str((a+c)//2),str((b+d)//2)); time.sleep(12)
    sh('input','keyevent','KEYCODE_HOME'); time.sleep(12); shot('homescreen'); say(sh('dumpsys','appwidget')[:0])
ALL=(first_start,czech,radar_own,models,hint_and_cloud,widgets,alerts,home_screen)
M=os.environ.get('MSG','')
for f in[f for f in ALL if f.__name__ in M] or ALL: step(f)
say('\ncrashes:',[l for l in subprocess.run(['adb','logcat','-d'],capture_output=True,text=True,errors='replace').stdout.split('\n') if 'FATAL EXCEPTION' in l][:5])
