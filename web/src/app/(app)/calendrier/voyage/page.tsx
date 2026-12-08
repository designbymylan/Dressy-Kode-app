import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/space';
import { parisDay } from '@/lib/dates';
import { canCompose } from '@/lib/outfits';
import { TripNew } from '@/components/TripNew';
import { Icon } from '@/components/icons';
import { Screen, Title } from '@/components/ui';

// « Préparer mes tenues » attend Kodi (action planTrip) : souvent 15 à 40 s pour un voyage.
export const maxDuration = 60;

/** Préparer un voyage : où, quand, pourquoi ; Kodi habille chaque jour. */
export default async function NouveauVoyage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion?suite=/calendrier/voyage');
  const supabase = await createClient();
  const { data } = await supabase.from('garments').select('category_id').eq('status', 'active');
  return (
    <Screen>
      <Link href="/calendrier?vue=mois" className="trip-back"><Icon name="chevronLeft" size={18} /> Calendrier</Link>
      <Title>Voyage</Title>
      <TripNew today={parisDay(0)} ready={canCompose((data ?? []) as { category_id: string }[])} />
    </Screen>
  );
}
