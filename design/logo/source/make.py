"""Logo Kwamet : l'orbe de Kodi et le nom en Gambarino, vectorisé.

python3 make.py <racine du dépôt> <dossier de sortie>
Écrit les variantes du logo, la bannière e-mail et l'image de partage.
Dépendances : fonttools, brotli, cairosvg.
"""
import sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import cairosvg

REPO, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
GAMBARINO = f'{REPO}/web/public/fonts/Gambarino-Regular.woff2'
INTER = f'{REPO}/web/public/fonts/Inter-Regular.woff2'
TRACK = -0.03  # interlettrage du site, en em

def outline(fontfile, text, tracking_em=0.0):
    """Le texte en un seul tracé SVG, ligne de base à y = 0, en unités de la police."""
    f = TTFont(fontfile)
    upm = f['head'].unitsPerEm
    cmap = f.getBestCmap(); gs = f.getGlyphSet(); hmtx = f['hmtx']
    kern = {}
    x = 0; parts = []; xmin = None; xmax = 0
    for i, ch in enumerate(text):
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
        parts.append(pen.getCommands())
        bp = BoundsPen(gs); gs[g].draw(bp)
        if bp.bounds:
            if xmin is None: xmin = x + bp.bounds[0]
            xmax = x + bp.bounds[2]
        x += hmtx[g][0] + (tracking_em * upm if i < len(text) - 1 else 0)
    return dict(d=' '.join(parts), upm=upm, xmin=xmin, xmax=xmax)

W_ = outline(GAMBARINO, 'Kwamet', TRACK)

def word(x, base, em, color):
    """Le mot à la taille `em` (px), posé à gauche en x, ligne de base en `base`."""
    s = em / W_['upm']
    g = f'<g transform="translate({x - W_["xmin"] * s:.2f} {base:.2f}) scale({s:.5f})" fill="{color}"><path d="{W_["d"]}"/></g>'
    return g, (W_['xmax'] - W_['xmin']) * s

DEFS = ('<radialGradient id="kw-orbe" cx="32%" cy="28%" r="85%"><stop offset="0%" stop-color="#b9adff"/>'
        '<stop offset="100%" stop-color="#9fd0ff"/></radialGradient>')
def orb(x, y, size):
    return (f'<g transform="translate({x:.2f} {y:.2f}) scale({size / 100:.5f})"><circle cx="50" cy="50" r="50" fill="url(#kw-orbe)"/>'
            f'<ellipse cx="42" cy="21" rx="20" ry="13" fill="#ffffff" fill-opacity="0.7"/></g>')
def svg(w, h, body, bg=None):
    bgr = f'<rect width="{w:.0f}" height="{h:.0f}" fill="{bg}"/>' if bg else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" role="img" aria-label="Kwamet">'
            f'<title>Kwamet</title><defs>{DEFS}</defs>{bgr}{body}</svg>\n')
def png(s, path, w, h=None):
    cairosvg.svg2png(bytestring=s.encode(), write_to=path, output_width=w, **({'output_height': h} if h else {}))

# Proportions (en em du mot) : orbe 1,05 em, espace 0,4 em ; le mot centré sur l'orbe
# (hauteur d'x de Gambarino au milieu : ligne de base à 0,5 orbe + 0,24 em).
ORB, GAP, MID = 1.05, 0.40, 0.24

def horizontal(em, ink, bg, margin=None):
    o = ORB * em; g = GAP * em
    t, tw = word(0, 0, em, ink)
    m = o / 4 if margin is None else margin
    W = m + o + g + tw + m; H = m + o + m
    t, _ = word(m + o + g, m + o / 2 + MID * em, em, ink)
    return svg(W, H, orb(m, m, o) + t, bg)

def vertical(em, ink, bg):
    o = 2.0 * em; gap = 0.35 * em
    _, tw = word(0, 0, em, ink)
    m = o / 4
    W = max(tw, o) + 2 * m; H = m + o + gap + 0.72 * em + m
    t, _ = word((W - tw) / 2, m + o + gap + 0.72 * em, em, ink)
    return svg(W, H, orb((W - o) / 2, m, o) + t, bg)

def wordmark(em, ink, bg):
    _, tw = word(0, 0, em, ink)
    m = 0.25 * em
    t, _ = word(m, m + 0.75 * em, em, ink)
    return svg(tw + 2 * m, 0.75 * em + 0.25 * em + 2 * m, t, bg)

for mode, ink, bg in (('clair', '#000000', None), ('sombre', '#ffffff', '#000000')):
    for name, fn, w in (('horizontal', horizontal, 2000), ('vertical', vertical, 1200), ('wordmark', wordmark, 2000)):
        s = fn(200, ink, bg)
        open(f'{OUT}/kwamet-{name}-{mode}.svg', 'w').write(s)
        png(s, f'{OUT}/kwamet-{name}-{mode}.png', w)

# Bannière e-mail, 1542 × 480, fond blanc
W, H = 1542, 480; em = 150
o = ORB * em; g = GAP * em; _, tw = word(0, 0, em, '#000')
x0 = (W - (o + g + tw)) / 2; y0 = (H - o) / 2
t, _ = word(x0 + o + g, y0 + o / 2 + MID * em, em, '#000000')
png(svg(W, H, orb(x0, y0, o) + t, '#ffffff'), f'{OUT}/banner-kwamet.png', W, H)

# Image de partage, 1200 × 630 : l'orbe, le mot, la promesse en Inter
W, H = 1200, 630; em = 84; o = 150
_, tw = word(0, 0, em, '#000')
tag = outline(INTER, 'Porte mieux, achète moins.'); fs = 28; ts = fs / tag['upm']; ttw = (tag['xmax'] - tag['xmin']) * ts
top = (H - (o + 34 + 0.72 * em + 34 + fs)) / 2
base = top + o + 34 + 0.72 * em
t, _ = word((W - tw) / 2, base, em, '#000000')
tg = f'<g transform="translate({(W - ttw) / 2 - tag["xmin"] * ts:.2f} {base + 34 + fs * 0.75:.2f}) scale({ts:.5f})" fill="#5e5e5e"><path d="{tag["d"]}"/></g>'
png(svg(W, H, orb((W - o) / 2, top, o) + t + tg, '#ffffff'), f'{OUT}/opengraph-image.png', W, H)
print('ok')
