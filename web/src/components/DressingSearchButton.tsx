'use client';

import { Icon } from '@/components/icons';

/** L'événement que la loupe de la capsule envoie au dressing (`DressingBrowser`). */
export const OPEN_SEARCH = 'dk:dressing-recherche';

/** La loupe de la capsule du dressing (09/12, comme l'app) : elle ouvre le champ de recherche sous l'en-tête. */
export function DressingSearchButton() {
  return (
    <button
      type="button"
      className="tabhead__action"
      aria-label="Rechercher une pièce"
      data-open-search
      onClick={() => {
        window.dispatchEvent(new Event(OPEN_SEARCH));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
    >
      <Icon name="search" size={19} />
    </button>
  );
}
