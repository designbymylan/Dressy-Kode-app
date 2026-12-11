import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/space';
import { ACTIVE_STATUSES } from '@/lib/jobs';
import { loadJobViews } from '@/lib/suivi';
import { AddPiece } from '@/components/AddGarmentForms';
import { JobList } from '@/components/JobList';
import { Card, Screen, Title } from '@/components/ui';

export default async function Ajouter() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');
  const supabase = await createClient();

  // Le suivi de Kodi vit ici, à côté de l'ajout (11/12) : le dressing ne montre que les pièces finies.
  const jobs = await loadJobViews(supabase);
  const active = new Set<string>(ACTIVE_STATUSES);
  const working = jobs.some((j) => active.has(j.status));
  const failed = jobs.some((j) => j.status === 'failed');

  return (
    <Screen>
      <Title>
        Ajouter <em className="accent">une pièce</em>
      </Title>

      {jobs.length ? (
        <Card i={1}>
          <h2 id="suivi" className="section-title" style={{ scrollMarginTop: 80 }}>
            {working ? 'Kodi s’occupe de tes photos' : failed ? 'À reprendre' : 'Tout juste rangé'}
          </h2>
          {working ? (
            <p className="small muted" style={{ marginTop: -4, marginBottom: 14 }}>
              Tu peux quitter cet écran : tes pièces arriveront dans ton dressing, sans fond.
            </p>
          ) : null}
          {/* La clé change quand une pièce part, arrive ou est relancée : la liste repart de l'état serveur. */}
          <JobList key={jobs.map((j) => `${j.id}:${j.status}`).join('|')} initial={jobs} />
        </Card>
      ) : null}

      <AddPiece spaceId={viewer.spaceId} />

      <Link href="/dressing" className="btn btn-ghost rise" style={{ alignSelf: 'center' }}>
        Retour au dressing
      </Link>
    </Screen>
  );
}
