import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/space';
import { MODULES_COOKIE, parseModules } from '@/lib/modules';
import { HomeCustomize } from '@/components/HomeCustomize';
import { Screen, Title } from '@/components/ui';

/** Personnaliser l'accueil : quelles sections, dans quel ordre (réglage de l'appareil). */
export default async function Personnaliser() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');
  const modules = parseModules((await cookies()).get(MODULES_COOKIE)?.value);
  return (
    <Screen>
      <Title>Personnaliser</Title>
      <HomeCustomize initial={modules} />
    </Screen>
  );
}
