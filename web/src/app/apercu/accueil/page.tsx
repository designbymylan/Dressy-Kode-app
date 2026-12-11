import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Home, WeekDay } from '@/lib/accueil';
import { semaine } from '@/lib/contexte';
import { suggestOutfits } from '@/lib/outfits';
import { HomeView } from '@/components/HomeView';
import { TabBar } from '@/components/TabBar';
import { parisDay } from '@/lib/dates';
import { AVIS } from '@/lib/politique';
import { DEFAULT_MODULES, MODULES_COOKIE, parseModules } from '@/lib/modules';
import { MOTS, NOTES_FICHE, PIECES, contexteFictif, outfit, piecesDeFiche, statsDeFiche } from '../fixtures';

/**
 * Planche de l'accueil, sans compte ni base : le même HomeView que
 * /accueil, nourri de données inventées (le compte de démonstration
 * d'Alice, comme dans l'app mobile). Sert à voir l'écran en clair et en
 * sombre, et à le contrôler (/dressy-qa). Fermée par défaut : elle ne
 * s'ouvre qu'avec DRESSY_APERCU=1 dans l'environnement du serveur.
 *
 *   ?etat=vide    espace sans aucune pièce
 *   ?etat=debut   quelques pièces, pas encore de tenue possible
 *   ?etat=portee  la tenue du jour déjà portée (« Demain est prête »)
 *   ?serie=0      pas de série : la tuile dit si demain est prête (09/12)
 *   ?rdv=0        aucun rendez-vous aujourd'hui
 *   ?meteo=0      sans météo : les tuiles sur une ligne
 *   (sans)        le dressing d'Alice, accueil complet
 *   &avis=1       avec l'avis de changement le plus récent en tête
 *   &sections=tout toutes les sections, sans passer par Personnaliser
 *
 * L'ordre des sections suit le cookie de /apercu/personnaliser.
 */
export const dynamic = 'force-dynamic';

export default async function ApercuAccueil({ searchParams }: { searchParams: Promise<{ etat?: string; avis?: string; sections?: string; serie?: string; rdv?: string; meteo?: string }> }) {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  const { etat, avis, sections, serie, rdv, meteo: sansMeteo } = await searchParams;
  const modules = sections === 'tout' ? DEFAULT_MODULES.map((m) => ({ ...m, on: true })) : parseModules((await cookies()).get(MODULES_COOKIE)?.value);

  // Quelques prix d'achat, pour que « Ton mois » montre le coût par port.
  const PRIX: Record<string, number> = { m6: 8900, h1: 3990, b1: 5990, c1: 7500, a1: 12900 };
  // Deux arrivées récentes en plus du jogging, pour la mosaïque des Nouveautés.
  const ARRIVEE: Record<string, number> = { h2: 12, a5: 2 };
  const all = PIECES.map((p) => ({ ...p, price: PRIX[p.id] ?? null, addedDaysAgo: ARRIVEE[p.id] ?? p.addedDaysAgo }));
  const pieces = etat === 'vide' ? [] : etat === 'debut' ? all.filter((p) => ['h1', 'h2', 'c1'].includes(p.id)) : all;
  const contexte = contexteFictif();
  const meteo = semaine(contexte);
  const weather = meteo[0]!;

  const week: WeekDay[] = MOTS.slice(0, 7).map((_, offset) => ({
    day: parisDay(offset),
    offset,
    weather: meteo[offset],
    outfit: offset === 1 ? outfit(['m6', 'r3', 'c5'], 'Noir sur noir, mais doux') : offset === 4 ? outfit(['h1', 'b2', 'c1', 'a1'], 'Net, sans raideur') : null,
    event: offset === 1 ? 'Dîner chez Léa' : offset === 3 ? 'Yoga' : offset === 4 ? 'Présentation trimestrielle' : null,
    note: offset === 1 ? 'Dîner chez Léa' : offset === 3 ? 'Yoga' : offset === 4 ? 'Présentation trimestrielle' : null,
  }));

  const home: Home = {
    pieces,
    outfits: suggestOutfits(pieces, weather),
    // ?etat=portee : la tenue du jour déjà portée (coche, série, « Demain est prête »).
    worn: etat === 'portee',
    streak: 2,
    actifs: serie === '0' ? { jours: 1, today: true } : { jours: 3, today: true },
    weather: sansMeteo === '0' ? null : weather,
    now: sansMeteo === '0' ? null : { t: 14, kind: 'averses' },
    city: 'Paris',
    hasCity: true,
    eventsToday: rdv === '0' ? 0 : 2,
    nextEvent: rdv === '0' ? null : { title: 'Entretien d’embauche', time: '14:00' },
    week,
    trip: null,
    contexte,
    fiche: { pieces: piecesDeFiche(pieces), stats: statsDeFiche(pieces), notes: NOTES_FICHE, generation: null },
  };

  return (
    <>
      <HomeView home={home} name="Alice" avis={avis === '1' ? (AVIS[0] ?? null) : null} modules={modules} customize="/apercu/personnaliser" space="apercu" />
      <TabBar active="/accueil" />
    </>
  );
}
