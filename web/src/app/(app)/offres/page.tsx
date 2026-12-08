import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/space';
import { loadSubscription } from '@/lib/billing';
import { Pricing } from '@/components/Pricing';
import { Screen, Title } from '@/components/ui';

export default async function Offres() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');
  const supabase = await createClient();

  const subscription = await loadSubscription(supabase, viewer.spaceId);

  return (
    <Screen>
      <Title>Porte mieux, achète moins.</Title>
      <Pricing current={subscription?.plan ?? null} currentPeriod={subscription?.period ?? null} />
    </Screen>
  );
}
