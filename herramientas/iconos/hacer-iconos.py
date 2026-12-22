"""Arma assets/fuentes/iconos.woff2: los íconos de la web (reemplazan a los emojis en pantalla).

Cómo funciona: es una tipografía que se pone primera en css/base.css y dibuja los emojis con trazo
propio. En el código se siguen escribiendo los emojis de siempre (y en WhatsApp salen como emoji).

Para sumar uno: agregarlo en M (emoji -> dibujo de lucide.dev/icons o de PROPIOS), correr
  npm i --prefix /tmp/iconos lucide-static && pip install picosvg fonttools brotli
  python herramientas/iconos/hacer-iconos.py /tmp/iconos/node_modules/lucide-static/icons assets/fuentes/iconos.woff2
y copiar en css/base.css el unicode-range que imprime.
"""
import re,sys
from picosvg.svg import SVG
from picosvg.svg_transform import Affine2D
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
D=sys.argv[1].rstrip('/')+'/'
W='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">%s</svg>'
# Dibujos propios
PROPIOS={
'pelota':'<circle cx="12" cy="12" r="9.5"/><path d="M4.6 6.1c3.6 1.6 5.3 4.9 4.6 8.4-.5 2.500-2 4.500-4.300 5.700"/><path d="M19.400 17.900c-3.600-1.600-5.300-4.900-4.600-8.400.5-2.500 2-4.500 4.300-5.700"/>',
'paleta':'<path d="M12 2.500c4.200 0 7 3 7 6.900 0 3.200-1.900 5.300-4.300 6.400-.7.3-1.100.8-1.100 1.500V20a1.600 1.600 0 0 1-3.200 0v-2.700c0-.7-.4-1.200-1.100-1.500C6.900 14.700 5 12.600 5 9.400 5 5.500 7.800 2.500 12 2.500Z"/><path d="M9.500 7.500h.01M12 7.500h.01M14.500 7.500h.01M9.500 10.500h.01M12 10.500h.01M14.500 10.500h.01"/>',
'm1':'<path d="M8 3 6 9M16 3l2 6"/><circle cx="12" cy="15" r="7"/><path d="M10.700 13.200 12.400 12v6"/>',
'm2':'<path d="M8 3 6 9M16 3l2 6"/><circle cx="12" cy="15" r="7"/><path d="M10.300 13.400c.2-.9.900-1.400 1.700-1.400 1 0 1.700.7 1.700 1.500 0 1.500-3.400 2.500-3.400 4.500h3.500"/>',
'm3':'<path d="M8 3 6 9M16 3l2 6"/><circle cx="12" cy="15" r="7"/><path d="M10.400 12h3.200l-1.800 2.300c1.200 0 2 .7 2 1.700s-.8 1.900-1.900 1.900c-.8 0-1.400-.3-1.700-.9"/>',
'mixto':'<circle cx="10" cy="13" r="5"/><path d="M10 18v5M7.500 20.500h5M13.500 9.500 20 3M15.500 3H20v4.500"/>',
}
RELLENOS={'★','▶','⭐'}
M={'ℹ':'info','⬇':'arrow-down-to-line','⬆':'arrow-up-from-line','▶':'play','🎾':'pelota','🏸':'paleta','🏆':'trophy','✓':'check','✔':'check','📲':'share-2','✕':'x','⏳':'hourglass','⌛':'hourglass','🔔':'bell','🔕':'bell-off','✏':'pencil','✍':'pen-line','🙋':'user-plus','📅':'calendar-days','🗓':'calendar-days','👥':'users','🔥':'flame','💵':'banknote','💰':'coins','💸':'hand-coins','🕒':'clock','★':'star','☆':'star','🔒':'lock','🔓':'lock-open','🔗':'link','📷':'camera','📸':'camera','📣':'megaphone','👤':'user','✅':'circle-check','❌':'circle-x','📋':'clipboard-list','👁':'eye','🙈':'eye-off','🎉':'party-popper','🗑':'trash-2','💬':'message-circle','🖼':'image','⚠':'triangle-alert','📤':'share-2','✋':'hand','📱':'smartphone','🎲':'dices','⛔':'ban','🚫':'ban','🍺':'beer','🔊':'volume-2','🔇':'volume-x','🖨':'printer','♂':'mars','♀':'venus','⚥':'mixto','🎯':'target','📝':'notebook-pen','📈':'trending-up','📊':'chart-column','📡':'wifi-off','📶':'wifi','💪':'biceps-flexed','🔄':'refresh-cw','🥇':'m1','🥈':'m2','🥉':'m3','🏅':'medal','🔑':'key-round','👉':'arrow-right','👇':'arrow-down','👆':'arrow-up','📌':'pin','🟢':'circle-dot','🌐':'globe','🤔':'search','🔍':'search','⭐':'star','💧':'droplet','🥤':'cup-soda','🍳':'cooking-pot','🚿':'shower-head','🚻':'toilet','🌳':'trees','➤':'send-horizontal','☀':'sun','🌤':'sun-dim','⛅':'cloud-sun','☁':'cloud','🌫':'cloud-fog','🌦':'cloud-sun-rain','🌧':'cloud-rain','🌨':'cloud-snow','⛈':'cloud-lightning','🌡':'thermometer','📚':'book-open','☄':'rocket','🏟':'landmark','🧊':'snowflake','🥯':'donut','🛡':'shield-check','👑':'crown','🤝':'handshake','💎':'gem','⚡':'zap','🏦':'landmark','🧾':'receipt-text','💾':'save','🌄':'mountain','🏁':'flag','✉':'mail','➕':'plus','✂':'scissors','📍':'map-pin','💚':'heart','💳':'credit-card','😕':'frown','🏷':'tag','⏫':'cloud-upload','➗':'split','👍':'thumbs-up','❔':'circle-question-mark','👋':'hand'}
UPM=1000;ESC=1180/24;AV=1240;CY=355
glifos={'.notdef':T2CharStringPen(600,None).getCharString(),'space':T2CharStringPen(300,None).getCharString()}
met={'.notdef':(600,0),'space':(300,0)};cmap={}
hechos={}
for e,n in M.items():
    lleno=e in RELLENOS
    g='i_'+n.replace('-','_')+('_f' if lleno else '')
    if g not in hechos:
        t=W%PROPIOS[n] if n in PROPIOS else re.sub(r'<!--.*?-->','',open(D+n+'.svg').read(),flags=re.S)
        t=re.sub(r'class="[^"]*"','',t).replace('stroke="currentColor"','stroke="#000"').replace('currentColor','#000')
        if lleno: t=t.replace('fill="none"','fill="#000"')
        s=SVG.fromstring(t).topicosvg()
        p=T2CharStringPen(AV,None)
        tr=(ESC,0,0,-ESC,(AV-24*ESC)/2,CY+12*ESC)
        for sh in s.shapes(): parse_path(sh.as_path().d,TransformPen(p,tr))
        glifos[g]=p.getCharString();met[g]=(AV,0);hechos[g]=1
    cmap[ord(e)]=g
fb=FontBuilder(UPM,isTTF=False);fb.setupGlyphOrder(list(glifos))
fb.setupCharacterMap(cmap,uvs=[(c,0xFE0F,None) for c in cmap])
fb.setupCFF('RPIconos',{'FullName':'RP Iconos'},glifos,{});fb.setupHorizontalMetrics(met)
fb.setupHorizontalHeader(ascent=950,descent=-250);fb.setupNameTable({'familyName':'RP Iconos','styleName':'Regular','licenseDescription':'Dibujos propios de Rincón Pádel y de Lucide (licencia ISC, lucide.dev/license)'})
fb.setupOS2(sTypoAscender=950,sTypoDescender=-250,usWinAscent=950,usWinDescent=250);fb.setupPost()
fb.font.flavor='woff2';fb.save(sys.argv[2])
u=sorted(cmap);r=[];a=b=u[0]
for x in u[1:]:
    if x==b+1:b=x
    else:r.append((a,b));a=b=x
r.append((a,b))
print(len(cmap),'\n'+','.join('U+%X'%a if a==b else 'U+%X-%X'%(a,b) for a,b in r))
