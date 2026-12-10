/**
 * node supabase/functions/_shared/limites.test.ts
 *
 * Les chiffres du brief v6 (31/10) doivent dire la même chose partout : la
 * base (migration quotas_generation), le site (web/src/lib/plans.ts), l'app
 * (mobile/src/state/store.tsx et screens/Offers.tsx) et les Edge Functions.
 * La base fait foi ; un écran qui s'en écarte annonce une limite fausse.
 */
import { readFileSync } from 'node:fs';
import * as web from '../../../web/src/lib/plans.ts';
import { PLACE_PACKS } from './billing.ts';

let fails = 0;
const check = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${ok ? '' : ` : attendu ${JSON.stringify(want)}, obtenu ${JSON.stringify(got)}`}`);
};

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const sql = read('../../migrations/20261101165217_quotas_generation.sql');
const credits = read('../../migrations/20261210090000_credits.sql');
const store = read('../../../mobile/src/state/store.tsx');
const offers = read('../../../mobile/src/screens/Offers.tsx');

/** « case plan when 'capsule' then 50 when 'atelier' then 100 … else 15 » → { capsule: 50, atelier: 100, decouverte: 15 }. */
function caseOf(fn: string, which = 0): Record<string, number> {
  const body = sql.slice(sql.indexOf(`function public.${fn}`));
  const expr = [...body.matchAll(/case plan([^;]*?)end/g)][which][1];
  const out: Record<string, number> = {};
  for (const m of expr.matchAll(/when '(\w+)' then (\d+|null)/g)) out[m[1]] = m[2] === 'null' ? NaN : Number(m[2]);
  const other = /else (\d+)/.exec(expr);
  if (other) out.decouverte = Number(other[1]);
  return out;
}

// Places de garde-robe.
const pieces = caseOf('plan_limits', 0);
check('base : 15 / 50 / 100 places', [pieces.decouverte, pieces.capsule, pieces.atelier], [15, 50, 100]);
check('app : mêmes places que la base',
  ['decouverte', 'capsule', 'atelier'].map((p) => Number(new RegExp(`${p}: \\{ pieces: (\\d+)`).exec(store)?.[1])),
  [15, 50, 100]);

// Générations.
const gens = caseOf('plan_generations');
check('base : 50 générations par mois pour Fashion, 100 pour Sapologue, aucune incluse en Découverte',
  [gens.capsule, gens.atelier, gens.decouverte], [50, 100, 0]);
check('base : 4 générations offertes à vie, dans la fourchette 3 à 5',
  (() => { const n = Number(/free_generation_quota\(\)[\s\S]*?select (\d+);/.exec(sql)?.[1]); return [n, n >= 3 && n <= 5]; })(), [4, true]);
check('site : le texte annonce 50 et 100 générations',
  web.PLANS.map((p) => p.features.some((f) => f.label.includes(`${p.id === 'capsule' ? 50 : 100} générations par mois`))), [true, true]);
check('app : les offres annoncent 4, 50 et 100 générations',
  ['4 générations offertes', '50 générations par mois', '100 générations par mois'].map((t) => offers.includes(t)), [true, true, true]);

// Packs de crédits (10/12, c'étaient des packs de places) : des pièces ou des
// questions, jamais des générations. Le site et l'app peuvent garder l'ancien
// nom du champ (`places`) le temps de la bascule.
const nb = (p: { credits?: number; places?: number }) => p.credits ?? p.places;
check('base : 1 crédit = 1 pièce ou 1 question (credit_cost)',
  ["when 'piece' then return 1", "when 'kodi' then return 1"].every((t) => credits.includes(t)), true);
check('base : le journal ne connaît que pack, piece, kodi, kodi_place et geste (jamais de génération)',
  /motif in \('pack', 'piece', 'kodi', 'kodi_place', 'geste'\)/.test(credits) && !/generation/.test(/create table public\.credit_ledger[\s\S]*?\n\);/.exec(credits)![0]), true);
// Une question au-delà du mois : un crédit acheté d'abord, sinon une place libre de l'offre (10/12).
check('base : une question prend un crédit acheté, sinon une place libre (kodi_place)',
  /credit_take\(target, 'kodi', new_id\)[\s\S]*?'kodi_place', new_id/.test(credits) && credits.includes("credit_refund(old.space_id, 'kodi_place', old.id)"), true);
check('packs : 10 crédits à 1,99 € et 30 crédits à 4,99 €', Object.values(PLACE_PACKS).map((p) => [p.credits, p.cents]), [[10, 199], [30, 499]]);
check('app : mêmes packs que le site',
  web.PLACE_PACKS.map((p) => [p.id, nb(p), p.cents]).every(([id, n, cents]) =>
    new RegExp(`id: '${id}', (credits|places): ${n}, cents: ${cents}`).test(store)), true);
check('webhook : un pack crédite credit_ledger, plus place_packs',
  (() => { const w = read('../stripe-webhook/index.ts'); return w.includes("from('credit_ledger')") && !w.includes("from('place_packs')"); })(), true);

// La limite de la base n'est jamais montrée au client au-delà du compteur restant.
check('le client ne lit jamais la dotation gratuite',
  /grant execute on function public\.free_generation_quota\(\) to service_role/.test(sql)
  && !/grant execute on function public\.free_generation_quota\(\) to authenticated/.test(sql), true);
check('generation_quota et generation_log fermées au client',
  /revoke all on public\.generation_quota from anon, authenticated/.test(sql) && /revoke all on public\.generation_log from anon, authenticated/.test(sql), true);

// Les conditions générales (07/11) annoncent les mêmes prix et limites que les offres.
const conditions = read('../../../mobile/src/data/legal.ts');
// euros() met une espace insécable avant « € », les conditions une espace simple.
const sp = (s: string) => s.replace(/\u00a0|\u202f/g, ' ');
const cg = sp(conditions.slice(conditions.indexOf('export const CONDITIONS')));
check('conditions : prix des abonnements',
  web.PLANS.every((p) => cg.includes(sp(`${p.name} à ${web.euros(p.cents.mois)}`))), true);
check('conditions : la question prend un crédit acheté, sinon une place libre',
  cg.includes(sp('une question prend d’abord un crédit acheté, sinon une place libre de ton offre')), true);
check('conditions : prix des packs de crédits',
  web.PLACE_PACKS.every((p) => cg.includes(sp(`${nb(p)} crédits pour ${web.euros(p.cents)}`))), true);
check('conditions : 15 / 50 / 100 pièces et 4 générations offertes',
  ['15 pièces', '50 pièces', '100 pièces', '4 générations offertes'].every((x) => cg.includes(x)), true);

console.log(fails ? `\n${fails} échec(s)` : '\ntout est bon');
if (fails) process.exit(1);
