"""Renders the widget landscapes, the widget icons and the launcher icon from the app's own drawings."""
import base64,os,io
from playwright.sync_api import sync_playwright
from PIL import Image
R='app/src/main/res/drawable-nodpi/'; os.makedirs(R,exist_ok=True)
dec=lambda u:base64.b64decode(u.split(',',1)[1]); tot=0
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(); g.on('pageerror',lambda e:print('ERR',e)); g.goto('file://'+os.path.abspath('tools/art.html')); g.evaluate('ready')
    for k in ['clear','partly','cloudy','fog','rain','heavy','thunder','snow']:
        for ph in ['day','night']+(['golden'] if k in('clear','partly') else []):
            for s in ['winter','spring','summer','autumn','snowy']:
                for sh in ['wide','mid','tall']:
                    d=dec(g.evaluate(f"shot('{k}','{ph}','{s}','{sh}')")); tot+=len(d); open(f'{R}w_{k}_{ph}_{s}_{sh}.webp','wb').write(d)
    for n in g.evaluate('ICON_NAMES'): open(f"{R}ic_w_{n.replace('-','_')}.png",'wb').write(dec(g.evaluate(f"ic('{n}',144)")))
    fg=Image.open(io.BytesIO(dec(g.evaluate('launcher()')))).convert('RGBA'); b.close()
os.makedirs('app/src/main/res/mipmap-xxxhdpi',exist_ok=True); fg.save('app/src/main/res/mipmap-xxxhdpi/ic_launcher_fg.png')
Image.open(R+'w_partly_day_spring_wide.webp').convert('RGB').save(R+'widget_preview.png') if not os.path.exists(R+'widget_preview.png') else None
print(tot//1024,'KB landscapes')
