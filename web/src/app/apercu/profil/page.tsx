import { notFound } from 'next/navigation';
import { MeView } from '@/components/MeView';
import { TabBar } from '@/components/TabBar';
import { memberCard, type MeData } from '@/lib/moi';
import { PIECES } from '../fixtures';

/**
 * Planche de Profil, sans compte ni base : l'écran Moi de l'app avec les
 * pièces inventées d'Alice. `?debut=1` montre le profil d'une débutante
 * (moins de trois pièces, pas de carte de membre) ; `?credits=0` montre la
 * jauge de crédits à zéro. Fermée par défaut : elle
 * ne s'ouvre qu'avec DRESSY_APERCU=1 dans l'environnement du serveur.
 */
export const dynamic = 'force-dynamic';

export default async function ApercuProfil({ searchParams }: { searchParams: Promise<{ debut?: string; credits?: string }> }) {
  if (process.env.DRESSY_APERCU !== '1') notFound();
  const { debut, credits } = await searchParams;
  const list = (debut ? PIECES.slice(0, 2) : PIECES).map((p, i) => ({
    id: p.id, name: p.name, url: p.url, category_id: p.category_id, kind: p.kind, colors: [],
    wears: debut ? 0 : p.wears, price: i % 3 === 0 ? 4900 : null, lastWorn: debut ? null : p.lastWorn,
  }));
  const d: MeData = {
    name: 'Alice',
    handle: '@alice.m',
    since: 'septembre',
    avatar: null,
    pieces: list,
    // Crédits : 50 places de Fashion moins les pièces, plus 10 crédits achetés (`?credits=` pour un autre nombre).
    member: debut ? null : memberCard('capsule', 'mois', credits !== undefined ? Math.max(0, Number.parseInt(credits, 10) || 0) : 50 - list.length + 10, { value: 12, max: 30 }),
    ready: !debut,
    styles: debut ? [] : ['Old money', 'Workwear'],
    love: debut ? [] : [{ label: 'Camel', hex: '#C49A6C' }, { label: 'Marine', hex: '#1F2A44' }, { label: 'Blanc', hex: '#FFFFFF' }],
    avoid: debut ? [] : [{ label: 'Moutarde', hex: '#C9A227' }],
    sizes: debut ? [] : ['Haut S', 'Bas 38', 'Pointure 38'],
    precision: debut ? 10 : 84,
    next: debut ? { label: 'ta silhouette', gain: 25 } : { label: 'ton tour de hanches', gain: 8 },
  };
  return (
    <>
      <MeView d={d} reglages="/apercu/profil" />
      <TabBar />
    </>
  );
}
