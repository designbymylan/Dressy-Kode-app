import sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import cairosvg

REPO = sys.argv[1] if len(sys.argv)>1 else ''; OUT = sys.argv[2] if len(sys.argv)>2 else '/tmp'

def outline(fontfile, text, tracking_em):
    f = TTFont(fontfile)
    upm = f['head'].unitsPerEm
    cmap = f.getBestCmap(); gs = f.getGlyphSet(); hmtx = f['hmtx']
    cap = getattr(f['OS/2'], 'sCapHeight', 0) or 0.7*upm
    x = 0; d = []
    xmin = None; xmax = 0
    for i, ch in enumerate(text):
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        # flip y: font units y-up -> svg y-down, baseline at y=0
        tp = TransformPen(pen, (1, 0, 0, -1, x, 0))
        gs[g].draw(tp)
        d.append(pen.getCommands())
        bp = BoundsPen(gs); gs[g].draw(bp)
        if bp.bounds:
            if xmin is None: xmin = x + bp.bounds[0]
            xmax = x + bp.bounds[2]
        adv = hmtx[g][0]
        x += adv + (tracking_em*upm if i < len(text)-1 else 0)
    return ' '.join(d), upm, cap, xmin, xmax

ORB_DEFS = '<radialGradient id="kw-orbe" cx="32%" cy="28%" r="85%"><stop offset="0%" stop-color="#b9adff"/><stop offset="100%" stop-color="#9fd0ff"/></radialGradient>'
def orb(x, y, size):
    s = size/100
    return (f'<g transform="translate({x:.2f} {y:.2f}) scale({s:.5f})"><circle cx="50" cy="50" r="50" fill="url(#kw-orbe)"/>'
            f'<ellipse cx="42" cy="21" rx="20" ry="13" fill="#ffffff" fill-opacity="0.7"/></g>')

def svg(w, h, body, bg=None, title='Kwamet'):
    bgr = f'<rect width="{w:.0f}" height="{h:.0f}" fill="{bg}"/>' if bg else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" role="img" aria-label="{title}">'
            f'<title>{title}</title><defs>{ORB_DEFS}</defs>{bgr}{body}</svg>\n')

STYLES = {
  # charte v2 : Inter Tight 400, capitales espacées 0,3 em (app, OG, e-mail)
  'inter': dict(font=f'{REPO}/web/public/fonts/InterTight-Regular.woff2', text='KWAMET', track=0.30),
  # piste site : Gambarino, casse normale, -0,03 em
  'gambarino': dict(font=f'{REPO}/web/public/fonts/Gambarino-Regular.woff2', text='Kwamet', track=-0.03),
}

def build(style):
    st = STYLES[style]
    d, upm, cap, xmin, xmax = outline(st['font'], st['text'], st['track'])
    S = 100/cap            # cap height = 100 px
    tw = (xmax - xmin)*S
    def text(x, base, color):
        return (f'<g transform="translate({x - xmin*S:.2f} {base:.2f}) scale({S:.5f})" fill="{color}"><path d="{d}"/></g>')
    res = {}
    for mode, ink, bg in (('clair', '#000000', None), ('sombre', '#ffffff', '#000000')):
        # horizontal : orbe = 2,4 × hauteur de capitale, espace = 0,9 × hauteur d'orbe ... marge = 1/4 orbe
        o = 240; gap = (110 if style=='inter' else 80); m = o/4
        W = m + o + gap + tw + m; H = m + o + m
        base = m + o/2 + 50
        body = orb(m, m, o) + text(m + o + gap, base, ink)
        res[f'kwamet-horizontal-{mode}'] = svg(W, H, body, bg)
        # vertical
        o2 = 320; g2 = 90; m2 = o2/4
        W2 = max(tw, o2) + 2*m2; H2 = m2 + o2 + g2 + 100 + m2
        body = orb((W2-o2)/2, m2, o2) + text((W2-tw)/2, m2 + o2 + g2 + 100, ink)
        res[f'kwamet-vertical-{mode}'] = svg(W2, H2, body, bg)
        # wordmark seul
        m3 = 25
        res[f'kwamet-wordmark-{mode}'] = svg(tw + 2*m3, 100 + 2*m3, text(m3, m3+100, ink), bg)
    return res

if __name__ == "__main__":
  for style in STYLES:
    d = f"{OUT}/{style}"; os.makedirs(d, exist_ok=True)
    for name, s in build(style).items():
        open(f'{d}/{name}.svg', 'w').write(s)
        cairosvg.svg2png(bytestring=s.encode(), write_to=f'{d}/{name}.png', output_width=2000 if 'vertical' not in name else 1200)
  print('ok')
