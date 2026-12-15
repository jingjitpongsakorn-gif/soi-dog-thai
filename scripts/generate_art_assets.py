"""Draw the Soi Sunset marketplace art as polished, transparent PNG illustrations."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import math

ROOT = Path(__file__).resolve().parents[1] / "public"
S = 3
INK = (54, 25, 17, 255)
CREAM = (255, 239, 207, 255)
ORANGE = (245, 123, 48, 255)
GOLD = (255, 195, 76, 255)

def canvas(size=512, bg=(0, 0, 0, 0)):
    return Image.new("RGBA", (size*S, size*S), bg)

def xy(points):
    return [(int(x*S), int(y*S)) for x, y in points]

def font(size, bold=True):
    for path in ([r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\segoeuib.ttf"] if bold else [r"C:\Windows\Fonts\arial.ttf"]):
        try: return ImageFont.truetype(path, int(size*S))
        except OSError: pass
    return ImageFont.load_default()

def finish(im, size=512):
    im.thumbnail((size*S, size*S), Image.Resampling.LANCZOS)
    return im.resize((size, size), Image.Resampling.LANCZOS)

def ellipse(d, box, fill, outline=INK, width=7):
    d.ellipse(tuple(int(v*S) for v in box), fill=fill, outline=outline, width=width*S if outline else 1)

def poly(d, points, fill, outline=INK, width=7):
    p=xy(points); d.polygon(p, fill=fill)
    if outline: d.line(p+[p[0]], fill=outline, width=width*S, joint="curve")

def line(d, points, fill=INK, width=6):
    d.line(xy(points), fill=fill, width=width*S, joint="curve")

def text_center(d, y, text, size, fill, stroke=INK, sw=3, cx=256):
    f=font(size)
    bb=d.textbbox((0,0), text, font=f, stroke_width=sw*S)
    x=cx*S-(bb[2]-bb[0])//2
    d.text((x,y*S), text, font=f, fill=fill, stroke_width=sw*S, stroke_fill=stroke)

def dog_portrait(kind):
    im=canvas(); d=ImageDraw.Draw(im)
    # Warm sunset halo, framed by transparent corners.
    ellipse(d,(44,32,468,456),(255,183,94,255),None)
    ellipse(d,(74,65,438,430),(255,216,145,255),None)
    # tiny distant soi rooftops
    poly(d,[(72,330),(72,256),(117,216),(160,256),(160,330)],(190,86,47,255),None)
    poly(d,[(345,330),(345,245),(389,207),(438,250),(438,330)],(190,86,47,255),None)
    # Dog ears and silhouette; each breed keeps the same friendly face language.
    fur={"wind":(234,225,201,255),"bangkaew":(168,174,175,255),"fire":(193,70,36,255)}[kind]
    shade={"wind":(144,124,104,255),"bangkaew":(93,100,108,255),"fire":(102,39,27,255)}[kind]
    # ears
    if kind == "bangkaew":
        poly(d,[(145,191),(104,86),(191,119),(218,194)],shade)
        poly(d,[(367,191),(411,85),(322,120),(296,194)],shade)
        poly(d,[(148,174),(126,111),(188,143),(203,189)],(207,147,132,255),None)
        poly(d,[(364,174),(390,111),(327,143),(308,189)],(207,147,132,255),None)
    else:
        poly(d,[(148,193),(119,94),(220,131),(226,220)],shade)
        poly(d,[(364,193),(394,94),(291,131),(286,220)],shade)
        poly(d,[(155,177),(139,119),(205,145),(211,195)],(209,143,121,255),None)
        poly(d,[(357,177),(374,119),(306,145),(300,195)],(209,143,121,255),None)
    # cheeks and cranium
    ellipse(d,(123,112,389,394),fur,INK,9)
    if kind == "bangkaew":
        # thick cheek ruffs and snowy face blaze
        for side in (0,1):
            x=121 if side==0 else 348
            for j in range(4):
                ellipse(d,(x+(j*5 if side==0 else -j*5),230+j*25,x+45+(j*5 if side==0 else -j*5),283+j*25),fur,INK,4)
        poly(d,[(253,130),(226,202),(230,283),(256,327),(282,282),(285,200)],(238,234,219,255),None)
    elif kind == "fire":
        poly(d,[(167,223),(149,172),(190,194),(205,139),(235,183),(258,128),(280,182),(325,145),(320,206),(358,224)],(255,159,47,255),INK,5)
        # dark ember markings
        ellipse(d,(147,177,201,229),(105,45,26,255),None)
        ellipse(d,(313,177,365,229),(105,45,26,255),None)
    else:
        ellipse(d,(143,177,206,230),(190,167,140,255),None)
        ellipse(d,(306,177,369,230),(190,167,140,255),None)
    # muzzle, nose, expressive eyes
    ellipse(d,(170,239,342,338),(CREAM),None)
    ellipse(d,(184,222,226,270),(36,23,19,255),None)
    ellipse(d,(287,222,329,270),(36,23,19,255),None)
    ellipse(d,(193,230,205,242),(255,255,247,255),None)
    ellipse(d,(296,230,308,242),(255,255,247,255),None)
    ellipse(d,(226,274,286,315),(INK),None)
    line(d,[(256,311),(256,326),(240,335)],INK,5)
    line(d,[(256,326),(272,335)],INK,5)
    # collar and dangling bell
    collar={"wind":(53,147,197,255),"bangkaew":(54,119,95,255),"fire":(230,60,38,255)}[kind]
    poly(d,[(142,345),(370,345),(352,389),(256,407),(158,389)],collar,INK,7)
    line(d,[(155,354),(357,354)],GOLD,5)
    ellipse(d,(237,379,276,421),GOLD,INK,5)
    # breed-specific little sparkle
    if kind == "wind":
        for x,y in [(97,153),(415,189),(392,101)]:
            line(d,[(x-9,y),(x+9,y)],(255,255,236,255),4); line(d,[(x,y-9),(x,y+9)],(255,255,236,255),4)
    if kind == "fire":
        for x,y in [(105,132),(410,163),(389,95)]:
            poly(d,[(x,y-12),(x+7,y),(x,y+12),(x-7,y)],GOLD,None)
    # outlined nameplate
    label={"wind":"WIND","bangkaew":"BANGKAEW","fire":"FIRE DOG"}[kind]
    d.rounded_rectangle((72*S,443*S,440*S,498*S),radius=17*S,fill=(255,241,211,245),outline=INK,width=5*S)
    text_center(d,450,label,25,INK,sw=0)
    return finish(im)

def item_icon(item):
    im=canvas(); d=ImageDraw.Draw(im)
    # warm enamel token plate
    ellipse(d,(31,31,481,481),(255,190,103,255),INK,9)
    ellipse(d,(52,52,460,460),(255,225,166,255),None)
    if item == 10: # socks
        for x in (159,274):
            poly(d,[(x,117),(x+67,117),(x+67,278),(x+112,316),(x+112,362),(x+45,362),(x,324)],(244,245,239,255),INK,9)
            line(d,[(x+8,157),(x+59,157)],(61,151,205,255),13)
            line(d,[(x+8,185),(x+59,185)],(239,91,61,255),11)
            ellipse(d,(x+20,122,x+31,133),GOLD,None)
    elif item in (11,12):
        col=(231,67,48,255) if item==11 else (68,190,224,255)
        # U-shaped collar band
        d.arc((111*S,92*S,401*S,395*S),5,175,fill=INK,width=104*S)
        d.arc((118*S,99*S,394*S,388*S),5,175,fill=col,width=78*S)
        d.arc((124*S,105*S,388*S,382*S),5,175,fill=GOLD if item==11 else (220,251,255,255),width=8*S)
        if item==11:
            for x,y,r in [(155,157,18),(199,124,15),(335,142,19),(366,197,14)]:
                poly(d,[(x,y+r),(x-r//2,y),(x,y-r),(x+r//2,y)],(255,169,48,255),INK,3)
        else:
            for x,y in [(166,165),(348,160),(254,118)]:
                line(d,[(x,y-13),(x,y+13)],(255,255,255,255),5); line(d,[(x-11,y),(x+11,y)],(255,255,255,255),5)
        ellipse(d,(218,328,294,418),GOLD if item==11 else (231,252,255,255),INK,7)
        ellipse(d,(238,349,274,387),col,None)
    elif item==13: # rugged vest
        poly(d,[(151,111),(229,141),(257,188),(285,141),(361,111),(414,185),(368,232),(356,385),(156,385),(145,232),(98,185)],(143,82,42,255),INK,10)
        poly(d,[(229,141),(257,190),(285,141),(315,171),(294,228),(220,228),(199,171)],(234,166,102,255),INK,6)
        line(d,[(166,262),(347,262)],(85,47,32,255),7)
        for x in (183,329): ellipse(d,(x-9,286,x+9,304),GOLD,INK,3)
        poly(d,[(226,287),(288,287),(301,340),(213,340)],(79,114,69,255),INK,5)
    elif item==14: # gold bell
        ellipse(d,(205,114,307,216),(255,224,113,255),INK,8)
        poly(d,[(221,193),(291,193),(351,331),(329,368),(183,368),(161,331)],(255,190,48,255),INK,9)
        ellipse(d,(181,343,332,385),(240,143,30,255),INK,6)
        line(d,[(221,215),(206,301)],(255,232,143,255),11)
        ellipse(d,(238,362,274,414),(169,89,26,255),INK,6)
    elif item==20: # bone ticket
        # diagonal bone with chunky ends
        poly(d,[(135,351),(170,315),(214,272),(298,188),(337,147)],(250,242,214,255),INK,18)
        for x,y in [(129,346),(164,308),(302,193),(341,153)]:
            ellipse(d,(x-36,y-36,x+36,y+36),(250,242,214,255),INK,8)
        line(d,[(197,293),(279,210)],(255,255,246,255),10)
        ellipse(d,(360,358,407,405),GOLD,INK,5)
        text_center(d,366,"1",26,INK,sw=0,cx=384)
    # soft lower caption
    captions={10:"RUN SPEED",11:"FIRE",12:"ICE",13:"MUD ARMOR",14:"GOLD BELL",20:"RANK TICKET"}
    d.rounded_rectangle((88*S,425*S,424*S,483*S),radius=15*S,fill=(255,244,218,248),outline=INK,width=4*S)
    text_center(d,437,captions[item],20,INK,sw=0)
    return finish(im)

def logo():
    im=canvas(); d=ImageDraw.Draw(im)
    ellipse(d,(22,20,490,490),(255,172,85,255),INK,12)
    ellipse(d,(56,51,456,451),(255,207,126,255),None)
    # sunset skyline and little street
    poly(d,[(58,310),(58,257),(104,219),(154,257),(154,323)],(185,76,43,255),INK,5)
    poly(d,[(355,320),(355,240),(406,199),(451,243),(451,320)],(185,76,43,255),INK,5)
    # simple mascot head
    poly(d,[(157,183),(131,111),(218,146),(256,122),(294,146),(381,111),(355,190),(369,245),(348,298),(256,327),(164,298),(143,245)],(208,132,75,255),INK,8)
    ellipse(d,(193,214,226,247),INK,None); ellipse(d,(286,214,319,247),INK,None)
    ellipse(d,(242,246,270,267),INK,None)
    line(d,[(256,266),(256,282),(242,288)],INK,4);line(d,[(256,282),(270,288)],INK,4)
    d.rounded_rectangle((46*S,333*S,466*S,430*S),radius=25*S,fill=(255,241,210,255),outline=INK,width=7*S)
    text_center(d,343,"SOI SUNSET",39,(178,68,38,255),sw=2)
    text_center(d,392,"LAST DOG STANDING",17,INK,sw=0)
    for x,y in [(95,126),(418,133),(405,319)]:
        line(d,[(x-8,y),(x+8,y)],(255,255,238,255),4);line(d,[(x,y-8),(x,y+8)],(255,255,238,255),4)
    return finish(im)

def app_icon():
    im=canvas(); d=ImageDraw.Draw(im)
    d.rounded_rectangle((25*S,25*S,487*S,487*S),radius=102*S,fill=(241,119,48,255),outline=INK,width=10*S)
    ellipse(d,(69,73,443,447),(255,199,115,255),INK,6)
    ellipse(d,(123,116,389,387),(181,111,69,255),INK,8)
    poly(d,[(164,189),(140,112),(224,151),(288,151),(372,112),(347,194),(361,252),(342,307),(256,339),(170,307),(151,252)],(244,220,180,255),INK,8)
    ellipse(d,(195,218,229,251),INK,None);ellipse(d,(283,218,317,251),INK,None)
    ellipse(d,(239,252,273,275),INK,None)
    line(d,[(256,274),(256,288),(242,295)],INK,4);line(d,[(256,288),(270,295)],INK,4)
    poly(d,[(164,322),(348,322),(329,361),(256,379),(183,361)],(204,43,36,255),INK,6)
    ellipse(d,(239,352,273,389),GOLD,INK,4)
    return finish(im)

def soi_token():
    im=canvas();d=ImageDraw.Draw(im)
    ellipse(d,(20,20,492,492),(255,195,71,255),INK,13)
    ellipse(d,(48,48,464,464),(232,122,47,255),INK,6)
    ellipse(d,(80,80,432,432),(255,209,105,255),None)
    # graphic paw print
    ellipse(d,(168,197,344,361),(176,72,40,255),INK,7)
    for x,y,w in [(160,162,66),(223,125,72),(291,136,69),(352,169,62)]:
        ellipse(d,(x-w//2,y-w//2,x+w//2,y+w//2),(176,72,40,255),INK,5)
    d.rounded_rectangle((133*S,361*S,379*S,435*S),radius=19*S,fill=(255,242,210,255),outline=INK,width=6*S)
    text_center(d,369,"$SOI",47,(173,62,34,255),sw=2)
    return finish(im)

def cover():
    W,H=1920,1080
    im=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
    # broad illustrated scene, softly rounded perimeter
    d.rounded_rectangle((22,22,W-22,H-22),radius=70,fill=(255,175,88,255),outline=INK,width=26)
    d.rectangle((42,470,W-42,815),fill=(247,144,79,255))
    # glowing sun and dusk sky
    d.ellipse((1230,90,1840,700),fill=(255,222,142,255),outline=(205,92,47,255),width=13)
    # Bangkok shop houses
    for x,w,h,c in [(35,300,390,(182,77,49,255)),(330,290,460,(216,104,54,255)),(620,260,350,(163,66,48,255)),(1330,260,390,(184,75,47,255)),(1590,290,470,(150,61,42,255))]:
        d.rectangle((x,250-h+390,x+w,525),fill=c,outline=INK,width=15)
        d.polygon([(x-20,250-h+390),(x+w//2,190-h+390),(x+w+20,250-h+390)],fill=(94,48,38,255),outline=INK)
        for wx in range(x+45,x+w-25,95):
            d.rounded_rectangle((wx,306,wx+54,395),radius=10,fill=(255,218,150,255),outline=INK,width=8)
        d.rectangle((x+25,432,x+w-25,470),fill=(255,207,116,255),outline=INK,width=7)
    # street foreground and lane marks
    d.rectangle((42,815,W-42,1038),fill=(126,67,51,255))
    for x in range(200,1780,360): d.rounded_rectangle((x,911,x+166,932),radius=9,fill=(255,209,122,255))
    # three running dogs, stylized side-view silhouettes with colorful bandanas
    def mini_dog(cx,cy,scale,coat,band):
        def scbox(b): return tuple(int(v*scale) for v in b)
        # shadow
        d.ellipse((cx-160*scale,cy+72*scale,cx+155*scale,cy+118*scale),fill=(70,37,31,120))
        # tail, body, head, ears
        d.arc((cx-174*scale,cy-58*scale,cx-78*scale,cy+30*scale),150,350,fill=INK,width=int(17*scale))
        d.ellipse((cx-117*scale,cy-38*scale,cx+84*scale,cy+67*scale),fill=coat,outline=INK,width=int(12*scale))
        d.ellipse((cx+38*scale,cy-108*scale,cx+148*scale,cy+16*scale),fill=coat,outline=INK,width=int(12*scale))
        d.polygon([(cx+48*scale,cy-90*scale),(cx+57*scale,cy-159*scale),(cx+96*scale,cy-108*scale)],fill=coat,outline=INK)
        d.polygon([(cx+111*scale,cy-92*scale),(cx+153*scale,cy-143*scale),(cx+145*scale,cy-57*scale)],fill=coat,outline=INK)
        # muzzle and eye
        d.ellipse((cx+100*scale,cy-57*scale,cx+157*scale,cy-17*scale),fill=CREAM,outline=INK,width=int(7*scale))
        d.ellipse((cx+92*scale,cy-82*scale,cx+107*scale,cy-67*scale),fill=INK)
        # running legs
        for lx,dy in [(-73,65),(-20,65),(42,62),(85,62)]:
            d.line((cx+lx*scale,cy+35*scale,cx+(lx+(-20 if lx%2 else 19))*scale,cy+107*scale+dy*scale*.25),fill=INK,width=int(20*scale))
            d.line((cx+lx*scale,cy+35*scale,cx+(lx+(-20 if lx%2 else 19))*scale,cy+107*scale+dy*scale*.25),fill=coat,width=int(11*scale))
        d.polygon([(cx+38*scale,cy+17*scale),(cx+128*scale,cy+17*scale),(cx+110*scale,cy+43*scale),(cx+46*scale,cy+40*scale)],fill=band,outline=INK)
        d.ellipse((cx+79*scale,cy+35*scale,cx+100*scale,cy+58*scale),fill=GOLD,outline=INK,width=max(2,int(4*scale)))
    mini_dog(470,756,1.35,(235,223,200,255),(48,136,192,255))
    mini_dog(960,742,1.48,(155,161,162,255),(43,122,91,255))
    mini_dog(1450,753,1.35,(189,71,39,255),(228,57,34,255))
    # title plaque
    d.rounded_rectangle((145,64,1070,278),radius=43,fill=(255,239,204,250),outline=INK,width=15)
    d.text((198,86),"SOI SUNSET",font=ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf",91),fill=(183,65,37,255),stroke_width=4,stroke_fill=INK)
    d.text((207,186),"LAST DOG STANDING",font=ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf",39),fill=INK)
    # warm running sparkles
    for x,y in [(1144,169),(1198,260),(1770,690),(275,710)]:
        d.line((x-20,y,x+20,y),fill=(255,255,228,255),width=10);d.line((x,y-20,x,y+20),fill=(255,255,228,255),width=10)
    return im

ROOT.mkdir(parents=True,exist_ok=True)
for kind, ident in [("wind",1),("bangkaew",2),("fire",3)]:
    dog_portrait(kind).save(ROOT/f"{ident}.png",optimize=True)
for item in (10,11,12,13,14,20):
    item_icon(item).save(ROOT/f"{item}.png",optimize=True)
logo().save(ROOT/"logo.png",optimize=True)
app_icon().save(ROOT/"icon.png",optimize=True)
soi_token().save(ROOT/"soi.png",optimize=True)
cover().save(ROOT/"cover.png",optimize=True)
print(f"Wrote 13 PNG illustrations to {ROOT}")
