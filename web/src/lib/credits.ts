/**
 * Les crédits (crédits unifiés, 09/12) : une seule monnaie pour l'utilisateur.
 * 1 crédit = 1 pièce ajoutée au-delà des places de l'offre, ou 1 question à
 * Kodi au-delà des questions incluses du mois. Le chiffre montré est celui de
 * `public.credit_status` (migration credits) : places restantes de l'offre
 * plus crédits achetés, `null` quand l'offre est sans limite (compte créateur).
 */
import type { createClient } from '@/lib/supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

export type CreditStatus = {
  /** Places restantes + crédits achetés ; `null` = sans limite. */
  credits: number | null;
  /** Crédits achetés pas encore dépensés. */
  achetes: number;
  /** Places restantes de l'offre ; `null` = sans limite. */
  places: number | null;
  /** Questions incluses restantes ce mois ; `null` = sans limite. */
  kodiRestantes: number | null;
};

/** Où se vendent les packs de crédits : la boutique, en bas des offres. */
export const BOUTIQUE = '/offres#credits';

/** La ligne de la jauge, la même partout. */
export const CREDIT_RULE = '1 crédit = 1 pièce de plus ou 1 question à Kodi';

/**
 * L'état des crédits d'un espace, ou `null` si la base ne sait pas encore le
 * dire (fonction pas encore en place, erreur) : l'écran se tait plutôt que
 * d'afficher un chiffre faux.
 */
export async function loadCredits(supabase: Db, spaceId: string): Promise<CreditStatus | null> {
  const { data, error } = await supabase.rpc('credit_status', { target: spaceId });
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as
    | { credits: number | null; achetes: number | null; places: number | null; kodi_restantes: number | null }
    | null
    | undefined;
  if (!row) return null;
  return {
    credits: row.credits ?? null,
    achetes: row.achetes ?? 0,
    places: row.places ?? null,
    kodiRestantes: row.kodi_restantes ?? null,
  };
}
