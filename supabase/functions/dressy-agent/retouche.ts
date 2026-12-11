/**
 * Retouche des pièces déjà rangées (11/12), demandée par l'utilisateur sur le
 * compte de Laurette (« corrige toutes les pièces mal générées »). Le mode
 * `decoupe` du banc avec `retouche: true`, donc lancé seulement par l'éditeur : une ligne de
 * `banc_ia` écrite à la main, avec l'empreinte d'un jeton à usage unique.
 *
 * Params : { pieces: [id de garments], appliquer?: boolean, sauvegarder?: boolean, apercu?: number }
 *
 * - sans `appliquer` : rien ne change ; chaque pièce rend un aperçu (JPEG
 *   sur gris studio, en base64) et les résidus qu'on effacerait ;
 * - `appliquer` : quand des résidus sont trouvés, l'ancienne image et sa
 *   vignette sont COPIÉES dans `<espace>/sauvegarde/` (récupérables), puis la
 *   pièce reçoit son image nettoyée sous un nouveau nom ; l'aperçu « après »
 *   est rendu ;
 * - `sauvegarder` : copie seulement l'image actuelle dans la sauvegarde (avant
 *   un nouveau dessin, qui efface l'ancienne image) ;
 * - `versUploads` : sauvegarde, puis copie l'image dans `uploads` pour servir
 *   de photo à un nouveau dessin (pièce dont la photo d'origine est perdue).
 *
 * Aucune IA n'est appelée : coût nul. Jamais d'autre champ de la pièce touché
 * que l'image, la vignette et la teinte mesurée.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Banc, Rendu } from '../_shared/banc.ts';
import { decode, encodeJpeg, encodePng, sniffMime } from './codec.ts';
import { cutoutBackground, downscale, surFond, type Raster } from './cutout.ts';
import { fitOnCanvas } from './normalize.ts';
import { dominantColour } from './color.ts';
import { backdropFor, garmentRgbs, hexRgb } from './prompts.ts';
import { nettoyer, partDuFond } from './residus.ts';
import { CUTOUT } from './config.ts';

const b64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const apercu = (r: Raster, cote: number) => b64(encodeJpeg(surFond(downscale(r, cote), '#e6e6e6'), 80));
const nomDe = (p: string) => p.split('/').pop()!;

export async function retoucher(db: SupabaseClient, b: Banc, p: Record<string, unknown>): Promise<Rendu> {
  const ids = (Array.isArray(p.pieces) ? p.pieces : []).map(String).filter((s) => /^[0-9a-f-]{36}$/.test(s)).slice(0, 12);
  const appliquer = p.appliquer === true;
  const sauvegarder = p.sauvegarder === true;
  const cote = Math.min(400, Math.max(64, Number(p.apercu ?? 200) || 200));
  const lignes: Record<string, unknown>[] = [];

  for (const id of ids) {
    const ligne: Record<string, unknown> = { id };
    lignes.push(ligne);
    try {
      const { data: g } = await db.from('garments').select('id, space_id, name, colors, tint, image_path, thumb_path').eq('id', id).maybeSingle();
      if (!g?.image_path) { ligne.erreur = 'pièce ou image introuvable'; continue; }
      ligne.nom = g.name;
      const { data: job } = await db.from('ai_jobs').select('target').eq('garment_id', id).order('updated_at', { ascending: false }).limit(1).maybeSingle();
      const hex: string[] = (job?.target as { hex?: string[] } | null)?.hex ?? (g.tint ? [g.tint] : []);

      const sauvegarde = async () => {
        const faits: string[] = [];
        for (const chemin of [g.image_path, g.thumb_path].filter(Boolean) as string[]) {
          const vers = `${g.space_id}/sauvegarde/${nomDe(chemin)}`;
          const { error } = await db.storage.from('garments').copy(chemin, vers);
          if (error && !/exist/i.test(error.message)) throw new Error(`sauvegarde : ${error.message}`);
          faits.push(vers);
        }
        return faits;
      };
      if (sauvegarder) { ligne.sauvegarde = await sauvegarde(); continue; }
      if (p.versUploads === true) {
        // Une pièce sans photo d'origine (tâche effacée) mais dont l'image est
        // une photo non détourée : l'image sert de photo pour un nouveau dessin.
        ligne.sauvegarde = await sauvegarde();
        const { data: f, error } = await db.storage.from('garments').download(g.image_path);
        if (error || !f) throw new Error(`lecture : ${error?.message ?? 'vide'}`);
        const vers = `${g.space_id}/retouche-${id}.png`;
        const up = await db.storage.from('uploads').upload(vers, new Uint8Array(await f.arrayBuffer()), { contentType: 'image/png', upsert: true });
        if (up.error) throw new Error(`envoi : ${up.error.message}`);
        ligne.source = vers;
        continue;
      }

      const { data: f, error } = await db.storage.from('garments').download(g.image_path);
      if (error || !f) { ligne.erreur = `lecture : ${error?.message ?? 'vide'}`; continue; }
      const bytes = new Uint8Array(await f.arrayBuffer());
      const img = decode(bytes, sniffMime(bytes) ?? 'image/png');
      ligne.taille = `${img.width}×${img.height}`;
      ligne.avant = apercu(img, cote);

      const teintes = garmentRgbs(g.colors ?? [], hex);
      // Le fond du dessin resté opaque (rebouché entre un bras et le corps) :
      // la pièce est reposée sur ce fond puis détourée à nouveau.
      const fondHex = backdropFor(g.colors ?? [], hex);
      const fond = hexRgb(fondHex)!;
      const part = partDuFond(img, fond);
      ligne.fond = { couleur: fondHex, part: Math.round(part * 10000) / 10000 };
      const aFond = (fondHex === '#00B140' || fondHex === '#FF00FF') && part >= 0.001;
      const source = aFond ? cutoutBackground(surFond(img, fondHex), { garment: teintes }) : img;
      const r = nettoyer(source, teintes);
      if (aFond && fondHex === '#00B140' && !teintes.some((t) => t[1] - Math.max(t[0], t[2]) > 25)) {
        // Les restes vert vif au bord d'un écart (reflets du fond) : effacés, la pièce n'est pas verte.
        const d = r.cut.data;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i + 1] - Math.max(d[i], d[i + 2]) > 40) d[i + 3] = 0;
      }
      ligne.residus = r.retires;
      if (!r.retires.length && !aFond) continue;
      ligne.refait = aFond;
      const full = fitOnCanvas(r.cut);
      ligne.apres = apercu(full, cote);
      if (!appliquer) continue;

      ligne.sauvegarde = await sauvegarde();
      const suffixe = Date.now().toString(36);
      const base = nomDe(g.image_path).replace(/\.png$/i, '').replace(/-[a-z0-9]{6,9}$/, '');
      const image = `${g.space_id}/${base}-n${suffixe}.png`;
      const vignette = `${g.space_id}/${base}-n${suffixe}-vignette.png`;
      for (const [chemin, raster] of [[image, full], [vignette, downscale(full, CUTOUT.thumb)]] as const) {
        const up = await db.storage.from('garments').upload(chemin, encodePng(raster), { contentType: 'image/png', upsert: true });
        if (up.error) throw new Error(`envoi : ${up.error.message}`);
      }
      const tint = dominantColour(full)?.hex ?? g.tint;
      const { error: e2 } = await db.from('garments').update({ image_path: image, thumb_path: vignette, tint }).eq('id', id);
      if (e2) throw new Error(`mise à jour : ${e2.message}`);
      ligne.ancien = { image: g.image_path, vignette: g.thumb_path };
      ligne.nouveau = { image, vignette };
      b.log(`${id.slice(0, 8)} nettoyée (${aFond ? 'fond, ' : ''}${r.retires.map((x) => x.couleur).join(', ')})`);
    } catch (err) {
      ligne.erreur = err instanceof Error ? err.message : String(err);
    }
  }
  return { result: { appliquer, lignes }, cost: 0 };
}
