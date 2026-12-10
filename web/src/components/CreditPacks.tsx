'use client';

import { useActionState } from 'react';
import { buyPlaces, type FormResult } from '@/app/actions';
import { CREDIT_PACKS, euros } from '@/lib/plans';
import { SubmitButton } from '@/components/SubmitButton';
import { ErrorNote } from '@/components/ui';

/** La phrase des packs, la même dans la boutique et quand le dressing est plein. */
export const CREDIT_PACKS_NOTE = 'Des crédits pour ajouter des pièces ou poser des questions à Kodi, une fois ceux de ton offre utilisés. Ils n’expirent pas.';

/**
 * Un pack de crédits : paiement unique chez Stripe. La case de renonciation à
 * la rétractation est obligatoire (08/11) : sans elle, rien ne part.
 */
function CreditPack({ id, label }: { id: string; label: string }) {
  const [state, action] = useActionState<FormResult, FormData>(buyPlaces, undefined);
  return (
    <form action={action} style={{ display: 'grid', gap: 6 }}>
      <input type="hidden" name="pack" value={id} />
      <label className="signup-age">
        <input type="checkbox" name="accept" value="1" required />
        <span>Je demande l’ajout immédiat de mes crédits. Une fois ajoutés, je renonce à mon droit de rétractation.</span>
      </label>
      <SubmitButton label={label} pending="Ouverture du paiement" className="btn btn-glass btn-sm" />
      {state?.error ? <ErrorNote>{state.error}</ErrorNote> : null}
    </form>
  );
}

/** Les deux packs, « +10 crédits · 1,99 € » et « +30 crédits · 4,99 € ». */
export function CreditPackList() {
  return (
    <>
      {CREDIT_PACKS.map((p) => (
        <CreditPack key={p.id} id={p.id} label={`${p.name} · ${euros(p.cents)}`} />
      ))}
    </>
  );
}

/**
 * La boutique du site (crédits unifiés, 09/12), en bas des offres
 * (`/offres#credits`) : c'est là que mènent « Boutique » et « Recharger » du
 * Profil, et le lien de Kodi quand il ne reste aucun crédit.
 */
export function CreditShop({ credits }: { credits: number | null | undefined }) {
  return (
    <section id="credits" aria-labelledby="credits-title" className="glass card rise" style={{ display: 'flex', flexDirection: 'column', gap: 12, scrollMarginTop: 60 }}>
      <div className="row-between">
        <h2 id="credits-title" className="me-label">Crédits</h2>
        {typeof credits === 'number' ? <span className="me-kicker muted">{`${credits} ${credits > 1 ? 'crédits' : 'crédit'}`}</span> : null}
      </div>
      <p className="small muted">{CREDIT_PACKS_NOTE}</p>
      {credits === null ? (
        <p className="small">Ton offre n’a pas de limite : rien à ajouter.</p>
      ) : (
        <CreditPackList />
      )}
    </section>
  );
}
