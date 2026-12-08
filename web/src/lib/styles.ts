/**
 * Les tenues qui montrent chaque style du questionnaire (18/11 sur l'app,
 * 08/12 sur le site). Mêmes photos que l'app : copiées de
 * `mobile/assets/styles/` dans `public/styles/`, la liste reprend
 * `mobile/src/data/stylePhotos.ts`. Si l'outil `tools/detour-styles.py` en
 * ajoute ou en retire, recopier le dossier et mettre cette liste à jour.
 *
 * À chaque passage sur l'écran, une tenue est tirée au hasard par style, dans
 * le rayon choisi ; sans rayon (ou « Je préfère ne pas dire »), dans les deux.
 */

type Rayon = string | null;

export const STYLE_PHOTOS: Record<string, { femme: string[]; homme: string[] }> = {
  y2k: { femme: ['/styles/femme/y2k-1.webp'], homme: ['/styles/homme/y2k-1.webp', '/styles/homme/y2k-2.webp'] },
  workwear: { femme: ['/styles/femme/workwear-1.webp', '/styles/femme/workwear-2.webp', '/styles/femme/workwear-3.webp'], homme: ['/styles/homme/workwear-1.webp', '/styles/homme/workwear-2.webp', '/styles/homme/workwear-3.webp'] },
  gothique: { femme: ['/styles/femme/gothique-1.webp'], homme: ['/styles/homme/gothique-1.webp'] },
  grunge: { femme: ['/styles/femme/grunge-1.webp', '/styles/femme/grunge-2.webp'], homme: ['/styles/homme/grunge-1.webp'] },
  old_money: { femme: ['/styles/femme/old_money-1.webp', '/styles/femme/old_money-2.webp'], homme: ['/styles/homme/old_money-1.webp', '/styles/homme/old_money-2.webp'] },
  techwear: { femme: ['/styles/femme/techwear-1.webp', '/styles/femme/techwear-2.webp'], homme: ['/styles/homme/techwear-1.webp', '/styles/homme/techwear-2.webp'] },
  preppy: { femme: ['/styles/femme/preppy-1.webp', '/styles/femme/preppy-2.webp'], homme: ['/styles/homme/preppy-1.webp', '/styles/homme/preppy-2.webp'] },
  gorpcore: { femme: ['/styles/femme/gorpcore-1.webp', '/styles/femme/gorpcore-2.webp'], homme: ['/styles/homme/gorpcore-1.webp', '/styles/homme/gorpcore-2.webp'] },
  streetwear: { femme: ['/styles/femme/streetwear-1.webp', '/styles/femme/streetwear-2.webp', '/styles/femme/streetwear-3.webp'], homme: ['/styles/homme/streetwear-1.webp', '/styles/homme/streetwear-2.webp', '/styles/homme/streetwear-3.webp'] },
};

/** Deux ou trois repères sous le nom, les mêmes que l'app (`STYLE_CARDS`). */
export const STYLE_NOTES: Record<string, string> = {
  y2k: 'Années 2000 : baggy, logos, motifs',
  workwear: 'Chemise, pantalon droit, sobre et net',
  gothique: 'Noir, cuir, chaînes, argent',
  grunge: 'Noir délavé, cuir, coupes amples',
  old_money: 'Laine, tons sourds, coupes nettes',
  techwear: 'Noir, coupe-vent, cargo',
  preppy: 'Pull sur chemise, mocassins',
  gorpcore: 'Coupe-vent, cargo, baskets de trail',
  streetwear: 'Oversize, jean large, baskets',
};

/** Trois styles au plus, comme l'app : au-delà, Kodi ne sait plus lequel compte. */
export const MAX_STYLES = 3;

export function tenuesDuStyle(id: string, rayon: Rayon): string[] {
  const s = STYLE_PHOTOS[id];
  if (!s) return [];
  if (rayon === 'femme') return s.femme;
  if (rayon === 'homme') return s.homme;
  return [...s.femme, ...s.homme];
}

/** La première tenue de chaque style : le rendu du serveur, avant le tirage. */
export function premieresTenues(ids: string[], rayon: Rayon): Record<string, string | null> {
  return Object.fromEntries(ids.map((id) => [id, tenuesDuStyle(id, rayon)[0] ?? null]));
}

/** Une tenue au hasard par style (dans le navigateur seulement : le hasard ne se rend pas deux fois pareil). */
export function tirerTenues(ids: string[], rayon: Rayon): Record<string, string | null> {
  return Object.fromEntries(
    ids.map((id) => {
      const list = tenuesDuStyle(id, rayon);
      return [id, list.length ? list[Math.floor(Math.random() * list.length)] : null];
    }),
  );
}

/** Les tenues qui montrent chaque rayon (« Quels vêtements je te montre ? »), comme `RAYON_TENUES` de l'app. */
export const RAYON_TENUES: Record<'femme' | 'homme', string[]> = {
  femme: ['/styles/femme/workwear-1.webp', '/styles/femme/old_money-2.webp', '/styles/femme/preppy-1.webp'],
  homme: ['/styles/homme/preppy-2.webp', '/styles/homme/old_money-2.webp', '/styles/homme/workwear-3.webp'],
};
