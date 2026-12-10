import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/space';
import { createClient } from '@/lib/supabase/server';
import { MeView } from '@/components/MeView';
import { loadPieces, signAll } from '@/lib/garments';
import { loadSubscription } from '@/lib/billing';
import { loadUsage } from '@/lib/kode';
import { loadCredits } from '@/lib/credits';
import { parisDay } from '@/lib/dates';
import { planName } from '@/lib/plans';
import { canCompose } from '@/lib/outfits';
import { isCreator, loadGeneration } from '@/lib/generations';
import { etatDesServices } from '@/lib/services';
import { labelsFor, colourHex } from '@/lib/onboarding';
import { creditsShown, displayName, memberCard, memberSince, nextBestAnswer, precision, type MeData, type Silhouette } from '@/lib/moi';

const DAY = 86_400_000;
const daysSince = (iso: string | null, today: string) =>
  iso ? Math.max(0, Math.round((Date.parse(today) - Date.parse(iso.slice(0, 10))) / DAY)) : null;

/**
 * Profil (09/12) : l'écran Moi de l'app, avec les données du compte. Les
 * paramètres, les tarifs et ce que Kodi sait de toi sont dans Réglages
 * (`/moi/reglages`), derrière la roue de l'en-tête.
 */
export default async function Moi({ searchParams }: { searchParams: Promise<{ abonnement?: string; places?: string; credits?: string }> }) {
  // `places=merci` : l'adresse de retour du paiement d'un pack (fonction billing), gardée telle quelle.
  const { abonnement, places, credits } = await searchParams;
  const viewer = await getViewer();
  if (!viewer) redirect('/connexion');

  const supabase = await createClient();
  const today = parisDay();
  const [pieces, { data: statRows }, { data: profile }, { data: sp }, { data: si }, subscription, generation, usage, { data: limit }, credit] = await Promise.all([
    loadPieces(supabase),
    supabase.from('garment_stats').select('garment_id, wear_count, last_worn_on').eq('space_id', viewer.spaceId),
    supabase.from('profiles').select('display_name, last_name, username, name_display, avatar_url, created_at').eq('id', viewer.userId).maybeSingle(),
    supabase.from('style_profile').select('styles, colours, avoid_colours, occasions').eq('space_id', viewer.spaceId).maybeSingle(),
    supabase.from('silhouettes').select('shape, height_cm, measurements, usual_sizes').eq('space_id', viewer.spaceId).maybeSingle(),
    loadSubscription(supabase, viewer.spaceId),
    loadGeneration(supabase, viewer.spaceId),
    loadUsage(supabase, viewer.spaceId),
    supabase.rpc('piece_limit', { target: viewer.spaceId }),
    loadCredits(supabase, viewer.spaceId),
  ]);
  // Le compte créateur voit si Kodi tourne vraiment (clés d'IA acceptées) : une panne ne passe plus inaperçue.
  const creator = !!generation && isCreator(generation);
  const services = creator ? await etatDesServices(supabase) : null;

  const stats = new Map(((statRows ?? []) as { garment_id: string; wear_count: number | null; last_worn_on: string | null }[]).map((s) => [s.garment_id, s]));
  const list = pieces.map((p) => ({
    id: p.id, name: p.name, url: p.url, category_id: p.category_id, kind: p.kind, colors: p.colors,
    wears: stats.get(p.id)?.wear_count ?? 0,
    price: p.price,
    lastWorn: daysSince(stats.get(p.id)?.last_worn_on ?? null, today),
  }));

  const silhouette: Silhouette = {
    shape: si?.shape ?? null,
    height: si?.height_cm ?? null,
    measures: (si?.measurements ?? {}) as Silhouette['measures'],
    sizes: (si?.usual_sizes ?? {}) as Silhouette['sizes'],
  };
  const love = (sp?.colours ?? []) as string[];
  const avoid = (sp?.avoid_colours ?? []) as string[];
  const knows = { silhouette, styles: (sp?.styles ?? []).length, colours: love.length + avoid.length, occasions: (sp?.occasions ?? []).length, city: !!viewer.settings.city };

  const avatar = profile?.avatar_url ? (await signAll(supabase, 'uploads', [profile.avatar_url])).get(profile.avatar_url) ?? null : null;
  const plan = creator ? 'createur' : subscription?.plan ?? 'decouverte';
  const ready = canCompose(pieces);
  const quota = usage.quota;

  const d: MeData = {
    name: displayName({ name: profile?.display_name ?? viewer.displayName ?? '', lastName: profile?.last_name ?? null, username: profile?.username ?? null, nameDisplay: profile?.name_display ?? null }),
    handle: profile?.username && profile.name_display !== 'pseudo' ? `@${profile.username}` : null,
    since: memberSince(profile?.created_at, today),
    avatar,
    pieces: list,
    // L'offre attend la première tenue (09/10) ; une abonnée garde sa carte.
    member: ready || plan !== 'decouverte'
      ? memberCard(
        plan,
        subscription?.period ?? null,
        creator ? null : creditsShown(credit, typeof limit === 'number' ? limit : null, pieces.length),
        { value: creator || quota === null ? null : usage.used, max: creator ? null : quota },
      )
      : null,
    ready,
    styles: labelsFor('styles', sp?.styles ?? []),
    love: love.map((id) => ({ label: labelsFor('colours', id)[0] ?? id, hex: colourHex(id) })),
    avoid: avoid.map((id) => ({ label: labelsFor('colours', id)[0] ?? id, hex: colourHex(id) })),
    sizes: [silhouette.sizes.haut && `Haut ${silhouette.sizes.haut}`, silhouette.sizes.bas && `Bas ${silhouette.sizes.bas}`, silhouette.sizes.pointure && `Pointure ${silhouette.sizes.pointure}`].filter(Boolean) as string[],
    precision: precision(knows),
    next: nextBestAnswer(knows),
  };

  const alert = services && !services.pret ? (
    <section role="alert" className="note note-error pop" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {services.problemes.length && services.problemes.every((p) => p.includes('fal.ai')) ? (
        <>
          <strong>Les pièces arrivent en mode réduit</strong>
          <span className="small">
            {services.problemes.join(' ; ')}. Active aussi la recharge automatique sur fal.ai. En attendant, Kodi passe par son repli, plus lent et moins net. Seul ton compte voit ce message.
          </span>
        </>
      ) : (
        <>
          <strong>Kodi est à l’arrêt pour tout le monde</strong>
          <span className="small">
            {services.problemes.length ? `${services.problemes.join(' ; ')}.` : 'Le diagnostic de l’agent n’est pas au vert.'} Remplace la clé dans Supabase › Edge Functions › Secrets : rien d’autre à faire. Seul ton compte voit ce message.
          </span>
        </>
      )}
    </section>
  ) : null;

  const notice = abonnement === 'merci' ? (
    <p role="status" className="note pop center">
      {subscription
        ? `Merci ! ${planName(subscription.plan)} est active.`
        : 'Merci ! Stripe confirme ton paiement : ton offre s’active dans quelques secondes. Recharge la page si elle ne s’affiche pas.'}
    </p>
  ) : places === 'merci' || credits === 'merci' ? (
    <p role="status" className="note pop center">Merci ! Tes crédits s’ajoutent dans quelques secondes.</p>
  ) : null;

  return <MeView d={d} alert={alert} notice={notice} />;
}
