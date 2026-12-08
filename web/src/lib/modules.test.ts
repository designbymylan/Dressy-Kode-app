/**
 * L'ordre des sections de l'accueil (lib/modules.ts) : mêmes règles que
 * l'app. Lancé par `npm run test:accueil` (et `npm test`).
 */
import { DEFAULT_MODULES, moveModule, parseModules, serializeModules, toggleModule } from './modules.ts';

let echecs = 0;
const ok = (cond: boolean, nom: string, detail = '') => {
  console.log(`${cond ? 'ok   ' : 'ÉCHEC'} ${nom}${detail ? ` · ${detail}` : ''}`);
  if (!cond) echecs++;
};
const s = serializeModules;

ok(s(parseModules(undefined)) === s(DEFAULT_MODULES), 'sans cookie : l’ordre d’origine');
ok(s(parseModules('n,importe,quoi')) === s(DEFAULT_MODULES), 'cookie illisible : l’accueil d’origine, jamais un accueil vide');
ok(s(parseModules('-tenue,bilan,prets,bilan')) === 'bilan,-tenue,-semaine,-oubliees,-tendance,-porte,-nouveautes', 'affichées d’abord, doublons et inconnus écartés, nouvelles masquées', s(parseModules('-tenue,bilan,prets,bilan')));
ok(s(parseModules(encodeURIComponent('tenue,-semaine'))) .startsWith('tenue,-semaine'), 'cookie encodé relu');

const on = toggleModule(DEFAULT_MODULES, 'bilan');
ok(s(on) === 'tenue,semaine,oubliees,tendance,bilan,-porte,-nouveautes', 'une section affichée se range au bout des affichées', s(on));
const off = toggleModule(DEFAULT_MODULES, 'semaine');
ok(s(off) === 'tenue,oubliees,tendance,-semaine,-porte,-nouveautes,-bilan', 'une section masquée passe en tête des masquées', s(off));
ok(moveModule(DEFAULT_MODULES, 'tendance', 1) === DEFAULT_MODULES, 'une flèche ne saute pas une section masquée');
ok(moveModule(DEFAULT_MODULES, 'tenue', -1) === DEFAULT_MODULES, 'la première ne monte pas');
ok(s(moveModule(DEFAULT_MODULES, 'semaine', -1)).startsWith('semaine,tenue'), 'monter échange avec la voisine');

if (echecs) {
  console.error(`${echecs} échec(s)`);
  process.exit(1);
}
