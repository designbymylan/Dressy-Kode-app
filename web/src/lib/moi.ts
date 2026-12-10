/**
 * Les données de Profil (09/12), calculées comme l'écran Moi de l'app
 * (`mobile/src/screens/Me.tsx`, `state/profile.ts`, `state/store.tsx`) :
 * mêmes chiffres, même précision de Kodi, même prochaine réponse.
 */
import { PLANS, euros } from '@/lib/plans';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export type MePiece = {
  id: string;
  name: string;
  url: string | null;
  category_id: string;
  kind: string | null;
  colors: string[];
  wears: number;
  /** Prix d'achat en centimes, s'il est noté. */
  price: number | null;
  /** Jours depuis le dernier port, `null` si jamais portée. */
  lastWorn: number | null;
};

export type Silhouette = { shape: string | null; height: number | null; measures: Record<string, number | null>; sizes: { haut?: string | null; bas?: string | null; pointure?: string | null } };

export type Meter = { value: number | null; max: number | null };

export type MeData = {
  name: string;
  handle: string | null;
  since: string | null;
  avatar: string | null;
  pieces: MePiece[];
  /**
   * La carte de membre, seulement après la première tenue ou pour une abonnée (09/10).
   * `credits` (crédits unifiés, 09/12) : places restantes de l'offre + crédits
   * achetés, `null` sans limite ; `questions` : les questions incluses du mois.
   */
  member: { plan: string; price: string; credits: number | null; questions: Meter } | null;
  /** La quatrième case des raccourcis : la boutique quand l'offre se montre, sinon le style. */
  ready: boolean;
  styles: string[];
  love: { label: string; hex: string }[];
  avoid: { label: string; hex: string }[];
  sizes: string[];
  precision: number;
  next: { label: string; gain: number } | null;
};

/** « septembre », ou « aujourd’hui » pour un compte créé le jour même (`since`, remote.ts). */
export function memberSince(createdAt: string | null | undefined, today: string): string | null {
  if (!createdAt) return null;
  if (createdAt.slice(0, 10) === today) return 'aujourd’hui';
  return MONTHS[Number(createdAt.slice(5, 7)) - 1] ?? null;
}

/** Le nom tel que la personne veut le voir : prénom, prénom et nom, ou pseudonyme (`displayName`). */
export function displayName(p: { name: string; lastName: string | null; username: string | null; nameDisplay: string | null }): string {
  if (p.nameDisplay === 'pseudo' && p.username) return `@${p.username}`;
  if (p.nameDisplay === 'prenom_nom' && p.lastName) return `${p.name} ${p.lastName}`.trim();
  return p.name;
}

type Knows = { silhouette: Silhouette; styles: number; colours: number; occasions: number; city: boolean };

/** Précision de Kodi, de 0 à 100 : même barème que l'app (`precision`, state/profile.ts). */
export function precision(k: Knows): number {
  const s = k.silhouette;
  let n = 10;
  if (s.shape && s.shape !== 'inconnue' && s.shape !== 'unknown') n += 25;
  if (s.height) n += 10;
  n += Object.values(s.measures).filter(Boolean).length * 8;
  n += [s.sizes.haut, s.sizes.bas, s.sizes.pointure].filter(Boolean).length * 4;
  if (k.styles) n += 7;
  if (k.colours) n += 5;
  if (k.occasions) n += 4;
  if (k.city) n += 3;
  return Math.min(100, n);
}

/** La prochaine réponse qui ferait le plus progresser Kodi (`nextBestAnswer`). */
export function nextBestAnswer(k: Knows): { label: string; gain: number } | null {
  const s = k.silhouette;
  const list = [
    { ok: !!s.shape && s.shape !== 'inconnue' && s.shape !== 'unknown', label: 'ta silhouette', gain: 25 },
    { ok: !!s.height, label: 'ta taille', gain: 10 },
    { ok: !!s.measures.hanches, label: 'ton tour de hanches', gain: 8 },
    { ok: !!s.measures.taille, label: 'ton tour de taille', gain: 8 },
    { ok: !!s.measures.poitrine, label: 'ton tour de poitrine', gain: 8 },
    { ok: k.styles > 0, label: 'ton style', gain: 7 },
    { ok: !!s.sizes.haut, label: 'ta taille de haut', gain: 4 },
  ];
  const n = list.find((x) => !x.ok);
  return n ? { label: n.label, gain: n.gain } : null;
}

/** Part des pièces portées ces 90 derniers jours (`usageRate`). */
export const usageRate = (pieces: MePiece[]) =>
  pieces.length ? Math.round((pieces.filter((p) => p.lastWorn !== null && p.lastWorn <= 90).length / pieces.length) * 100) : 0;

/** Les trois chiffres de la carte : pièces, porté (ou sorties), coût par port (ou précision). */
export function meStats(pieces: MePiece[], knows: number): { v: string; l: string }[] {
  const worn30 = pieces.filter((x) => x.lastWorn !== null && x.lastWorn <= 30).length;
  const priced = pieces.filter((x) => x.price && x.wears > 0);
  const cpw = priced.length ? priced.reduce((n, x) => n + (x.price ?? 0), 0) / priced.reduce((n, x) => n + x.wears, 0) : null;
  return [
    { v: String(pieces.length), l: pieces.length > 1 ? 'pièces' : 'pièce' },
    pieces.some((x) => x.wears > 0) ? { v: `${usageRate(pieces)} %`, l: 'porté' } : { v: String(worn30), l: 'sorties' },
    cpw !== null ? { v: euros(Math.round(cpw)).replace(/\s*€$/u, ''), l: '€ par port' } : { v: `${knows} %`, l: 'précision' },
  ];
}

/**
 * La carte de membre : l'offre, son prix, les crédits et les questions du
 * mois. Le compte créateur se lit comme Sapologue sans limite, comme sur
 * l'app (`plan: isCreator ? 'atelier'`, remote.ts).
 */
export function memberCard(plan: string, period: string | null, credits: number | null, questions: Meter): MeData['member'] {
  const id = plan === 'createur' ? 'atelier' : plan;
  const p = PLANS.find((x) => x.id === id);
  if (!p) return { plan: 'Découverte', price: 'Gratuit, sans carte', credits, questions };
  return { plan: p.name, price: period === 'an' ? `${euros(p.cents.an)} par an` : `${euros(p.cents.mois)} par mois`, credits, questions };
}

/**
 * Les crédits montrés (crédits unifiés, 09/12) : ceux de `credit_status`
 * quand la base sait les dire ; sinon, en attendant la fonction, les places
 * restantes de l'offre (`piece_limit` moins les pièces), jamais négatives.
 */
export function creditsShown(status: { credits: number | null } | null, limit: number | null, pieces: number): number | null {
  if (status) return status.credits === null ? null : Math.max(0, status.credits);
  return limit === null ? null : Math.max(0, limit - pieces);
}
