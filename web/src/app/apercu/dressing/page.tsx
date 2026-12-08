import { notFound } from 'next/navigation';
import type { Piece } from '@/lib/garments';
import { CATEGORIES } from '@/lib/wardrobe';
import type { WearStat } from '@/components/DressingRails';
import { DressingBrowser } from '@/components/DressingBrowser';
import { TabBar } from '@/components/TabBar';
import { Screen, Title } from '@/components/ui';
import { NOTES_FICHE, PIECES, piecesDeFiche, statsDeFiche } from '../fixtures';

/**
 * Planche du dressing, sans compte ni base : les onglets, le choix grille ou
 * portants et les vignettes du vrai écran, nourris des pièces inventées
 * d'Alice. Mêmes paramètres que /dressing (?cat=, ?vue=portants). Fermée par
 * défaut : elle ne s'ouvre qu'avec DRESSY_APERCU=1 dans l'environnement du
 * serveur.
 */
export const dynamic = 'force-dynamic';

const TAB_LABEL: Record<string, string> = { vestes: 'Manteaux' };

export default async function ApercuDressing({ searchParams }: { searchParams: Promise<{ cat?: string; vue?: string }> }) {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  const { cat, vue } = await searchParams;
  const now = Date.now();

  const items: Piece[] = piecesDeFiche(PIECES, now);
  const stats: Record<string, WearStat> = statsDeFiche(PIECES);

  const layout = vue === 'portants' ? 'portants' : 'grille';
  const rails = CATEGORIES.map((c) => ({ id: c.id, label: c.label, icon: c.icon, pieces: items.filter((g) => g.category_id === c.id) }));
  const filled = rails.filter((r) => r.pieces.length > 0);
  const current = filled.some((r) => r.id === cat) ? (cat as string) : 'tout';

  return (
    <>
      <Screen>
        <Title sub={`${items.length} pièces dans l’espace d’Alice`}>
          <em className="accent">Dressing</em>
        </Title>
        <DressingBrowser
          rails={filled}
          current={current}
          tabs={filled.map((r) => ({ id: r.id, label: TAB_LABEL[r.id] ?? r.label }))}
          layout={layout}
          everything={items}
          stats={stats}
          notes={NOTES_FICHE}
          now={new Date(now).toISOString()}
          base="/apercu/dressing"
        />
      </Screen>
      <TabBar active="/dressing" />
    </>
  );
}
