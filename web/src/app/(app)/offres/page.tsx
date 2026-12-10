import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/space';
import { loadSubscription } from '@/lib/billing';
import { loadCredits } from '@/lib/credits';
import { Pricing } from '@/components/Pricing';
import { CreditShop } from '@/components/CreditPacks';
import { Screen, Title } from '@/components/ui';

/** Les offres, puis la boutique des crédits (`#credits`, crédits unifiés du 09/12). */
export default async function Offres() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');
  const supabase = await createClient();

  const [subscription, credit] = await Promise.all([
    loadSubscription(supabase, viewer.spaceId),
    loadCredits(supabase, viewer.spaceId),
  ]);

  return (
    <Screen>
      <Title>Porte mieux, achète moins.</Title>
      <Pricing current={subscription?.plan ?? null} currentPeriod={subscription?.period ?? null} />
      <CreditShop credits={credit ? credit.credits : undefined} />
    </Screen>
  );
}
