/**
 * Les sections de l'accueil et leur ordre (« Personnaliser », 06/10 sur
 * l'app, 08/12 sur le site). Même liste, mêmes noms, mêmes règles que
 * `mobile/src/state/store.tsx` (`MODULE_LABELS`, `DEFAULT_MODULES`,
 * `normalizeModules`, `toggleModule`, `moveModule`), sauf « Prêts en
 * cours » : le prêt n'a pas de serveur, la section serait toujours vide.
 *
 * Comme sur l'app, c'est un réglage de l'appareil : il vit dans le cookie
 * `dk_accueil` (le serveur rend l'accueil dans le bon ordre, sans saut),
 * jamais en base.
 */
export type HomeModule = 'tenue' | 'semaine' | 'oubliees' | 'tendance' | 'porte' | 'nouveautes' | 'bilan';
export type ModuleState = { id: HomeModule; on: boolean };

export const MODULES_COOKIE = 'dk_accueil';

export const MODULE_LABELS: Record<HomeModule, { title: string; note: string }> = {
  tenue: { title: 'Tenue du jour', note: 'Ta tenue, de la tête aux pieds' },
  semaine: { title: 'Ta semaine', note: 'Tes tenues prévues, jour par jour, avec la météo' },
  oubliees: { title: 'À redécouvrir', note: 'Les pièces qui dorment' },
  tendance: { title: 'Tendance', note: 'Ce qui se porte, déjà dans ton dressing' },
  porte: { title: 'Le plus porté', note: 'Tes pièces fétiches' },
  nouveautes: { title: 'Nouveautés', note: 'Tes dernières pièces' },
  bilan: { title: 'Ton mois', note: 'Ce que tu portes vraiment' },
};

/** L'ordre et l'état d'un nouvel appareil : les quatre sections de toujours, les autres à ajouter. */
export const DEFAULT_MODULES: ModuleState[] = [
  { id: 'tenue', on: true },
  { id: 'semaine', on: true },
  { id: 'oubliees', on: true },
  { id: 'tendance', on: true },
  { id: 'porte', on: false },
  { id: 'nouveautes', on: false },
  { id: 'bilan', on: false },
];

const KNOWN = new Set<string>(DEFAULT_MODULES.map((m) => m.id));

/** Les sections affichées d'abord, dans leur ordre, puis les masquées : chaque flèche change l'accueil. */
const shownFirst = (list: ModuleState[]) => [...list.filter((m) => m.on), ...list.filter((m) => !m.on)];

/**
 * L'ordre enregistré, remis d'aplomb : les identifiants inconnus partent,
 * les sections nées depuis arrivent masquées, les affichées passent avant.
 */
export function normalizeModules(list: { id: string; on: boolean }[] | undefined | null): ModuleState[] {
  if (!list?.length) return DEFAULT_MODULES;
  const kept = list
    .filter((m, i, all) => KNOWN.has(m.id) && all.findIndex((x) => x.id === m.id) === i)
    .map((m) => ({ id: m.id as HomeModule, on: m.on }));
  // Rien de reconnu (cookie abîmé) : l'accueil d'origine plutôt qu'un accueil vide.
  if (!kept.length) return DEFAULT_MODULES;
  const have = new Set(kept.map((m) => m.id));
  return shownFirst([...kept, ...DEFAULT_MODULES.filter((m) => !have.has(m.id)).map((m) => ({ ...m, on: false }))]);
}

/** « tenue,semaine,-porte » : l'ordre, un moins devant une section masquée. */
export const serializeModules = (list: ModuleState[]) => list.map((m) => `${m.on ? '' : '-'}${m.id}`).join(',');

export function parseModules(raw: string | undefined | null): ModuleState[] {
  if (!raw) return DEFAULT_MODULES;
  const list = decodeURIComponent(raw)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => (x.startsWith('-') ? { id: x.slice(1), on: false } : { id: x, on: true }));
  return normalizeModules(list);
}

/** Affichée ou masquée, la section se range à la frontière des deux groupes. */
export function toggleModule(list: ModuleState[], id: HomeModule): ModuleState[] {
  const m = list.find((x) => x.id === id);
  if (!m) return list;
  const rest = list.filter((x) => x.id !== id);
  return [...rest.filter((x) => x.on), { ...m, on: !m.on }, ...rest.filter((x) => !x.on)];
}

/** On ne passe que par-dessus une section du même groupe : le déplacement se voit toujours à l'accueil. */
export function moveModule(list: ModuleState[], id: HomeModule, by: -1 | 1): ModuleState[] {
  const i = list.findIndex((m) => m.id === id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length || list[j].on !== list[i].on) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export const sameModules = (a: ModuleState[], b: ModuleState[]) => serializeModules(a) === serializeModules(b);
