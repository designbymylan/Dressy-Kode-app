import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { MODULES_COOKIE, parseModules } from '@/lib/modules';
import { HomeCustomize } from '@/components/HomeCustomize';
import { TabBar } from '@/components/TabBar';
import { Screen, Title } from '@/components/ui';

/**
 * Planche de Personnaliser, sans compte : le même écran que
 * /accueil/personnaliser ; le choix est gardé dans le même cookie, que
 * /apercu/accueil relit. Fermée sauf DRESSY_APERCU=1.
 */
export const dynamic = 'force-dynamic';

export default async function ApercuPersonnaliser() {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  const modules = parseModules((await cookies()).get(MODULES_COOKIE)?.value);
  return (
    <>
      <Screen>
        <Title>Personnaliser</Title>
        <HomeCustomize initial={modules} back="/apercu/accueil" />
      </Screen>
      <TabBar active="/accueil" />
    </>
  );
}
