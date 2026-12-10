/**
 * L'état de l'app. Deux modes :
 * - sans compte (ou compte de démonstration), tout vit sur le téléphone ;
 *   le profil sans compte est gardé entre deux lancements ;
 * - connecté (`account: 'connecte'`), chaque action est aussi enregistrée
 *   dans Supabase (state/remote.ts), et l'état est relu de la base au lancement.
 * L'interface change l'état tout de suite ; si l'enregistrement échoue, un
 * message le dit, sans bloquer.
 */
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EVENTS, PIECES, WEATHER, type Outfit, type Piece, type Weather } from '../data/wardrobe';
import { supabase } from '../lib/supabase';
import { derniereTenue, kodeReply, reponseGratuite, VARIANTE_LIBELLES, type KodeMessage, type KodeOutfit } from './kode';
import { todayOutfits } from './outfits';
import { DEMO_PROFILE, EMPTY_PROFILE, type Profile } from './profile';
import * as remote from './remote';
import { accorderJeton } from './push';
import type { Account, NotifChoice, PlanId, Period, Photo, Planned, Session } from './remote';
import { isoOf, newId, offsetOf, type Iso, type RdvEvent, type Trip } from './planning';
import { isActive, type JobRow } from './jobs';
import { RELIRE_APRES, jourIso, maintenant, semaine, type Contexte } from './contexte';
import { cleTenue, evite, garder, type Ecart, type Raison } from './ecarts';
import type { NoteDessin } from './notes';
import type { RowId } from '../ui/outfit';

export type { PlanId, Period, Planned, Session, NotifChoice };
export type { Silhouette, MeasureId, Profile } from './profile';
export type HomeModule = 'tenue' | 'semaine' | 'oubliees' | 'tendance' | 'porte' | 'nouveautes' | 'prets' | 'bilan';
export type Share = { id: string; pieceId: string; friend: string; mode: 'montrer' | 'preter' | 'donner' };
/** `go` (12/11) : la confirmation mène à la suite (« Voir »), vers un écran. */
export type ToastGo = { label: string; route: string; params?: object };
export type Toast = { id: number; text: string; undo?: boolean; warn?: boolean; go?: ToastGo };

/**
 * Mêmes valeurs que public.plan_limits() côté base (migration
 * quotas_generation, brief v6 du 31/10). null : sans limite. `capsule` porte
 * Fashion, `atelier` Sapologue ; Couture n'est plus vendue.
 */
export const LIMITS: Record<PlanId, { pieces: number | null; questions: number | null }> = {
  decouverte: { pieces: 15, questions: 5 },
  capsule: { pieces: 50, questions: 30 },
  atelier: { pieces: 100, questions: null },
  couture: { pieces: 100, questions: null },
};

/**
 * Les packs de crédits de la boutique (09/12 ; mêmes montants que
 * web/src/lib/plans.ts). 1 crédit = 1 pièce au-delà des places de l'offre, ou
 * 1 question à Kodi au-delà des questions du mois. Les identifiants `petit` et
 * `moyen` ne changent pas (Stripe : `dressy_places_<pack>`).
 */
export const CREDIT_PACKS = [
  { id: 'petit', credits: 10, cents: 199, name: '+10 crédits' },
  { id: 'moyen', credits: 30, cents: 499, name: '+30 crédits' },
] as const;
export type CreditPackId = (typeof CREDIT_PACKS)[number]['id'];

/** Les crédits de la démonstration : Alice (Fashion, 12 questions posées) a pris un pack de 10. */
const DEMO_PLACES = Math.max(0, (LIMITS.capsule.pieces ?? 0) - PIECES.length);
const DEMO_CREDITS: remote.Credits = { credits: DEMO_PLACES + 10, achetes: 10, places: DEMO_PLACES, kodiRestantes: (LIMITS.capsule.questions ?? 0) - 12 };

/**
 * Les générations offertes de la démonstration. Connecté, le compteur vient
 * de la base et ce nombre n'est jamais lu : l'app n'affiche que ce qui reste.
 */
const DEMO_GENERATIONS = 4;

export const MODULE_LABELS: Record<HomeModule, { title: string; note: string }> = {
  tenue: { title: 'Tenue du jour', note: 'Ta tenue, de la tête aux pieds' },
  semaine: { title: 'Ta semaine', note: 'Tes tenues prévues, jour par jour, avec la météo' },
  oubliees: { title: 'À redécouvrir', note: 'Les pièces qui dorment' },
  tendance: { title: 'Tendance', note: 'Ce qui se porte, déjà dans ton dressing' },
  porte: { title: 'Le plus porté', note: 'Tes pièces fétiches' },
  nouveautes: { title: 'Nouveautés', note: 'Tes dernières pièces' },
  prets: { title: 'Prêts en cours', note: 'Ce que tes amies ont' },
  bilan: { title: 'Ton mois', note: 'Ce que tu portes vraiment' },
};

type ModuleState = { id: HomeModule; on: boolean };

/** L'ordre et l'état des sections d'un nouvel espace : la tenue du jour en tête, puis la semaine. */
export const DEFAULT_MODULES: ModuleState[] = [
  { id: 'tenue', on: true },
  { id: 'semaine', on: true },
  { id: 'oubliees', on: true },
  { id: 'tendance', on: true },
  { id: 'porte', on: false },
  { id: 'nouveautes', on: false },
  { id: 'prets', on: false },
  { id: 'bilan', on: false },
];

/** Les sections affichées d'abord, dans leur ordre, puis les masquées : chaque flèche change l'accueil. */
const shownFirst = (list: ModuleState[]) => [...list.filter((m) => m.on), ...list.filter((m) => !m.on)];

/**
 * L'ordre enregistré, remis d'aplomb : la tenue du jour (devenue une section
 * le 06/10) reprend la tête si elle manque, « Tes tenues prévues » se fond
 * dans « Ta semaine », les sections nées depuis arrivent masquées, celles
 * qui n'existent plus partent.
 */
export function normalizeModules(list: { id: string; on: boolean }[] | undefined): ModuleState[] {
  if (!list) return DEFAULT_MODULES;
  const known = new Set<string>(DEFAULT_MODULES.map((m) => m.id));
  const prevues = list.find((m) => m.id === 'prevues')?.on;
  let kept = list
    .filter((m, i, all) => known.has(m.id) && all.findIndex((x) => x.id === m.id) === i)
    .map((m) => ({ id: m.id as HomeModule, on: m.id === 'semaine' && prevues ? true : m.on }));
  if (!kept.some((m) => m.id === 'tenue')) kept = [{ id: 'tenue', on: true }, ...kept];
  const have = new Set(kept.map((m) => m.id));
  return shownFirst([...kept, ...DEFAULT_MODULES.filter((m) => !have.has(m.id)).map((m) => ({ ...m, on: false }))]);
}

/**
 * Les rangées de la tenue du jour (22/11) : celles qu'on a fixées et celles qu'on
 * a retirées. Gardées d'un lancement à l'autre ; une rangée fixée garde la pièce
 * choisie même quand on demande une autre tenue ou qu'on actualise.
 */
export type Rangees = { verrous: Partial<Record<RowId, string>>; masquees: RowId[] };
const RANGEES_VIDES: Rangees = { verrous: {}, masquees: [] };

type State = {
  /** Le temps, au lancement, de relire la session et l'état gardé. */
  booting: boolean;
  onboarded: boolean;
  /**
   * « nouveau » : sans compte, tout reste sur ce téléphone ; « demo » : le
   * compte d'Alice ; « connecte » : un compte Supabase, tout y est enregistré.
   */
  account: 'nouveau' | 'demo' | 'connecte';
  /** La session ouverte, y compris quand le questionnaire reste à remplir. */
  session: Session | null;
  /** Compte créé, e-mail pas encore confirmé : l'espace partira à la première connexion. */
  pendingEmail: string | null;
  profile: Profile;
  pieces: Piece[];
  outfitIndex: number;
  rangees: Rangees;
  wornToday: string[] | null;
  /** Les tenues prévues, par date (AAAA-MM-JJ), sur le mois passé et les mois à venir. */
  planned: Record<Iso, Planned>;
  /** Les rendez-vous décrits par la personne (heure, type, importance, tenue voulue…). */
  events: RdvEvent[];
  trips: Trip[];
  /** Ce qu'elle accepte de recevoir ; null : pas encore demandé. */
  notifs: NotifChoice | null;
  /** Les tenues écartées par « Pas pour moi », les plus récentes d'abord. */
  ecarts: Ecart[];
  /** Les pièces aimées (cœurs), par identifiant. */
  coeurs: string[];
  /** Les notes données aux dessins de Kodi (18/11), par pièce. */
  notes: Record<string, NoteDessin>;
  /** Ce que Kodi retient de la personne (avec son accord « Kodi apprend de mes choix »). */
  souvenirs: remote.Souvenir[];
  /** Date de l'accord « Kodi apprend de mes choix » ; null sans accord. */
  gouts: string | null;
  /** Ce qui a été porté, jour par jour (« Je la porte ») : le bilan du dimanche s'en sert. */
  journal: Record<Iso, string[]>;
  messages: KodeMessage[];
  kodeUsed: number;
  kodeTyping: boolean;
  plan: PlanId;
  period: Period;
  /** Écart entre la limite de la base et celle de l'offre (pièces payées d'un crédit), déduit de `credits`. */
  extraPlaces: number;
  /** Les crédits, relus de `credit_status` ; `achetes` suit aussi les dépenses du téléphone. Les écrans lisent `creditsOf(s)`. */
  credits: remote.Credits;
  /** Générations d'image restantes (Image propre) ; null tant que la base n'a pas répondu. */
  gen: number | null;
  /** Compte créateur : aucune limite. */
  creator: boolean;
  packs: string[];
  modules: ModuleState[];
  density: 'aeree' | 'dense';
  shares: Share[];
  toast: Toast | null;
  undo: Piece[] | null;
  /** Les pièces déjà notées aujourd'hui avant le dernier port : l'annulation y revient. */
  undoJour: string[];
  /** Les photos confiées à Kodi pendant cette session, et leurs pièces. */
  jobs: JobRow[];
  /**
   * Photos choisies pendant le questionnaire, avant que le compte existe :
   * elles partent chez Kodi dès que la session s'ouvre (création du compte,
   * ou première connexion si l'e-mail était à confirmer).
   */
  pendingPhotos: Photo[];
  /** Pièces arrivées depuis l'ouverture de l'app : elles tombent sur la tringle à leur première apparition. */
  fresh: string[];
  /** Les données du jour (météo, fériés, vacances, tendances) reçues du serveur ; gardées pour le hors-ligne. */
  contexte: Contexte | null;
  /** Quand elles ont été reçues (ms) : relues au retour dans l'app après une heure. */
  contexteLu: number;
};

/** Au premier lancement : aucun profil, aucune pièce, l'offre gratuite. */
const initial: State = {
  booting: true,
  onboarded: false,
  account: 'nouveau',
  session: null,
  pendingEmail: null,
  profile: EMPTY_PROFILE,
  pieces: [],
  outfitIndex: 0,
  rangees: RANGEES_VIDES,
  wornToday: null,
  planned: {},
  events: [],
  trips: [],
  notifs: null,
  ecarts: [],
  coeurs: [],
  notes: {},
  souvenirs: [],
  gouts: null,
  journal: {},
  messages: [],
  kodeUsed: 0,
  kodeTyping: false,
  plan: 'decouverte',
  period: 'mois',
  extraPlaces: 0,
  credits: { credits: 15, achetes: 0, places: 15, kodiRestantes: 5 },
  gen: DEMO_GENERATIONS,
  creator: false,
  packs: [],
  modules: DEFAULT_MODULES,
  density: 'aeree',
  shares: [],
  toast: null,
  undo: null,
  undoJour: [],
  jobs: [],
  pendingPhotos: [],
  fresh: [],
  contexte: null,
  contexteLu: 0,
};

const fresh: State = { ...initial, booting: false };

/** Le compte d'Alice : 37 pièces, deux tenues prévues, l'offre Fashion entamée. */
const demo: State = {
  ...fresh,
  onboarded: true,
  account: 'demo',
  profile: DEMO_PROFILE,
  pieces: PIECES,
  planned: {
    [isoOf(1)]: { title: 'Noir sur noir, mais doux', pieces: ['r1', 'm2', 'c5', 'a2'] },
    [isoOf(4)]: { title: 'Net, sans raideur', pieces: ['m2', 'h5', 'b4', 'c2', 'a1'] },
  },
  events: demoEvents(),
  kodeUsed: 12,
  plan: 'capsule',
  credits: DEMO_CREDITS,
};

/** Où mène « Voir » quand des pièces arrivent : la grille du dressing, les plus récentes en tête. */
const VOIR_DRESSING: ToastGo = { label: 'Voir', route: 'Tabs', params: { screen: 'Dressing', params: { view: 'grille' } } };

const PREVUE = 'prevue-';
/** Cette tenue du jour est celle que la personne (ou Kodi, à sa demande) avait prévue. */
export const estPrevue = (o: Pick<Outfit, 'id'>) => o.id.startsWith(PREVUE);

/**
 * Les tenues du jour (12/11) : celle prévue pour aujourd'hui passe devant,
 * comme sur le site. Prévoir la veille puis découvrir une autre tenue le
 * matin cassait la promesse du planning. « Une autre » mène ensuite aux
 * propositions de Kodi ; écartée par « Pas pour moi », elle ne revient pas.
 */
export function tenuesDuJour(s: Pick<State, 'pieces' | 'planned' | 'ecarts' | 'coeurs'>, w: Weather | null): Outfit[] {
  const av = evite(s.ecarts, s.coeurs);
  const list = todayOutfits(s.pieces, w, av);
  const p = s.planned[isoOf(0)];
  if (!p) return list;
  const ids = new Set(s.pieces.map((x) => x.id));
  // Une pièce retirée du dressing depuis sort de la tenue ; à moins de deux, ce n'est plus une tenue.
  const pieces = p.pieces.filter((id) => ids.has(id));
  const key = cleTenue(pieces);
  if (pieces.length < 2 || av.tenues.has(key)) return list;
  return [{ id: `${PREVUE}${isoOf(0)}`, lead: p.title, em: '', pieces, why: 'Tu l’avais prévue pour aujourd’hui.' }, ...list.filter((o) => cleTenue(o.pieces) !== key)];
}

type Action =
  | { t: 'hydrate'; patch: Partial<State> }
  | { t: 'account'; acc: Account }
  | { t: 'resync'; acc: Account }
  | { t: 'session'; session: Session | null; pendingEmail: string | null }
  | { t: 'onboard'; profile: Profile; pieces: Piece[]; photos: Photo[] }
  | { t: 'pendingPhotos'; photos: Photo[] }
  | { t: 'demo' }
  | { t: 'profile'; patch: Partial<Profile> }
  | { t: 'restart' }
  | { t: 'wear'; ids: string[]; toast: string }
  | { t: 'undo' }
  | { t: 'nextOutfit' }
  | { t: 'rangees'; rangees: Rangees }
  | { t: 'verrou'; row: RowId; id: string | null }
  | { t: 'masquer'; row: RowId; masquee: boolean }
  | { t: 'addPiece'; piece: Piece }
  | { t: 'swapId'; from: string; to: string }
  | { t: 'removePiece'; id: string }
  | { t: 'updatePiece'; piece: Piece }
  | { t: 'plan'; date: Iso; outfit: Planned }
  | { t: 'unplan'; date: Iso }
  | { t: 'saveEvent'; event: RdvEvent }
  | { t: 'removeEvent'; id: string }
  | { t: 'saveTrip'; trip: Trip; days: Record<Iso, Planned> }
  | { t: 'removeTrip'; id: string }
  | { t: 'notifs'; choice: NotifChoice }
  | { t: 'ecart'; ecart: Ecart }
  | { t: 'coeur'; id: string; aime: boolean }
  | { t: 'note'; id: string; note: NoteDessin | null }
  | { t: 'removeSouvenir'; id: string }
  | { t: 'gouts'; date: string | null }
  | { t: 'ask'; message: KodeMessage; free?: boolean; credit?: Pool }
  | { t: 'answer'; message: KodeMessage; refund?: boolean; credit?: Pool }
  | { t: 'varianteServie'; id: string }
  | { t: 'setPlan'; plan: PlanId; period: Period }
  | { t: 'planSync'; plan: PlanId; period: Period; kodeUsed: number; credits: remote.Credits; gen: number | null; creator: boolean }
  | { t: 'gen'; gen: number | null }
  | { t: 'buyPack'; id: string }
  | { t: 'buyCredits'; credits: number }
  | { t: 'toggleModule'; id: HomeModule }
  | { t: 'moveModule'; id: HomeModule; by: -1 | 1 }
  | { t: 'resetModules' }
  | { t: 'density'; value: State['density'] }
  | { t: 'share'; share: Share }
  | { t: 'toast'; text: string; undo?: boolean; warn?: boolean; go?: ToastGo }
  | { t: 'newChat' }
  | { t: 'hideToast' }
  | { t: 'jobs'; jobs: JobRow[] }
  | { t: 'pieces'; pieces: Piece[] }
  | { t: 'landed'; id: string }
  | { t: 'dropJob'; id: string }
  | { t: 'contexte'; contexte: Contexte; at: number };

let toastId = 0;
/** Dernière lecture des tâches de Kodi : l'écran d'ajout lit toutes les 2 s, le suivi de fond n'a pas à doubler. */
let lastJobsRead = 0;

function reducer(s: State, a: Action): State {
  switch (a.t) {
    case 'hydrate':
      return {
        ...s,
        ...a.patch,
        ...(a.patch.account === 'demo' && a.patch.pieces ? { pieces: refreshDemo(a.patch.pieces) } : {}),
        // Un profil sauvegardé avant le 07/10 n'a ni nom, ni pseudo, ni photo.
        ...(a.patch.profile ? { profile: { ...EMPTY_PROFILE, ...(a.patch.account === 'demo' ? { lastName: DEMO_PROFILE.lastName, username: DEMO_PROFILE.username } : {}), ...a.patch.profile } } : {}),
        ...(a.patch.modules ? { modules: normalizeModules(a.patch.modules) } : {}),
        ...(a.patch.planned ? { planned: normalizePlanned(a.patch.planned) } : {}),
        // La tenue portée ce matin le reste après un relancement : pas de second « Je la porte » qui compterait deux ports.
        wornToday: (a.patch.journal ?? s.journal)[isoOf(0)] ?? null,
        booting: false,
      };
    case 'account': {
      const { acc } = a;
      // Questionnaire pas encore rempli : on garde la session et on repart de l'onboarding.
      return {
        ...fresh,
        modules: s.modules,
        density: s.density,
        session: acc.session,
        onboarded: acc.onboarded,
        account: acc.onboarded ? 'connecte' : 'nouveau',
        profile: acc.onboarded ? acc.profile : { ...EMPTY_PROFILE, name: acc.profile.name, email: acc.session.email },
        pieces: acc.pieces,
        planned: acc.planned,
        events: acc.events,
        trips: acc.trips,
        notifs: acc.notifs ?? s.notifs,
        ecarts: acc.ecarts,
        coeurs: acc.coeurs,
        notes: acc.notes,
        souvenirs: acc.souvenirs,
        gouts: acc.gouts,
        journal: acc.journal,
        wornToday: acc.journal[isoOf(0)] ?? null,
        messages: acc.messages,
        kodeUsed: acc.kodeUsed,
        extraPlaces: placesGagnees(acc.plan, acc.creator, acc.pieces.length, acc.credits),
        credits: acc.credits,
        gen: acc.gen,
        creator: acc.creator,
        plan: acc.plan,
        period: acc.period,
      };
    }
    case 'resync': {
      // Tirer pour actualiser (12/11) : ce que le compte sait remplace ce que le téléphone croyait,
      // sans rien toucher de l'écran en cours (tenue montrée, dessins suivis, message, données du jour).
      const { acc } = a;
      if (s.account !== 'connecte' || !acc.onboarded) return s;
      const known = new Set(s.pieces.map((p) => p.id));
      const arrived = acc.pieces.filter((p) => !known.has(p.id));
      return {
        ...s,
        session: acc.session,
        profile: acc.profile,
        pieces: acc.pieces,
        fresh: [...s.fresh, ...arrived.map((p) => p.id)],
        planned: acc.planned,
        events: acc.events,
        trips: acc.trips,
        ecarts: acc.ecarts,
        coeurs: acc.coeurs,
        notes: acc.notes,
        souvenirs: acc.souvenirs,
        gouts: acc.gouts,
        journal: acc.journal,
        wornToday: acc.journal[isoOf(0)] ?? null,
        // Une réponse en route n'est pas encore en base : la conversation à l'écran reste.
        messages: s.kodeTyping ? s.messages : acc.messages,
        kodeUsed: acc.kodeUsed,
        extraPlaces: placesGagnees(acc.plan, acc.creator, acc.pieces.length, acc.credits),
        credits: acc.credits,
        gen: acc.gen,
        creator: acc.creator,
        plan: acc.plan,
        period: acc.period,
        // Un « Annuler » d'avant la relecture remettrait d'anciennes pièces : il n'a plus cours.
        undo: null,
        undoJour: [],
        toast: arrived.length ? { id: ++toastId, text: arrived.length > 1 ? `${arrived.length} pièces rejoignent tes portants` : `${arrived[0].name} rejoint tes portants`, go: VOIR_DRESSING } : s.toast?.undo ? null : s.toast,
      };
    }
    case 'session':
      return { ...s, session: a.session, pendingEmail: a.pendingEmail };
    case 'onboard':
      return {
        ...fresh,
        modules: s.modules,
        density: s.density,
        session: s.session,
        pendingEmail: s.pendingEmail,
        account: s.session ? 'connecte' : 'nouveau',
        onboarded: true,
        profile: a.profile,
        pieces: a.pieces,
        pendingPhotos: a.photos,
        // Répondu pendant le questionnaire (étape des rappels).
        notifs: s.notifs,
      };
    case 'pendingPhotos':
      return { ...s, pendingPhotos: a.photos };
    case 'demo':
      return { ...demo };
    case 'profile':
      return { ...s, profile: { ...s.profile, ...a.patch } };
    case 'restart':
      return { ...fresh };
    case 'wear': {
      // Comme la base (un port par pièce et par jour) : une pièce déjà notée aujourd'hui ne compte pas deux fois,
      // et la tenue du matin reste au journal quand on note une pièce de plus depuis sa fiche.
      const today = isoOf(0);
      const before = s.journal[today] ?? [];
      const fresh = a.ids.filter((id) => !before.includes(id));
      const ids = new Set(fresh);
      const day = [...before, ...fresh];
      return {
        ...s,
        undo: s.pieces,
        undoJour: before,
        wornToday: day,
        journal: { ...s.journal, [today]: day },
        pieces: s.pieces.map((p) => (ids.has(p.id) ? { ...p, wears: p.wears + 1, lastWorn: 0 } : p)),
        toast: { id: ++toastId, text: a.toast, undo: true },
      };
    }
    case 'undo': {
      if (!s.undo) return s;
      // Un port annulé quitte aussi le journal du jour ; ce qui était noté avant reste.
      const journal = { ...s.journal };
      if (s.undoJour.length) journal[isoOf(0)] = s.undoJour;
      else delete journal[isoOf(0)];
      return { ...s, pieces: s.undo, undo: null, undoJour: [], wornToday: s.undoJour.length ? s.undoJour : null, journal, toast: null };
    }
    case 'nextOutfit':
      return { ...s, outfitIndex: (s.outfitIndex + 1) % Math.max(1, tenuesDuJour(s, meteoDe(s).jours[0]).length), wornToday: null };
    case 'rangees':
      return { ...s, rangees: { verrous: a.rangees.verrous ?? {}, masquees: a.rangees.masquees ?? [] } };
    case 'verrou': {
      const verrous = { ...s.rangees.verrous };
      if (a.id) verrous[a.row] = a.id;
      else delete verrous[a.row];
      return { ...s, rangees: { ...s.rangees, verrous } };
    }
    case 'masquer': {
      // Une rangée retirée n'est plus fixée : rien à garder là où il n'y a plus rien.
      const verrous = { ...s.rangees.verrous };
      if (a.masquee) delete verrous[a.row];
      const rest = s.rangees.masquees.filter((r) => r !== a.row);
      return { ...s, rangees: { verrous, masquees: a.masquee ? [...rest, a.row] : rest } };
    }
    case 'ecart':
      // La tenue écartée sort de la liste : le même rang montre déjà la suivante.
      return { ...s, ecarts: garder([a.ecart, ...s.ecarts]), wornToday: null };
    case 'coeur':
      return { ...s, coeurs: a.aime ? [a.id, ...s.coeurs.filter((x) => x !== a.id)] : s.coeurs.filter((x) => x !== a.id) };
    case 'note': {
      const notes = { ...s.notes };
      if (a.note) notes[a.id] = a.note;
      else delete notes[a.id];
      return { ...s, notes };
    }
    case 'removeSouvenir':
      return { ...s, souvenirs: s.souvenirs.filter((x) => x.id !== a.id) };
    case 'gouts':
      // Retiré, l'accord emporte les souvenirs : les cœurs restent, ce sont des favoris.
      return { ...s, gouts: a.date, souvenirs: a.date ? s.souvenirs : [] };
    case 'addPiece':
      // Dressing plein : la pièce prend un crédit et garde sa place (la base fait de même).
      return { ...s, ...(prendCredit(s) ? { extraPlaces: s.extraPlaces + 1, credits: { ...s.credits, achetes: s.credits.achetes - 1 } } : null), pieces: [a.piece, ...s.pieces], fresh: [...s.fresh, a.piece.id], toast: { id: ++toastId, text: `${a.piece.name} rejoint tes portants`, go: VOIR_DRESSING } };
    case 'swapId': {
      // La base a donné son identifiant à une pièce ajoutée : on le reporte partout où elle apparaît.
      const swap = (id: string) => (id === a.from ? a.to : id);
      const planned = Object.fromEntries(Object.entries(s.planned).map(([d, o]) => [d, { ...o, pieces: o.pieces.map(swap) }]));
      return { ...s, pieces: s.pieces.map((p) => (p.id === a.from ? { ...p, id: a.to } : p)), planned, coeurs: s.coeurs.map(swap), fresh: s.fresh.map(swap), undo: s.undo?.map((p) => (p.id === a.from ? { ...p, id: a.to } : p)) ?? null };
    }
    case 'updatePiece':
      return { ...s, pieces: s.pieces.map((p) => (p.id === a.piece.id ? a.piece : p)), toast: { id: ++toastId, text: 'Étiquette enregistrée' } };
    case 'removePiece':
      return { ...s, undo: s.pieces, pieces: s.pieces.filter((p) => p.id !== a.id), toast: { id: ++toastId, text: 'Pièce retirée du dressing', undo: true } };
    case 'plan':
      return { ...s, planned: { ...s.planned, [a.date]: a.outfit } };
    case 'unplan': {
      const planned = { ...s.planned };
      delete planned[a.date];
      return { ...s, planned };
    }
    case 'saveEvent':
      return { ...s, events: [...s.events.filter((e) => e.id !== a.event.id), a.event].sort((x, z) => (x.date + (x.time ?? '')).localeCompare(z.date + (z.time ?? ''))) };
    case 'removeEvent':
      return { ...s, events: s.events.filter((e) => e.id !== a.id) };
    case 'saveTrip':
      return { ...s, trips: [...s.trips.filter((t) => t.id !== a.trip.id), a.trip].sort((x, z) => x.start.localeCompare(z.start)), planned: { ...s.planned, ...a.days } };
    case 'removeTrip':
      return {
        ...s,
        trips: s.trips.filter((t) => t.id !== a.id),
        planned: Object.fromEntries(Object.entries(s.planned).filter(([, o]) => o.tripId !== a.id)),
      };
    case 'notifs':
      return { ...s, notifs: a.choice };
    case 'ask':
      return { ...s, ...depense(s, a.credit, -1), messages: [...s.messages, a.message], kodeUsed: a.free ? s.kodeUsed : s.kodeUsed + 1, kodeTyping: true };
    case 'varianteServie':
      return { ...s, messages: s.messages.map((m) => (m.id === a.id && m.variante ? { ...m, variante: { ...m.variante, servie: true } } : m)) };
    case 'answer':
      return { ...s, ...(a.refund ? depense(s, a.credit, 1) : null), messages: [...s.messages, a.message], kodeTyping: false, kodeUsed: a.refund ? Math.max(0, s.kodeUsed - 1) : s.kodeUsed };
    case 'setPlan':
      return { ...s, plan: a.plan, period: a.period, toast: { id: ++toastId, text: a.plan === 'decouverte' ? 'Retour à Découverte' : 'Ton offre est active' } };
    case 'planSync': {
      const changed = a.plan !== s.plan;
      return { ...s, plan: a.plan, period: a.period, kodeUsed: a.kodeUsed, extraPlaces: placesGagnees(a.plan, a.creator, s.pieces.length, a.credits), credits: a.credits, gen: a.gen, creator: a.creator, toast: changed ? { id: ++toastId, text: a.plan === 'decouverte' ? 'Retour à Découverte' : 'Ton offre est active' } : s.toast };
    }
    case 'buyPack':
      return s.packs.includes(a.id) ? s : { ...s, packs: [...s.packs, a.id], toast: { id: ++toastId, text: 'Achat confirmé, c’est débloqué' } };
    case 'buyCredits':
      return { ...s, credits: { ...s.credits, achetes: s.credits.achetes + a.credits }, toast: { id: ++toastId, text: `+${a.credits} crédits ajoutés` } };
    case 'gen':
      return { ...s, gen: a.gen };
    case 'toggleModule': {
      // Affichée ou masquée, la section se range à la frontière des deux groupes.
      const m = s.modules.find((x) => x.id === a.id);
      if (!m) return s;
      const rest = s.modules.filter((x) => x.id !== a.id);
      return { ...s, modules: [...rest.filter((x) => x.on), { ...m, on: !m.on }, ...rest.filter((x) => !x.on)] };
    }
    case 'moveModule': {
      // On ne passe que par-dessus une section du même groupe : le déplacement se voit toujours à l'accueil.
      const i = s.modules.findIndex((m) => m.id === a.id);
      const j = i + a.by;
      if (i < 0 || j < 0 || j >= s.modules.length || s.modules[j].on !== s.modules[i].on) return s;
      const modules = [...s.modules];
      [modules[i], modules[j]] = [modules[j], modules[i]];
      return { ...s, modules };
    }
    case 'resetModules':
      return { ...s, modules: DEFAULT_MODULES };
    case 'density':
      return { ...s, density: a.value };
    case 'share':
      return { ...s, shares: [a.share, ...s.shares] };
    case 'toast':
      return { ...s, toast: { id: ++toastId, text: a.text, undo: a.undo, warn: a.warn, go: a.go } };
    case 'newChat':
      return { ...s, messages: [], kodeTyping: false };
    case 'hideToast':
      return { ...s, toast: null, undo: null };
    case 'jobs': {
      // Les lignes relues remplacent celles de mêmes photos ; les autres photos restent suivies.
      const photos = new Set(a.jobs.map((j) => j.source_paths[0]));
      return { ...s, jobs: [...s.jobs.filter((j) => !photos.has(j.source_paths[0])), ...a.jobs] };
    }
    case 'pieces': {
      const known = new Set(s.pieces.map((p) => p.id));
      const arrived = a.pieces.filter((p) => !known.has(p.id));
      return {
        ...s,
        pieces: a.pieces,
        fresh: [...s.fresh, ...arrived.map((p) => p.id)],
        toast: arrived.length ? { id: ++toastId, text: arrived.length > 1 ? `${arrived.length} pièces rejoignent tes portants` : `${arrived[0].name} rejoint tes portants`, go: VOIR_DRESSING } : s.toast,
      };
    }
    case 'landed':
      return { ...s, fresh: s.fresh.filter((id) => id !== a.id) };
    case 'dropJob':
      return { ...s, jobs: s.jobs.filter((j) => j.id !== a.id) };
    case 'contexte':
      return { ...s, contexte: a.contexte, contexteLu: a.at };
  }
}

/* ---- Ce qui est gardé sur le téléphone ---- */

const SAVED = 'dresskode:etat:v1';
/**
 * Une démo sauvegardée sur le téléphone avant le 07/10 reprend les photos et
 * les noms des pièces de démonstration ; ses ports et ses dates restent.
 */
function refreshDemo(pieces: Piece[]): Piece[] {
  const ref = new Map(PIECES.map((p) => [p.id, p]));
  const known = new Set(pieces.map((p) => p.id));
  const updated = pieces.map((p) => {
    const r = ref.get(p.id);
    return r?.image ? { ...p, name: r.name, color: r.color, swatch: r.swatch, material: r.material, tint: r.tint, image: r.image } : p;
  });
  return [...updated, ...PIECES.filter((p) => p.image && !known.has(p.id))];
}

const KEPT = ['onboarded', 'account', 'session', 'pendingEmail', 'profile', 'pieces', 'pendingPhotos', 'planned', 'events', 'trips', 'notifs', 'ecarts', 'coeurs', 'notes', 'rangees', 'journal', 'messages', 'kodeUsed', 'plan', 'period', 'extraPlaces', 'credits', 'gen', 'creator', 'packs', 'modules', 'density', 'shares', 'contexte', 'contexteLu'] as const;

async function readSaved(): Promise<Partial<State> | null> {
  try {
    const raw = await AsyncStorage.getItem(SAVED);
    const v = raw ? (JSON.parse(raw) as Partial<State> & { savedOn?: Iso }) : null;
    if (!v || !Array.isArray(v.pieces) || !v.profile) return null;
    // Les jours passent aussi quand l'app dort : « dernier port » et « ajoutée il y a » vieillissent d'autant,
    // sinon, sans compte, la rotation des tenues et les pièces qui dorment se figeraient au jour de la sauvegarde.
    const days = v.savedOn ? Math.max(0, -offsetOf(v.savedOn)) : 0;
    const { savedOn: _, ...state } = v;
    if (!days) return state;
    return { ...state, pieces: v.pieces.map((p) => ({ ...p, lastWorn: p.lastWorn === null ? null : p.lastWorn + days, addedDaysAgo: p.addedDaysAgo + days })) };
  } catch {
    return null;
  }
}

const forget = () => AsyncStorage.removeItem(SAVED).catch(() => undefined);

/** Au lancement, le réseau a quelques secondes : au-delà, l'app s'ouvre sur le dernier état connu. */
const LANCEMENT_MS = 8000;
const aTemps = <T,>(p: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`pas de réponse en ${ms / 1000} s`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });

/* ---- Actions ---- */

const OFFLINE = 'Ce changement n’a pas pu être enregistré. Vérifie ta connexion.';
const NETWORK = 'Pas de connexion. Réessaie quand tu as du réseau.';

type Undo = { kind: 'wear'; ids: string[] } | { kind: 'remove'; id: string } | null;

function useActions(dispatch: (a: Action) => void, getState: () => State) {
  const lastUndo = useRef<Undo>(null);
  const profileTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  return useMemo(() => {
    /** La session, si l'état actuel est bien celui d'un compte connecté. */
    const live = () => {
      const s = getState();
      return s.account === 'connecte' ? s.session : null;
    };
    /** Enregistre sans bloquer ; en cas d'échec, un message le dit. */
    const sync = (job: Promise<unknown>) =>
      job.catch((e: unknown) => {
        console.warn('[supabase]', e instanceof Error ? e.message : e);
        // Un refus écrit pour être lu (dressing plein, plus de crédit) se montre tel quel.
        dispatch({ t: 'toast', text: e instanceof remote.Refus ? e.message : OFFLINE, warn: true });
      });

    /** Envoie un espace rempli sur ce téléphone vers le compte, puis relit tout. */
    const push = async (session: Session, profile: Profile, pieces: Piece[], planned: Record<Iso, Planned>, events: RdvEvent[] = [], trips: Trip[] = []) => {
      const ids = await remote.addPieces(session, pieces);
      const idOf = new Map(pieces.map((p, i) => [p.id, ids[i]]));
      const saved = pieces.map((p, i) => ({ ...p, id: ids[i] }));
      // Les voyages d'abord : leurs tenues y renvoient.
      for (const t of trips) await remote.saveTrip(session, t);
      for (const e of events) await remote.saveEvent(session, e);
      for (const [date, o] of Object.entries(planned)) {
        if (date < isoOf(0)) continue;
        await remote.plan(session, date, { ...o, pieces: o.pieces.map((id) => idOf.get(id) ?? id) }, saved);
      }
      // En dernier : le compte n'est marqué « rempli » qu'une fois tout arrivé.
      await remote.saveProfile(session, profile, true);
      const acc = await remote.loadAccount();
      if (acc) dispatch({ t: 'account', acc });
    };

    /**
     * Les photos du questionnaire partent chez Kodi, une fois le compte prêt :
     * l'agent repère et dessine leurs pièces, qui arrivent sur les portants
     * (suivies en tâche de fond, voir plus bas).
     */
    const sendPending = async (session: Session, photos: Photo[]) => {
      if (!photos.length) return;
      const r = await remote.sendPhotos(session, photos, '').catch((e: unknown) => ({ ok: false as const, message: e instanceof Error ? e.message : String(e) }));
      dispatch({ t: 'pendingPhotos', photos: [] });
      if (!r.ok) {
        console.warn('[supabase] photos du questionnaire :', r.message);
        return dispatch({ t: 'toast', text: 'Tes photos n’ont pas pu partir chez Kodi. Tu peux les ajouter depuis ton dressing.', warn: true });
      }
      dispatch({ t: 'jobs', jobs: r.jobs });
      dispatch({ t: 'toast', text: photos.length > 1 ? `Kodi dessine les pièces de tes ${photos.length} photos` : 'Kodi dessine les pièces de ta photo' });
    };

    return {
      completeOnboarding: (profile: Profile, pieces: Piece[], photos: Photo[] = []) => {
        const { session } = getState();
        dispatch({ t: 'onboard', profile: { ...profile, email: session?.email ?? profile.email }, pieces, photos });
        if (session) sync(push(session, profile, pieces, {}).then(() => sendPending(session, photos)));
      },

      /** Crée le compte. Sans confirmation d'e-mail demandée, la session s'ouvre tout de suite. */
      signUp: async (email: string, password: string, name: string): Promise<remote.Result<{ confirm: boolean }>> => {
        try {
          const r = await remote.signUp(email, password, name);
          if (!r.ok) return r;
          if (r.confirm) {
            dispatch({ t: 'session', session: null, pendingEmail: email.trim().toLowerCase() });
          } else {
            const acc = await remote.loadAccount();
            const s = getState();
            if (acc && !acc.onboarded && s.onboarded && s.account === 'nouveau') {
              // Compte créé après coup (depuis Moi ou l'ajout d'une pièce) : l'espace
              // rempli sur ce téléphone part sur le compte, puis les photos en attente.
              dispatch({ t: 'session', session: acc.session, pendingEmail: null });
              await push(acc.session, s.profile, s.pieces, s.planned, s.events, s.trips);
              await sendPending(acc.session, s.pendingPhotos);
            } else {
              dispatch({ t: 'session', session: acc?.session ?? null, pendingEmail: null });
            }
          }
          return r;
        } catch {
          return { ok: false, message: NETWORK };
        }
      },

      /**
       * Se connecte et relit le compte. Si ce téléphone a un espace rempli sans
       * compte et que le compte, lui, est vierge, l'espace part sur le compte.
       */
      signIn: async (email: string, password: string): Promise<remote.Result<{ next: 'app' | 'onboarding' }>> => {
        try {
          const r = await remote.signIn(email, password);
          if (!r.ok) return r;
          const acc = await remote.loadAccount();
          if (!acc) return { ok: false, message: 'Connexion ouverte, mais ton compte n’a pas pu être lu. Réessaie.' };
          const s = getState();
          if (!acc.onboarded && s.onboarded && s.account === 'nouveau') {
            dispatch({ t: 'session', session: acc.session, pendingEmail: null });
            await push(acc.session, s.profile, s.pieces, s.planned, s.events, s.trips);
            dispatch({ t: 'toast', text: 'Ton espace est enregistré sur ton compte' });
            // Les photos du questionnaire attendaient le compte : elles partent maintenant.
            await sendPending(acc.session, s.pendingPhotos);
            return { ok: true, next: 'app' };
          }
          dispatch({ t: 'account', acc });
          // Compte déjà rempli : l'espace du téléphone cède la place au compte,
          // mais les photos confiées au questionnaire partent quand même.
          if (acc.onboarded) await sendPending(acc.session, s.pendingPhotos);
          return { ok: true, next: acc.onboarded ? 'app' : 'onboarding' };
        } catch {
          return { ok: false, message: NETWORK };
        }
      },

      logout: async () => {
        // Cet appareil ne reçoit plus les notifications de ce compte (avant la sortie : il faut encore la session).
        if (getState().session) await accorderJeton(false);
        if (getState().session) await remote.signOut();
        await forget();
        dispatch({ t: 'restart' });
      },
      loginDemo: () => dispatch({ t: 'demo' }),
      setProfile: (patch: Partial<Profile>) => {
        dispatch({ t: 'profile', patch });
        if (!live()) return;
        // Les règles et curseurs envoient beaucoup de petits changements : on enregistre une fois posés.
        if (profileTimer.current) clearTimeout(profileTimer.current);
        profileTimer.current = setTimeout(() => {
          const session = live();
          if (session) sync(remote.saveProfile(session, getState().profile));
        }, 700);
      },
      /** Prénom, nom, pseudonyme, ce qui s'affiche : enregistré avant d'être montré, pour qu'un pseudo pris ne se perde pas. */
      saveIdentity: async (patch: Pick<Profile, 'name' | 'lastName' | 'username' | 'nameDisplay'>): Promise<remote.Result> => {
        const session = live();
        if (session) {
          const r = await remote.saveIdentity(session, { ...getState().profile, ...patch });
          if (!r.ok) return r;
        }
        dispatch({ t: 'profile', patch });
        return { ok: true };
      },
      /** La photo de profil : sur le téléphone sans compte, dans l'espace avec un compte ; `null` la retire. */
      setAvatar: async (photo: Photo | null): Promise<remote.Result> => {
        const session = live();
        if (!photo) {
          if (session) sync(remote.removeAvatar(session));
          dispatch({ t: 'profile', patch: { avatar: null, avatarPath: null } });
          return { ok: true };
        }
        if (!session) {
          dispatch({ t: 'profile', patch: { avatar: photo.uri, avatarPath: null } });
          return { ok: true };
        }
        const r = await remote.uploadAvatar(session, photo);
        if (r.ok) dispatch({ t: 'profile', patch: { avatar: r.url, avatarPath: r.path } });
        return r;
      },
      restart: () => {
        forget();
        dispatch({ t: 'restart' });
      },

      /* ---- Tes données (RGPD, 09/10) ---- */

      /**
       * L'accord pour la taille, la silhouette et les mesures. Retiré, tout
       * cela est effacé, sur le téléphone comme dans le compte (la base le
       * fait aussi d'elle-même à la réception du retrait).
       */
      setBodyConsent: async (granted: boolean) => {
        const session = live();
        const patch: Partial<Profile> = granted
          ? { bodyConsent: new Date().toISOString() }
          : { bodyConsent: null, height: null, weight: null, silhouette: null, silhouetteSource: null, measures: {} };
        if (session) {
          try {
            await remote.saveConsent(session, 'silhouette', granted);
          } catch (e) {
            console.warn('[supabase] accord :', e instanceof Error ? e.message : e);
            dispatch({ t: 'toast', text: OFFLINE, warn: true });
            return false;
          }
        }
        dispatch({ t: 'profile', patch });
        if (session && !granted) sync(remote.saveProfile(session, { ...getState().profile, ...patch }));
        dispatch({ t: 'toast', text: granted ? 'Merci. Tu peux retirer ton accord à tout moment.' : 'Accord retiré : ta silhouette et tes mesures sont effacées' });
        return true;
      },
      /** Toutes tes données dans un fichier : le lien s'ouvre dans le navigateur. */
      exportData: async (): Promise<remote.Result> => {
        if (!live()) return { ok: false, message: 'Sans compte, tout reste sur ce téléphone : rien n’est gardé chez nous.' };
        const r = await remote.exportData().catch(() => ({ ok: false as const, message: NETWORK }));
        if (r.ok) await Linking.openURL(r.url);
        return r;
      },
      /** Supprime le compte pour de bon, puis repart de la bienvenue. */
      deleteAccount: async (): Promise<remote.Result> => {
        if (!live()) {
          await forget();
          dispatch({ t: 'restart' });
          dispatch({ t: 'toast', text: 'Ce téléphone est effacé' });
          return { ok: true };
        }
        const r = await remote.deleteAccount().catch(() => ({ ok: false as const, message: NETWORK }));
        if (!r.ok) return r;
        await remote.signOut().catch(() => undefined);
        await forget();
        dispatch({ t: 'restart' });
        dispatch({ t: 'toast', text: 'Ton compte et tes données sont effacés' });
        return { ok: true };
      },
      wear: (ids: string[], toast = 'Notée dans ton journal') => {
        // L'annulation ne retire que ce port-ci, pas une pièce déjà notée plus tôt dans la journée.
        const before = new Set(getState().journal[isoOf(0)] ?? []);
        dispatch({ t: 'wear', ids, toast });
        lastUndo.current = { kind: 'wear', ids: ids.filter((id) => !before.has(id)) };
        if (live()) sync(remote.wear(ids));
      },
      undo: () => {
        dispatch({ t: 'undo' });
        const u = lastUndo.current;
        lastUndo.current = null;
        if (!u || !live()) return;
        sync(u.kind === 'wear' ? remote.unwear(u.ids) : remote.setPieceStatus(u.id, 'active'));
      },
      nextOutfit: () => dispatch({ t: 'nextOutfit' }),
      /** Fixe une rangée de la tenue du jour sur cette pièce (`null` : la libère). */
      verrouiller: (row: RowId, id: string | null) => dispatch({ t: 'verrou', row, id }),
      /** Retire une rangée de la tenue du jour (pas de veste, pas d'accessoires), ou la remet. */
      masquerRangee: (row: RowId, masquee: boolean) => dispatch({ t: 'masquer', row, masquee }),
      /**
       * « Pas pour moi » : la tenue montrée est écartée, avec sa raison. Elle
       * ne revient plus ; la raison part chez Kodi avec le compte. Rend vrai
       * s'il reste d'autres tenues à proposer aujourd'hui.
       */
      ecarter: (pieces: string[], raison: Raison, cibles: string[] = [], proposee?: string[]) => {
        const ecart: Ecart = { id: newId(), date: isoOf(0), pieces, raison, cibles, ...(proposee && cleTenue(proposee) !== cleTenue(pieces) ? { proposee } : {}) };
        const before = getState();
        dispatch({ t: 'ecart', ecart });
        const session = live();
        if (session) sync(remote.saveEcart(session, ecart));
        // L'état n'est relu qu'au prochain rendu : la liste d'après se calcule ici.
        const left = todayOutfits(before.pieces, meteoDe(before).jours[0], evite(garder([ecart, ...before.ecarts]), before.coeurs));
        const gone = new Set([cleTenue(pieces), ...(proposee ? [cleTenue(proposee)] : [])]);
        const more = left.some((o) => !gone.has(cleTenue(o.pieces)));
        dispatch({ t: 'toast', text: more ? 'Noté. Kodi ne te la proposera plus.' : 'Noté. Ajoute une pièce ou deux : Kodi aura plus de choix.' });
        return more;
      },
      /**
       * Les trois notes données au dessin d'une pièce (18/11). Elles s'affichent aussitôt ;
       * si la base refuse, l'ancienne note revient et un message le dit.
       */
      ratePiece: (id: string, note: NoteDessin) => {
        const avant = getState().notes[id] ?? null;
        dispatch({ t: 'note', id, note });
        dispatch({ t: 'toast', text: 'Merci pour ta note' });
        const session = live();
        if (session) {
          sync(
            remote.saveNote(session, id, note).catch((e: unknown) => {
              dispatch({ t: 'note', id, note: avant });
              throw e;
            }),
          );
        }
      },
      /**
       * Un cœur sur une pièce : posé ou retiré, gardé dans « Mes choix » et
       * dans les favoris du dressing. Le cœur change aussitôt ; si la base
       * refuse, il revient comme avant (et un message le dit).
       */
      coeur: (id: string) => {
        const aime = !getState().coeurs.includes(id);
        dispatch({ t: 'coeur', id, aime });
        const session = live();
        if (session) {
          sync(
            remote.setCoeur(session, id, aime).catch((e: unknown) => {
              dispatch({ t: 'coeur', id, aime: !aime });
              throw e;
            }),
          );
        }
      },
      /** L'accord « Kodi apprend de mes choix ». Retiré, les souvenirs partent aussitôt. */
      accorderGouts: (on: boolean) => {
        dispatch({ t: 'gouts', date: on ? isoOf(0) : null });
        const session = live();
        if (session) sync(remote.saveConsent(session, 'gouts', on));
      },
      retirerSouvenir: (id: string) => {
        dispatch({ t: 'removeSouvenir', id });
        const session = live();
        if (session) sync(remote.removeSouvenir(id));
      },
      addPiece: (piece: Piece) => {
        dispatch({ t: 'addPiece', piece });
        const session = live();
        if (session) {
          sync(
            remote.addPieces(session, [piece]).then(async ([id]) => {
              if (!id) return;
              // Une pièce aimée avant d'avoir son identifiant : son cœur part avec elle.
              const aimee = getState().coeurs.includes(piece.id);
              dispatch({ t: 'swapId', from: piece.id, to: id });
              if (aimee) await remote.setCoeur(session, id, true);
            }).catch((e: unknown) => {
              // Refusée par la base : la pièce qui n'a pas pu entrer quitte l'écran, le solde est relu.
              if (e instanceof remote.Refus) {
                remote.loadPieces(session.spaceId).then((pieces) => dispatch({ t: 'pieces', pieces })).catch(() => undefined);
                remote.loadPlan(session.spaceId).then((p) => dispatch({ t: 'planSync', ...p })).catch(() => undefined);
              }
              throw e;
            }),
          );
        }
      },
      /** L'étiquette corrigée à la main : enregistrée aussitôt, sur le compte s'il y en a un. */
      updatePiece: (piece: Piece) => {
        const before = getState().pieces.find((p) => p.id === piece.id);
        if (!before) return;
        dispatch({ t: 'updatePiece', piece });
        if (live()) sync(remote.updatePiece(piece.id, piece, before.category !== piece.category));
      },
      removePiece: (id: string) => {
        dispatch({ t: 'removePiece', id });
        lastUndo.current = { kind: 'remove', id };
        if (live()) sync(remote.setPieceStatus(id, 'archived'));
      },
      plan: (date: Iso, outfit: Planned, source: 'user' | 'kode' = 'user') => {
        dispatch({ t: 'plan', date, outfit });
        const session = live();
        if (session) sync(remote.plan(session, date, outfit, getState().pieces, source));
      },
      unplan: (date: Iso) => {
        dispatch({ t: 'unplan', date });
        const session = live();
        if (session) sync(remote.unplan(session, date));
      },
      /** Un rendez-vous créé ou corrigé ; il garde son identifiant, le même en base. */
      saveEvent: (event: RdvEvent) => {
        dispatch({ t: 'saveEvent', event });
        const session = live();
        if (session) sync(remote.saveEvent(session, event));
      },
      removeEvent: (id: string) => {
        dispatch({ t: 'removeEvent', id });
        if (live()) sync(remote.removeEvent(id));
      },
      /** Un voyage et ses tenues, un jour après l'autre. */
      saveTrip: (trip: Trip, days: Record<Iso, Planned> = {}) => {
        const tagged = Object.fromEntries(Object.entries(days).map(([d, o]) => [d, { ...o, tripId: trip.id }]));
        dispatch({ t: 'saveTrip', trip, days: tagged });
        const session = live();
        if (session)
          sync(
            (async () => {
              await remote.saveTrip(session, trip);
              for (const [d, o] of Object.entries(tagged)) await remote.plan(session, d, o, getState().pieces);
            })(),
          );
      },
      removeTrip: (id: string) => {
        dispatch({ t: 'removeTrip', id });
        if (live()) sync(remote.removeTrip(id));
      },
      setNotifs: (choice: NotifChoice) => {
        dispatch({ t: 'notifs', choice });
        const session = live();
        if (session) sync(remote.saveNotifs(session, choice));
      },
      askKode: (text: string) => {
        const s = getState();
        const quota = LIMITS[s.plan].questions;
        // Répondre à la question de Kodi ne compte pas (13/11) : ni quota, ni compteur.
        const free = !!live() && reponseGratuite(s.messages);
        // Questions du mois utilisées : chaque question prend 1 crédit (09/12), tant qu'il en reste.
        const horsMois = !free && !s.creator && quota !== null && s.kodeUsed >= quota;
        const cr = creditsOf(s);
        if (horsMois && !cr.credits) return false;
        const credit: Pool | undefined = !horsMois ? undefined : cr.achetes > 0 ? 'achete' : 'place';
        dispatch({ t: 'ask', message: { id: `m${Date.now()}`, from: 'me', text }, free, credit });
        if (live()) {
          // Kodi répond depuis la fonction `kode` ; sans réponse, la question ne compte pas.
          remote
            .askKode(text)
            .then(({ reply: { id, ...reply }, counted, panne }) => {
              // Service en panne (07/11) : Kodi répond quand même, en version simple, avec le moteur de tenues du téléphone.
              if (panne) {
                const now = getState();
                const local = kodeReply(text, now.pieces, now.profile, meteoDe(now).jours, derniereTenue(now.messages));
                if (local.outfit?.pieces.length) {
                  return dispatch({ t: 'answer', message: { id: `k${Date.now()}`, from: 'kode', ...local, text: `Je te réponds en version simple pour l’instant. ${local.text}` }, refund: !free, credit });
                }
              }
              dispatch({ t: 'answer', message: { id: id ?? `k${Date.now()}`, from: 'kode', ...reply }, refund: !counted && !free, credit });
              // Une question payée d'un crédit (ou refusée faute de crédit) : le solde est relu sur le compte.
              const session = live();
              if (credit && session) remote.loadPlan(session.spaceId).then((p) => dispatch({ t: 'planSync', ...p })).catch(() => undefined);
            })
            .catch(() => dispatch({ t: 'answer', message: { id: `k${Date.now()}`, from: 'kode', text: NETWORK }, refund: !free, credit }));
          return true;
        }
        const reply = kodeReply(text, s.pieces, s.profile, meteoDe(s).jours, derniereTenue(s.messages));
        // Le temps de « réfléchir » : assez pour lire l'état, jamais assez pour agacer.
        setTimeout(() => dispatch({ t: 'answer', message: { id: `k${Date.now()}`, from: 'kode', ...reply } }), 1100);
        return true;
      },
      setPlan: (plan: PlanId, period: Period) => {
        if (!live()) return dispatch({ t: 'setPlan', plan, period });
        // Rien n'est accordé ici : l'offre change quand Stripe confirme (webhook), relue au retour dans l'app.
        remote
          .billing(plan, period)
          .then((r) => {
            if (!r.ok) return dispatch({ t: 'toast', text: r.message, warn: true });
            dispatch({ t: 'toast', text: 'Le paiement sécurisé s’ouvre dans ton navigateur' });
            return Linking.openURL(r.url);
          })
          .catch(() => dispatch({ t: 'toast', text: NETWORK, warn: true }));
      },
      // Connecté, pas d'achat branché : les écrans n'affichent plus ces boutons.
      buyPack: (id: string) => (live() ? undefined : dispatch({ t: 'buyPack', id })),
      // Connecté : paiement unique chez Stripe, les crédits arrivent par le webhook (relus au retour).
      // Démonstration : le paiement est simulé.
      buyCredits: (pack: CreditPackId) => {
        const p = CREDIT_PACKS.find((x) => x.id === pack);
        if (!p) return;
        if (!live()) return dispatch({ t: 'buyCredits', credits: p.credits });
        remote
          .buyPlacePack(pack)
          .then((r) => {
            if (!r.ok) return dispatch({ t: 'toast', text: r.message, warn: true });
            dispatch({ t: 'toast', text: 'Le paiement sécurisé s’ouvre dans ton navigateur' });
            return Linking.openURL(r.url);
          })
          .catch(() => dispatch({ t: 'toast', text: NETWORK, warn: true }));
      },
      /**
       * « Image propre » : Kodi redessine la pièce (une génération). Rend 'quota' quand il n'en reste
       * plus : l'écran ouvre alors l'écran d'abonnement, sans rien appeler.
       */
      cleanImage: async (id: string): Promise<'ok' | 'quota' | 'erreur'> => {
        const s = getState();
        if (!live()) {
          if (s.gen !== null && s.gen <= 0) return 'quota';
          dispatch({ t: 'gen', gen: Math.max(0, (s.gen ?? DEMO_GENERATIONS) - 1) });
          dispatch({ t: 'toast', text: 'Kodi redessine ta pièce' });
          return 'ok';
        }
        if (s.gen !== null && s.gen <= 0) return 'quota';
        try {
          const r = await remote.cleanPiece(id);
          if (r.ok) {
            // La base rend ce qui restait avant le dessin ; l'agent prend la génération, rendue s'il échoue.
            dispatch({ t: 'gen', gen: r.left !== undefined ? Math.max(0, r.left - 1) : s.gen === null ? null : Math.max(0, s.gen - 1) });
            dispatch({ t: 'toast', text: 'Kodi redessine ta pièce' });
            return 'ok';
          }
          if (r.quota) {
            dispatch({ t: 'gen', gen: 0 });
            return 'quota';
          }
          dispatch({ t: 'toast', text: r.message, warn: true });
          return 'erreur';
        } catch {
          dispatch({ t: 'toast', text: NETWORK, warn: true });
          return 'erreur';
        }
      },
      toggleModule: (id: HomeModule) => dispatch({ t: 'toggleModule', id }),
      moveModule: (id: HomeModule, by: -1 | 1) => dispatch({ t: 'moveModule', id, by }),
      resetModules: () => dispatch({ t: 'resetModules' }),
      setDensity: (value: State['density']) => dispatch({ t: 'density', value }),
      share: (share: Share) => dispatch({ t: 'share', share }),
      toast: (text: string, warn?: boolean, go?: ToastGo) => dispatch({ t: 'toast', text, warn, go }),
      /** Une conversation neuve avec Kodi (12/11, comme le site) : l'ancienne est archivée, pas effacée. */
      /**
       * La variante déjà prête d'une réponse (13/11) : la puce devient la
       * question, la tenue arrive sans appel au modèle, et rien n'est décompté.
       */
      serveVariante: (m: KodeMessage) => {
        const s = getState();
        if (!m.variante || m.variante.servie || s.kodeTyping || !live()) return;
        dispatch({ t: 'ask', message: { id: `m${Date.now()}`, from: 'me', text: VARIANTE_LIBELLES[m.variante.direction] ?? 'Une variante' }, free: true });
        dispatch({ t: 'varianteServie', id: m.id });
        remote
          .serveVariante(m.id)
          .then((r) => dispatch({ t: 'answer', message: r.ok ? r.reply : { id: `k${Date.now()}`, from: 'kode', text: r.message } }))
          .catch(() => dispatch({ t: 'answer', message: { id: `k${Date.now()}`, from: 'kode', text: NETWORK } }));
      },
      newChat: () => {
        dispatch({ t: 'newChat' });
        if (live()) sync(remote.resetKode());
      },
      hideToast: () => dispatch({ t: 'hideToast' }),

      /** Sans compte : les photos attendent sur le téléphone (10 au plus) et partent à sa création. */
      queuePhotos: (photos: Photo[]) => dispatch({ t: 'pendingPhotos', photos: [...getState().pendingPhotos, ...photos].slice(0, 10) }),
      /** Confie des photos à Kodi ; rend les chemins des photos à suivre. */
      sendPhotos: async (photos: Photo[], hint: string, details?: remote.PieceDetails): Promise<remote.Result<{ paths: string[] }>> => {
        const session = live();
        if (!session) return { ok: false, message: 'Connecte-toi pour confier tes photos à Kodi.' };
        const r = await remote.sendPhotos(session, photos, hint, details);
        if (!r.ok) return r;
        dispatch({ t: 'jobs', jobs: r.jobs });
        return { ok: true, paths: r.paths };
      },
      /** Relit l'état des photos suivies (l'écran d'ajout le fait toutes les deux secondes). */
      readJobs: async (paths: string[]) => {
        lastJobsRead = Date.now();
        const jobs = await remote.readJobs(paths);
        dispatch({ t: 'jobs', jobs });
        return jobs;
      },
      /** « Rendu incorrect » : la découpe de la pièce reprend, l'image se met à jour dans un instant. */
      reportPiece: async (id: string): Promise<boolean> => {
        const r = await remote.reportPiece(id).catch(() => ({ ok: false as const, message: NETWORK }));
        if (!r.ok) {
          dispatch({ t: 'toast', text: r.message, warn: true });
          return false;
        }
        dispatch({ t: 'toast', text: 'Kodi reprend cette pièce, elle se met à jour dans un instant.' });
        // L'agent met quelques secondes : on relit les pièces deux fois.
        const session = live();
        if (session) {
          for (const wait of [7000, 18000]) {
            setTimeout(() => {
              remote.loadPieces(session.spaceId).then((pieces) => dispatch({ t: 'pieces', pieces })).catch(() => undefined);
            }, wait);
          }
        }
        return true;
      },
      retryJob: async (id: string) => {
        const r = await remote.retryJob(id).catch(() => ({ ok: false as const, message: NETWORK }));
        if (!r.ok) dispatch({ t: 'toast', text: r.message, warn: true });
      },
      dismissJob: async (id: string) => {
        const r = await remote.dismissJob(id).catch(() => ({ ok: false as const, message: NETWORK }));
        if (!r.ok) return dispatch({ t: 'toast', text: r.message, warn: true });
        dispatch({ t: 'dropJob', id });
      },
      /** Relit les pièces : celles que Kodi vient de ranger apparaissent, avec leur vignette. */
      refreshPieces: async () => {
        const session = live();
        if (!session) return;
        try {
          dispatch({ t: 'pieces', pieces: await remote.loadPieces(session.spaceId) });
          // Des pièces arrivées au-delà de l'offre ont pris des crédits : le solde suit.
          remote.loadPlan(session.spaceId).then((p) => dispatch({ t: 'planSync', ...p })).catch(() => undefined);
        } catch (e) {
          console.warn('[supabase] pièces :', e instanceof Error ? e.message : e);
        }
      },
      /**
       * Tirer pour actualiser (12/11) : le compte et les données du jour sont relus d'un coup.
       * Rend false sans compte connecté ou sans réseau (le message le dit) ; l'écran garde alors ce qu'il a.
       */
      refresh: async (): Promise<boolean> => {
        if (!live()) return false;
        try {
          const [acc, c] = await Promise.all([remote.loadAccount(), remote.loadContexte(getState().profile.city).catch(() => null)]);
          if (!live()) return false;
          if (acc) dispatch({ t: 'resync', acc });
          if (c) dispatch({ t: 'contexte', contexte: c, at: Date.now() });
          return !!acc;
        } catch (e) {
          console.warn('[supabase] actualiser :', e instanceof Error ? e.message : e);
          dispatch({ t: 'toast', text: NETWORK, warn: true });
          return false;
        }
      },
      /** Une pièce nouvelle a fait son entrée sur la tringle : elle ne la refera pas. */
      landed: (id: string) => dispatch({ t: 'landed', id }),
      /** Relit les données du jour pour la ville du profil (compte connecté seulement). Sans réponse, le dernier paquet reste. */
      refreshContexte: async () => {
        if (!live()) return;
        const c = await remote.loadContexte(getState().profile.city).catch(() => null);
        if (c && live()) dispatch({ t: 'contexte', contexte: c, at: Date.now() });
      },
    };
  }, [dispatch, getState]);
}

type Actions = ReturnType<typeof useActions>;
const StoreContext = createContext<{ s: State; a: Actions } | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, dispatch] = useReducer(reducer, initial);
  const ref = useRef(s);
  ref.current = s;
  const a = useActions(dispatch, useMemo(() => () => ref.current, []));
  const aRef = useRef(a);
  aRef.current = a;
  const value = useMemo(() => ({ s, a }), [s, a]);

  // Compte connecté : les données du jour à l'ouverture, et de nouveau quand la ville change
  // (après une courte pause, le temps de finir de la taper).
  const city = s.profile.city;
  const spaceId = s.account === 'connecte' ? s.session?.spaceId : undefined;
  useEffect(() => {
    if (!spaceId) return;
    const t = setTimeout(() => a.refreshContexte(), 800);
    return () => clearTimeout(t);
  }, [spaceId, city, a]);

  // Au lancement : le compte en ligne s'il y a une session, sinon l'espace gardé sur le téléphone.
  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = await readSaved();
      if (supabase) {
        try {
          const acc = await aTemps(remote.loadAccount(), LANCEMENT_MS);
          if (!alive) return;
          if (acc) {
            dispatch({ t: 'account', acc });
            // Le dernier paquet du même espace s'affiche tout de suite, le neuf arrive ensuite.
            if (saved?.contexte && saved.session?.spaceId === acc.session.spaceId) dispatch({ t: 'contexte', contexte: saved.contexte, at: saved.contexteLu ?? 0 });
            // Les rangées fixées ou retirées (22/11) restent sur ce téléphone, pour le même espace seulement.
            if (saved?.rangees && saved.session?.spaceId === acc.session.spaceId) dispatch({ t: 'rangees', rangees: saved.rangees });
            return;
          }
          // Plus de session : ce qui avait été relu d'un compte n'a plus à rester ici.
          if (saved?.account === 'connecte') {
            forget();
            return dispatch({ t: 'hydrate', patch: {} });
          }
        } catch (e) {
          console.warn('[supabase] lancement :', e instanceof Error ? e.message : e);
          // Hors ligne : on reprend le dernier état connu, les changements échoueront avec un message.
          if (alive && saved?.account === 'connecte') {
            dispatch({ t: 'hydrate', patch: saved });
            return dispatch({ t: 'toast', text: 'Hors connexion : voici ton dressing tel que tu l’as laissé', warn: true });
          }
        }
      }
      if (alive) dispatch({ t: 'hydrate', patch: saved?.account === 'connecte' ? {} : (saved ?? {}) });
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Garde l'état sur le téléphone (jamais le compte de démonstration).
  useEffect(() => {
    if (s.booting || s.account === 'demo') return;
    const t = setTimeout(() => {
      const kept = { ...Object.fromEntries(KEPT.map((k) => [k, s[k]])), savedOn: isoOf(0) };
      AsyncStorage.setItem(SAVED, JSON.stringify(kept)).catch(() => undefined);
    }, 400);
    return () => clearTimeout(t);
  }, [s]);

  // Retour dans l'app (après un paiement, par exemple) : l'offre et le compteur de Kodi sont relus.
  useEffect(() => {
    if (!supabase) return;
    const sub = AppState.addEventListener('change', (state) => {
      const cur = ref.current;
      if (state !== 'active' || cur.account !== 'connecte' || !cur.session) return;
      remote.loadPlan(cur.session.spaceId).then((p) => dispatch({ t: 'planSync', ...p })).catch(() => undefined);
      // Fraîcheur « économe » : la météo est relue au plus une fois par heure, ou dès qu'un nouveau jour commence.
      if (Date.now() - cur.contexteLu > RELIRE_APRES || cur.contexte?.jour !== jourIso(0)) aRef.current?.refreshContexte();
    });
    // Session révoquée ailleurs (mot de passe changé, compte supprimé) : retour à l'accueil.
    const auth = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && ref.current.session) {
        forget();
        dispatch({ t: 'restart' });
      }
    });
    return () => {
      sub.remove();
      auth.data.subscription.unsubscribe();
    };
  }, []);

  // Tant que Kodi travaille sur une photo, on suit ses pièces même hors de l'écran
  // d'ajout ; quand tout est rangé, le dressing est relu une fois.
  const working = s.jobs.some(isActive);
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active' || Date.now() - lastJobsRead < 3000) return;
      const paths = [...new Set(ref.current.jobs.filter(isActive).map((j) => j.source_paths[0]))];
      remote.readJobs(paths).then((jobs) => {
        dispatch({ t: 'jobs', jobs });
        // 20/11 : une pièce découpée est rangée avant que Kodi ait fini de la redessiner
        // (la tâche repart aussitôt pour le dessin) : elle se montre tout de suite.
        const known = new Set(ref.current.pieces.map((p) => p.id));
        if (jobs.some((j) => j.garment_id && !known.has(j.garment_id))) a.refreshPieces();
      }).catch(() => undefined);
    }, 4000);
    return () => {
      clearInterval(timer);
      a.refreshPieces();
    };
  }, [working, a]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const v = useContext(StoreContext);
  if (!v) throw new Error('useStore hors de StoreProvider');
  return v;
}

/* ---- Valeurs dérivées : un seul endroit pour les calculer ---- */

/** Les places : celles de l'offre, plus celles gagnées par des crédits (qui s'y ajoutent, sans la remplacer). */
export const pieceLimit = (s: State) => {
  if (s.creator) return null;
  const base = LIMITS[s.plan].pieces;
  return base === null ? null : base + s.extraPlaces;
};

export const questionsLeft = (s: State) => {
  if (s.creator) return null;
  const q = LIMITS[s.plan].questions;
  return q === null ? null : Math.max(0, q - s.kodeUsed);
};

/**
 * Les crédits montrés (09/12) : places restantes de l'offre + crédits achetés,
 * calculés sur le téléphone pour suivre chaque ajout et chaque question sans
 * attendre la base ; `achetes` vient de `credit_status`. null : sans limite.
 */
export const creditsOf = (s: State): remote.Credits => {
  const limit = pieceLimit(s);
  const places = limit === null ? null : Math.max(0, limit - s.pieces.length);
  const achetes = Math.max(0, s.credits.achetes);
  return { credits: places === null ? null : places + achetes, achetes, places, kodiRestantes: questionsLeft(s) };
};

/** L'ajout d'une pièce prend un crédit : plus de place dans l'offre, mais des crédits achetés. */
const prendCredit = (s: State) => {
  const limit = pieceLimit(s);
  return limit !== null && s.pieces.length >= limit && s.credits.achetes > 0;
};

/**
 * Les places gagnées par des crédits, déduites de `credit_status` : la limite
 * de la base vaut le nombre de pièces plus les places qui restent (négatif si
 * des questions à Kodi ont pris des places de l'offre). Sans réponse de la
 * base (places inconnues), aucune.
 */
function placesGagnees(plan: PlanId, creator: boolean, pieces: number, c: remote.Credits) {
  const base = LIMITS[plan].pieces;
  if (creator || base === null || c.places === null) return 0;
  return pieces + c.places - base;
}

/** D'où vient le crédit d'une question à Kodi : les crédits achetés d'abord, sinon une place de l'offre. */
type Pool = 'achete' | 'place';

/** Prend (-1) ou rend (+1) le crédit d'une question ; la base reste juge, relue après la réponse. */
const depense = (s: State, pool: Pool | undefined, n: 1 | -1): Partial<State> | null =>
  pool === 'achete' ? { credits: { ...s.credits, achetes: Math.max(0, s.credits.achetes + n) } } : pool === 'place' ? { extraPlaces: s.extraPlaces + n } : null;

/** Part des pièces portées ces 90 derniers jours : l'indicateur « porte mieux ». */
export const usageRate = (pieces: Piece[]) =>
  pieces.length ? Math.round((pieces.filter((p) => p.lastWorn !== null && p.lastWorn <= 90).length / pieces.length) * 100) : 0;

/** Les pièces qui dorment : jamais portées ou pas depuis deux mois, mais pas celles qu'on vient d'ajouter. */
export const sleeping = (pieces: Piece[]) =>
  pieces.filter((p) => p.addedDaysAgo >= 30 && (p.lastWorn === null || p.lastWorn > 60)).sort((a, b) => (b.lastWorn ?? 9999) - (a.lastWorn ?? 9999));

/** Les événements visibles : seulement si l'agenda est relié. */
/** Les rendez-vous d'un jour, par heure. */
export const eventsOn = (events: RdvEvent[], date: Iso) => events.filter((e) => e.date === date).sort((x, z) => (x.time ?? '99').localeCompare(z.time ?? '99'));

/**
 * L'ancien état gardé comptait les jours depuis aujourd'hui (« 1 » : demain) ;
 * il devient une date, au mieux : relue au lancement, elle vaut pour ce jour-là.
 */
function normalizePlanned(planned: Record<string, Planned>): Record<Iso, Planned> {
  return Object.fromEntries(Object.entries(planned).map(([k, o]) => [/^-?\d+$/.test(k) ? isoOf(Number(k)) : k, o]));
}

/** Le compte de démonstration : les rendez-vous d'Alice, datés à partir d'aujourd'hui. */
function demoEvents(): RdvEvent[] {
  const time = (t: string) => {
    const m = t.match(/(\d+) h(?: (\d+))?/);
    return m ? `${m[1].padStart(2, '0')}:${(m[2] ?? '00').padStart(2, '0')}` : null;
  };
  const extra: Record<string, Partial<RdvEvent>> = {
    e1: { kind: 'Rendez-vous client', stake: 'Important', dressCode: 'Business' },
    e2: { kind: 'Rendez-vous entre amis', stake: 'Tranquille', dressCode: 'Casual chic', setting: 'Intérieur' },
    e3: { kind: 'Sport', stake: 'Tranquille', dressCode: 'Sportswear' },
    e4: { kind: 'Présentation', stake: 'Décisif', dressCode: 'Business', impressions: ['Confiance', 'Sérieux'] },
    e5: { kind: 'Mariage (invité)', stake: 'Important', dressCode: 'Chic', setting: 'Les deux', constraints: ['Danser', 'Debout longtemps'] },
    e6: { kind: 'Repas de famille', stake: 'Tranquille', dressCode: 'Décontracté' },
  };
  return EVENTS.map((e) => ({
    id: e.id,
    date: isoOf(e.day),
    time: time(e.time),
    title: e.title,
    kind: null,
    dressCode: e.occasion?.dressCode ?? null,
    stake: null,
    impressions: [],
    place: e.place ?? null,
    setting: null,
    constraints: [],
    note: e.occasion?.details ?? null,
    ...extra[e.id],
  }));
}

export { newId };

/**
 * La météo à afficher : la vraie (fonction `donnees`) pour un compte
 * connecté, la simulée en démonstration et sans compte. `jours[i]` est le
 * jour à `i` jours d'aujourd'hui, null quand il n'y a pas de prévision.
 */
/**
 * La météo des tenues : la vraie pour un compte connecté (fonction `donnees`),
 * la simulée pour la seule démonstration. Sans compte, elle n'est pas connue
 * (la fonction demande un compte) : rien ne s'affiche plutôt qu'une météo
 * inventée, et les tenues se composent sans elle.
 */
export function meteoDe(s: Pick<State, 'account' | 'contexte'>): { jours: (Weather | null)[]; now: { t: number; kind: Weather['kind']; mot?: string } | null; reelle: boolean } {
  if (s.account === 'demo') return { jours: WEATHER, now: { t: WEATHER[0].t, kind: WEATHER[0].kind }, reelle: false };
  if (s.account !== 'connecte') return { jours: semaine(null), now: null, reelle: false };
  return { jours: semaine(s.contexte), now: maintenant(s.contexte), reelle: true };
}

export const useMeteo = () => {
  const { s } = useStore();
  return useMemo(() => meteoDe(s), [s.account, s.contexte]);
};

/** Les tenues du jour de ce dressing (écrites à la main pour la démo, composées sinon), selon la météo du jour. */
export const useTodayOutfits = () => {
  const { s } = useStore();
  const today = useMeteo().jours[0];
  const prevue = s.planned[isoOf(0)];
  return useMemo(() => tenuesDuJour({ pieces: s.pieces, planned: prevue ? { [isoOf(0)]: prevue } : {}, ecarts: s.ecarts, coeurs: s.coeurs }, today), [s.pieces, today, s.ecarts, s.coeurs, prevue]);
};

export { precision } from './profile';

export type { State, KodeOutfit };
