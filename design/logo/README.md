# Logo Kwamet : l'orbe de Kodi + le wordmark KWAMET (10/12/2026)

Le symbole est l'orbe de Kodi : une sphère lavande vers ciel avec son reflet,
la même que l'orbe au repos (`web/src/components/Orb.tsx`,
`mobile/src/ui/Orb.tsx`). Il ne change pas avec le nom. Le nom s'écrit
KWAMET en Inter Tight Regular, capitales espacées de 0,3 em (charte v2),
désormais vectorisé : les SVG ne dépendent d'aucune police installée.

## Fichiers

| Fichier | Usage |
|---|---|
| `kwamet-horizontal-clair.svg/.png` | Orbe + KWAMET côte à côte, texte noir, fond transparent |
| `kwamet-horizontal-sombre.svg/.png` | Idem, texte blanc sur fond noir |
| `kwamet-vertical-clair.svg/.png`, `kwamet-vertical-sombre.svg/.png` | Orbe au-dessus de KWAMET (réseaux, presse, écran de lancement) |
| `kwamet-wordmark-clair.svg/.png`, `kwamet-wordmark-sombre.svg/.png` | KWAMET seul |
| `orbe.svg`, `orbe-1024.png` | Le symbole seul, sur fond clair ou sombre |
| `icone-app.svg`, `icone-app-1024.png` | Icône d'app : orbe sur noir plein cadre, iOS arrondit lui-même |
| `source/make.py`, `source/assets.py` | Génèrent ces fichiers, la bannière e-mail, l'image de partage et le logo du site |

Les autres tailles (favicon, icônes Android, lancement, icônes web) ne
portent que l'orbe ; elles sont dans `web/public/icons/`, `web/src/app/` et
`mobile/assets/`. La bannière e-mail (`web/public/email/banner-kwamet.png`)
et l'image de partage (`web/src/app/opengraph-image.png`) sont générées par
`source/assets.py`. Le site (`site/index.html`) intègre le logo horizontal
en SVG, texte en `currentColor` pour suivre le mode clair ou sombre.

Dans le code de l'app : `web/src/components/Logo.tsx` (`Monogram`,
`Wordmark mark`), `web/src/app/icon.svg` (favicon), et
`mobile/src/ui/Logo.tsx` (`Monogram`, `BrandMark`). Ils composent KWAMET en
texte avec la même police et le même espacement.

Régénérer (depuis la racine du dépôt, avec `pip install fonttools brotli cairosvg`) :
`python3 design/logo/source/make.py . /tmp/logo && python3 design/logo/source/assets.py . /tmp/logo`

## Règles

- Le dégradé de l'orbe (lavande vers ciel) est celui du logo. Pas d'ombre
  ni de chrome. Le reflet blanc en haut à gauche est toujours présent.
- Le texte est noir `#000000` sur fond clair, blanc `#ffffff` sur fond sombre.
  Jamais en dégradé, jamais en couleur.
- Proportions du logo horizontal : orbe = 2,4 × la hauteur des capitales,
  espace entre orbe et texte = 1,1 × la hauteur des capitales.
- Zone de protection : un quart du diamètre de l'orbe tout autour.
- Taille minimale : 16 px pour l'orbe seule, 80 px de large pour le logo horizontal.

## Géométrie de l'orbe (viewBox 100 × 100)

Disque de rayon 50 centré en (50, 50). Dégradé radial, centre à 32 % / 28 %,
rayon 85 %, de `#b9adff` à `#9fd0ff`. Reflet : ellipse en (42, 21), rayons
20 et 13, blanc à 70 % d'opacité.
