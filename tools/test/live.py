"""The app's page in Chromium against the real services."""
import sys,json,functools,threading,http.server
from playwright.sync_api import sync_playwright
OUT=sys.argv[1]
P=[{'id':'munich','name':'München','sub':'','lat':48.1374,'lon':11.5755},{'id':'prg','name':'Praha','sub':'','lat':50.088,'lon':14.42},{'id':'tnf','name':'Santa Cruz de Tenerife','sub':'','lat':28.46,'lon':-16.25},{'id':'krav','name':'Znojmo','sub':'','cc':'CZ','lat':48.855,'lon':16.049},{'id':'lim','name':'Cusco','cc':'PE','sub':'','lat':-13.53,'lon':-71.97}]
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='app/src/main/assets/app'); http.server.SimpleHTTPRequestHandler.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
    def run(name,prefs,f):
        c=b.new_context(viewport={'width':393,'height':851},device_scale_factor=2,timezone_id='Europe/Berlin',locale='de-DE',has_touch=True); p=c.new_page(); bad=[]
        p.on('pageerror',lambda e:print(name,'ERROR',e)); p.on('console',lambda m:print(name,'console',m.text[:200]) if m.type=='error' else None); p.on('response',lambda r:bad.append((r.status,r.url[:170])) if r.status>=400 else None); p.on('requestfailed',lambda r:bad.append((r.failure,r.url[:150])))
        p.add_init_script('if(!localStorage.prefs)localStorage.prefs='+json.dumps(json.dumps({'places':P,**prefs}))); p.goto('http://127.0.0.1:8123/index.html'); ok=True
        try: p.wait_for_function('App.F&&App.F.rain',timeout=30000); p.wait_for_function('App.F.learned',timeout=45000)
        except Exception: print(name,'NOT LOADED after 30 s')
        try: f(p,lambda n='':p.screenshot(path=f'{OUT}/{name}{n}.png'))
        except Exception as e: print(name,'STEP',repr(e)[:300])
        print(name,'slow:',p.evaluate("performance.getEntriesByType('resource').filter(r=>/open-meteo|brightsky/.test(r.name)).map(r=>r.name.split('/')[2].split('.')[0]+(/models=/.test(r.name)?'*':'')+' '+Math.round(r.startTime)+'+'+Math.round(r.duration)).join(', ')"))
        print(name,'bad requests:',[x for x in bad if 'ABORTED' not in str(x[0])][:8]); c.close()
    def home(p,s): s(); print(p.evaluate("JSON.stringify({nc:App.F.nc.src,steps:App.F.nc.steps.length,first:App.F.nc.steps[0],state:App.F.rain,days:App.F.days.length,last:App.F.days.at(-1).key,ens:App.F.days[3].hi90,mix:App.F.days[3].n,learned:App.F.learned&&App.F.learned.st})"))
    for k in('munich','krav','tnf','lim'): run('live_'+k,{'sel':k},home)
    def rad(p,s):
        p.evaluate('window.__t0=performance.now()'); p.click('#nav [data-tab=radar]'); p.wait_for_function("Radar.frames.ready||Radar.frames.some(f=>f.q)",timeout=40000); print('first radar picture after',p.evaluate('Math.round(performance.now()-window.__t0)'),'ms')
        try: p.wait_for_function("Radar.frames.ready||Radar.frames.length>5&&Radar.frames.every(f=>f.q)",timeout=60000); print('all after',p.evaluate('Math.round(performance.now()-window.__t0)'),'ms',p.evaluate("Radar.frames.length+' pictures, '+Radar.frames.filter(f=>f.kind==='flow').length+' forecast'"))
        except Exception as e: print('radar not complete',p.evaluate("Radar.frames.map(f=>f.kind[0]+!!f.q).join()"))
        p.wait_for_timeout(1500); s(); p.click('#mPlay'); p.wait_for_timeout(3500); p.click('#mPlay'); s('_b')
    for k in('munich','krav','tnf','lim'): run('radar_'+k,{'sel':k},rad)
    def mod(p,s):
        p.click('#nav [data-tab=models]'); p.wait_for_selector('#mc svg',timeout=40000); p.evaluate("document.querySelector('#sc').scrollIntoView()")
        for v in('temperature_2m','precipitation','wind_speed_10m','cloud_cover'):
            t=p.evaluate('performance.now()'); p.click(f'#kv [data-x={v}]') if v!='temperature_2m' else 0; p.wait_for_function("document.querySelector('#kb .ranks')&&!document.querySelector('#sc').style.minHeight",timeout=90000); print(v,'after',round(p.evaluate('performance.now()')-t),'ms'); p.evaluate("document.querySelector('#sc').scrollIntoView()"); p.wait_for_timeout(300); s('_'+v[:4]); print(p.evaluate("document.querySelector('#kb').innerText.replace(/\\n/g,' ').slice(0,420)"))
    run('models_munich',{'sel':'munich'},mod); run('models_krav',{'sel':'krav','lang':'cs'},mod); run('models_cusco',{'sel':'lim'},mod)
    b.close()
