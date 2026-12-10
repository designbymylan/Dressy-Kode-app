# Logo Kwamet : l'orbe de Kodi + Kwamet en Gambarino (10/12/2026)

Le symbole est l'orbe de Kodi : une sphère lavande vers ciel avec son reflet,
la même que l'orbe au repos (`web/src/components/Orb.tsx`,
`mobile/src/ui/Orb.tsx`). Il ne change pas avec le nom. Le nom s'écrit
**Kwamet en Gambarino** Regular, casse normale, interlettrage −0,03 em (le
style du site vitrine). Dans les fichiers ci-dessous, il est vectorisé : ils
ne dépendent d'aucune police installée.

## Fichiers

| Fichier | Usage |
|---|---|
| `kwamet-horizontal-clair.svg/.png` | Orbe + Kwamet côte à côte, texte noir, fond transparent |
| `kwamet-horizontal-sombre.svg/.png` | Idem, texte blanc sur fond noir |
| `kwamet-vertical-clair.svg/.png`, `kwamet-vertical-sombre.svg/.png` | Orbe au-dessus du nom (réseaux, presse, écran de lancement) |
| `kwamet-wordmark-clair.svg/.png`, `kwamet-wordmark-sombre.svg/.png` | Le nom seul |
| `orbe.svg`, `orbe-1024.png` | Le symbole seul, sur fond clair ou sombre |
| `icone-app.svg`, `icone-app-1024.png` | Icône d'app : orbe sur noir plein cadre, iOS arrondit lui-même |
| `source/make.py` | Génère ces variantes, la bannière e-mail et l'image de partage |

Les autres tailles (favicon, icônes Android, lancement, icônes web) ne
portent que l'orbe ; elles sont dans `web/public/icons/`, `web/src/app/` et
`mobile/assets/`. La bannière e-mail (`web/public/email/banner-kwamet.png`)
et l'image de partage (`web/src/app/opengraph-image.png`) sortent de
`source/make.py`.

Régénérer (depuis la racine, avec `pip install fonttools brotli cairosvg`) :
`python3 design/logo/source/make.py . /tmp/logo`, puis copier les fichiers.

Dans le code : `web/src/components/Logo.tsx` (`Monogram`, `Wordmark mark`),
la classe `.brand` de `globals.css`, `web/src/app/icon.svg` (favicon), et
`mobile/src/ui/Logo.tsx` (`Monogram`, `BrandMark`) avec `type.brand`
(`mobile/src/theme/tokens.ts`). Le nom y est écrit en texte, en Gambarino
(`web/public/fonts/`, `mobile/assets/fonts/`).

## Règles

- Le dégradé de l'orbe (lavande vers ciel) est celui du logo. Pas d'ombre
  ni de chrome. Le reflet blanc en haut à gauche est toujours présent.
- Le nom est noir `#000000` sur fond clair, blanc `#ffffff` sur fond sombre.
  Jamais en dégradé, jamais en couleur, jamais en capitales.
- Proportions du logo horizontal : orbe = 1,05 × la taille du texte,
  espace orbe-nom = 0,4 × la taille du texte.
- Zone de protection : un quart du diamètre de l'orbe tout autour.
- Taille minimale : 16 px pour l'orbe seule, 18 px de texte pour le nom.
- Gambarino ne sert qu'au nom, jamais à du texte de l'interface.

## Licence de Gambarino

Indian Type Foundry, licence ITF FFL (`web/public/fonts/FFL-Gambarino.txt`) :
usage commercial gratuit, logo et marque permis (déposables), police
intégrée au site et à l'app permise. Interdit : modifier le fichier, le
sous-ensembler ou le convertir de format (d'où la copie telle quelle du TTF
officiel dans l'app), et le redistribuer.

## Géométrie de l'orbe (viewBox 100 × 100)

Disque de rayon 50 centré en (50, 50). Dégradé radial, centre à 32 % / 28 %,
rayon 85 %, de `#b9adff` à `#9fd0ff`. Reflet : ellipse en (42, 21), rayons
20 et 13, blanc à 70 % d'opacité.
