"""Opens the app against the live services and keeps every answer (one .har.zip per place), so that the same moment can be played back later.
   record.py OUTDIR            on GitHub, records
   record.py OUTDIR DIR        at home, plays back what is in DIR and takes pictures (add names to choose places; SHIFT=14: that many hours later)"""
import asyncio,sys,json,os,time,threading,http.server,functools
from playwright.async_api import async_playwright
O=sys.argv[1]; D=sys.argv[2] if len(sys.argv)>2 else ''; ONLY=sys.argv[3:]; os.makedirs(O,exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.woff2':'font/woff2'}
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8139),functools.partial(H,directory='app/src/main/assets')); threading.Thread(target=srv.serve_forever,daemon=True).start()
P=[('teneriffa','Puerto de Santiago',28.2366,-16.8408,'es','Atlantic/Canary','de',1),('innsbruck','Innsbruck',47.2682,11.3923,'at','Europe/Vienna','de',1),('sylt','List auf Sylt',55.0170,8.4400,'de','Europe/Berlin','en',0),('muenchen','München',48.1374,11.5755,'de','Europe/Berlin','de',0),('praded','Karlova Studánka',50.0733,17.3056,'cz','Europe/Prague','cs',0),('cusco','Cusco',-13.5226,-71.9673,'pe','America/Lima','en',0)]
TOURS={'teneriffa':('Teide Probe',[[28.2236,-16.6260],[28.2297,-16.6275],[28.2388,-16.6301],[28.2480,-16.6200],[28.2560,-16.6155],[28.2620,-16.6180],[28.2680,-16.6290],[28.2708,-16.6385],[28.2723,-16.6424]]),'innsbruck':('Grat Probe',[[47.3060,11.3800],[47.3125,11.3830],[47.3134,11.3950],[47.3110,11.4100],[47.3090,11.4220],[47.2950,11.4250],[47.2800,11.4200]])}
PREFS="""(()=>{let prefs=%s;window.Native={loadPrefs:()=>JSON.stringify(prefs),savePrefs:s=>{prefs=JSON.parse(s)},info:()=>JSON.stringify({lang:'de',notif:false,battery:true,loc:false,bg:false,widget:false,xiaomi:false,version:'2.3'}),saveMix(){},locate(){},locateNow(){},bars(){},ready(){},openUrl(){}}})()"""
HOURS="""()=>{const F=App.F,h=F.hours,o=[];for(let i=Math.max(0,F.hi-24);i<F.hi+42;i+=3){const x=h[i];o.push((i-F.hi)+'h '+x.hr+':00 '+x.kind+' '+Math.round(x.cloud)+'% '+(x.prob==null?'–':x.prob+'%')+' '+(x.mm||0).toFixed(1)+'mm '+Math.round(x.wind)+'/'+Math.round(x.gust)+' '+x.temp.toFixed(1)+'°')}return 'jetzt '+F.cur.kind+' '+F.cur.code+'\\n   '+o.join('\\n   ')+'\\n   Tage '+F.days.map(d=>d.key.slice(8)+' '+d.kind+' '+d.prob+'% '+(d.mm||0).toFixed(1)+' '+Math.round(d.gust)).join(' | ')}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'],**({'executable_path':'/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}))
        T=json.load(open(D+'/times.json')) if D else {}
        for k,n,la,lo,cc,tz,lang,tour in P:
            if ONLY and k not in ONLY: continue
            o=dict(viewport=dict(width=400,height=850),device_scale_factor=1.5,locale='de-DE',timezone_id=tz)
            if not D: o.update(record_har_path=f'{O}/{k}.har.zip',record_har_content='attach',record_har_url_filter='https://**/*')
            c=await b.new_context(**o); lines=[]; T.setdefault(k,time.time()); t0=time.time()
            if D: await c.route_from_har(f'{D}/{k}.har.zip',url='https://**/*',not_found='abort'); await c.clock.install(time=T[k]+3600*float(os.environ.get('SHIFT','0')))
            g=await c.new_page(); g.on('console',lambda m:m.type in('error','warning') and 'GL Driver' not in m.text and 'GPU stall' not in m.text and lines.append(m.text[:220])); g.on('pageerror',lambda e:lines.append('FEHLER '+str(e)[:200]+' '+str(e.stack)[:700]))
            await c.add_init_script(PREFS%json.dumps(dict(places=[dict(id=k,name=n,sub='',cc=cc,lat=la,lon=lo)],sel=k,lang=lang,model='mix'))); await g.goto('http://127.0.0.1:8139/app/index.html')
            try:
                await g.wait_for_function('window.App&&App.F&&App.F.learned',timeout=90000); await g.wait_for_function("W.peek('y:'+W.pk(App.place()))",timeout=60000); await g.wait_for_timeout(1500)
            except Exception as e: lines.append('nicht alles da '+str(e)[:80])
            print('=====',k,round(time.time()-t0),'s',await g.evaluate(HOURS) if await g.evaluate('!!window.App.F') else 'nichts',flush=True); print('   SAT',await g.evaluate("((W.peek('y:'+W.pk(App.place()))||{}).list||[]).map(q=>new Date(q.slot).getUTCHours()+'h '+(q.no?'–':Math.round(q.c*100)+'/'+Math.round(q.low*100))).join(', ')"),flush=True)
            await g.screenshot(path=f'{O}/{k}_1.png'); s=g.locator('#hours')
            if await s.count():
                await s.evaluate("e=>e.closest('.card').scrollIntoView({block:'start'})"); await g.wait_for_timeout(500); await g.screenshot(path=f'{O}/{k}_2.png')
                await s.evaluate("e=>{e.scrollLeft=e.dataset.now-330}"); await g.wait_for_timeout(400); await g.screenshot(path=f'{O}/{k}_3.png'); await g.evaluate("document.querySelector('#daily').scrollIntoView({block:'start'})"); await g.click('.day[data-day="1"]'); await g.wait_for_timeout(500); await g.screenshot(path=f'{O}/{k}_4.png'); print('   MEHR',(await g.inner_text('.more:not([hidden])')).replace('\n',' ')[:600],flush=True)
            if await g.locator('#sea').count(): print('   MEER',(await g.inner_text('#sea')).replace('\n',' ')[:620],flush=True); await g.evaluate("document.querySelector('#sea').scrollIntoView({block:'start'})"); await g.wait_for_timeout(400); await g.screenshot(path=f'{O}/{k}_5.png'); await g.click('#seaT'); await g.evaluate("document.querySelector('#seaH').scrollIntoView({block:'center'})"); await g.wait_for_timeout(400); await g.screenshot(path=f'{O}/{k}_6.png')
            else: print('   kein Meer',await g.evaluate("JSON.stringify(W.peek('k:'+W.pk(App.place())))"),flush=True)
            if tour:
                await g.click('#nav [data-tab=tour]'); f=None
                for _ in range(80):
                    f=next((x for x in g.frames if 'tour/index' in x.url),None)
                    if f: break
                    await g.wait_for_timeout(250)
                try:
                    await f.wait_for_function('window.__tour&&__tour.M&&__tour.wx.full&&document.querySelector("#wait").hidden',timeout=150000); t1=time.time()
                    try: await f.wait_for_function('__tour.M.sees.length>5',timeout=60000)
                    except Exception: lines.append('Rückblick fehlt')
                    print('   RÜCKBLICK nach',round(time.time()-t1,1),'s:',await f.evaluate("JSON.stringify({von:Math.round(__tour.M.T0-__tour.S.start),bilder:__tour.M.sees.map(q=>[Math.round((q.t-__tour.S.start)*10)/10,q.all,Math.round(q.said),q.top&&Math.round(q.top),Math.round(q.mt)])})"),flush=True)
                    await g.wait_for_timeout(1200); await g.screenshot(path=f'{O}/{k}_t0.png')
                    for h in(-3,-6,-9,-12,-24):
                        await f.evaluate(f"__tour.setTime(Math.floor(Date.now()/36e5)+({h}))"); await g.wait_for_timeout(900); print('   ',h,'h',(await f.inner_text('#ttl')).replace('\n',' '),'|',await f.inner_text('#cloudline'),flush=True)
                        if h in(-6,-24): await g.screenshot(path=f'{O}/{k}_t{h}.png')
                    print('    ',await f.evaluate("['#sunp','#links'].map(q=>document.querySelector(q).innerText.replace(/\\n/g,' ')).join(' | ')"),flush=True); await f.click('#nowB'); await g.wait_for_timeout(500); print('    Jetzt:',(await f.inner_text('#ttl')).replace('\n',' '),await f.evaluate("document.querySelector('#nowB').hidden"),flush=True)
                    await f.evaluate("a=>__tour.add(a[1],a[0],'drawn')",TOURS[k]); await g.wait_for_timeout(4000); await f.wait_for_function('window.__tour&&__tour.M&&__tour.R&&__tour.wx.full&&document.querySelector("#wait").hidden',timeout=150000); await g.wait_for_timeout(2500)
                    for h in(8.5,13,16.5):
                        ms=await f.evaluate(f"(()=>{{const d=new Date();d.setHours(24,0,0,0);const a=performance.now();__tour.setTime(d/36e5+{h});return Math.round(performance.now()-a)}})()"); await g.wait_for_timeout(900); print('    Tour',h,'Uhr',ms,'ms:',await f.evaluate("['#read','#sky','#sunl'].map(q=>document.querySelector(q).innerText.replace(/\\n/g,' ')).join(' | ')"),flush=True); await g.screenshot(path=f'{O}/{k}_r{h}.png')
                    print('    Grate',await f.evaluate("JSON.stringify(__tour.R.ex.map(([a,b])=>[__tour.R.K[a].toFixed(1),__tour.R.K[b].toFixed(1)]))"),flush=True)
                except Exception as e: lines.append('TOUR '+str(e)[:200]); await g.screenshot(path=f'{O}/{k}_tour_fehler.png')
            print('   ',' ## '.join(lines)[:1500] or 'keine Fehler',flush=True); await c.close()
        if not D: json.dump(T,open(O+'/times.json','w'))
        await b.close()
asyncio.run(main())
