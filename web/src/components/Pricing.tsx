'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { openPortal, startCheckout, type FormResult } from '@/app/actions';
import { Icon, type IconName } from '@/components/icons';
import { SubmitButton } from '@/components/SubmitButton';
import { ErrorNote } from '@/components/ui';
import { COMPARE, FREE_PLAN, PLANS, annualOff, euros, perMonth, type Period, type PlanId } from '@/lib/plans';

/**
 * Les deux offres, alignées sur l'écran Offres du mobile (08/11, aligné sur
 * le site le 08/12) : « Passe à » et le nom de la formule, Fashion ou
 * Sapologue, puis la carte du prix avec l'interrupteur « Abonnement annuel »
 * (étiquette beurre de la remise, prix ramené au mois, prix du mois barré,
 * total de l'année), puis ce qui est inclus et le bouton. Qui n'est pas
 * abonné arrive sur l'annuel ; une abonnée retrouve sa période et peut
 * passer de l'une à l'autre par le portail Stripe (qui gère le prorata).
 * Les montants sont ceux de plans.ts. « Réduire les animations » coupe les
 * mouvements (.pr-* dans globals.css).
 */

type Row = { icon: IconName; title: string; sub: string; soon?: boolean };

/** Quatre lignes par offre : ce qu'elle apporte, sans refaire tout le tableau. */
function rowsFor(id: PlanId): Row[] {
  const pick = (icon: string) => COMPARE.find((f) => f.icon === icon)!;
  const take = (...icons: string[]): Row[] => icons.map((i) => ({ icon: i as IconName, title: pick(i).title, sub: pick(i).sub, soon: pick(i).soon }));
  if (id === 'capsule') return take('hanger', 'sparkle', 'cloud', 'chart');
  return [
    { icon: 'hanger', title: 'Tout Fashion', sub: '100 pièces, 100 générations par mois' },
    ...take('infinity', 'party', 'layers'),
  ];
}

export function Pricing({ current, currentPeriod = null }: { current: PlanId | null; currentPeriod?: Period | null }) {
  // Comme le mobile : l'offre mise en avant (Sapologue) d'abord, pour tout le monde.
  const [pick, setPick] = useState<PlanId>('atelier');
  // Une abonnée retrouve sa période ; les autres arrivent sur l'annuel, le moins cher des deux.
  const [period, setPeriod] = useState<Period>(current && currentPeriod ? currentPeriod : 'an');
  const [checkout, checkoutAction] = useActionState<FormResult, FormData>(startCheckout, undefined);
  const [portal, portalAction] = useActionState<FormResult, FormData>(openPortal, undefined);
  const plan = PLANS.find((p) => p.id === pick)!;
  const error = checkout?.error ?? portal?.error;
  const annual = period === 'an';
  const off = annualOff(plan);
  const shown = annual ? perMonth(plan.cents.an) : plan.cents.mois;
  // Même offre et même période : c'est la sienne. Même offre, autre période : on peut changer.
  const sameOffer = current === pick;
  const mine = sameOffer && (currentPeriod ?? 'mois') === period;
  const portalLabel = sameOffer ? (annual ? 'Passer à l’annuel' : 'Passer au mensuel') : `Passer à ${plan.name}`;

  return (
    <section id="offres" aria-label="Offres" className="rise pr" style={{ scrollMarginTop: 60 }}>
      <h2 className="pr__title">
        Passe à <span key={plan.id} className="pr__swap">{plan.name}</span>
      </h2>

      <div role="radiogroup" aria-label="Offre" className="pr-seg" data-on={PLANS.findIndex((p) => p.id === pick)}>
        <span className="pr-seg__thumb" aria-hidden="true" />
        {PLANS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={pick === p.id}
            aria-label={`${p.name}${p.id === current ? ', ton offre actuelle' : ''}`}
            onClick={() => setPick(p.id)}
            className="pr-seg__opt"
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="pr-price">
        <div className="pr-period">
          <span className="pr-period__label">
            <strong>Abonnement annuel</strong>
            <span className="dk-tag dk-tag--butter">−{off} %</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={annual}
            aria-label={`Abonnement annuel, ${off} % de moins`}
            className="dk-switch"
            onClick={() => setPeriod(annual ? 'mois' : 'an')}
          />
        </div>
        <div
          key={`${plan.id}-${period}`}
          className="pr-price__body pr__swap"
          aria-live="polite"
        >
          <p className="pr-price__line">
            <span className="pr-price__amount stat">{euros(shown)}</span>
            <span className="muted">par mois</span>
            {annual ? (
              <s className="pr-price__struck">
                <span className="sr-only">au lieu de </span>
                {euros(plan.cents.mois)}
              </s>
            ) : null}
          </p>
          <p className="small muted">
            {annual
              ? `Facturé ${euros(plan.cents.an)} par an, soit ${off} % de moins que douze mois. Renouvelé chaque année.`
              : 'Facturé chaque mois.'}
          </p>
        </div>
        <p className="pr-price__fine">
          Sans engagement : tu résilies depuis Profil, « Gérer mon abonnement ». Prix TTC, paiement sécurisé par Stripe.
        </p>
      </div>

      <ul key={plan.id} className="pr-list pr__swap">
        {rowsFor(plan.id).map((r) => (
          <li key={r.title} className="pr-list__row">
            <span className="pr-list__ico" aria-hidden="true"><Icon name={r.icon} size={24} /></span>
            <span className="pr-list__text">
              <strong>{r.title}{r.soon ? <span className="muted" style={{ fontWeight: 500 }}> · bientôt</span> : null}</strong>
              <span className="muted">{r.sub}</span>
            </span>
            <Icon name="checkCircle" size={24} label="Inclus" />
          </li>
        ))}
      </ul>

      {error ? <ErrorNote>{error}</ErrorNote> : null}

      {mine ? (
        <p className="dk-tag dk-tag--blue" style={{ alignSelf: 'center', fontSize: 12 }}>
          <Icon name="check" size={13} /> C’est ton offre
        </p>
      ) : current ? (
        // Déjà abonnée : changer d'offre ou de période passe par le portail Stripe, qui gère le prorata.
        <form action={portalAction}>
          <SubmitButton label={portalLabel} pending="Ouverture" className="btn pr__cta btn-block" />
        </form>
      ) : (
        <form action={checkoutAction} style={{ display: 'grid', gap: 12 }}>
          <input type="hidden" name="plan" value={plan.id} />
          <input type="hidden" name="period" value={period} />
          <label className="signup-age">
            <input type="checkbox" name="accept" value="1" required />
            <span>Je demande que mon offre commence tout de suite. Si je me rétracte dans les 14 jours, je ne paie que le temps déjà écoulé.</span>
          </label>
          <SubmitButton
            label={`Choisir ${plan.name} · ${euros(plan.cents[period])}`}
            pending="Ouverture du paiement"
            className="btn pr__cta btn-block"
          />
        </form>
      )}

      <nav className="pr__links" aria-label="Informations">
        <Link href="/conditions">Conditions générales</Link>
        <Link href="/confidentialite">Confidentialité</Link>
      </nav>

      {current === null ? (
        <p className="small muted center">
          Sans abonnement, tu restes sur {FREE_PLAN.name} : {FREE_PLAN.features.map((f) => f.charAt(0).toLowerCase() + f.slice(1)).join(', ')}.
        </p>
      ) : null}
    </section>
  );
}
