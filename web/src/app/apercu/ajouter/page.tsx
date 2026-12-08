import { notFound } from 'next/navigation';
import { AddPiece } from '@/components/AddGarmentForms';
import { TabBar } from '@/components/TabBar';
import { Screen, Title } from '@/components/ui';

/**
 * Planche de l'ajout en deux temps, sans compte : les deux cases, puis la
 * préparation dès qu'une photo est choisie. « Générer » n'aboutit pas ici
 * (pas de session) : c'est aussi l'occasion de voir que la préparation reste
 * intacte après un échec. Fermée sauf DRESSY_APERCU=1.
 */
export const dynamic = 'force-dynamic';

export default function ApercuAjouter() {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  return (
    <>
      <Screen>
        <Title>
          Ajouter <em className="accent">une pièce</em>
        </Title>
        <AddPiece spaceId="apercu" />
      </Screen>
      <TabBar active="/dressing" />
    </>
  );
}
