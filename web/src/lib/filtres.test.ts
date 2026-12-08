/**
 * La recherche et les filtres du dressing (lib/filtres.ts). Lancé par
 * `npm run test:dressing` (et `npm test`).
 */
import { AUCUN_FILTRE, actifs, couleursPresentes, filtrer, type PieceFiltrable } from './filtres.ts';

let echecs = 0;
const ok = (cond: boolean, nom: string, detail = '') => {
  console.log(`${cond ? 'ok   ' : 'ÉCHEC'} ${nom}${detail ? ` · ${detail}` : ''}`);
  if (!cond) echecs++;
};

const p = (id: string, name: string, colors: string[], jours: number, extra: Partial<PieceFiltrable> = {}): PieceFiltrable => ({
  id, name, colors, created_at: new Date(Date.UTC(2026, 11, 8) - jours * 86400000).toISOString(), season: null, material: null, brand: null, ...extra,
});
const pieces = [
  p('pull', 'Pull col roulé', ['noir'], 2, { material: 'laine', season: 'hiver' }),
  p('jean', 'Jean droit', ['bleu'], 30, { brand: 'Atelier Été' }),
  p('robe', 'Robe fluide', ['noir', 'rose'], 10, { season: 'ete' }),
  p('trench', 'Trench', ['beige'], 200, { season: 'mi_saison' }),
];
const ports: Record<string, number> = { pull: 5, jean: 12, robe: 0, trench: 1 };
const dernier: Record<string, string | null> = { pull: '2026-12-01', jean: '2026-12-07', robe: null, trench: '2026-05-01' };
const ctx = { ports: (id: string) => ports[id] ?? 0, dernier: (id: string) => dernier[id] ?? null, oubli: '2026-09-09', mots: (x: PieceFiltrable) => (x.id === 'pull' ? 'Hauts Pull' : '') };
const ids = (l: PieceFiltrable[]) => l.map((x) => x.id).join(',');

ok(ids(filtrer(pieces, AUCUN_FILTRE, '', ctx)) === 'pull,robe,jean,trench', 'sans filtre : les plus récentes d’abord', ids(filtrer(pieces, AUCUN_FILTRE, '', ctx)));
ok(ids(filtrer(pieces, { ...AUCUN_FILTRE, couleur: 'noir' }, '', ctx)) === 'pull,robe', 'couleur : toute pièce qui la porte');
ok(ids(filtrer(pieces, { ...AUCUN_FILTRE, saison: 'ete' }, '', ctx)) === 'robe', 'saison');
ok(ids(filtrer(pieces, { ...AUCUN_FILTRE, usage: 'jamais' }, '', ctx)) === 'robe', 'jamais portées');
ok(ids(filtrer(pieces, { ...AUCUN_FILTRE, usage: 'oubliees' }, '', ctx)) === 'robe,trench', 'oubliées : jamais portées ou pas depuis 90 jours');
ok(ids(filtrer(pieces, { ...AUCUN_FILTRE, tri: 'plus' }, '', ctx)) === 'jean,pull,trench,robe', 'tri : les plus portées');
ok(ids(filtrer(pieces, { ...AUCUN_FILTRE, tri: 'moins' }, '', ctx)) === 'robe,trench,pull,jean', 'tri : les moins portées');
ok(ids(filtrer(pieces, AUCUN_FILTRE, 'LAINE', ctx)) === 'pull', 'recherche : la matière, sans casse');
ok(ids(filtrer(pieces, AUCUN_FILTRE, 'ete', ctx)) === 'jean', 'recherche : sans accents (la marque « Été »)');
ok(ids(filtrer(pieces, AUCUN_FILTRE, 'robe noir', ctx)) === 'robe', 'recherche : chaque mot doit se trouver');
ok(ids(filtrer(pieces, AUCUN_FILTRE, 'hauts', ctx)) === 'pull', 'recherche : les mots donnés par l’écran (catégorie)');
ok(filtrer(pieces, AUCUN_FILTRE, 'zzz', ctx).length === 0, 'recherche sans résultat');
ok(ids(filtrer(pieces, { ...AUCUN_FILTRE, couleur: 'noir', usage: 'jamais' }, '', ctx)) === 'robe', 'filtres cumulés');
ok(actifs({ usage: 'jamais', couleur: 'noir', saison: null, tri: 'plus' }) === 2, 'le tri ne compte pas comme un filtre');
const c = couleursPresentes(pieces, [{ id: 'rose' }, { id: 'vert' }, { id: 'noir' }]);
ok(c.map((x) => `${x.id}:${x.count}`).join(',') === 'rose:1,noir:2', 'couleurs présentes, dans l’ordre de la palette');

if (echecs) {
  console.log(`\n${echecs} échec(s).`);
  process.exit(1);
}
console.log('\nRecherche et filtres : tout est vert.');
