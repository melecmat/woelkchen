"""Fredoka has no č ě ř ů … : builds them from its own letters and accents (weight 500). OFL allows this."""
import unicodedata,sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
src=sys.argv[1]; f=instantiateVariableFont(TTFont(src),{'wght':500,'wdth':100}); cm=f.getBestCmap(); gs=f.getGlyphSet(); g=f['glyf']; hm=f['hmtx']
def box(n): p=BoundsPen(gs); gs[n].draw(p); return p.bounds
MARK={0x30C:('uni030C','caron'),0x301:('uni0301','acute'),0x300:('uni0300','grave'),0x307:('uni0307','dotaccent'),0x306:('uni0306','breve'),0x30B:('uni030B','hungarumlaut'),0x30A:('uni030A','ring'),0x304:('uni0304','macron'),0x328:('uni0328','ogonek'),0x327:('uni0327','cedilla'),0x326:('uni0326','uni0326')}
mk={u:next((n for n in ns if n in g.keys()),None) for u,ns in MARK.items()}
print('accents',mk); made=[]; missing=[]
xh=box('x')[3]; ch=box('H')[3]
# where do this font's own accents sit? learned from š and ž
sb,cb=box('s'),None
for k in range(0x100,0x180):
    c=chr(k)
    if k in cm: continue
    d=unicodedata.decomposition(c).split()
    if len(d)!=2 or '<' in d[0]: missing.append(c); continue
    b,m=int(d[0],16),int(d[1],16); bn=cm.get(b); mn=mk.get(m)
    if b==0x69 and m not in(0x328,): bn=cm.get(0x131,bn)
    if not bn or not mn: missing.append(c); continue
    B=box(bn); M=box(mn); pen=TTGlyphPen(gs); gs[bn].draw(pen); adv=hm[bn][0]; cx=(B[0]+B[2])/2
    if c in 'ďťľĽ': # caron written as a small stroke beside the letter
        q='quoteright' if 'quoteright' in g.keys() else 'quotesingle'; Q=box(q); s=0.78; gap=18
        top=B[3] if c!='ť' else max(B[3],xh+130); x=(B[2] if c!='Ľ' else B[0]+(B[2]-B[0])*0.45)+gap-Q[0]*s; y=top-Q[3]*s+(40 if c=='ť' else 0)
        gs[q].draw(TransformPen(pen,(s,0,0,s,x,y))); adv=max(adv,int(x+Q[2]*s+(10 if c!='Ľ' else 30)))
    elif m in(0x328,0x327,0x326): gs[mn].draw(TransformPen(pen,(1,0,0,1,(B[2]-M[2]-6 if m==0x328 else cx-(M[0]+M[2])/2),0)))
    else:
        up=0 if b in b'acegijmnopqrsuvwxyz' else ch-xh
        if b in b'bdfhklt': up=B[3]-xh
        gs[mn].draw(TransformPen(pen,(1,0,0,1,cx-(M[0]+M[2])/2+(6 if c in'řŕ' else 0),up)))
    n='uni%04X'%k; g[n]=pen.glyph(); hm[n]=(adv,0); made.append(c)
    for t in f['cmap'].tables:
        if t.isUnicode(): t.cmap[k]=n
for c in made: gl=g['uni%04X'%ord(c)]; gl.recalcBounds(g); hm['uni%04X'%ord(c)]=(hm['uni%04X'%ord(c)][0],gl.xMin)
if 'GDEF' in f and getattr(f['GDEF'].table,'GlyphClassDef',None):
    for c in made: f['GDEF'].table.GlyphClassDef.classDefs['uni%04X'%ord(c)]=1
for n in f['name'].names:
    if n.nameID in(1,4,16): n.string='Wolke Rounded'
    if n.nameID==6: n.string='WolkeRounded-Medium'
f.save('app/src/main/assets/fonts/fredoka.ttf'); f.flavor='woff2'; f.save('app/src/main/assets/app/fonts/fredoka.woff2')
print('made',''.join(made)); print('still missing',''.join(missing))
