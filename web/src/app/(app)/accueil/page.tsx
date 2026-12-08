import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/space';
import { loadHome } from '@/lib/accueil';
import { HomeView } from '@/components/HomeView';
import { avisAMontrer } from '@/lib/avis';
import { MODULES_COOKIE, parseModules } from '@/lib/modules';

// « Compléter avec Kodi » (action serveur de cette page) attend la réponse de Kodi : souvent 10 à 30 s.
export const maxDuration = 60;

export default async function Accueil() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');
  const supabase = await createClient();
  const [home, jar] = await Promise.all([loadHome(supabase, viewer), cookies()]);
  // L'ordre des sections est un réglage de l'appareil (Personnaliser), comme sur l'app.
  const modules = parseModules(jar.get(MODULES_COOKIE)?.value);

  return <HomeView home={home} name={viewer.displayName} avis={avisAMontrer(viewer.inscritLe, viewer.avisLus)} modules={modules} space={viewer.spaceId} />;
}
