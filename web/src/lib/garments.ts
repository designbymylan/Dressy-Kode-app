import type { createClient } from '@/lib/supabase/server';

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type Piece = {
  id: string;
  name: string;
  category_id: string;
  kind: string | null;
  colors: string[];
  url: string | null;
  /** Date d'arrivée dans le dressing (les nouvelles pièces tombent sur leur portant). */
  created_at: string;
  brand: string | null;
  size: string | null;
  fit: string | null;
  material: string | null;
  /** Saison notée (« hiver », « ete », « mi_saison », « toute_annee ») : les tenues du jour suivent la météo. */
  season: string | null;
  /** Fois où la personne a signalé un rendu incorrect (deux au plus). */
  reports: number;
  /** Prix d'achat en centimes (le coût par port en découle), ou null. */
  price: number | null;
  /** Le cœur de la fiche (table likes, la même que l'app). */
  liked: boolean;
};

const HOUR = 3600;

/** URL signées en un seul aller-retour : les buckets sont privés. */
export async function signAll(supabase: Supabase, bucket: string, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, HOUR);
  for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
  return out;
}

/** Les pièces actives de l'espace, avec l'URL de leur vignette (ou null sans image). */
export async function loadPieces(supabase: Supabase): Promise<Piece[]> {
  const [{ data }, { data: likes }] = await Promise.all([
    supabase
      .from('garments')
      .select('id, name, category_id, kind, colors, image_path, thumb_path, created_at, brand, size, fit, material, season, reports, purchase_price_cents')
      .eq('status', 'active')
      .order('created_at', { ascending: false }),
    supabase.from('likes').select('garment_id').not('garment_id', 'is', null),
  ]);
  const liked = new Set((likes ?? []).map((l) => l.garment_id as string));

  const rows = data ?? [];
  const urls = await signAll(
    supabase,
    'garments',
    rows.map((g) => g.thumb_path ?? g.image_path).filter(Boolean) as string[],
  );

  return rows.map((g) => ({
    id: g.id,
    name: g.name,
    category_id: g.category_id,
    kind: g.kind ?? null,
    colors: g.colors ?? [],
    url: urls.get((g.thumb_path ?? g.image_path) as string) ?? null,
    created_at: g.created_at,
    brand: g.brand ?? null,
    size: g.size ?? null,
    fit: g.fit ?? null,
    material: g.material ?? null,
    season: g.season ?? null,
    reports: g.reports ?? 0,
    price: g.purchase_price_cents ?? null,
    liked: liked.has(g.id),
  }));
}
