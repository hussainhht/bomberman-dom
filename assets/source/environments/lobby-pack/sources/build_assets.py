"""Build lobby PNGs from original artwork and registered vector layers."""
from pathlib import Path
from io import BytesIO
from tempfile import TemporaryDirectory
from PIL import Image, ImageDraw, ImageFont, ImageCms
import json
import math
import numpy as np
import subprocess

ROOT = Path(__file__).resolve().parent.parent
# Runtime images ship with the game; these sources do not.
PUBLIC = ROOT.parents[3] / 'public/assets/Bombing_Bad_Lobby_Asset_Pack/public'
ART = PUBLIC / 'assets/lobby'
SRC = ROOT / 'sources'
PNG_SRC = SRC / 'generated'
SVG_SRC = SRC / 'vector'
S = 2
TILE = 44
MANIFEST = []
RESAMPLE = Image.Resampling.LANCZOS
PROFILE = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()

def save(im, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    buf = BytesIO()
    im.save(buf, format="PNG", optimize=True, icc_profile=PROFILE)
    path.write_bytes(buf.getvalue())

def write(group, name, im, size, footprint, description, source, anchor=None, collision=None):
    path = ART / group / (name + '.png')
    save(im, path)
    entry = dict(id=name, path=path.relative_to(PUBLIC).as_posix(),
                 group=group, description=description, width=im.width, height=im.height,
                 displayCssPx=list(size), suggestedTileFootprint=list(footprint),
                 visualAnchorCssPx=anchor if anchor is not None else [size[0]/2, size[1]],
                 collision=collision or 'Use existing map geometry', source=source)
    MANIFEST.append(entry)

def p(d, fill, stroke='#452a25', sw=1):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round" stroke-linecap="round"/>'

def rect(x,y,w,h,fill,r=0,stroke='none',sw=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'

def ell(x,y,rx,ry,fill,stroke='none',sw=1):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'

def line(d,c,sw=1):
    return p(d,'none',c,sw)

def g(name):
    return f'url(#{name})'

def gradients():
    pairs = {
        'cream':('#ffecbc','#d39b65'),'gold':('#ffe28e','#ce8c24'),
        'mustard':('#efba53','#a45a20'),'red':('#be5142','#702723'),
        'wine':('#853b33','#4d2426'),'wood':('#a66545','#59342b'),
        'steel':('#b9b7aa','#666969'),'slate':('#5d6764','#353d3c'),
        'olive':('#89925b','#4c633d'),'glass':('#83a4a4','#3e6273'),
        'rubber':('#625550','#302621'),'white':('#fff4d0','#d6bf97'),
        'orange':('#ec9855','#b04c2b'),'light':('#fff5c6','#efb656'),
        'doorwell':('#261d1b','#725647'),'step':('#b59a7e','#614a3e'),
    }
    ds = ''.join(f'<linearGradient id="{n}" x1="0" y1="0" x2=".21" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>' for n,(a,b) in pairs.items())
    ds += ''.join(f'<linearGradient id="wall-{n}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>' for n,(a,b) in pairs.items())
    return '<defs>'+ds+'''<radialGradient id="shadow"><stop stop-color="#2f211d" stop-opacity=".32"/><stop offset=".64" stop-color="#32241e" stop-opacity=".19"/><stop offset="1" stop-color="#382820" stop-opacity="0"/></radialGradient></defs>'''

def svg(w,h,body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{gradients()}{body}</svg>'

def render(source,w,h):
    with TemporaryDirectory() as tmp:
        dst = Path(tmp)/'out.png'
        subprocess.run(['inkscape',str(source),f'--export-width={w}',f'--export-height={h}',f'--export-filename={dst}'],check=True,capture_output=True)
        return Image.open(dst).convert('RGBA')

def vector(group,name,w,h,fp,desc,body,anchor=None,collision=None):
    source = SVG_SRC/(name+'.svg')
    source.write_text(svg(w,h,body),encoding='utf-8')
    write(group,name,render(source,w*S,h*S),(w,h),fp,desc,source.relative_to(ROOT).as_posix(),anchor,collision)

def raster(group,name,w,h,fp,desc,filename=None,anchor=None,collision=None):
    source = PNG_SRC/((filename or name)+'.png')
    im = Image.open(source).convert('RGBA')
    bounds = im.getchannel('A').point(lambda a: 255 if a > 18 else 0).getbbox()
    if bounds is None:
        raise ValueError(f'No visible image data in {source}')
    im = im.crop(bounds)
    im.thumbnail((w*S-6,h*S-6),RESAMPLE)
    canvas = Image.new('RGBA',(w*S,h*S))
    canvas.alpha_composite(im,((w*S-im.width)//2,h*S-im.height-3))
    write(group,name,canvas,(w,h),fp,desc,source.relative_to(ROOT).as_posix(),anchor,collision)

def tiles():
    colors = [
        ('cream-main',(215,187,146),0,0,'Warm cream field'),
        ('cream-alternate',(215,187,146),1,0,'Cream field with soft cloudy variation'),
        ('cream-worn',(215,187,146),2,0,'Cream field with scuffs and muted flecks'),
        ('mustard-decorative',(192,132,58),3,0,'Mustard decorative inlay'),
        ('red-accent',(151,71,58),4,0,'Deep red accent inlay'),
        ('kitchen-service',(126,128,114),5,0,'Warm gray kitchen flooring'),
        ('exterior-dark',(79,77,71),6,0,'Charcoal outdoor paving'),
        ('parking-pavement',(91,87,75),7,0,'Olive-charcoal parking surface'),
        ('parking-safety-stripe',(91,87,75),7,1,'Continuous periodic ochre safety stripes'),
        ('floor-transition',(151,128,99),8,2,'Low-contrast double border band'),
    ]
    n = TILE*S
    y,x = np.indices((n,n),dtype=float)/(n-1)
    for name,color,seed,feature,desc in colors:
        gen = np.random.default_rng(9181 + seed)
        edge = np.clip(np.minimum.reduce([x,y,1-x,1-y])*13,0,1)
        edge = edge*edge*(3-2*edge)
        tex = np.zeros_like(x)
        # Low-frequency clouding keeps large floor fields quiet. Mix positive
        # and negative frequencies to avoid a directional stripe at tile scale.
        for i,(fx,fy) in enumerate([(1,0),(0,1),(1,-1),(1,2),(-2,1),(3,-1),(-3,-2)]):
            phase = gen.uniform(0,math.tau)
            amplitude = (1.3 if i < 3 else .55) * (1.35 if seed >= 5 else 1)
            tex += amplitude*np.sin(math.tau*(fx*x+fy*y)+phase)
        tex = (tex + gen.normal(0,1.1 if seed<5 else 1.9,size=x.shape))*edge
        if seed == 2:
            for cx,cy,width,length,angle in [(0.35,.58,.009,.098,.7),(.43,.61,.006,.076,.7),(.72,.34,.012,.1,1.9),(.66,.7,.033,.14,1.1)]:
                dx,dy=x-cx,y-cy
                u=dx*math.cos(angle)+dy*math.sin(angle)
                v=-dx*math.sin(angle)+dy*math.cos(angle)
                tex -= 8*np.exp(-((u/length)**2+(v/width)**2)*2)*edge
        base = np.asarray(color)[None,None,:]+tex[:,:,None]
        if feature == 1:
            phase = (2*(x+y)+.20)%1
            weight = np.clip((.30-abs(phase-.5))*30,0,1)*.83
            base = base*(1-weight[:,:,None])+np.array((213,164,68))[None,None,:]*weight[:,:,None]
        if feature == 2:
            weight = np.exp(-((y-.44)/.05)**8)*.43 + np.exp(-((y-.58)/.017)**4)*.43
            base = base*(1-weight[:,:,None])+np.array((229,186,112))[None,None,:]*weight[:,:,None]
        rgb = np.uint8(np.clip(np.round(base),0,255))
        # Force exact periodic pixel edges, including at floating-point stripe boundaries.
        rgb[-1,:,:] = rgb[0,:,:]
        rgb[:,-1,:] = rgb[:,0,:]
        im = Image.fromarray(rgb)
        write('tiles',name,im,(44,44),(1,1),desc,'sources/build_assets.py',[0,0],'Visual only')

def wall_face(w=44):
    base = rect(0,8,w,33,g('wall-red'))+rect(0,10,w,13,g('wall-gold'))+rect(0,23,w,2,'#874d30')
    base += rect(0,25,w,3,'#bf6450')+rect(0,35,w,5,g('wall-wine'))+rect(0,40,w,2,'#4a2924')
    base += rect(0,3,w,6,g('wall-wood'))+rect(0,3,w,1,'#dc9b68')+rect(0,8,w,1,'#5a3027')
    return base

def walls():
    V=lambda name,desc,body,w=44,h=44,fp=(1,1),a=None,c=None:vector('walls',name,w,h,fp,desc,body,a,c)
    V('interior-straight','Repeatable north-wall strip, flat join on both ends',wall_face(),a=[0,42])
    body=wall_face()+rect(0,25,44,3,g('wall-wine'))+rect(0,31,44,1,'#9b473d')+rect(0,39,44,1,'#bc6953')
    V('front-section','Finished front wall strip with repeatable ends',body,a=[0,42])
    post=rect(3,0,7,44,'#92523a')+rect(3,0,1,44,'#d19565')+rect(9,0,9,44,'#9e4437')+rect(10,0,3,44,'#d4a256')+rect(16,0,2,44,'#512b28')
    V('side-section','Vertical side-wall run, repeatable north to south',post,a=[10,0])
    cap=rect(3,3,41,6,g('wall-wood'))+rect(3,3,41,1,'#dc9b68')+rect(3,8,41,1,'#5a3027')
    left=f'<svg x="18" width="26" height="44" viewBox="18 0 26 44">{wall_face()}</svg>'+post+cap
    V('corner-nw','Northwest inside corner, joins straight wall and side strip',left,a=[0,42])
    V('corner-ne','Northeast inside corner, mirrored mating edge',f'<g transform="translate(44 0) scale(-1 1)">{left}</g>',a=[44,42])
    arch=p('M1 42V14Q1 4 11 4H77Q87 4 87 14V42H77V17Q77 14 73 14H15Q11 14 11 17V42Z',g('wall-red'),'#4b2925',1.3)
    arch+=line('M7 40V15Q7 9 13 9H75Q81 9 81 15V40','#e0a35f',1.7)+rect(34,5,20,6,g('wall-gold'),2,'#78482c')
    V('entrance-doorway','Two-tile opening with clear transparent center',arch,88,44,(2,1),[44,42],'Visual only at the existing doorway opening')
    V('decorative-trim','Repeating wood and gold chair rail',rect(0,2,44,4,g('wall-wood'))+rect(0,2,44,1,'#eac07e')+rect(0,6,44,2,g('wall-gold'))+rect(0,8,44,2,'#703b29'),44,12,a=[0,10],c='Visual only')
    accent=wall_face()+p('M0 16H16L22 21L28 16H44V21H30L22 26L14 21H0Z',g('wall-red'),'none')
    V('red-yellow-accent','Wall insert with repeating red-and-gold chevron',accent,a=[0,42])
    part=rect(0,25,44,16,g('wall-red'))+rect(0,23,44,4,g('wall-cream'))+rect(0,27,44,2,'#785445')+rect(0,39,44,3,g('wall-wine'))
    V('kitchen-partition','Short service divider with stone cap',part,a=[0,42])
    ext=rect(0,7,44,33,g('wall-slate'))+rect(0,3,44,7,g('wall-steel'))+rect(0,3,44,1,'#d5c6a4')
    ext+=rect(0,15,44,1,'#777469')+rect(0,27,44,2,'#393a35')+rect(0,37,44,5,'#353430')
    V('exterior-boundary','Outdoor low boundary wall with continuous cap',ext,a=[0,42])
    glass=rect(0,7,44,28,g('wall-glass'))+p('M2 31L16 8H22L8 31ZM21 31L34 8H39L26 31Z','#c6d4c2','none',0)
    glass+=rect(0,6,44,3,g('wall-wood'))+rect(0,32,44,9,g('wall-red'))+rect(0,32,44,2,g('wall-cream'))+rect(0,39,44,3,g('wall-wine'))
    glass+=rect(20,8,3,25,g('wall-steel'))
    V('glass-panel','Small blue-gray glazed wall insert with wooden rails',glass,a=[0,42])

def counter_face(x,y,w,h):
    body=rect(x,y,w,h,g('wine'),3,'#4f2a25',1.7)
    body+=rect(x+2,y+h-6,w-4,4,g('rubber'),1)
    for pos in range(x+6,x+w-14,21):
        body+=rect(pos,y+5,min(x+w-4-pos,17),h-13,g('red'),2,'#662e29',.7)
    return body

def counter_top(x,y,w,h):
    return (rect(x,y+4,w,h,g('gold'),4,'#54312a',1.5)
            +rect(x,y,w,h,g('cream'),4,'#5c392b',1.6)
            +line(f'M{x+5} {y+3}H{x+w-5}','#fff0bd',1.1))

def table(w):
    body = ''
    for x in (w*.27,w*.73):
        body += ell(x,42,8,3.5,g('wood'),'#462923',1.3)
        body += rect(x-2.6,24,5.2,18,g('wood'),1,'#4e2d23')
    body += rect(3,8,w-6,25,g('red'),6,'#503026',1.6)
    body += rect(2,5,w-4,25,g('gold'),6,'#503026',1.6)
    body += rect(6,8,w-12,17,g('cream'),3,'#b37937',1)
    body += line(f'M10 10H{w-10}','#ffedb9',1)
    return body

def chair(cushion):
    legs=p('M7 25L6 38Q6 41 9 40L12 27ZM25 26L27 40Q29 41 30 38L29 26Z',g('wood'),'#503026',1.4)
    shell=p('M7 21L6 9Q6 4 11 3H24Q29 4 29 9L28 22Z',g(cushion),'#503026',1.6)
    shell+=line('M9 10Q10 6 13 6H23M14 8L14 19M21 8L21 19','#ec9270',.8)
    seat=p('M6 21Q6 19 11 19H25Q28 19 29 22L32 28Q32 32 27 32H8Q4 32 4 28Z',g(cushion),'#503026',1.6)
    return legs+shell+seat+line('M7 27Q8 25 11 25H25Q28 25 29 27','#e09a74',1)

def register():
    return (rect(5,13,29,13,g('rubber'),3,'#362723',1.3)
            +p('M4 16L8 10H31L35 16V22H4Z',g('steel'),'#453530',1.3)
            +p('M12 6L15 2H31L34 4L31 13H12Z',g('slate'),'#3c2b26',1.2)
            +p('M16 5H30L28 10H15Z','#7cb5a8','none')
            +rect(7,17,12,2,'#665752',1)+rect(24,17,7,2,'#726562',1)
            +line('M12 23H26','#4b4038',1.1))

def display_frame():
    body=rect(3,3,82,26,g('wood'),4,'#482b25',1.4)+rect(6,6,76,19,g('slate'),2,'#e4ae6a',1)
    body+=rect(31,28,26,3,g('rubber'),1)+line('M9 8H78','#79766a',.9)
    for x in [29,58]:
        body+=line(f'M{x} 9V23','#5a6255',.9)
    return body

def furniture():
    F=lambda name,w,h,fp,desc,body,a=None,c=None: vector('furniture',name,w,h,fp,desc,body,a,c)
    raster('furniture','dining-small',39,47,(1,1),'Square cream and gold table with central pedestal',anchor=[19.5,45.5])
    F('dining-large',82,48,(2,1),'Double-pedestal dining table with burgundy apron',table(82),[41,45])
    raster('furniture','chair-orange',32,41,(1,1),'Orange stitched upholstery with warm dark frame',anchor=[16,39.5],collision='Decorative unless the map already marks this chair solid')
    F('chair-red',36,44,(1,1),'Red stitched upholstery with warm dark frame',chair('red'),[18,41],'Decorative unless the map already marks this chair solid')
    raster('furniture','booth-red',85,69,(2,2),'Red upholstered diner booth with cream table',anchor=[42.5,67.5])
    raster('furniture','booth-yellow',85,69,(2,2),'Mustard upholstered diner booth with cream table',anchor=[42.5,67.5])
    corner = p('M4 25L15 11H69L80 23V67H58V40H22L18 57H4Z',g('wood'),'#482d26',1.6)
    corner += p('M4 29L12 11Q13 7 19 7H70Q76 7 77 14L80 26V58H66V30H13Z',g('wine'),'#482d26',1.5)
    corner += p('M10 29L16 14H67L72 29V48H62L58 34H13Z',g('red'),'#4f2e26',1.2)
    corner += p('M10 31H57Q60 31 64 37L73 49L72 57H56L50 44H9Z',g('red'),'#4f2e26',1.2)
    corner += line('M16 18H67M30 16V29M49 16V29M10 35H51Q56 36 59 40L68 52','#e18560',1)
    corner += rect(4,49,15,8,g('wine'),2)+rect(57,59,23,8,g('wine'),2)
    F('corner-seating',84,72,(2,2),'L-shaped upholstered seating with padded rear and right sides',corner,[42,68])
    raster('furniture','service-counter',132,56,(3,1),'Three-tile cream laminate and burgundy panel counter',anchor=[66,54.5])
    c = counter_face(2,16,84,44)+p('M2 20H86V35H62V58H2Z',g('wine'),'#552f28',1.5)
    c += rect(5,31,51,21,g('red'),2,'#623029')+rect(62,23,20,9,g('red'),2,'#623029')
    c += p('M2 8H86V26H62V42H2Z',g('cream'),'#56332a',1.6)
    c += line('M5 11H82M5 39H59V24H82','#f5cf8a',1.4)+line('M2 44H62V28H85','#9a5e36',2)
    F('counter-corner',88,64,(2,2),'L-shaped corner counter with cream worktop',c,[44,60],'Use the map’s existing L-shaped cell mask')
    F('pos-terminal',38,30,(1,1),'Cash-register base, keypad and cyan-gray screen',register(),[19,26],'Visual only; mount on counter')
    pickup=counter_face(2,17,84,36)+counter_top(1,7,86,24)
    pickup+=rect(19,12,50,10,g('rubber'),2,'#7c5340',1)+line('M23 15H65','#a7836a',1.2)
    F('food-pickup-counter',88,57,(2,1),'Burgundy pickup counter with recessed dark pass shelf',pickup,[44,53])
    F('menu-display-frame',88,34,(2,1),'Text-free three-panel menu display frame',display_frame(),[44,32],'Visual only; mount on wall')

def decorations():
    D=lambda n,w,h,f,d,b,a=None: vector('decorations',n,w,h,f,d,b,a,'Visual only; use the existing collision map')
    sign=rect(2,4,100,46,g('wine'),7,'#4e2925',2)+rect(6,7,92,38,g('gold'),5,'#a56833',1.2)
    sign+=rect(37,13,54,26,g('cream'),4,'#b57538',1)+ell(22,26,12,12,g('white'),'#9d522f',1.3)
    # Original chicken device. The right panel is reserved for editable DOM lettering.
    sign+=p('M14 30Q14 26 17 24L18 21L19 22L21 20L23 23Q28 23 28 27L32 26Q29 34 23 35Q18 35 14 30Z',g('red'),'#793a2b',1)
    sign+=p('M17 25L13 26L17 28Z','#d89339','none')+ell(20,25,1,1,'#f9d893')
    D('restaurant-sign',104,54,(3,1),'Original chicken device and blank wordmark panel',sign,[52,50])
    order=rect(2,4,62,22,g('wine'),4,'#472623',1.4)+rect(5,7,55,16,g('gold'),3,'#a35d38',1)
    order+=p('M49 13H56L52.5 18Z','#76392d','none')
    D('order-here-sign',66,30,(2,1),'Gold sign with downward arrow and blank label area',order,[33,26])
    menu=display_frame()+rect(10,9,15,4,'#9e6d47',1)+rect(33,9,20,4,'#9e6d47',1)+rect(62,9,15,4,'#9e6d47',1)
    for x,width in [(10,15),(33,20),(62,15)]:
        for y,l in [(17,width),(20,width-3)]:
            menu+=rect(x,y,l,1.2,'#a4a48e',.45)
    D('menu-board',88,34,(2,1),'Three-panel menu board with decorative non-text rules',menu,[44,32])
    clock=ell(15,15,12.5,12.5,g('wine'),'#4a2d27',1.2)+ell(15,15,9.8,9.8,g('white'),'#b57b4e',1)
    for angle in range(0,360,30):
        r=math.radians(angle)
        clock+=ell(round(15+7.5*math.cos(r),2),round(15+7.5*math.sin(r),2),.55,.55,'#855b43')
    clock+=line('M15 10V15L19 16','#53352c',1.4)+ell(15,15,1,1,'#833e32')
    D('wall-clock',30,30,(1,1),'Cream-face wall clock in a burgundy frame',clock,[15,28])
    bin=p('M4 12H24L22 32Q21 35 14 35Q6 35 6 32Z',g('slate'),'#40332e',1.4)
    bin+=ell(14,12,11,5,g('steel'),'#433730',1.4)+ell(14,12,6.5,2.6,'#362b28')+line('M7 18L8 30','#91877a',1)
    bin+=rect(10,23,8,3,g('gold'),1)
    D('trash-bin',28,38,(1,1),'Charcoal steel trash bin with gold badge',bin,[14,35])
    plant=p('M8 27H28L25 40Q18 44 11 40Z',g('orange'),'#57382a',1.4)+ell(18,27,11,4,g('wood'),'#56392b',1)
    for d in ['M18 30Q5 28 4 17Q15 16 18 30Z','M17 27Q3 17 8 9Q17 10 17 27Z','M18 29Q11 13 18 3Q27 14 18 29Z','M19 28Q20 12 31 10Q33 22 19 28Z','M19 29Q25 19 33 21Q33 30 19 29Z']:
        plant+=p(d,g('olive'),'#3e4b30',.9)
    plant+=line('M18 30V10M17 27L10 21M20 27L28 17','#a1a165',.8)
    D('potted-plant',36,46,(1,1),'Olive foliage in a small terra-cotta planter',plant,[18,42])
    tray=rect(2,5,34,20,g('red'),4,'#4f2b25',1.3)+rect(5,7,28,14,g('cream'),2,'#a1603b')
    tray+=p('M10 16Q7 12 12 10Q15 7 19 12Q23 14 21 17Q16 21 10 16Z',g('mustard'),'#845031',1)
    tray+=rect(25,9,4,9,g('wine'),1)+rect(24,8,6,2,'#f4d99c',1)
    D('food-tray',38,29,(1,1),'Red food tray with a stylized sandwich and cup',tray,[19,25])
    soda=rect(3,4,34,36,g('slate'),4,'#41322b',1.4)+rect(5,6,30,10,g('red'),2,'#714139')
    soda+=rect(7,18,26,14,g('rubber'),2,'#332a27')+rect(4,31,32,7,g('steel'),2,'#56473d')
    for x,col in [(11,'#e5bb67'),(19,'#b75742'),(27,'#81a394')]:
        soda+=rect(x-2,10,4,3,col,1)+rect(x-1,18,2,5,'#ad9f88',.5)
    soda+=line('M8 34H31','#bcb3a0',1)
    D('soda-dispenser',40,44,(1,1),'Three-tap red and charcoal drink dispenser',soda,[20,40])
    cond=rect(2,15,36,13,g('rubber'),3,'#47342e',1.4)
    for x,col in [(8,'red'),(17,'mustard'),(26,'white')]:
        cond+=rect(x,9,6,14,g(col),2,'#5e392b',.8)+rect(x+1.6,6,2.8,5,g('steel'),1)
    cond+=line('M5 24H34','#946f59',1)
    D('condiment-station',40,31,(1,1),'Condiment caddy with three squeeze bottles',cond,[20,28])
    hood=p('M6 4H58L62 11L58 28H6L2 11Z',g('steel'),'#463b34',1.4)+rect(6,20,52,8,g('slate'),1)
    for x in range(10,56,5):
        hood+=rect(x,22,2.2,3.2,'#c1ae91',.4)
    hood+=line('M7 7H56','#e2d8bd',1)
    D('kitchen-ventilation',64,32,(2,1),'Steel ventilation hood and intake slots',hood,[32,28])
    poster=rect(3,2,24,32,g('wood'),2,'#482b25',1.2)+rect(5,4,20,27,g('cream'),1)
    poster+=ell(15,15,7,7,g('mustard'))+p('M8 21L15 10L22 21Z',g('red'),'none')
    poster+=rect(8,25,14,1.2,'#9b593c',.5)+rect(10,27,10,1.2,'#ac7751',.5)
    D('wall-poster',30,37,(1,1),'Retro geometric wall poster without lettering',poster,[15,34])
    lamp=p('M15 5H23L25 12L32 19H6L13 12Z',g('slate'),'#514034',1.2)
    lamp+=ell(19,19,13,4,g('steel'),'#514034',1.2)+ell(19,20,9,2.5,g('light'))
    D('industrial-light',38,26,(1,1),'Low-profile hanging fixture with warm amber bulb',lamp,[19,23])
    mat=rect(2,3,64,30,g('rubber'),4,'#49332a',1.3)+rect(6,7,56,22,g('wine'),2,'#9b6d4b',1)
    for y in range(10,27,3):
        mat+=line(f'M9 {y}H59','#a86b58',.65)
    D('entrance-mat',68,36,(2,1),'Low-profile burgundy ribbed entrance mat',mat,[34,33])
    vent=rect(2,3,25,18,g('steel'),2,'#534637',1)+rect(5,6,19,12,g('slate'),1)
    for y in [8,11,14]:
        vent+=rect(7,y,15,1,'#afa48c',.4)
    D('wall-grille',29,25,(1,1),'Compact steel service grille',vent,[14.5,21])

def rv():
    source = PNG_SRC/'rv-closed.png'
    base = Image.open(source).convert('RGBA')
    assert base.size == (1774,887), 'Door registration is tied to the original 1774 × 887 source'
    w,h = 220,106
    box = (28,52,1748,878)
    footprint = (5,2)
    floor_anchor = [110,103]
    boarding_collision = 'Use existing RV collision and boarding cells'
    x0,y0,x1,y1 = 998,365,1166,746
    # The generated source has near-opaque door pixels. Resolve those to opaque
    # in the leaf area so a closed leaf fully covers the dark cabin underneath.
    opaque_box = (975,340,1189,770)
    opaque_patch = base.crop(opaque_box)
    opaque_patch.putalpha(opaque_patch.getchannel('A').point(lambda a: 255 if a >= 240 else a))
    base.paste(opaque_patch,opaque_box)

    def registered(im):
        return im.crop(box).resize((w*S,h*S),RESAMPLE)

    def cssx(x):
        return (x-box[0])*w/(box[2]-box[0])

    def cssy(y):
        return (y-box[1])*h/(box[3]-box[1])

    def layer(name,body,desc):
        src = SVG_SRC/(name+'.svg')
        src.write_text(svg(1774,887,body),encoding='utf-8')
        im = render(src,1774,887)
        write('rv',name,registered(im),(w,h),footprint,desc,src.relative_to(ROOT).as_posix(),floor_anchor,boarding_collision)
        return im

    well = rect(x0,y0,x1-x0,y1-y0,g('doorwell'),22,'#3a2924',3)
    well += p('M1011 388Q1011 376 1028 376H1137Q1152 376 1152 391V710L1137 697V405Q1137 390 1125 390H1011Z',g('step'),'none')
    well += p('M1010 731L1026 681H1137L1153 731Z',g('step'),'#382b26',3)
    well += rect(1022,697,119,7,'#c4a588',2)+rect(1016,715,132,8,'#b39981',2)
    src=SVG_SRC/'rv-cabin-insert.svg'
    src.write_text(svg(1774,887,well),encoding='utf-8')
    opened_body = base.copy()
    # The same exact source pixels occupy this rect in the separately exported closed-door layer.
    opened_body.paste((0,0,0,0),(x0,y0,x1,y1))
    insert = render(src,1774,887)
    # An opaque jamb backing preserves pixel coverage at the edges and rounded upper corners.
    opened_body.paste((57,40,31,255),(x0,y0,x1,y1))
    opened_body.alpha_composite(insert)
    body = registered(opened_body)
    write('rv','body',body,(w,h),footprint,'Vehicle body with a dark recessed boarding opening', 'sources/generated/rv-closed.png + sources/vector/rv-cabin-insert.svg',floor_anchor,boarding_collision)

    closed = registered(base)
    delta = Image.fromarray((np.any(np.asarray(closed)!=np.asarray(body),axis=2)*255).astype(np.uint8))
    door_bounds = delta.getbbox()
    closed_overlay = Image.new('RGBA',closed.size)
    closed_overlay.paste(closed.crop(door_bounds),door_bounds)
    assert Image.alpha_composite(body,closed_overlay).tobytes() == closed.tobytes()
    write('rv','door-closed',closed_overlay,(w,h),footprint,'Original closed leaf in the registered vehicle coordinate space','sources/generated/rv-closed.png',floor_anchor,boarding_collision)
    write('rv','rv-closed',closed,(w,h),footprint,'Single-image closed RV state','sources/generated/rv-closed.png',floor_anchor,boarding_collision)

    # Opening leaf swings toward camera-left. It occupies less than a third of the mouth.
    leaf = p('M999 369L1039 395V742L1000 773L980 747V389Z',g('cream'),'#4c3027',7)
    leaf += p('M987 398L1018 413V524L987 521Z',g('glass'),'#4b342c',4)
    leaf += line('M987 535V731L1002 754L1029 733','#9b6347',3)
    leaf += rect(1017,555,8,34,g('steel'),3,'#624433',2)
    leaf_img=layer('door-open',leaf,'Hinged open leaf, composited over a clipped boarding actor')
    threshold = p('M1002 739H1164V754Q1164 765 1156 769H1006Q996 767 996 757V746Z',g('step'),'#3f2923',5)
    threshold += line('M1005 747H1158','#dac5a7',3)
    threshold += rect(1155,376,12,369,g('step'),5,'#4d3128',2)
    sill=layer('foreground-occlusion',threshold,'Registered front step and right jamb; draw above the boarding actor')
    opened=opened_body.copy()
    opened.alpha_composite(leaf_img)
    opened.alpha_composite(sill)
    write('rv','rv-open',registered(opened),(w,h),footprint,'Single-image open RV state for static views','sources/generated/rv-closed.png + sources/vector/rv-*.svg',floor_anchor,boarding_collision)
    layer('ground-shadow',ell(912,788,786,68,g('shadow'))+ell(918,795,709,35,g('shadow')),'Soft contact shadow, separate from vehicle silhouette')

    def pt(x,y):
        return [round(cssx(x),2),round(cssy(y),2)]
    return dict(
        frameCssPx=[w,h], canvasPx=[w*S,h*S], suggestedTileFootprint=list(footprint),
        facing='screen-right', vehicleGroundAnchorCssPx=floor_anchor,
        doorThresholdCssPx=pt(1090,752), cabinEndCssPx=pt(1090,528),
        approachVisualCssPx=pt(1090,866),
        portalClipCssPx=[*pt(1039,382),*pt(1154,748)],
        stackBottomToTop=['ground-shadow', 'body','clipped boarding actor','door-open','foreground-occlusion'],
        closedStackBottomToTop=['ground-shadow','rv-closed'],
        anchorNote='Coordinates are local to the 220 × 106 CSS px art frame. The server boarding route and hitboxes remain authoritative.',
        layerNote='Use the separately registered door-closed leaf over body for a swapping-layer implementation. The single-image closed state matches the body and closed-leaf composite pixel for pixel.')

def contact_sheet():
    W, gap, gutter, cols, card_h = 1504, 12, 42, 6, 157
    card_w=(W-gutter*2-gap*(cols-1))//cols
    layout=[]
    y=203
    for group in ['tiles','walls','furniture','decorations','rv']:
        items=[a for a in MANIFEST if a['group']==group]
        layout.append((group,y,items))
        y += 52+math.ceil(len(items)/cols)*(card_h+gap)+17
    sheet=Image.new('RGB',(W,y+60),'#151714')
    d=ImageDraw.Draw(sheet)
    font_dir=Path('/usr/share/fonts/truetype/dejavu')
    def font(size,bold=False):
        return ImageFont.truetype(str(font_dir/('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')),size)
    def txt(x,y,s,sz,col,b=False):
        d.text((x,y),s,font=font(sz,b),fill=col)
    d.rectangle((0,0,W,7),fill='#c38b37')
    txt(gutter,31,'B O M B I N G   B A D   /   E N V I R O N M E N T   A R T',17,'#e1a851',True)
    txt(gutter,67,'Los Pollos Hermanos',56,'#f5dfbb',True)
    txt(gutter,138,f'LOBBY ASSET PACK     /     {len(MANIFEST):02d} PNG EXPORTS     /     44 CSS PX WORKING GRID',17,'#b4a388',True)
    headers={'tiles':'A / FLOOR TILES','walls':'B / WALLS & ARCHITECTURE','furniture':'C / RESTAURANT FURNITURE','decorations':'D / DECOR & FIXTURES','rv':'E / COOKING RV'}
    for group,top,items in layout:
        d.line((gutter,top-12,W-gutter,top-12),fill='#433a2b',width=1)
        txt(gutter,top,headers[group],22,'#e3ac5a',True)
        for i,item in enumerate(items):
            x=gutter+(i%cols)*(card_w+gap)
            cy=top+42+(i//cols)*(card_h+gap)
            d.rounded_rectangle((x,cy,x+card_w,cy+card_h),radius=9,fill='#262720',outline='#514636')
            d.rounded_rectangle((x+8,cy+8,x+card_w-8,cy+111),radius=5,fill='#42433a' if group=='tiles' else '#8b8675')
            im=Image.open(PUBLIC/item['path']).convert('RGBA')
            if group=='tiles':
                im=im.resize((31,31),RESAMPLE)
                tiled=Image.new('RGBA',(93,93))
                for dx in range(0,93,31):
                    for dy in range(0,93,31):
                        tiled.paste(im,(dx,dy))
                im=tiled
            else:
                im.thumbnail((card_w-26,93),RESAMPLE)
            sheet.paste(im,(x+(card_w-im.width)//2,cy+8+(103-im.height)//2),im)
            label=item['id'].replace('-',' ').title()
            txt(x+10,cy+119,label,15,'#f4e3c8',True)
            ww,hh=item['displayCssPx']
            a,b=item['suggestedTileFootprint']
            txt(x+10,cy+140,f'{ww} × {hh} CSS px  /  {a} × {b} cells',11,'#c1ad92')
    txt(gutter,y+6,'Straight-on depth • upper-left light • independent DOM sprites',16,'#bca782')
    txt(gutter,y+31,'Sizes and footprints are proposed until checked against the current game.',14,'#a89a83')
    return sheet

def check():
    for a in MANIFEST:
        path=PUBLIC/a['path']
        im=Image.open(path)
        im.verify()
        im=Image.open(path)
        assert im.size == (a['width'],a['height'])
        assert list(im.size) == [v*S for v in a['displayCssPx']]
        if a['group']=='tiles':
            assert im.mode=='RGB',path
            arr=np.asarray(im)
            assert np.array_equal(arr[0],arr[-1]),path
            assert np.array_equal(arr[:,0],arr[:,-1]),path
        else:
            assert im.mode=='RGBA',path
            min_a,max_a=im.getchannel('A').getextrema()
            assert min_a==0 and max_a>0,path
        assert im.info.get('icc_profile'),path
    tile=lambda name:np.asarray(Image.open(ART/'tiles'/(name+'.png')))
    main=tile('cream-main')
    for name in ['cream-alternate','cream-worn']:
        alt=tile(name)
        assert np.array_equal(main[0],alt[0]) and np.array_equal(main[:,0],alt[:,0])
    for name,axis in [('interior-straight',1),('front-section',1),('side-section',0),
                      ('decorative-trim',1),('red-yellow-accent',1),('kitchen-partition',1),('exterior-boundary',1)]:
        arr=np.asarray(Image.open(ART/'walls'/(name+'.png')))
        assert np.array_equal(arr.take(0,axis),arr.take(-1,axis)),name
    rv_layers=[a for a in MANIFEST if a['group']=='rv']
    assert len({(a['width'],a['height']) for a in rv_layers})==1
    assert len({a['id'] for a in MANIFEST})==len(MANIFEST)
    print(f'Validated {len(MANIFEST)} PNGs and exact tile, cream-variant and repeatable wall edge joins.')

if __name__=='__main__':
    tiles()
    walls()
    furniture()
    decorations()
    rv_meta = rv()
    manifest = dict(schemaVersion=1,workingTileSizeCssPx=TILE,workingTileSizeVerified=False,
                    textureScale=S,assetBaseUrl='/assets/lobby/',assets=MANIFEST,rv=rv_meta)
    (ART/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    (ART/'rv'/'anchors.json').write_text(json.dumps(rv_meta,indent=2)+'\n',encoding='utf-8')
    check()
    save(contact_sheet(),ROOT/'preview'/'contact-sheet.png')
