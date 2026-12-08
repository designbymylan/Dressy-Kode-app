import { notFound } from 'next/navigation';
import { Onboarding } from '@/components/Onboarding';
import { EMPTY_ANSWERS } from '@/lib/onboarding';

/**
 * Planche du questionnaire, sans compte : le prénom et le rayon, puis les
 * styles en vraies tenues. `?rayon=femme|homme` part d'un rayon déjà choisi.
 * L'enregistrement final n'aboutit pas ici (pas de session). Fermée sauf
 * DRESSY_APERCU=1.
 */
export const dynamic = 'force-dynamic';

export default async function ApercuQuestionnaire({ searchParams }: { searchParams: Promise<{ rayon?: string }> }) {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  const { rayon } = await searchParams;
  return <Onboarding initial={{ ...EMPTY_ANSWERS, display_name: 'Alice', gender: rayon === 'femme' || rayon === 'homme' ? rayon : null }} />;
}
