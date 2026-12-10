/**
 * node supabase/functions/_shared/billing.test.ts
 *
 * Ce qui décide qui a payé quoi, sans réseau : lecture d'un abonnement
 * Stripe, et accord entre le catalogue affiché (web/src/lib/plans.ts) et
 * celui des Edge Functions.
 */
import { parseLookupKey, subscriptionRow, spaceOf, lookupKey, isPlan, PLAN_IDS, PERIODS, PLACE_PACKS, placesLookupKey, type SubscriptionLike } from './billing.ts';
import * as web from '../../../web/src/lib/plans.ts';

let fails = 0;
const check = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${ok ? '' : ` : attendu ${JSON.stringify(want)}, obtenu ${JSON.stringify(got)}`}`);
};

// ---------------------------------------------------------------- clés de prix

check('clé lue', parseLookupKey('dressy_atelier_mois'), { plan: 'atelier', period: 'mois' });
check('offre inconnue refusée', parseLookupKey('dressy_premium_mois'), null);
check('période inconnue refusée', parseLookupKey('dressy_capsule_semaine'), null);
check('clé étrangère refusée', parseLookupKey('autre_produit'), null);
check('clé absente refusée', parseLookupKey(null), null);
check('« decouverte » n’est pas une offre payante', isPlan('decouverte'), false);

// ---------------------------------------------------------------- abonnement

const T = 1_790_000_000; // secondes
const sub = (over: Partial<SubscriptionLike> = {}, key = 'dressy_capsule_mois'): SubscriptionLike => ({
  id: 'sub_1',
  customer: 'cus_1',
  status: 'active',
  metadata: { space_id: '6f1c2a9e-1111-4222-8333-944455556666' },
  cancel_at: null,
  cancel_at_period_end: false,
  trial_end: null,
  items: { data: [{ current_period_end: T, price: { id: 'price_1', lookup_key: key } }] },
  ...over,
});
const SPACE = '6f1c2a9e-1111-4222-8333-944455556666';

check('abonnement actif', subscriptionRow(sub(), SPACE), {
  id: 'sub_1', space_id: SPACE, stripe_customer_id: 'cus_1', plan: 'capsule', period: 'mois',
  status: 'active', price_id: 'price_1', current_period_end: new Date(T * 1000).toISOString(),
  cancel_at: null, trial_end: null,
});
check('résilié en fin de période : la date de fin est gardée',
  subscriptionRow(sub({ cancel_at_period_end: true }), SPACE)?.cancel_at, new Date(T * 1000).toISOString());
check('date de résiliation explicite prioritaire',
  subscriptionRow(sub({ cancel_at: T + 60, cancel_at_period_end: true }), SPACE)?.cancel_at, new Date((T + 60) * 1000).toISOString());
check('essai Stripe encore en cours',
  subscriptionRow(sub({ status: 'trialing', trial_end: T }, 'dressy_atelier_mois'), SPACE)?.trial_end, new Date(T * 1000).toISOString());
check('client développé par Stripe', subscriptionRow(sub({ customer: { id: 'cus_2' } }), SPACE)?.stripe_customer_id, 'cus_2');
check('prix hors Dressy : ignoré', subscriptionRow(sub({}, 'autre'), SPACE), null);
check('le prix Dressy est retrouvé parmi plusieurs articles', subscriptionRow(sub({
  items: { data: [
    { current_period_end: T, price: { id: 'price_x', lookup_key: null } },
    { current_period_end: T, price: { id: 'price_2', lookup_key: 'dressy_atelier_mois' } },
  ] },
}), SPACE)?.plan, 'atelier');
check('Couture n’est plus vendue', parseLookupKey('dressy_couture_mois'), null);
check('l’annuel est vendu (08/11)', parseLookupKey('dressy_atelier_an'), { plan: 'atelier', period: 'an' });
check('un abonnement annuel est enregistré en « an »', subscriptionRow(sub({}, 'dressy_capsule_an'), SPACE)?.period, 'an');

check('espace pris dans l’abonnement', spaceOf(sub(), null), SPACE);
check('espace retrouvé par le client', spaceOf(sub({ metadata: {} }), SPACE), SPACE);
check('identifiant d’espace mal formé refusé', spaceOf(sub({ metadata: { space_id: 'x; drop' } }), null), null);

// ---------------------------------------------------------------- catalogues

check('mêmes offres affichées et vendues', web.PLANS.map((p) => p.id), [...PLAN_IDS]);
check('mêmes clés de prix', web.PLANS.flatMap((p) => PERIODS.map((d) => web.lookupKey(p.id, d))),
  PLAN_IDS.flatMap((p) => PERIODS.map((d) => lookupKey(p, d))));
check('prix du brief v6 (Fashion 8,99 €, Sapologue 18,99 €, au mois)', web.PLANS.map((p) => [p.name, web.euros(p.cents.mois)]), [
  ['Fashion', '8,99 €'],
  ['Sapologue', '18,99 €'],
]);
check('prix annuels : 75 € et 159 €', web.PLANS.map((p) => [p.name, p.cents.an]), [['Fashion', 7500], ['Sapologue', 15900]]);
check('remise annuelle affichée : 30 % (jamais arrondie au-dessus du vrai)', web.PLANS.map((p) => web.annualOff(p)), [30, 30]);
check('l’annuel est au moins 30 % sous douze mois', web.PLANS.every((p) => p.cents.an <= p.cents.mois * 12 * 0.7), true);
check('prix de l’année ramené au mois', web.PLANS.map((p) => web.perMonth(p.cents.an)), [625, 1325]);
// Packs de crédits (10/12 ; c'étaient des packs de places : le site garde
// peut-être l'ancien nom du champ, `places`).
const creditsDuSite = (p: { credits?: number; places?: number }) => p.credits ?? p.places;
check('packs de crédits : mêmes montants affichés et vendus',
  web.PLACE_PACKS.map((p) => [p.id, creditsDuSite(p), p.cents]),
  Object.entries(PLACE_PACKS).map(([id, p]) => [id, p.credits, p.cents]));
check('packs de crédits : 10 crédits à 1,99 €, 30 crédits à 4,99 €',
  Object.values(PLACE_PACKS).map((p) => [p.credits, p.cents]), [[10, 199], [30, 499]]);
check('packs de crédits : clés Stripe inchangées (dressy_places_<pack>)',
  Object.keys(PLACE_PACKS).map((id) => placesLookupKey(id as keyof typeof PLACE_PACKS)), ['dressy_places_petit', 'dressy_places_moyen']);
check('packs de crédits : 1,99 € et 4,99 €', web.PLACE_PACKS.map((p) => web.euros(p.cents)), ['1,99 €', '4,99 €']);

console.log(fails ? `\n${fails} échec(s)` : '\ntout est bon');
if (fails) process.exit(1);
