/**
 * La série de jours actifs (lib/serie.ts) : mêmes règles que l'app.
 * Lancé par `npm run test:accueil` (et `npm test`).
 */
import { parisDayOf, serieActive } from './serie.ts';

let echecs = 0;
const ok = (cond: boolean, nom: string, detail = '') => {
  console.log(`${cond ? 'ok   ' : 'ÉCHEC'} ${nom}${detail ? ` · ${detail}` : ''}`);
  if (!cond) echecs++;
};
const S = (...d: string[]) => new Set(d);

ok(serieActive(S(), '2026-12-09').jours === 0, 'rien de fait : pas de série');
let r = serieActive(S('2026-12-09', '2026-12-08', '2026-12-07'), '2026-12-09');
ok(r.jours === 3 && r.today, 'trois jours dont aujourd’hui : 3e jour', JSON.stringify(r));
r = serieActive(S('2026-12-08', '2026-12-07'), '2026-12-09');
ok(r.jours === 2 && !r.today, 'rien encore aujourd’hui : la série d’hier tient', JSON.stringify(r));
r = serieActive(S('2026-12-09', '2026-12-07'), '2026-12-09');
ok(r.jours === 1, 'un trou coupe la série', JSON.stringify(r));
r = serieActive(S('2026-03-30', '2026-03-29', '2026-03-28'), '2026-03-30');
ok(r.jours === 3, 'passage à l’heure d’été sans perte', JSON.stringify(r));
r = serieActive(S('2027-01-01', '2026-12-31'), '2027-01-01');
ok(r.jours === 2, 'passage d’une année à l’autre', JSON.stringify(r));
ok(parisDayOf('2026-12-08T23:30:00Z') === '2026-12-09', 'une question à 0 h 30 à Paris compte pour le jour de Paris');

if (echecs) {
  console.error(`${echecs} échec(s)`);
  process.exit(1);
}
console.log('Série : tout passe.');
