import sys, os, importlib.util
sys.argv = [sys.argv[0], sys.argv[1], sys.argv[2]]
REPO, OUT = sys.argv[1], sys.argv[2]
spec = importlib.util.spec_from_file_location('mk', os.path.join(os.path.dirname(__file__), 'make.py'))
mk = importlib.util.module_from_spec(spec); spec.loader.exec_module(mk)
import cairosvg
d, upm, cap, xmin, xmax = mk.outline(f'{REPO}/web/public/fonts/InterTight-Regular.woff2', 'KWAMET', 0.30)
def word(x, base, caph, color):
    S = caph/cap
    return f'<g transform="translate({x - xmin*S:.2f} {base:.2f}) scale({S:.5f})" fill="{color}"><path d="{d}"/></g>', (xmax-xmin)*S
# Banner e-mail 1542x480, fond blanc
W,H = 1542,480; o=200; caph=84; gap=92
_, tw = word(0,0,caph,'#000')
x0 = (W-(o+gap+tw))/2
t,_ = word(x0+o+gap, H/2+caph/2, caph, '#000000')
s = mk.svg(W,H, mk.orb(x0,(H-o)/2,o)+t, '#ffffff')
cairosvg.svg2png(bytestring=s.encode(), write_to=f'{OUT}/banner-kwamet.png', output_width=W, output_height=H)
# OG 1200x630
W,H=1200,630; o=150; caph=44
_, tw = word(0,0,caph,'#000')
td, tupm, tcap, txmin, txmax = mk.outline(f'{REPO}/web/public/fonts/Inter-Regular.woff2', 'Porte mieux, achète moins.', 0)
fs=28; TS = fs/tupm; ttw=(txmax-txmin)*TS
top=(H-(o+48+caph+40+fs))/2
t,_ = word((W-tw)/2, top+o+48+caph, caph, '#000000')
tag = f'<g transform="translate({(W-ttw)/2 - txmin*TS:.2f} {top+o+48+caph+40+fs*0.75:.2f}) scale({TS:.5f})" fill="#5e5e5e"><path d="{td}"/></g>'
s = mk.svg(W,H, mk.orb((W-o)/2, top, o)+t+tag, '#ffffff')
cairosvg.svg2png(bytestring=s.encode(), write_to=f'{OUT}/opengraph-image.png', output_width=W, output_height=H)
# Site : lockup en currentColor, hauteur 28
o=28; caph=11.5; gap=12
_, tw = word(0,0,caph,'#000')
t,_ = word(o+gap, o/2+caph/2, caph, 'currentColor')
s = mk.svg(o+gap+tw, o, mk.orb(0,0,o)+t).replace('<svg ', f'<svg width="{o+gap+tw:.0f}" height="{o}" ',1).replace('id="kw-orbe"','id="kw-orbe-SITE"').replace('url(#kw-orbe)','url(#kw-orbe-SITE)')
open(f'{OUT}/site-lockup.svg','w').write(s)
print('ok')
