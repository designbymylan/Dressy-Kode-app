import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parisDay } from '@/lib/dates';
import { TripNew } from '@/components/TripNew';
import { TabBar } from '@/components/TabBar';
import { Icon } from '@/components/icons';
import { Screen, Title } from '@/components/ui';

/**
 * Planche de « Préparer un voyage », sans compte : la recherche pioche dans
 * quelques villes connues, rien ne part. ?etat=debut : pas assez de pièces.
 * Fermée sauf DRESSY_APERCU=1.
 */
export const dynamic = 'force-dynamic';

export default async function ApercuNouveauVoyage({ searchParams }: { searchParams: Promise<{ etat?: string }> }) {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  const { etat } = await searchParams;
  return (
    <>
      <Screen>
        <Link href="/apercu/calendrier?vue=mois" className="trip-back"><Icon name="chevronLeft" size={18} /> Calendrier</Link>
        <Title>Voyage</Title>
        <TripNew today={parisDay(0)} ready={etat !== 'debut'} demo base="/apercu/voyage" />
      </Screen>
      <TabBar active="/calendrier" />
    </>
  );
}
