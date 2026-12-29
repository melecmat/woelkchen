"""Opens the published web version in WebKit like a new iPhone user. usage: site.py URL OUTDIR"""
import sys,time,urllib.request
from playwright.sync_api import sync_playwright
U,out=sys.argv[1:3]
for i in range(40):
    try: r=urllib.request.urlopen(U,timeout=15); print('site answers',r.status,'after',i*10,'s'); break
    except Exception as e: print(repr(e)[:90]); time.sleep(10)
for f in('sw.js','manifest.webmanifest','icons/180.png','web.js','js/rainworker.js','fonts/fredoka.woff2'): r=urllib.request.urlopen(U+f,timeout=15); print(f,r.status,r.headers['Content-Type'],len(r.read()))
errs=[]
with sync_playwright() as pw:
    b=pw.webkit.launch(); c=b.new_context(**{**pw.devices['iPhone 13'],'locale':'cs-CZ','timezone_id':'Europe/Prague','geolocation':{'latitude':48.855,'longitude':16.049},'permissions':['geolocation']})
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)[:300])); p.on('console',lambda m:errs.append(m.text[:300]) if m.type=='error' else None)
    p.goto(U); p.wait_for_selector('#install ol',timeout=15000); p.screenshot(path=out+'/site1.png'); print('install hint ok'); p.close()
    c.add_init_script("Object.defineProperty(navigator,'standalone',{value:true})"); p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)[:300])); p.goto(U); p.click('#wLoc'); p.wait_for_function("App.F&&W.prefs.gps.cc==='CZ'&&App.F.learned",timeout=60000); p.wait_for_timeout(2000); p.screenshot(path=out+'/site2.png'); print(p.evaluate("[WEB.version,W.prefs.gps.name,App.F.nc.src,App.F.days.length].join(' ')"))
    p.click('#nav [data-tab=radar]'); p.wait_for_function("Radar.frames.length>8&&Radar.frames.every(f=>f.q)",timeout=60000); print('radar ok',p.evaluate('Radar.frames.length')); state="navigator.serviceWorker.getRegistration().then(async r=>JSON.stringify({ctl:!!navigator.serviceWorker.controller,reg:r&&[r.installing,r.waiting,r.active].map(x=>x&&x.state),caches:await Promise.all((await caches.keys()).map(async k=>[k,(await (await caches.open(k)).keys()).length]))}))"; print('offline helper',p.evaluate(state))
    try: p.wait_for_function('navigator.serviceWorker.controller',timeout=30000)
    except Exception: print('NOT in control yet:',p.evaluate(state),'| missing:',p.evaluate("fetch('sw.js').then(r=>r.text()).then(async t=>{const l=JSON.parse(/FILES = (\\[.*?\\]);/.exec(t)[1]),o=[];for(const f of l){const r=await fetch(f,{cache:'reload'}).catch(e=>({status:String(e)}));if(r.status!==200)o.push(f+' '+r.status)}return l.length+' files, bad: '+o.join()})")); p.reload(); p.wait_for_timeout(6000); print('after a second start:',p.evaluate(state))
    c.set_offline(True); p.reload(); p.wait_for_function('App.F',timeout=15000); print('offline start ok'); c.set_offline(False); b.close()
print('errors',errs)
