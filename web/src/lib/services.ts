/**
 * L'état des services de Kodi (07/11), pour le seul compte créateur : le
 * diagnostic de l'agent photo (`dressy-agent?verifier`) dit si les clés
 * d'IA sont acceptées. Le 07/11, les deux clés étaient refusées depuis des
 * jours (Kodi muet, aucune pièce dessinée) sans que rien ne le signale.
 * Seuls des noms de secrets sortent d'ici, jamais une valeur.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

type Sonde = { cle?: 'valide' | 'refusée' | 'absente' | 'inconnue'; modele?: string; modele_trouve?: boolean | null };
type SondeFal = { cle?: 'valide' | 'refusée' | 'absente' | 'inconnue'; solde?: number | null; solde_epuise?: boolean | null; solde_bas?: boolean | null };
type Verif = { pret?: boolean; decoupe?: Sonde; decoupeFort?: Sonde; dessin?: Sonde; reperage?: Sonde; fal?: SondeFal };

const SECRET: Record<string, string> = { decoupe: 'GEMINI_API_KEY', decoupeFort: 'GEMINI_API_KEY', dessin: 'GEMINI_API_KEY', reperage: 'ANTHROPIC_API_KEY' };

export type EtatServices = { pret: boolean; problemes: string[] };

export async function etatDesServices(supabase: SupabaseClient): Promise<EtatServices | null> {
  try {
    // Réservé au compte créateur depuis le 13/11 : la fonction revalide ce
    // jeton (getUser) et vérifie la table `admins`.
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/dressy-agent?verifier`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, authorization: `Bearer ${session.access_token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const v = (await res.json()) as Verif;
    const problemes = new Set<string>();
    // 09/12 : avec une clé fal.ai valide, la découpe passe par SAM 3 et les
    // modèles de masque Gemini ne sont jamais appelés (decoupage.ts). Les
    // sonder disait « Kodi est à l'arrêt » alors que les pièces arrivaient.
    const ignorees = new Set(v.fal?.cle === 'valide' ? ['decoupe', 'decoupeFort'] : []);
    let enDoute = false;
    for (const [etape, secret] of Object.entries(SECRET)) {
      const s = v[etape as keyof Verif] as Sonde | undefined;
      if (!s || ignorees.has(etape)) continue;
      if (s.cle !== 'valide' || s.modele_trouve !== true) enDoute = true;
      if (s.cle === 'refusée') problemes.add(`${secret} est refusée`);
      else if (s.cle === 'absente') problemes.add(`${secret} manque`);
      else if (s.cle === 'valide' && s.modele_trouve === false) problemes.add(`le modèle ${s.modele} n’est pas disponible avec ${secret}`);
    }
    // 08/12 : le solde fal.ai à zéro a bloqué la découpe du 24/11 au 08/12 sans aucune alerte.
    const fal = v.fal;
    if (fal?.solde_epuise) problemes.add('le solde fal.ai est épuisé : recharge-le sur fal.ai (Billing)');
    else if (fal?.cle === 'refusée') problemes.add('FAL_KEY est refusée');
    else if (fal?.solde_bas && typeof fal.solde === 'number') problemes.add(`le solde fal.ai est bas (${fal.solde.toFixed(2).replace('.', ',')} $)`);
    // L'agent se dit « pas prêt » à cause d'une sonde ignorée : on ne le croit que si une sonde utile doute.
    const pret = (Boolean(v.pret) || (ignorees.size > 0 && !enDoute && fal?.cle === 'valide' && !fal.solde_epuise)) && !fal?.solde_bas;
    return { pret, problemes: [...problemes] };
  } catch {
    return null;
  }
}
