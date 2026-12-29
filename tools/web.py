"""Builds the web version (iPhone and browsers) from the app's page. usage: web.py OUTDIR"""
import sys,os,shutil,hashlib,json,re
from PIL import Image
out=sys.argv[1]; A='app/src/main/assets/app'
if os.path.exists(out): [shutil.rmtree(p) if os.path.isdir(p) else os.remove(p) for p in (os.path.join(out,x) for x in os.listdir(out) if x!='.git')]
shutil.copytree(A,out,dirs_exist_ok=True); [shutil.copy('web/'+f,out) for f in('web.js','web.css','sw.js')]
# icons from the Android launcher picture on its sky
fg=Image.open('app/src/main/res/mipmap-xxxhdpi/ic_launcher_fg.png').convert('RGBA'); bg=open('app/src/main/res/drawable/ic_launcher_bg.xml').read(); cs=[c[-6:] for c in re.findall(r'#([0-9A-Fa-f]{6,8})',bg)] or ['5AAEEA']; rgb=lambda c:tuple(int(c[i:i+2],16) for i in(0,2,4))
def icon(n,size,keep):
    a,b=rgb(cs[0]),rgb(cs[-1]); g=Image.new('RGB',(1,256)); g.putdata([tuple(round(a[k]+(b[k]-a[k])*y/255) for k in range(3)) for y in range(256)]); im=g.resize((size,size),Image.BICUBIC).convert('RGBA'); w=round(size/keep); f=fg.resize((w,w),Image.LANCZOS); im.alpha_composite(f.crop(((w-size)//2,)*2+((w-size)//2+size,)*2)); im.convert('RGB').save(f'{out}/{n}')
os.makedirs(out+'/icons',exist_ok=True); icon('icons/180.png',180,.68); icon('icons/192.png',192,.68); icon('icons/512.png',512,.68); icon('icons/mask.png',512,.86)
json.dump({'name':'Wölkchen','short_name':'Wölkchen','id':'./','start_url':'./','scope':'./','display':'standalone','orientation':'portrait','background_color':'#5aaeea','theme_color':'#5aaeea','icons':[{'src':'icons/192.png','sizes':'192x192','type':'image/png'},{'src':'icons/512.png','sizes':'512x512','type':'image/png'},{'src':'icons/mask.png','sizes':'512x512','type':'image/png','purpose':'maskable'}]},open(out+'/manifest.webmanifest','w'),ensure_ascii=False,indent=1)
p=out+'/index.html'; s=open(p).read()
s=s.replace('<link rel="stylesheet" href="app.css">','''<link rel="preload" href="fonts/fredoka.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/nunito-latin-ext-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<meta name="description" content="A small weather app with a cloud in it.">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#5aaeea">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Wölkchen">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="apple-touch-icon" href="icons/180.png">
<link rel="icon" href="icons/192.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="stylesheet" href="app.css">
<link rel="stylesheet" href="web.css">''').replace('<script src="js/scene.js">','<script src="web.js"></script>\n<script src="js/scene.js">'); assert 'web.js' in s and 'web.css' in s; open(p,'w').write(s)
fs=sorted(os.path.relpath(os.path.join(d,f),out) for d,_,n in os.walk(out) if '.git' not in d.split(os.sep) for f in n if f not in('.git','.nojekyll','README.md')); h=hashlib.sha256()
for f in fs: h.update(f.encode()); h.update(open(f'{out}/{f}','rb').read())
name=re.search(r"versionName '([^']+)'",open('app/build.gradle').read()).group(1); v=name+'-'+h.hexdigest()[:7]
for f in('web.js','sw.js'): t=open(f'{out}/{f}').read().replace('__VERSION__',v).replace('__FILES__',json.dumps(['./']+[x for x in fs if x not in('index.html','sw.js')])); open(f'{out}/{f}','w').write(t)
open(out+'/.nojekyll','w').close(); shutil.copy('web/README.md',out); print(v,len(fs),'files')
