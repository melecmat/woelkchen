"""Tries the web version like an iPhone. usage: web.py DIST OUTDIR [webkit|chromium] [live]. Without "live" the weather is recorded data (needs /tmp/probe)."""
import sys,os,json,threading,http.server,functools,shutil,time
from playwright.sync_api import sync_playwright
dist,out=sys.argv[1:3]; eng=sys.argv[3] if len(sys.argv)>3 else 'chromium'; live='live' in sys.argv; os.makedirs(out,exist_ok=True)
site='/tmp/website'; shutil.rmtree(site,ignore_errors=True); shutil.copytree(dist,site+'/woelkchen')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
def serve(): s=http.server.ThreadingHTTPServer(('127.0.0.1',8130),functools.partial(H,directory=site)); threading.Thread(target=s.serve_forever,daemon=True).start(); return s
srv=serve(); URL='http://127.0.0.1:8130/woelkchen/'
UA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
errs=[]
with sync_playwright() as pw:
    b=getattr(pw,eng).launch(**({'args':['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']} if eng=='chromium' else {})); print(eng,b.version)
    def ctx(standalone,lang='cs-CZ',ua=UA,geo=True):
        c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,locale=lang,timezone_id='Europe/Prague',has_touch=True,is_mobile=True,user_agent=ua,geolocation={'latitude':48.855,'longitude':16.049},permissions=['geolocation'] if geo else [])
        if standalone: c.add_init_script("Object.defineProperty(navigator,'standalone',{value:true})")
        if not live:
            import web_data; c.add_init_script(f"window.__NOW={web_data.now}"); c.route(lambda u:'127.0.0.1' not in u and not u.startswith(('data:','blob:')),web_data.answer)
        p=c.new_page(); p.on('pageerror',lambda e:errs.append('page: '+str(e)[:300])); p.on('console',lambda m:errs.append('console: '+m.text[:300]) if m.type=='error' else None); return c,p
    def shot(p,n): p.screenshot(path=f'{out}/web_{n}.png')
    def until(p,cond,sec,what):
        t=time.time()
        try: p.wait_for_function(cond,timeout=sec*1000); print(f'ok   {what} ({time.time()-t:.1f} s)')
        except Exception: print(f'FAIL {what}'); shot(p,'fail_'+what.replace(' ','_')[:30])
    def step(f):
        try: f()
        except Exception as e: print('FAIL',f.__name__,repr(e)[:400])
    def safari():
        c,p=ctx(False); p.goto(URL); p.wait_for_timeout(1500); until(p,"document.querySelector('#install ol')",5,'install hint'); shot(p,'safari_cs'); p.click('#install .later'); until(p,"!document.querySelector('#install')",3,'hint gone'); shot(p,'welcome_cs'); p.reload(); p.wait_for_timeout(800); until(p,"!document.querySelector('#install')",3,'hint stays away'); c.close()
        c,p=ctx(False,'de-DE',UA.replace(' Safari/604.1','')); p.goto(URL); p.wait_for_timeout(1200); shot(p,'inapp_de'); c.close()
    def app():
        c,p=ctx(True); p.goto(URL); until(p,"document.querySelector('#wLoc')",10,'welcome'); p.wait_for_timeout(600); p.click('#wLoc'); until(p,"App.F&&W.prefs.gps",30,'forecast for my position'); until(p,"W.prefs.gps.cc==='CZ'",15,'place name'); print('     ',p.evaluate("JSON.stringify(W.prefs.gps)")); until(p,"App.F.learned",90,'mix learned'); p.wait_for_timeout(1500); shot(p,'home'); print('     ',p.evaluate("[App.F.nc.src,App.F.days.length,JSON.stringify(App.F.learned&&App.F.learned.st)].join(' ')"))
        print('      scroll by css:',p.evaluate("CSS.supports('animation-timeline','scroll()')&&CSS.supports('timeline-scope','--x')")); p.evaluate("document.querySelector('#home').scrollTop=700"); p.wait_for_timeout(500); shot(p,'home2'); p.evaluate("document.querySelector('#home').scrollTop=0"); p.wait_for_timeout(500)
        q=p.evaluate("(()=>{const r=document.querySelector('#cloudC').getBoundingClientRect();return [r.left+r.width*.46,r.top+r.height*.56]})()"); p.touchscreen.tap(*q); p.wait_for_timeout(500); shot(p,'cloud')
        p.click('#gearBtn'); p.wait_for_timeout(500); shot(p,'settings'); print('      settings:',p.evaluate("[!!document.querySelector('#aOn'),!!document.querySelector('#wPlace'),document.querySelector('.sheet .body').innerText.slice(0,120).replace(/\\n/g,' | ')].join(' ')")); p.evaluate("document.querySelector('.sheet .body').scrollTop=9999"); p.wait_for_timeout(200); shot(p,'settings2'); p.click('[data-close]')
        p.click('#nav [data-tab=radar]'); until(p,"Radar.frames.ready||Radar.frames.length>8&&Radar.frames.every(f=>f.q)",90,'radar with forecast'); p.wait_for_timeout(1500); shot(p,'radar'); print('     ',p.evaluate("Radar.frames.length+' pictures, map '+!!(Radar.map&&Radar.map.loaded())+', rainy pixels '+Math.max(...Radar.frames.map(f=>f.q?f.q.reduce((s,x)=>s+(x>10&&x<255),0):0))"))
        if live:
            full="Radar.frames.length>10&&Radar.frames.every(f=>f.q)"; wet="Radar.frames.length+' pictures, rainy pixels '+Math.max(...Radar.frames.map(f=>f.q?f.q.reduce((s,x)=>s+(x>10&&x<255),0):0))+', newest '+Math.round((Date.now()-Math.max(...Radar.frames.filter(f=>f.kind==='measured').map(f=>f.t)))/6e4)+' min old, '+document.querySelector('.credit').innerText.slice(0,150)"
            print('     ',p.evaluate(wet)); p.click('#mSrc'); p.wait_for_timeout(300); until(p,full+"&&/EUMETNET/.test(document.querySelector('.credit').innerText)",60,'radar of Europe'); p.wait_for_timeout(800); shot(p,'radar_eu'); print('     ',p.evaluate(wet)); p.evaluate("Radar.map.jumpTo({center:[15,62],zoom:4.6})"); p.wait_for_timeout(1500); until(p,full,60,'radar of Europe, Sweden'); p.wait_for_timeout(800); shot(p,'radar_eu_big'); print('     ',p.evaluate(wet)); p.click('#mSrc'); p.wait_for_timeout(500); until(p,full,60,'back to RainViewer')
            for nm,la,lo in(('Cusco',-13.52,-71.97),('Jakarta',-6.2,106.85)):
                p.evaluate(f"Radar.map.jumpTo({{center:[{lo},{la}],zoom:5.6}})"); p.wait_for_timeout(1500); until(p,full,60,'satellite rain '+nm); p.wait_for_timeout(800); shot(p,'sat_'+nm); print('     ',p.evaluate(wet))
            print('     ',p.evaluate("Opera.around(48.2,16.37,Date.now()).then(r=>r?r.pics.length+' pictures around Vienna, newest '+Math.round((Date.now()-r.pics.at(-1).t)/6e4)+' min old':'nothing')"))
            p.evaluate("Radar.map.jumpTo({center:[17.2,49.6],zoom:6.4})"); p.wait_for_timeout(1500)
        p.click('#nav [data-tab=models]'); until(p,"document.querySelector('#mc svg')",40,'models'); p.wait_for_timeout(700); shot(p,'models'); p.evaluate("document.querySelector('#sc').scrollIntoView()"); until(p,"document.querySelector('#kb .ranks')",90,'who was right'); shot(p,'score')
        if live:
            p.click('#nav [data-tab=radar]'); p.wait_for_timeout(800); p.click('#radarMode [data-m=sat]'); until(p,"Radar.frames.length&&Radar.frames.every(f=>f.im)",70,'satellite'); p.wait_for_timeout(800); shot(p,'meteosat')
            p.click('#nav [data-tab=tour]'); until(p,"(()=>{const f=document.querySelector('#tour iframe');return f&&f.contentWindow.__tour&&f.contentWindow.__tour.M&&f.contentWindow.document.querySelector('#wait').hidden})()",90,'tour'); p.wait_for_timeout(2500); shot(p,'tour'); print('     ',p.evaluate("(()=>{const w=document.querySelector('#tour iframe').contentWindow;return JSON.stringify([w.location.pathname,w.__tour.wx.src,w.__tour.M.err,w.document.querySelector('#cloudline').textContent])})()"))
            f=[x for x in p.frames if 'tour/' in x.url][0]; f.click('#pick'); p.wait_for_timeout(6000); shot(p,'tour_sheet'); print('      trails nearby',f.locator('#near [data-o]').count()); f.locator('#near [data-o]').first.click(); p.wait_for_timeout(1000); until(p,"(()=>{const w=document.querySelector('#tour iframe').contentWindow;return w.__tour.R&&w.__tour.R.q&&w.document.querySelector('#wait').hidden})()",90,'marked trail'); p.wait_for_timeout(2500); shot(p,'tour_trail')
        p.click('#nav [data-tab=home]'); until(p,"navigator.serviceWorker&&navigator.serviceWorker.controller",20,'kept on the phone'); global srv; srv.shutdown(); srv.server_close(); time.sleep(.5)
        try: p.goto(URL,timeout=15000); until(p,"App.F&&App.F.days.length>9",15,'starts without the site')
        except Exception as e: print('FAIL offline',repr(e)[:200])
        if live: p.click('#nav [data-tab=tour]'); until(p,"(()=>{const f=document.querySelector('#tour iframe');return f&&f.contentWindow.__tour&&f.contentWindow.__tour.R})()",40,'tour page without the site')
        shot(p,'offline'); srv=serve(); s=open(site+'/woelkchen/sw.js').read(); w=open(site+'/woelkchen/web.js').read(); import re; v=re.search(r"version: '([^']+)'",w).group(1); open(site+'/woelkchen/web.js','w').write(w.replace(v,'NEW')); open(site+'/woelkchen/sw.js','w').write(s.replace(v,'NEW'))
        p.goto(URL); p.wait_for_timeout(1500); p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); p.wait_for_timeout(4000); print('      running before',p.evaluate('WEB.version')); p.evaluate("Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); p.wait_for_timeout(2500); until(p,"WEB.version==='NEW'",8,'new version after coming back'); c.close()
    step(safari); step(app); b.close()
print('errors:'); [print(' ',e) for e in dict.fromkeys(errs)]
