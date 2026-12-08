import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parisDay } from '@/lib/dates';
import { tripDays, type Trip } from '@/lib/voyages';
import { TripView } from '@/components/TripView';
import { TabBar } from '@/components/TabBar';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/ui';
import { outfit } from '../../fixtures';

/**
 * Planche d'un voyage, sans compte : Lisbonne dans seize jours, cinq jours,
 * trois tenues prévues, la météo en partie de saison. Rien ne part.
 *   ?photo=0   sans photo du lieu
 *   ?tenues=0  Kodi n'a pas encore habillé les jours
 * Fermée sauf DRESSY_APERCU=1.
 */
export const dynamic = 'force-dynamic';

export default async function ApercuVoyage({ searchParams }: { searchParams: Promise<{ photo?: string; tenues?: string }> }) {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  const { photo, tenues } = await searchParams;
  const today = parisDay(0);
  const trip: Trip = {
    id: 't1',
    destination: 'Lisbonne',
    country: 'Portugal',
    lat: 38.72,
    lon: -9.14,
    start: parisDay(16),
    end: parisDay(20),
    purpose: 'Plaisir',
    activities: ['Visites à pied', 'Restaurants'],
    image: photo === '0' ? null : { url: '/welcome/bridge.jpg', credit: 'Photo d’exemple de la planche', page: null },
  };
  const days = tripDays(trip.start, trip.end);
  const sky = ['soleil', 'nuages', 'soleil', 'averses', 'soleil'] as const;
  const weather = Object.fromEntries(days.map((d, i) => [d, { t: 17 + (i % 3), low: 11 + (i % 2), kind: sky[i % sky.length], label: sky[i % sky.length] === 'soleil' ? 'Ensoleillé' : sky[i % sky.length] === 'averses' ? 'Averses' : 'Nuageux', saison: i >= 2 }]));
  const vide = tenues === '0';
  const planned = vide ? {} : {
    [days[0]]: { worn: false, outfit: outfit(['m1', 'h2', 'b1', 'c1'], 'Le trench pour arriver') },
    [days[1]]: { worn: false, outfit: outfit(['h1', 'b2', 'c1', 'a1'], 'Les collines à pied') },
    [days[3]]: { worn: false, outfit: outfit(['m6', 'r3', 'c5'], 'Le dîner') },
  };

  return (
    <>
      <Screen>
        <Link href="/apercu/calendrier?vue=mois" className="trip-back"><Icon name="chevronLeft" size={18} /> Calendrier</Link>
        <TripView demo failed={vide} calendar="/apercu/calendrier" data={{ trip, today, days, weather, saison: true, planned, ready: true }} />
      </Screen>
      <TabBar active="/calendrier" />
    </>
  );
}
