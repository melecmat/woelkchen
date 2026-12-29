"""Opens the app's page in Chromium with recorded answers and takes pictures. usage: ui.py OUTDIR [case ...]"""
import sys,os,json,io,re,random,copy,math,functools,threading,http.server,datetime
import numpy as np
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
from PIL import Image
A='/tmp/probe/'; B='/tmp/probe2/'
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True); CASES=sys.argv[2:]
J=lambda f:json.load(open(f))
FC,MO,ENS,SW,SM,WN=J(A+'fc.json'),J(A+'models.json'),J(A+'ens_ecmwf_aifs025_ensemble.json'),J(A+'season_w.json'),J(A+'season_m.json'),J(B+'wn3h.json')
for k in('hourly','daily'):
    for n in list(MO[k]):
        if n.endswith('chmi_aladin_seamless'):
            v=MO[k].pop(n); MO[k][n.replace('chmi_aladin_seamless','chmi_aladin_central_europe_2km')]=[x if i<(72 if k=='hourly' else 3) else None for i,x in enumerate(v)]
RAD=Image.open(B+'wms_Niederschlagsradar.png').convert('RGBA'); RB=(600000,5700000,1900000,7300000)
ICO=Image.open(B+'wms_iconeu2.png').convert('RGBA'); IB=(-1000000,4000000,3000000,8800000)
NOW=1797756060000 # 2026-12-20 09:41 in Munich
errors=[]; asked=[]
K='/tmp/keep/rv/'; P3='/tmp/p3/'
# recorded radar: 3 x 3 tiles of zoom 6 over Central Europe, every 10 minutes. The last pictures stay hidden, they are the truth for the forecast.
TS=sorted({int(f.split('_')[1]) for f in os.listdir(K) if f.startswith('eu_')}); RVNOW=TS[6]*1000+4*60000; MOS={}
def mosaic(t):
    if t not in MOS:
        m=Image.new('RGBA',(1536,1536)); [m.paste(Image.open(f'{K}eu_{t}_{x}_{y}.png').convert('RGBA'),((x-33)*512,(y-20)*512)) for x in(33,34,35) for y in(20,21,22) if os.path.exists(f'{K}eu_{t}_{x}_{y}.png')]; MOS[t]=np.array(m)
    return MOS[t]
def rvtile(u,now):
    q=urlparse(u).path.split('/'); size=int(q[4]); z=int(q[5]); a,b=q[6],q[7]; f=64/2**z*512/size
    if '.' in a: la,lo=math.radians(float(a)),float(b); cx=(lo+180)/360*2**z*size-size/2; cy=(1-math.asinh(math.tan(la))/math.pi)/2*2**z*size-size/2
    else: cx,cy=int(a)*size,int(b)*size
    X=np.floor((cx+np.arange(size)+.5)*f-33*512).astype(int); Y=np.floor((cy+np.arange(size)+.5)*f-20*512).astype(int); ok=((X>=0)&(X<1536))[None,:]&((Y>=0)&(Y<1536))[:,None]
    if 'coverage' in u: o=np.zeros((size,size,4),np.uint8); o[~ok]=(0,0,0,255); return Image.fromarray(o)
    o=mosaic(int(q[3]))[np.clip(Y,0,1535)][:,np.clip(X,0,1535)].copy(); o[~ok]=0; return Image.fromarray(o)
def past(s):
    v=s['hourly'][0].split(',')[0]; j=J(f'{P3}past_{v}.json'); h=j['hourly']; a=datetime.date.fromisoformat(s['start_date'][0]); b=datetime.date.fromisoformat(s['end_date'][0]); n=((b-a).days+1)*24; f=datetime.date.fromisoformat(h['time'][0][:10]); o=(f-a).days*24
    cut=lambda x:([None]*max(0,o)+x[max(0,-o):])[:n]; ks=s['hourly'][0].split(','); ms=s['models'][0].split(',')
    return {'hourly':{'time':[(datetime.datetime.combine(a,datetime.time())+datetime.timedelta(hours=i)).strftime('%Y-%m-%dT%H:%M') for i in range(n)],**{f'{k}_{m}':cut(h[f'{k}_{m}']) for k in ks for m in ms if f'{k}_{m}' in h}}}
http.server.SimpleHTTPRequestHandler.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8124),functools.partial(http.server.SimpleHTTPRequestHandler,directory='app/src/main/assets/app')); threading.Thread(target=srv.serve_forever,daemon=True).start()
def radar(kind):
    out=[]
    for i in range(27):
        t=NOW//300000*300000-600000+i*300000; m=(t-NOW)/60000
        v={'dry':0,'soon':max(0,min(22,(m-20)*1.1))*(1 if m<95 else 0),'wet':14+i%5,'stops':18 if m<35 else 0}[kind]
        import datetime
        out.append({'timestamp':datetime.datetime.fromtimestamp(t/1000,datetime.UTC).strftime('%Y-%m-%dT%H:%M:%S+00:00'),'precipitation_5':[[int(v)]*3]*3})
    return {'radar':out}
def handler(case):
    def h(route):
        u=route.request.url; q=urlparse(u); s=parse_qs(q.query); asked.append(u)
        js=lambda o:route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(o))
        png=lambda im:(lambda b:(im.save(b,'PNG'),route.fulfill(status=200,content_type='image/png',headers={'access-control-allow-origin':'*'},body=b.getvalue())))(io.BytesIO())
        if u.startswith('file:') or u.startswith('data:') or q.hostname=='127.0.0.1': return route.continue_()
        if case.get('offline'): return route.abort()
        if q.hostname=='api.open-meteo.com':
            if ',' in s['latitude'][0]: return js([{'current':{'temperature_2m':random.randint(-3,22),'weather_code':random.choice([0,3,61,71]),'is_day':1}} for _ in s['latitude'][0].split(',')])
            if 'models' in s: return js(MO)
            f=copy.deepcopy(FC); f['hourly']['snow_depth']=[case.get('depth',0)]*len(f['hourly']['time'])
            for k,v in case.get('cur',{}).items(): f['current'][k]=v
            return js(f)
        if q.hostname=='previous-runs-api.open-meteo.com': return js(past(s))
        if q.hostname=='mesonet.agron.iastate.edu': return js(J(P3+'net.json')) if 'geojson' in u else route.fulfill(status=200,content_type='text/plain',headers={'access-control-allow-origin':'*'},body=open(P3+'metar.csv').read())
        if q.hostname=='ensemble-api.open-meteo.com': return js(WN if 'weathernext3' in u else ENS)
        if q.hostname=='seasonal-api.open-meteo.com': return js({**SW,'monthly':SM['monthly']})
        if q.hostname=='geocoding-api.open-meteo.com': return js(J(A+('geo1.json' if 'pava' in u else 'geo2.json')))
        if 'format=compressed' in u: r=J(B+'bs_big.json'); import datetime as D; [f.update(timestamp=D.datetime.fromtimestamp(NOW//300000*300-2100+i*300,D.UTC).strftime('%Y-%m-%dT%H:%M:%S+00:00'),source='RADARCOMP::RV::'+D.datetime.fromtimestamp(NOW//300000*300-300,D.UTC).strftime('%Y-%m-%dT%H:%M:%S+00:00')) for i,f in enumerate(r['radar'])]; return js(r)
        if q.hostname=='api.brightsky.dev' and '/weather' in u: return js(J(P3+'bs.json'))
        if q.hostname=='api.brightsky.dev': return js(radar(case.get('rain','dry'))) if '/radar' in u else route.fulfill(status=404,headers={'access-control-allow-origin':'*'},body='{}')
        if q.hostname=='maps.dwd.de':
            im,bb=(RAD,RB) if 'radar' in s['layers'][0] else (ICO,IB); x0,y0,x1,y1=map(float,s['bbox'][0].split(',')); fx=im.width/(bb[2]-bb[0]); fy=im.height/(bb[3]-bb[1])
            return png(im.transform((int(s['width'][0]),int(s['height'][0])),Image.Transform.EXTENT,((x0-bb[0])*fx,(bb[3]-y1)*fy,(x1-bb[0])*fx,(bb[3]-y0)*fy),Image.Resampling.NEAREST))
        if q.hostname=='api.rainviewer.com': return js({'host':'https://tilecache.rainviewer.com','radar':{'past':[{'time':t,'path':f'/v2/radar/{t}'} for t in TS if t*1000<=case.get('now',NOW)]}})
        if 'rainviewer' in q.hostname and case.get('norv'): return route.fulfill(status=503,headers={'access-control-allow-origin':'*'},body='')
        if 'rainviewer' in q.hostname: return png(Image.new('RGBA',(int(u.split('/coverage/0/')[1].split('/')[0]),)*2,(0,0,0,255)) if 'coverage' in u and case.get('dark') else rvtile(u,0))
        if 'cartocdn' in q.hostname: return route.fulfill(status=200,content_type='image/png',body=open(A+('carto_d.png' if 'dark' in u else 'carto_l.png'),'rb').read())
        if q.hostname=='s3.r1.cloud.eumetsat.int': # three recorded pictures of Europe, repeated
            t0=case.get('now',NOW)//600000*600000; name=lambda k:datetime.datetime.fromtimestamp((t0-(k+1)*600000)/1000,datetime.UTC).strftime('%Y/%m/%d/OPERA/COMP/OPERA@%Y%m%dT%H%M@0@DBZH.tiff')
            if 'list-type' in u: return route.fulfill(status=200,content_type='application/xml',headers={'access-control-allow-origin':'*'},body=''.join(f'<Key>{name(k)}</Key>' for k in range(6)))
            k=[k for k in range(6) if u.endswith(name(k))]; r=re.match(r'bytes=(\d+)-(\d+)',route.request.headers.get('range','')); d=open(f'/tmp/op/f{2-k[0]%3}.tiff','rb').read() if k else b''
            return route.fulfill(status=206,headers={'access-control-allow-origin':'*'},body=d[int(r[1]):int(r[2])+1]) if k and r and not case.get('noeu') else route.fulfill(status=404,headers={'access-control-allow-origin':'*'},body='')
        if q.hostname=='api.librewxr.net':
            if u.endswith('.json'): return js({'host':'https://api.librewxr.net','radar':{'past':[{'time':t,'path':f'/v2/radar/{t}'} for t in TS if t*1000<=case.get('now',NOW)]}})
            z,x,y=[int(v) for v in q.path.split('/')[5:8]]; f=2**(z-2); im=Image.open(f'/tmp/op4/lw/w_{x//f}_{y//f}.png').convert('RGBA'); w=512//f; return png(im.crop((x%f*w,y%f*w,x%f*w+w,y%f*w+w)).resize((512,512),0))
        if 'openfreemap' in q.hostname: return route.fulfill(status=404,body='')
        errors.append('unexpected '+u); route.abort()
    return h
P=[{'id':'munich','name':'München','sub':'Bayern, Deutschland','lat':48.1374,'lon':11.5755},{'id':'3067696','name':'Praha','sub':'Hlavní město Praha, Tschechien','lat':50.088,'lon':14.42},{'id':'tnf','name':'Santa Cruz de Tenerife','sub':'Kanarische Inseln, Spanien','lat':28.46,'lon':-16.25},{'id':'krav','name':'Znojmo','sub':'Jihomoravský kraj, Česko','cc':'CZ','lat':48.855,'lon':16.049}]
def run(pw,name,case,steps):
    if CASES and name not in CASES: return
    b=pw.chromium.launch(args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']); c=b.new_context(viewport={'width':393,'height':851},device_scale_factor=2,locale=case.get('loc','en-GB'),timezone_id='Europe/Berlin',has_touch=True)
    pg=c.new_page(); pg.on('pageerror',lambda e:errors.append(f'{name}: {e}')); pg.on('console',lambda m:errors.append(f'{name}: {m.text}') if m.type=='error' and 'Failed to load' not in m.text else None)
    pg.route('**/*',handler(case)); prefs={'places':P,'sel':'munich','lang':case.get('lang','en'),**case.get('prefs',{})}
    pg.add_init_script(f"window.__NOW={case.get('now',NOW)};{case.get('init','')};if(!localStorage.prefs&&!{json.dumps(bool(case.get('fresh')))})localStorage.prefs={json.dumps(json.dumps(prefs))};")
    pg.goto('http://127.0.0.1:8124/index.html'); pg.wait_for_timeout(case.get('wait',1500))
    shot=lambda n='',full=False:pg.screenshot(path=f'{OUT}/{name}{n}.png')
    steps(pg,shot); b.close()
def allcards(pg,shot):
    shot()
    for i in range(1,6):
        pg.evaluate(f"document.querySelector('#home').scrollTop={i*640}"); pg.wait_for_timeout(250); shot(f'_{i}')
NIGHT=NOW+9*3600000
with sync_playwright() as pw:
    run(pw,'home',{},allcards)
    run(pw,'night_de',{'now':NIGHT,'lang':'de','rain':'soon','cur':{'time':'2026-12-20T18:30','is_day':0}},allcards)
    run(pw,'soon',{'rain':'soon'},lambda p,s:s())
    run(pw,'snow',{'rain':'wet','depth':.12,'cur':{'temperature_2m':-2.4,'weather_code':73}},lambda p,s:s())
    run(pw,'sunny',{'rain':'dry','cur':{'weather_code':0,'temperature_2m':29,'time':'2026-12-20T11:30'},'now':1797756060000+2*3600000},lambda p,s:s())
    def day(p,s): p.evaluate("document.querySelector('#home').scrollTop=900"); p.click('.day[data-day="1"]'); p.click('.day[data-day="4"]'); p.wait_for_timeout(200); s()
    run(pw,'partly',{'cur':{'weather_code':2,'temperature_2m':12}},lambda p,s:s()); run(pw,'golden',{'cur':{'weather_code':1,'temperature_2m':8,'time':'2026-12-20T16:00'},'now':NOW+6*3600000+25*60000},lambda p,s:s()); run(pw,'storm',{'rain':'wet','cur':{'weather_code':95,'temperature_2m':19,'wind_speed_10m':42}},lambda p,s:s()); run(pw,'rain',{'rain':'stops','cur':{'weather_code':61,'temperature_2m':9}},lambda p,s:s())
    run(pw,'dayopen',{},day)
    def mod(p,s):
        M="document.querySelector('#models').scrollTop="; p.click('#nav [data-tab=models]'); p.wait_for_timeout(700); s(); p.click('[data-v=precipitation]'); p.wait_for_timeout(200); s('_sum'); p.click('[data-q=false]'); p.wait_for_timeout(200); s('_heat'); b=p.locator('#mc svg').bounding_box(); p.mouse.move(b['x']+190,b['y']+90); p.mouse.down(); p.wait_for_timeout(100); s('_heattip'); p.mouse.up(); p.click('[data-d="10"]'); p.wait_for_timeout(200); s('_heat10')
        p.evaluate("document.querySelector('#sc').scrollIntoView()"); p.wait_for_selector('#kb .ranks',timeout=20000); p.wait_for_timeout(400); s('_score'); p.evaluate(M+'99999'); p.wait_for_timeout(200); s('_end')
        p.evaluate("document.querySelector('#sc').scrollIntoView()"); p.click('#ks [data-x="7"]'); p.wait_for_timeout(700); p.evaluate("document.querySelector('#sc').scrollIntoView()"); p.wait_for_timeout(200); s('_week')
        for v in('precipitation','wind_speed_10m','cloud_cover'): p.click(f'#kv [data-x={v}]'); p.wait_for_function("!document.querySelector('#sc').style.minHeight&&document.querySelector('#kb .ranks')",timeout=20000); p.evaluate("document.querySelector('#sc').scrollIntoView()"); p.wait_for_timeout(250); s('_'+v[:4])
        p.click('#ks [data-x="30"]'); p.click('#kv [data-x=precipitation]'); p.wait_for_timeout(700); p.evaluate("document.querySelector('#sc').scrollIntoView()"); p.wait_for_timeout(200); s('_rain30')
        p.evaluate("document.querySelector('#mHow').click()"); p.wait_for_timeout(500); s('_how'); p.evaluate("document.querySelector('.sheet .body').scrollTop=760"); p.wait_for_timeout(150); s('_how2')
    run(pw,'models',{},mod); run(pw,'models_cs',{'lang':'cs','prefs':{'sel':'krav'}},mod); run(pw,'models_night',{'now':NIGHT,'lang':'de','cur':{'is_day':0}},mod)
    def rad(p,s): p.click('#nav [data-tab=radar]'); p.wait_for_timeout(3500); s(); p.click('#mPlay'); p.wait_for_timeout(1200); s('_play'); p.click('[data-m=model]'); p.wait_for_timeout(4000); s('_model')
    run(pw,'radar',{},rad); run(pw,'radar_night',{'now':NIGHT,'lang':'de','cur':{'is_day':0}},rad)
    def own(p,s):
        p.click('#nav [data-tab=radar]'); p.wait_for_timeout(600); s('_0'); p.wait_for_function("Radar.frames.length>10&&Radar.frames.every(f=>f.q)",timeout=90000); p.wait_for_timeout(300); s()
        for m in(30,60,90): p.evaluate(f"(()=>{{const f=Radar.frames,n=f.filter(x=>x.kind==='measured').length-1,k=document.querySelector('#mS').getBoundingClientRect(),q=(f[n+{m//10}].t-f[0].t)/(f.at(-1).t-f[0].t);document.querySelector('#mS').dispatchEvent(new PointerEvent('pointerdown',{{clientX:k.left+q*k.width,pointerId:1,bubbles:true}}))}})()"); p.wait_for_timeout(400); s(f'_{m}')
    run(pw,'radar_krav',{'now':RVNOW,'lang':'cs','prefs':{'sel':'krav'}},own)
    def three(p,s): # switch to the radar of Europe and back
        try: three_(p,s)
        except Exception as e: print('FAILED',str(e)[:90],p.evaluate("JSON.stringify([Radar.frames.map(f=>[f.kind,!!f.q]),document.querySelector('#mapPanel').innerText,document.querySelector('#mapPanel').dataset.state])")); s('_fail')
    def three_(p,s):
        p.click('#nav [data-tab=radar]'); ok="Radar.frames.length>10&&Radar.frames.every(f=>f.q)"; p.wait_for_function(ok,timeout=20000); p.wait_for_timeout(400); s('_a'); print('credit:',p.inner_text('.credit'))
        if p.query_selector('#mSrc'):
            p.click('#mSrc'); p.wait_for_timeout(300); p.wait_for_function(ok,timeout=20000); p.wait_for_timeout(400); s('_b'); print('credit:',p.inner_text('.credit'),'| pref',p.evaluate("W.prefs.radar"))
            p.wait_for_timeout(100); p.evaluate("Radar.map.jumpTo({zoom:8.4})"); p.wait_for_timeout(1200); p.wait_for_function(ok,timeout=90000); p.wait_for_timeout(300); s('_c'); p.evaluate("Radar.map.jumpTo({zoom:4.6,center:[24,47]})"); p.wait_for_timeout(1200); p.wait_for_function(ok,timeout=90000); p.wait_for_timeout(300); s('_d')
    run(pw,'src_krav',{'now':RVNOW,'lang':'cs','prefs':{'sel':'krav'}},three); run(pw,'src_night',{'now':RVNOW,'lang':'de','init':'','cur':{'is_day':0},'prefs':{'sel':'krav','radar':'eu'}},three); run(pw,'src_norv',{'now':RVNOW,'lang':'en','norv':1,'prefs':{'sel':'krav'}},lambda p,s:(print('card from',p.evaluate("JSON.stringify([App.F.nc.src,App.F.rain.state])")),three(p,s)))
    run(pw,'src_sat',{'now':RVNOW,'lang':'de','dark':1,'prefs':{'sel':'r','places':[{'id':'r','name':'Cusco','cc':'PE','lat':-13.52,'lon':-71.97}]}},lambda p,s:(p.wait_for_function('App.F'),print('card from',p.evaluate("App.F.nc&&App.F.nc.src")),three(p,s)))
    run(pw,'krav_cs',{'now':RVNOW,'lang':'cs','prefs':{'sel':'krav'},'wait':3500},lambda p,s:(s(),print(p.evaluate("JSON.stringify([App.F.nc.src,App.F.nc.speed,App.F.nc.steps.map(x=>+x.mm.toFixed(2)),App.F.learned&&App.F.learned.st])"))))
    def egg(p,s):
        b=p.evaluate("(()=>{const r=document.querySelector('#cloudC').getBoundingClientRect();return [r.left+r.width*.46,r.top+r.height*.56]})()")
        for i in range(5):
            p.mouse.click(*b); n=0
            for w in(350,450,500,500,600): p.wait_for_timeout(w); s(f'_{i}{n}'); n+=1
            p.wait_for_timeout(2600)
        print('egg busy after all:',p.evaluate("document.body.className"))
    def same(p,s): # what the page works out, to be compared with the phone side (tools/test/jvm)
        p.wait_for_function("App.F&&App.F.learned",timeout=20000); p.wait_for_timeout(500); d=J(A+'fc.json'); d['alt']=MO; d['altModels']='a,b'; la,lo=47.3983,18.8965; fr=[]
        for t in TS[3:7]: rvtile(f'https://x/v2/radar/{t}/256/5/{la:.4f}/{lo:.4f}/2/0_0.png',0).save(f'/tmp/jt/r{t}.png'); fr.append({'t':t*1000,'file':f'/tmp/jt/r{t}.png'})
        q=p.evaluate("[App.F.p.lat,App.F.p.lon]"); json.dump({'now':NOW,'rnow':RVNOW,'lat':la,'plat':q[0],'plon':q[1],'main':d,'learned':p.evaluate('App.F.learned'),'radar':fr},open('/tmp/jt/same%s.json'%('' if q[1]>0 else '_far'),'w'))
        print('page days  ',p.evaluate("App.F.days.slice(0,7).map(d=>d.hi.toFixed(2)+' '+d.lo.toFixed(2)+' '+d.kind).join(' | ')")); print('page hours ',p.evaluate("App.F.hours.slice(App.F.hi,App.F.hi+25).map(d=>d.temp.toFixed(2)+' '+(d.mm||0).toFixed(2)+' '+d.kind).join(' | ')")); print('page now   ',p.evaluate("App.F.cur.temp.toFixed(2)+' '+App.F.cur.feels.toFixed(2)"))
    run(pw,'same',{},same); run(pw,'same_far',{'lang':'en','prefs':{'sel':'r','places':[{'id':'r','name':'Cusco','cc':'PE','lat':-13.52,'lon':-71.97}]}},same); run(pw,'same2',{'now':RVNOW,'lang':'cs','prefs':{'sel':'r','places':[{'id':'r','name':'Déšť','cc':'CZ','lat':47.3983,'lon':18.8965}]},'wait':3500},lambda p,s:(s(),print('page wet    ',p.evaluate("Rain.at(52.9089,12.7441,__NOW).then(r=>r.steps.map(x=>x.mm.toFixed(2)).join(' '))")),print('page radar ',p.evaluate("App.F.nc.steps.map(x=>x.mm.toFixed(2)).join(' ')"),p.evaluate("App.F.rain.state"))))
    run(pw,'egg',{'cur':{'weather_code':2,'temperature_2m':12}},egg); run(pw,'eggnight',{'now':NIGHT,'lang':'de','cur':{'is_day':0,'weather_code':0}},egg); run(pw,'eggstorm',{'lang':'cs','rain':'wet','cur':{'weather_code':95,'temperature_2m':19}},egg)
    def eggstop(p,s):
        b=p.evaluate("(()=>{const r=document.querySelector('#cloudC').getBoundingClientRect();return [r.left+r.width*.46,r.top+r.height*.56]})()")
        for i in range(5): p.mouse.click(*b); p.wait_for_timeout(700); p.click('#nav [data-tab=models]'); p.wait_for_timeout(250); s(f'_{i}'); p.click('#nav [data-tab=home]'); p.wait_for_timeout(900)
        s('_back'); p.mouse.click(*b); p.wait_for_timeout(400); s('_again')
    run(pw,'eggstop',{},eggstop)
    def scr(p,s):
        for y in(0,200,400,600): p.evaluate(f"document.querySelector('#home').scrollTop={y}"); p.wait_for_timeout(120); print(y,p.evaluate("Math.round(document.querySelector('#cloudC').getBoundingClientRect().top)"),end=' '); s(f'_{y}')
        print(p.evaluate("[CSS.supports('animation-timeline','scroll()'),navigator.userAgent.match(/Chrome.[0-9]+/)[0]].join()"))
    run(pw,'scroll',{},scr)
    run(pw,'fresh',{'fresh':1,'lang':'de','loc':'de-DE'},lambda p,s:s()); run(pw,'fresh_cs',{'fresh':1,'loc':'cs-CZ'},lambda p,s:(s(),p.click('#wFind'),p.wait_for_timeout(600),s('_find')))
    run(pw,'hint',{'lang':'de','prefs':{'gps':{'name':'Znojmo','sub':'','cc':'CZ','lat':48.855,'lon':16.049,'at':NOW-60000}}},lambda p,s:(s(),p.click('#hhGo'),p.wait_for_timeout(900),s('_go')))
    def sea(p,s): p.click('#placeBtn'); p.wait_for_timeout(700); s(); p.fill('#q','Znojmo'); p.wait_for_timeout(700); s('_hits')
    run(pw,'search',{},sea); run(pw,'search_de',{'lang':'de','now':NIGHT,'cur':{'is_day':0}},sea)
    def sett(p,s): p.click('#gearBtn'); p.wait_for_timeout(400); s(); p.click('#aOn'); p.wait_for_timeout(200); s('_on'); p.evaluate("document.querySelector('.sheet .body').scrollTop=900"); p.wait_for_timeout(150); s('_2')
    run(pw,'settings',{'lang':'de'},sett)
    run(pw,'offline',{'offline':True},lambda p,s:s())
print('errors:',errors or 'none'); print(len(asked),'requests')
