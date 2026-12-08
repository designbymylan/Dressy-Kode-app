/**
 * La recherche et les filtres du dressing, mêmes règles que l'app
 * (mobile/src/screens/Dressing.tsx) : usage, couleur, saison, tri, et un mot
 * cherché dans le nom, les couleurs, la matière, la marque et le type de la
 * pièce. Sans dépendance, pour être essayé par `npm run test:dressing`.
 */

export type Usage = 'jamais' | 'oubliees';
export type Tri = 'recentes' | 'plus' | 'moins';
export type Filtres = { usage: Usage | null; couleur: string | null; saison: string | null; tri: Tri };

export const AUCUN_FILTRE: Filtres = { usage: null, couleur: null, saison: null, tri: 'recentes' };

export const USAGES: { id: Usage; label: string }[] = [
  { id: 'jamais', label: 'Jamais portées' },
  { id: 'oubliees', label: 'Oubliées depuis 3 mois' },
];

export const TRIS: { id: Tri; label: string }[] = [
  { id: 'recentes', label: 'Ajoutées récemment' },
  { id: 'plus', label: 'Les plus portées' },
  { id: 'moins', label: 'Les moins portées' },
];

/** Ce que la recherche et les filtres lisent d'une pièce. */
export type PieceFiltrable = {
  id: string;
  name: string;
  colors: string[];
  created_at: string;
  season: string | null;
  material: string | null;
  brand: string | null;
};

export type Contexte = {
  /** Ports de la pièce. */
  ports: (id: string) => number;
  /** Dernier port (« 2026-11-30 »), ou null. */
  dernier: (id: string) => string | null;
  /** Le jour d'il y a 90 jours (« 2026-09-09 ») : avant lui, une pièce est oubliée. */
  oubli: string;
  /** Les mots de la pièce que l'écran connaît : couleurs en toutes lettres, catégorie, type. */
  mots?: (p: PieceFiltrable) => string;
};

/** Minuscules, sans accents : « été » se trouve en tapant « ete ». */
export const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Le nombre de filtres posés (le tri n'en est pas un). */
export const actifs = (f: Filtres) => (f.usage ? 1 : 0) + (f.couleur ? 1 : 0) + (f.saison ? 1 : 0);

export function filtrer<P extends PieceFiltrable>(pieces: P[], f: Filtres, q: string, ctx: Contexte): P[] {
  let list = pieces.filter((p) => (!f.couleur || p.colors.includes(f.couleur)) && (!f.saison || p.season === f.saison));
  if (f.usage === 'jamais') list = list.filter((p) => ctx.ports(p.id) === 0);
  if (f.usage === 'oubliees') {
    list = list.filter((p) => {
      const d = ctx.dernier(p.id);
      return d === null || d < ctx.oubli;
    });
  }
  const k = norm(q.trim());
  if (k) {
    // Chaque mot tapé doit se trouver quelque part : « pull noir » trouve le pull noir, pas tous les noirs.
    const words = k.split(/\s+/);
    list = list.filter((p) => {
      const text = norm([p.name, p.colors.join(' '), p.material ?? '', p.brand ?? '', ctx.mots?.(p) ?? ''].join(' '));
      return words.every((w) => text.includes(w));
    });
  }
  const recent = (a: P, b: P) => Date.parse(b.created_at) - Date.parse(a.created_at);
  if (f.tri === 'plus') return [...list].sort((a, b) => ctx.ports(b.id) - ctx.ports(a.id) || recent(a, b));
  if (f.tri === 'moins') return [...list].sort((a, b) => ctx.ports(a.id) - ctx.ports(b.id) || recent(a, b));
  return [...list].sort(recent);
}

/** Les couleurs présentes dans le dressing, avec leur nombre de pièces, dans l'ordre de la palette donnée. */
export function couleursPresentes<C extends { id: string }>(pieces: PieceFiltrable[], palette: C[]): (C & { count: number })[] {
  return palette
    .map((c) => ({ ...c, count: pieces.filter((p) => p.colors.includes(c.id)).length }))
    .filter((c) => c.count > 0);
}
