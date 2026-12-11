/**
 * La série de jours actifs (09/12), pour la tuile « Série » de l'accueil,
 * mêmes règles que l'app (`joursActifs`, `serieActive`, mobile/src/state/bilan.ts).
 * Un jour compte quand une tenue y a été portée, une pièce ajoutée ou une
 * question posée à Kodi : la définition du « retour » de la mesure d'usage
 * (`usage_funnel`), un acte, jamais une simple ouverture. Rien de nouveau
 * n'est collecté : tout est déjà dans `wears`, `garments` et `kode_messages`.
 */

/** Le jour à Paris (AAAA-MM-JJ) d'un horodatage. */
export function parisDayOf(at: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(at));
}

/** Un jour décalé de `n` jours (AAAA-MM-JJ, calcul à midi UTC, sans piège d'heure d'été). */
function shift(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Jours de suite jusqu'à aujourd'hui s'il compte déjà, sinon jusqu'à hier (la
 * journée n'est pas finie, la série non plus). `today` dit si le jour en cours
 * en fait partie.
 */
export function serieActive(actifs: Set<string>, today: string): { jours: number; today: boolean } {
  const done = actifs.has(today);
  const from = done ? today : shift(today, -1);
  let n = 0;
  while (n < 366 && actifs.has(shift(from, -n))) n++;
  return { jours: n, today: done };
}
