"""The whole app in Chromium against the live services: wind, satellite and the Tour tab for places all over the world.
   python3 tools/test/tour.py OUTDIR [places|quick]   (the phone is played by Python: Native.http, position, prefs)"""
import asyncio,sys,json,os,time,urllib.request,threading,http.server,functools
from playwright.async_api import async_playwright
O=sys.argv[1]; os.makedirs(O,exist_ok=True); MODE=sys.argv[2] if len(sys.argv)>2 else 'all'
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.woff2':'font/woff2'}
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8137),functools.partial(H,directory='app/src/main/assets')); threading.Thread(target=srv.serve_forever,daemon=True).start()
def net(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Woelkchen/2.0 (test; github.com/melecmat/woelkchen)'}),timeout=30) as r: return dict(ok=True,body=r.read().decode('utf8','replace'))
    except Exception as e: return dict(ok=False,body=('HTTP %s'%e.code) if hasattr(e,'code') else str(e))
P=[('teneriffa','Puerto de Santiago',28.2366,-16.8408,'es'),('zugspitze','Garmisch-Partenkirchen',47.4917,11.0955,'de'),('oetztal','Sölden',46.9655,11.0074,'at'),('zermatt','Zermatt',46.0207,7.7491,'ch'),('praded','Karlova Studánka',50.0733,17.3056,'cz'),('dolomiten','Cortina',46.5405,12.1357,'it'),('innsbruck','Innsbruck',47.2682,11.3923,'at'),('cusco','Cusco',-13.5226,-71.9673,'pe'),('chiangmai','Chiang Mai',18.7904,98.9847,'th'),('muenchen','München',48.1374,11.5755,'de')]
if MODE=='sky': P=[('t17','Puerto de Santiago',28.2366,-16.8408,'es'),('t15','Puerto de Santiago',28.2366,-16.8408,'es'),('jetzt','Puerto de Santiago',28.2366,-16.8408,'es'),('innsbruck','Innsbruck',47.2682,11.3923,'at'),('praded','Karlova Studánka',50.0733,17.3056,'cz'),('chiangmai','Chiang Mai',18.7904,98.9847,'th'),('cusco','Cusco',-13.5226,-71.9673,'pe')]
if MODE=='quick': P=[(q[0]+str(z),)+q[1:] for z,q in enumerate(P[:1]*3)]+[('lang','Znojmo',48.855,16.049,'cz')]
NATIVE="""(()=>{let prefs=%s;window.Native={loadPrefs:()=>JSON.stringify(prefs),savePrefs:s=>{prefs=JSON.parse(s)},info:()=>JSON.stringify({lang:'de',notif:false,battery:true,loc:false,bg:false,widget:false,xiaomi:false,version:'2.0'}),http:(id,u)=>{(window.top.__net)(u).then(r=>window.top.onNative('http',{id,...r}))},saveMix(){},locate(){},locateNow(){},bars(){},ready(){},openUrl(){},paste(){window.top.onNative('text',window.top.__clip||'')},mapy(u){window.top.__mapy=u}}})()"""
async def main():
    global P
    if MODE=='all': P=P+[('lang','Znojmo',48.855,16.049,'cz')]
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'],**({'executable_path':'/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}))
        SKY="""()=>{const M=__tour.M,s=M.see,o=s&&{t:new Date(s.t*36e5).toISOString().slice(11,16),all:s.all,said:Math.round(s.said),how:s.how,top:s.top,mt:Math.round(s.mt)};const row=(h)=>{const c=M.clouds(-8000,-6000,__tour.S.start+h);return c&&[h,Math.round(c.cover),Math.round(c.high),Math.round(c.base),Math.round(c.top)]};return JSON.stringify([o,document.querySelector('#cloudline').textContent,[0,3,6,12,24,48].map(row),M.st.filter(x=>x.cov!=null).map(x=>[x.name,x.cov])])}"""
        for i,(k,n,la,lo,cc) in enumerate(P):
            t0=time.time(); c=await b.new_context(viewport=dict(width=400,height=850),device_scale_factor=1.5,locale='de-DE',timezone_id='Atlantic/Canary' if k.startswith('teneriffa') else 'Europe/Berlin',color_scheme='light'); g=await c.new_page(); lines=[]
            g.on('console',lambda m:m.type in('error','warning') and 'GL Driver' not in m.text and 'GPU stall' not in m.text and lines.append(m.text[:220])); g.on('pageerror',lambda e:lines.append('FEHLER '+str(e)[:200]+' '+str(e.stack)[:700]))
            loop=asyncio.get_event_loop(); await c.expose_function('__net',lambda u:loop.run_in_executor(None,net,u))
            pl=dict(id=k,name=n,sub='',cc=cc,lat=la,lon=lo); lang='de' if i%3!=1 else 'cs'
            await c.add_init_script(NATIVE%json.dumps(dict(places=[pl],sel=k,lang=lang if MODE!='quick' else 'de',model='mix')))
            if k in('t17','t15'): await c.add_init_script("(()=>{const R=Date,o=(()=>{const d=new R();d.setUTCHours(%s,24,0,0);return d.getTime()-R.now()})();class D extends R{constructor(...a){a.length?super(...a):super(R.now()+o)}static now(){return R.now()+o}}window.Date=D})()"%k[1:])
            await g.goto('http://127.0.0.1:8137/app/index.html')
            try: await g.wait_for_function('window.App&&App.F',timeout=45000)
            except Exception as e: lines.append('Vorhersage fehlt '+str(e)[:80])
            if MODE=='sky': await g.wait_for_timeout(9000); print(k,'JETZT',await g.evaluate("JSON.stringify([App.F.cur.kind,App.F.cur.code,App.F.hours.slice(App.F.hi,App.F.hi+4).map(x=>x.kind+' '+x.cloud)])"),await g.evaluate(f"Seen.at({la},{lo}).then(x=>JSON.stringify(x))"),flush=True)
            if i<3:
                await g.wait_for_timeout(2500); await g.screenshot(path=f'{O}/{k}_home.png'); s=g.locator('#cards .scroll').first
                if await s.count(): await s.evaluate("e=>e.scrollIntoView({block:'center'})"); await g.wait_for_timeout(700); await g.screenshot(path=f'{O}/{k}_wind.png')
            if i in(0,7,8) and MODE!='sky':
                await g.click('#nav [data-tab=radar]'); await g.wait_for_timeout(4000); await g.click('#radarMode [data-m=sat]')
                try: await g.wait_for_function("Radar.frames.length&&Radar.frames.filter(f=>f.im).length>=Radar.frames.length-2",timeout=60000)
                except Exception: lines.append('Satellit unvollständig')
                await g.wait_for_timeout(1500); await g.screenshot(path=f'{O}/{k}_sat.png'); print(k,'SAT',await g.evaluate("[Radar.frames.filter(f=>f.im).length+'/'+Radar.frames.length,document.querySelector('#mT').textContent,document.querySelector('#mK').textContent,document.querySelector('.credit').textContent].join(' | ')"),flush=True)
            await g.click('#nav [data-tab=tour]'); f=None
            for _ in range(60):
                f=next((x for x in g.frames if 'tour/index' in x.url),None)
                if f: break
                await g.wait_for_timeout(250)
            try:
                await f.wait_for_function('window.__tour&&__tour.M&&document.querySelector("#wait").hidden',timeout=120000); print(k,'erste Anzeige',round(time.time()-t0),'s',flush=True)
                try: await f.wait_for_function('__tour.wx.full',timeout=45000)
                except Exception: lines.append('nicht alles da')
                await g.wait_for_timeout(1500)
                print(k,'TOUR',round(time.time()-t0),'s',await f.evaluate("""()=>{const t=__tour,M=t.M,L=t.L,o={cell:Math.round(L.cell),w:L.w,hi:Math.round(L.hi),lo:Math.round(L.lo),sea:L.sea,names:L.names.length,cells:M.cells.map(c=>Math.round(c.z)+'/'+c.e.toFixed(1)).join(' '),src:t.wx.src,err:M.err,ceil:M.ceil.map(c=>[c.name,Math.round(c.obs),Math.round(c.m)]),cloud:document.querySelector('#cloudline').textContent,hours:Math.round(M.T1-M.T0)};return JSON.stringify(o)}"""),flush=True)
                print(k,'HIMMEL',await f.evaluate(SKY),flush=True)
                print(k,'PUNKTE',await f.evaluate('__tour.wx.cells.length'),'STATIONEN',await f.evaluate("JSON.stringify(__tour.M.st.map(s=>[s.name,Math.round(s.z),Math.round(__hAt?0:0),+s.t.toFixed(1),+s.m.toFixed(1),+s.loo.toFixed(1)]))".replace("Math.round(__hAt?0:0),","")),flush=True)
                await g.screenshot(path=f'{O}/{k}_tour.png')
                # a tour from the summit down, as GPX text through the same door as a shared file
                pts=await f.evaluate("""()=>{const t=__tour,L=t.L,c=t.M.cells.slice().sort((a,b)=>b.z-a.z)[0],o=[];let [x,y]=Model.proj(c.lat,c.lon);const h=(x,y)=>{const j=Math.round((x-L.x0)/L.cell),i=Math.round((L.y0-y)/L.cell);return L.H[i*L.w+j]};for(let k=0;k<70;k++){o.push(Model.geo(x,y));let b=null;for(let a=0;a<16;a++){const X=x+Math.sin(a*.3927)*110,Y=y+Math.cos(a*.3927)*110,z=h(X,Y);if(z>0&&(!b||z<b[2]))b=[X,Y,z]}if(!b)break;x=b[0];y=b[1]}return o}""")
                x='<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Testtour '+n+'</name><trkseg>'+''.join(f'<trkpt lat="{q[0]}" lon="{q[1]}"/>' for q in reversed(pts))+'</trkseg></trk></gpx>'
                await g.evaluate("x=>onNative('gpx',{name:'t.gpx',text:x})",x); await f.wait_for_function('__tour.R&&__tour.R.q&&__tour.wx.full&&document.querySelector("#wait").hidden',timeout=90000); await g.wait_for_timeout(1500); await g.screenshot(path=f'{O}/{k}_route.png'); print(k,'HIMMEL TOUR',await f.evaluate(SKY),flush=True); print(k,'ROUTE',(await f.inner_text('#stats')).replace('\n',' '),'|',await f.inner_text('#read'),'|',await f.inner_text('#sky'),flush=True)
                if k=='lang':
                    x='<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Langer Weg</name><trkseg>'+''.join(f'<trkpt lat="{48.6+q*.008}" lon="{15.6+q*.012}"/>' for q in range(100))+'</trkseg></trk></gpx>'; await g.evaluate("x=>onNative('gpx',{name:'t.gpx',text:x})",x); await f.wait_for_function('__tour.R&&__tour.R.r.name==="Langer Weg"&&__tour.R.q&&document.querySelector("#wait").hidden',timeout=90000); await g.wait_for_timeout(2000); await g.screenshot(path=f'{O}/{k}_lang.png'); print(k,'LANG',(await f.inner_text('#stats')).replace('\n',' '),flush=True)
                if i<4: await f.click('#pick'); await g.wait_for_timeout(7000); await g.screenshot(path=f'{O}/{k}_sheet.png'); print(k,'WEGE',await f.locator('#near [data-o]').count(),flush=True)
                if i==0:
                    if await f.locator('#near [data-o]').count(): await f.locator('#near [data-o]').first.click(); await g.wait_for_timeout(15000); await g.screenshot(path=f'{O}/{k}_trail.png'); print(k,'WEG',await f.inner_text('#t1'),(await f.inner_text('#stats')).replace('\n',' '),flush=True)
                    await g.evaluate("__clip='Schau https://mapy.com/s/abcdef mal';Native.paste()"); await g.wait_for_timeout(500); print(k,'MAPY',await g.evaluate('window.__mapy'),flush=True)
                    print(k,'IM HINTERGRUND',await f.evaluate("(()=>{const t=__tour;t.S.clouds=true;for(let i=0;i<30;i++)t.setTime(t.M.T0+i);return 'ok'})()") if await g.evaluate("(App.go('home'),document.body.dataset.tab)")=='home' else '?',flush=True); await g.evaluate("App.go('tour')"); await f.click('#pick'); await g.wait_for_timeout(500); print(k,'ZURÜCK',await g.evaluate('onBack()'),await g.evaluate('onBack()'),await g.evaluate("document.body.dataset.tab"),flush=True)
                if i==2:
                    await f.click('#sheet [data-a=close]')
                    print(k,'TOURPUNKTE',await f.evaluate('JSON.stringify([__tour.wx.cells.map(c=>Math.round(c.z)),__tour.M.err,__tour.M.st.map(s=>[s.name,Math.round(s.z),+s.t.toFixed(1),+s.m.toFixed(1),+s.loo.toFixed(1)])])'),flush=True)
                    await f.click('#bO'); await g.wait_for_timeout(900); await g.screenshot(path=f'{O}/{k}_obs.png'); await f.click('#bO')
                    for l in 'WR': await f.click(f'#layers [data-l={l}]'); await g.wait_for_timeout(900); await g.screenshot(path=f'{O}/{k}_{l}.png')
                    await f.click('#layers [data-l=T]'); await f.click('#pick'); await f.click('#sheet [data-r=""]'); await f.wait_for_function('__tour.M&&!__tour.R&&document.querySelector("#wait").hidden',timeout=90000); await g.wait_for_timeout(1500)
                    await f.click('#pick'); await f.click('#sheet [data-a=draw]'); await g.wait_for_timeout(600); print(k,'NAV VERDECKT',await g.evaluate("document.body.classList.contains('covered')"),flush=True)
                    for x,y in((150,420),(190,380),(240,400)): await g.mouse.click(x,y); await g.wait_for_timeout(300)
                    await g.screenshot(path=f'{O}/{k}_draw.png'); print(k,'ZEICHNEN',await f.inner_text('#dT'),flush=True); await f.fill('#dN','Gezeichnet'); await f.click('#dD'); await f.wait_for_function('__tour.R&&__tour.R.q&&document.querySelector("#wait").hidden',timeout=90000); await g.wait_for_timeout(1500); await g.screenshot(path=f'{O}/{k}_drawn.png'); print(k,'GEZEICHNET',(await f.inner_text('#stats')).replace('\n',' '),flush=True)
                    await g.mouse.click(120,240); await g.wait_for_timeout(500); await g.screenshot(path=f'{O}/{k}_pin.png')
                    r=await loop.run_in_executor(None,net,'https://hiking.waymarkedtrails.org/api/v1/details/relation/'+str(await f.evaluate("__tour.nearby().then(q=>q[0].id)"))); j=json.loads(r['body']); print(k,'AUFBAU',json.dumps({a:(b if not isinstance(b,(dict,list)) else '…') for a,b in j.items()})[:500]); 
                    def shape(x,d=0): return {a:shape(b,d+1) for a,b in x.items()} if isinstance(x,dict) and d<7 else ([len(x),shape(x[0],d+1)] if isinstance(x,list) and x and d<7 else type(x).__name__)
                    print(k,'ROUTE-BAUM',json.dumps(shape(j.get('route',{})))[:900],flush=True)
                if i==1:
                    await g.evaluate("document.body.dataset.theme='night';Tour.state()"); await f.click('#layers [data-l=W]') if await f.locator('#sheet').is_hidden() else await f.click('#sheet [data-a=close]'); await g.wait_for_timeout(1200); await g.screenshot(path=f'{O}/{k}_night.png')
            except Exception as e: lines.append('TOUR '+str(e)[:300]); await g.screenshot(path=f'{O}/{k}_bad.png')
            print(k,'MELDUNGEN',len(lines),'; '.join(dict.fromkeys(lines))[:1600],flush=True); await c.close()
        await b.close()
asyncio.run(main())
