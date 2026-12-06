/**
 * La politique de confidentialité et les conditions générales (07/11), une
 * seule source : mobile/src/data/legal.ts. Ce script en tire les copies, pour
 * qu'elles ne s'écartent jamais :
 *
 *   docs/rgpd/politique-de-confidentialite.md   (à lire, à joindre)
 *   docs/rgpd/conditions-generales.md           (à lire, à faire relire)
 *   web/src/lib/politique.ts                    (les pages /confidentialite et /conditions, les avis de changement)
 *   site/conditions.html, site/confidentialite.html   (les mêmes pages sur le site vitrine)
 *
 *   node tools/politique.mjs           écrit les deux copies
 *   node tools/politique.mjs --check   vérifie qu'elles sont à jour (code 1 sinon)
 *
 * Node 22 lit le TypeScript de legal.ts tel quel (types retirés à la volée).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// legal.ts est dans un paquet sans « type » : Node le relit en module, sans que ce soit une erreur.
process.removeAllListeners('warning');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Une URL file:// et non un chemin : sous Windows, import() refuse « C:\… ».
const { EDITEUR, POLITIQUE, POLITIQUE_VERSION, CONDITIONS, CONDITIONS_VERSION, HEBERGEURS, AVIS } = await import(pathToFileURL(path.join(root, 'mobile/src/data/legal.ts')).href);

const editeur = [EDITEUR.nom, EDITEUR.forme, EDITEUR.adresse, EDITEUR.siren && `SIREN ${EDITEUR.siren}`].filter(Boolean).join(' · ');
const contact = EDITEUR.contact ?? 'L’adresse de contact sera indiquée ici avant la sortie de l’app.';

const section = (s) => [
  `## ${s.titre}`,
  '',
  ...(s.texte ?? []).flatMap((p) => [p, '']),
  ...(s.liste ?? []).map((x) => `- **${x.titre}.** ${x.texte}`),
  ...(s.liste?.length ? [''] : []),
];

const mentions = [
  '## Mentions légales',
  '',
  editeur,
  '',
  ...(EDITEUR.directeur ? [`Directeur de la publication : ${EDITEUR.directeur}.`, ''] : []),
  ...HEBERGEURS.flatMap((h) => [h, '']),
  ...(EDITEUR.mediateur ? [`Médiateur de la consommation : ${EDITEUR.mediateur}.`, ''] : ['Le médiateur de la consommation sera indiqué ici avant la sortie de l’app.', '']),
  contact,
  '',
];

const cg = [
  '# Conditions générales de Dresskode',
  '',
  `_${CONDITIONS_VERSION}. Texte tiré de \`mobile/src/data/legal.ts\` par \`tools/politique.mjs\` : ne pas modifier ici. Rédigé pendant l'audit du 07/11 : à faire relire par un professionnel du droit avant la sortie._`,
  '',
  ...CONDITIONS.flatMap(section),
  ...mentions,
].join('\n');

const md = [
  '# Politique de confidentialité de Dresskode',
  '',
  `_${POLITIQUE_VERSION}. Texte tiré de \`mobile/src/data/legal.ts\` par \`tools/politique.mjs\` : ne pas modifier ici._`,
  '',
  ...POLITIQUE.flatMap((s) => [
    `## ${s.titre}`,
    '',
    ...(s.texte ?? []).flatMap((p) => [p, '']),
    ...(s.liste ?? []).map((x) => `- **${x.titre}.** ${x.texte}`),
    ...(s.liste?.length ? [''] : []),
  ]),
  '## Éditeur et contact',
  '',
  editeur,
  '',
  contact,
  '',
].join('\n');

const ts = [
  '/**',
  ' * La politique de confidentialité, copiée de mobile/src/data/legal.ts par',
  ' * tools/politique.mjs. Ne pas modifier ici : changer legal.ts, puis relancer',
  ' * `node tools/politique.mjs`.',
  ' */',
  '',
  'export type Section = { titre: string; texte?: string[]; liste?: { titre: string; texte: string }[] };',
  '',
  `export const POLITIQUE_VERSION = ${JSON.stringify(POLITIQUE_VERSION)};`,
  '',
  `export const EDITEUR: { nom: string; forme: string | null; adresse: string | null; siren: string | null; contact: string | null; directeur: string | null; mediateur: string | null } = ${JSON.stringify(EDITEUR, null, 2)};`,
  '',
  `export const POLITIQUE: Section[] = ${JSON.stringify(POLITIQUE, null, 2)};`,
  '',
  `export const CONDITIONS_VERSION = ${JSON.stringify(CONDITIONS_VERSION)};`,
  '',
  `export const HEBERGEURS: string[] = ${JSON.stringify(HEBERGEURS, null, 2)};`,
  '',
  `export const CONDITIONS: Section[] = ${JSON.stringify(CONDITIONS, null, 2)};`,
  '',
  '/** Les avis de changement, le plus récent en tête (lib/avis.ts dit lequel montrer). */',
  "export type Avis = { id: string; doc: 'politique' | 'conditions'; publie: string; effet: string; titre: string; texte: string };",
  '',
  `export const AVIS: Avis[] = ${JSON.stringify(AVIS, null, 2)};`,
  '',
].join('\n');

// Le site vitrine (site/, dresskode.online) a ses propres pages légales depuis le 05/12 :
// aucun lien du site ne mène plus à l'app. Même texte, même ordre que /conditions et
// /confidentialite de l'app web ; les sources des données viennent de web/src/lib/sources.ts.
const { SOURCES } = await import(pathToFileURL(path.join(root, 'web/src/lib/sources.ts')).href);
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const contactHtml = `<p${EDITEUR.contact ? '' : ' class="muted"'}>${esc(contact)}</p>`;
const pageSite = ({ titre, chemin, sur, h1, accent, version, sections, fin }) => {
  const [bref, ...rest] = sections;
  const cartes = (bref.liste ?? []).map((x) => `<div class="bref"><p class="b">${esc(x.titre)}</p><p class="small muted">${esc(x.texte)}</p></div>`).join('\n      ');
  const corps = rest.map((s) => [
    `<section class="card">`,
    `<h2 class="lab">${esc(s.titre)}</h2>`,
    ...(s.texte ?? []).map((p) => `<p>${esc(p)}</p>`),
    ...(s.liste ?? []).map((x) => `<div class="item"><p class="b">${esc(x.titre)}</p><p class="small muted">${esc(x.texte)}</p></div>`),
    `</section>`,
  ].join('\n        ')).join('\n      ');
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#EAF0F4" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<meta name="description" content="${esc(titre)} de Dresskode, l'app de dressing virtuel et de styliste IA.">
<link rel="canonical" href="https://dresskode.online/${chemin}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/svg+xml" href="/assets/img/orbe.svg">
<link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">
<title>${esc(titre)} · Dresskode</title>
<!-- Page écrite par tools/politique.mjs à partir de mobile/src/data/legal.ts : ne pas modifier ici. -->
<style>
@font-face{font-family:'Gambarino';src:url('assets/fonts/Gambarino-Regular.woff2') format('woff2');font-weight:400;font-display:swap}
@font-face{font-family:'Satoshi';src:url('assets/fonts/Satoshi-Regular.woff2') format('woff2');font-weight:400;font-display:swap}
@font-face{font-family:'Satoshi';src:url('assets/fonts/Satoshi-Medium.woff2') format('woff2');font-weight:500;font-display:swap}
@font-face{font-family:'Satoshi';src:url('assets/fonts/Satoshi-Bold.woff2') format('woff2');font-weight:700;font-display:swap}
:root{--desk:#EAF0F4;--ground:#FFFFFF;--tile:#F3F3F3;--line:#E9E9E9;--ink:#000000;--muted:#5E5E5E;--hi:#2B5F86;
  --display:'Gambarino',Georgia,'Times New Roman',serif;--body:'Satoshi',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}
@media (prefers-color-scheme: dark){:root{--desk:#000000;--ground:#111113;--tile:#1A1A1C;--line:#2A2A2A;--ink:#FFFFFF;--muted:#A6A6A6;--hi:#C4DAE8;color-scheme:dark}}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--desk);color:var(--ink);font:400 16px/1.55 var(--body);-webkit-font-smoothing:antialiased}
h1,h2{margin:0;font-weight:400} p{margin:0} a{color:inherit}
:focus-visible{outline:2px solid var(--ink);outline-offset:3px;border-radius:8px}
.sheet{background:var(--ground);border-radius:clamp(26px,3.4vw,46px);margin:clamp(8px,1.4vw,20px) auto;width:calc(100% - 2*clamp(8px,1.4vw,20px));max-width:1480px}
.wrap{max-width:760px;margin-inline:auto;padding:clamp(20px,4vw,48px) max(20px,env(safe-area-inset-left,0px)) clamp(40px,6vw,80px)}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:clamp(28px,5vw,56px)}
.logo{display:inline-flex;align-items:center;gap:9px;font-family:var(--display);font-size:24px;letter-spacing:-.03em;line-height:1;text-decoration:none}
.mark{width:24px;height:24px;border-radius:999px;background:radial-gradient(circle at 32% 28%,#b9adff,#9fd0ff 85%)}
.back{display:inline-flex;align-items:center;min-height:44px;font-size:14px;font-weight:500;color:var(--muted);text-decoration:none} .back:hover{color:var(--ink)}
.lab{font:500 11px/1.2 var(--body);letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
h1{font-family:var(--display);font-size:clamp(2.2rem,5vw,3.4rem);letter-spacing:-.025em;line-height:1.05;margin:10px 0 8px}
h1 em{font-style:normal;color:var(--hi)}
.small{font-size:14px} .muted{color:var(--muted)} .b{font-weight:700}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:24px 0 14px}
.bref{background:var(--tile);border-radius:22px;padding:14px;display:flex;flex-direction:column;gap:6px}
.card{background:var(--tile);border-radius:28px;padding:clamp(18px,3vw,26px);display:flex;flex-direction:column;gap:10px;margin-top:14px}
.card h2.lab{color:var(--ink)}
.item{display:flex;flex-direction:column;gap:3px} .item+.item{padding-top:10px;border-top:1px solid var(--line)}
.foot{margin-top:32px;padding-top:22px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 24px;font-size:13px;color:var(--muted)}
.foot span:last-child{display:flex;gap:18px} .foot a{text-decoration:none} .foot a:hover{color:var(--ink)}
@media (max-width:520px){.grid{grid-template-columns:1fr}}
</style>
</head>
<body>
<div class="sheet">
  <main class="wrap">
    <div class="top">
      <a class="logo" href="/"><span class="mark" aria-hidden="true"></span>Dresskode</a>
      <a class="back" href="/">Retour au site</a>
    </div>
    <header>
      <p class="lab">${esc(sur)}</p>
      <h1>${esc(h1)} <em>${esc(accent)}</em>.</h1>
      <p class="small muted">${esc(version)}</p>
    </header>
    <div class="grid">
      ${cartes}
    </div>
      ${corps}
      ${fin}
    <div class="foot"><span>© 2026 Dresskode. Porte mieux ce que tu as.</span><span><a href="conditions.html">Conditions et mentions légales</a><a href="confidentialite.html">Confidentialité</a></span></div>
  </main>
</div>
</body>
</html>
`;
};

const conditionsSite = pageSite({
  chemin: 'conditions',
  titre: 'Conditions générales', sur: 'Conditions générales', h1: 'Ce qui nous lie,', accent: 'simplement', version: CONDITIONS_VERSION,
  sections: CONDITIONS,
  fin: [
    '<section class="card">',
    '<h2 class="lab">Mentions légales</h2>',
    `<p>${esc(editeur)}</p>`,
    ...(EDITEUR.directeur ? [`<p class="small">Directeur de la publication : ${esc(EDITEUR.directeur)}</p>`] : []),
    ...HEBERGEURS.map((h) => `<p class="small muted">${esc(h)}</p>`),
    EDITEUR.mediateur ? `<p class="small">Médiateur de la consommation : ${esc(EDITEUR.mediateur)}</p>` : '<p class="small muted">Le médiateur de la consommation sera indiqué ici avant la sortie de l’app.</p>',
    contactHtml,
    '<p class="small"><a href="confidentialite.html">Politique de confidentialité</a></p>',
    '</section>',
  ].join('\n        '),
});

const confidentialiteSite = pageSite({
  chemin: 'confidentialite',
  titre: 'Politique de confidentialité', sur: 'Politique de confidentialité', h1: 'Tes données,', accent: 'en clair', version: POLITIQUE_VERSION,
  sections: POLITIQUE,
  fin: [
    '<section class="card">',
    '<h2 class="lab">Sources des données</h2>',
    ...SOURCES.map((x) => `<div class="item"><p class="b">${esc(x.quoi)}</p><p class="small muted">${esc(x.licence ? `${x.qui} · ${x.licence}` : x.qui)}</p></div>`),
    '</section>',
    '<section class="card">',
    '<h2 class="lab">Éditeur et contact</h2>',
    `<p>${esc(editeur)}</p>`,
    contactHtml,
    '</section>',
  ].join('\n        '),
});

const copies = [
  ['docs/rgpd/politique-de-confidentialite.md', md],
  ['docs/rgpd/conditions-generales.md', cg],
  ['web/src/lib/politique.ts', ts],
  ['site/conditions.html', conditionsSite],
  ['site/confidentialite.html', confidentialiteSite],
];

if (process.argv.includes('--check')) {
  const stale = copies.filter(([file, text]) => !fs.existsSync(path.join(root, file)) || fs.readFileSync(path.join(root, file), 'utf8') !== text);
  for (const [file] of stale) console.error(`pas à jour : ${file} (lance node tools/politique.mjs)`);
  process.exit(stale.length ? 1 : 0);
}
for (const [file, text] of copies) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
  console.log('écrit :', file);
}
