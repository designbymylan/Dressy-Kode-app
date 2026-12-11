/**
 * Les résidus détachés d'une pièce détourée (11/12), signalés par
 * l'utilisateur sur le compte de Laurette : des bottines beiges arrivaient
 * avec un lambeau vert qui flottait au-dessus. Le dessin avait gardé un bout
 * du décor de la photo (ou du fond), d'une autre couleur que le fond uni, donc
 * pas effacé par la chrominance ; et `cleanSpecks` ne retire que la poussière
 * (moins de 5 % du plus grand morceau) : un lambeau plus gros restait, et le
 * contrôle « une seule pièce » le comptait avec la pièce.
 *
 * Règle : un morceau détaché (pas le plus grand) dont la couleur moyenne
 * s'éloigne nettement de celle du morceau principal ET de chaque teinte
 * attendue de la pièce n'en fait pas partie : il est effacé. Une paire de
 * chaussures, deux boucles d'oreilles ou une bretelle détachée de même
 * couleur restent ; un morceau d'une autre teinte de la pièce aussi.
 * Logique pure, sans réseau ni décodeur.
 */
import type { Raster } from './cutout.ts';
import { cleanSpecks, components } from './segment.ts';
import { deltaE2000, dominantColour, toHex } from './color.ts';
import { lab } from './prompts.ts';

/** ΔE2000 au-delà duquel un morceau détaché n'a pas la couleur de la pièce. */
export const RESIDU_DELTA_E = 25;

export type Residu = { part: number; couleur: string; ecart: number };

/**
 * Efface les morceaux détachés qui n'ont pas la couleur de la pièce.
 * @param teintes teintes attendues de la pièce (mesurées ou des étiquettes)
 * @returns la pièce nettoyée et ce qui a été retiré (part de la surface opaque, couleur, écart)
 */
export function retirerResidus(cut: Raster, teintes: readonly (readonly number[])[] = []): { cut: Raster; retires: Residu[] } {
  const { width: w, height: h } = cut;
  const data = new Uint8Array(cut.data);
  const { label, sizes } = components(w, h, (i) => data[i * 4 + 3] >= 128);
  if (sizes.length <= 2) return { cut: { width: w, height: h, data }, retires: [] };

  // Couleur moyenne de chaque morceau (pondérée par l'opacité).
  const n = sizes.length;
  const sum = new Float64Array(n * 4);
  for (let p = 0; p < w * h; p++) {
    const id = label[p];
    if (!id) continue;
    const a = data[p * 4 + 3] / 255;
    sum[id * 4] += data[p * 4] * a;
    sum[id * 4 + 1] += data[p * 4 + 1] * a;
    sum[id * 4 + 2] += data[p * 4 + 2] * a;
    sum[id * 4 + 3] += a;
  }
  const moyenne = (id: number) => [0, 1, 2].map((k) => sum[id * 4 + k] / Math.max(1e-6, sum[id * 4 + 3]));

  let principal = 1;
  for (let id = 2; id < n; id++) if (sizes[id] > sizes[principal]) principal = id;
  const labPrincipal = lab(moyenne(principal));
  const labTeintes = teintes.map((t) => lab(t));
  const total = sizes.reduce((a, b) => a + b, 0);

  const efface = new Uint8Array(n);
  const retires: Residu[] = [];
  for (let id = 1; id < n; id++) {
    if (id === principal) continue;
    const rgb = moyenne(id);
    const l = lab(rgb);
    const ecart = deltaE2000(l, labPrincipal);
    const proche = labTeintes.some((t) => deltaE2000(l, t) <= RESIDU_DELTA_E);
    if (ecart > RESIDU_DELTA_E && !proche) {
      efface[id] = 1;
      // La poussière est déjà l'affaire de cleanSpecks : on ne note que ce qui se voit.
      if (sizes[id] / total >= 0.002) retires.push({ part: Math.round((sizes[id] / total) * 1000) / 1000, couleur: toHex(rgb), ecart: Math.round(ecart) });
    }
  }
  if (!efface.some(Boolean)) return { cut: { width: w, height: h, data }, retires: [] };

  // Le morceau et son liseré doux (opacité sous 128) autour : on efface ce qui le touche.
  for (let p = 0; p < w * h; p++) if (label[p] && efface[label[p]]) data[p * 4 + 3] = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let p = 0; p < w * h; p++) {
      const a = data[p * 4 + 3];
      if (!a || a >= 128) continue;
      const x = p % w;
      const voisins = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w];
      const pres = voisins.some((q) => q >= 0 && q < w * h && label[q] && efface[label[q]]);
      if (pres) data[p * 4 + 3] = 0;
    }
  }
  return { cut: { width: w, height: h, data }, retires };
}

/** Le nettoyage complet d'une découpe : résidus d'une autre couleur, puis poussière et petits trous (cleanSpecks). */
export function nettoyer(cut: Raster, teintes: readonly (readonly number[])[] = []): { cut: Raster; oneShare: number; retires: Residu[] } {
  const r = retirerResidus(cut, teintes);
  // Un trou enfermé n'est rebouché que s'il a la couleur de la pièce (11/12) :
  // sinon c'est du fond (vert entre un bras et le corps).
  const dominante = dominantColour(r.cut)?.rgb;
  const refs = [...teintes, ...(dominante ? [dominante] : [])].map((t) => lab(t));
  const remplir = (rgb: number[]) => !refs.length || refs.some((t) => deltaE2000(lab(rgb), t) <= RESIDU_DELTA_E);
  return { ...cleanSpecks(r.cut, remplir), retires: r.retires };
}

/**
 * Le fond resté opaque dans une pièce déjà rangée (11/12) : part des pixels
 * opaques à moins de 12 ΔE de la couleur du fond du dessin.
 */
export function partDuFond(cut: Raster, fond: readonly number[]): number {
  const f = lab(fond);
  let n = 0, opaques = 0;
  for (let i = 0; i < cut.data.length; i += 16) {
    if (cut.data[i + 3] < 128) continue;
    opaques++;
    if (deltaE2000(lab([cut.data[i], cut.data[i + 1], cut.data[i + 2]]), f) < 12) n++;
  }
  return opaques ? n / opaques : 0;
}
