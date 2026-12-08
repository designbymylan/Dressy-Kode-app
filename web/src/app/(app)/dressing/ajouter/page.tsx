import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/space';
import { AddPiece } from '@/components/AddGarmentForms';
import { Screen, Title } from '@/components/ui';

export default async function Ajouter() {
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');

  return (
    <Screen>
      <Title>
        Ajouter <em className="accent">une pièce</em>
      </Title>

      <AddPiece spaceId={viewer.spaceId} />

      <Link href="/dressing" className="btn btn-ghost rise" style={{ alignSelf: 'center' }}>
        Retour au dressing
      </Link>
    </Screen>
  );
}
