"""Does an installed web version really move on to the next one, and does it open without a net? usage: update.py DIR [DIR …] (oldest first)"""
import sys,os,shutil,threading,http.server,functools,re
from playwright.sync_api import sync_playwright
S='/tmp/site_update'; DIRS=sys.argv[1:]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
    def end_headers(s): s.send_header('Cache-Control','no-cache'); super().end_headers()
def put(d): shutil.rmtree(S,ignore_errors=True); shutil.copytree(d,S,ignore=shutil.ignore_patterns('.git'))
put(DIRS[0]); srv=http.server.ThreadingHTTPServer(('127.0.0.1',8141),functools.partial(H,directory=S)); threading.Thread(target=srv.serve_forever,daemon=True).start(); bad=0
want=lambda d:re.search(r"V = '([^']+)'",open(d+'/sw.js').read()).group(1)
def visit(c,off=False):
    g=c.new_page(); er=[]; g.on('pageerror',lambda e:er.append(str(e)[:160])); c.set_offline(off); g.goto('http://127.0.0.1:8141/'); g.wait_for_timeout(9000 if not off else 2500)
    r=g.evaluate("(async()=>{const r=await navigator.serviceWorker.getRegistration();return {caches:await caches.keys(),active:!!(r&&r.active),nav:document.querySelectorAll('#nav button').length,tour:!!window.Seen&&!!Seen.past}})()"); g.close(); c.set_offline(False); return r,er
with sync_playwright() as p:
    b=p.chromium.launch(**({'executable_path':'/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}))
    c=b.new_context()
    for d in DIRS: put(d); r,er=visit(c); print('step by step',want(d),'->',r,er or ''); 
    last=want(DIRS[-1]); r,er=visit(c); ok=r['caches']==[last]; print('opened again',r,'OK' if ok else 'WRONG'); bad+=not ok
    r,er=visit(c,True); ok=r['nav']>=3 and r['tour']; print('without a net',r,'OK' if ok else 'WRONG'); bad+=not ok; c.close()
    c=b.new_context(); r,er=visit(c); ok=r['caches']==[last] and r['active']; print('fresh',r,'OK' if ok else 'WRONG'); bad+=not ok; r,er=visit(c,True); ok=r['nav']>=3; print('fresh, without a net',r,'OK' if ok else 'WRONG'); bad+=not ok; b.close()
print('PROBLEM' if bad else 'all fine'); sys.exit(bad)
