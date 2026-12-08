/**
 * deno test -A supabase/functions/dressy-agent/fal-refus.test.ts
 *
 * Panne du 24/11 au 08/12 : le solde fal.ai était épuisé (« User is locked.
 * Reason: Exhausted balance », HTTP 403) et chaque pièce échouait avec
 * « Kodi n'est pas encore prêt ». Un refus de fal.ai ne doit plus arrêter la
 * pièce : la découpe passe au contraste, le dessin au relais suivant, et le
 * diagnostic le dit. L'API est simulée.
 */
import { Buffer } from 'node:buffer';
import { decouper } from './decoupage.ts';
import { dessiner, sondeFal } from './steps.ts';
import type { Raster } from './cutout.ts';

Deno.env.set('FAL_KEY', 'cle-test');
Deno.env.set('GEMINI_API_KEY', 'AIza-test');

const verrou = () => new Response(JSON.stringify({ detail: 'User is locked. Reason: Exhausted balance. Top up your balance at fal.ai/dashboard/billing.' }), { status: 403 });
const png1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64').toString('base64');
const imageGemini = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: png1, mimeType: 'image/png' } }] } }] }), { status: 200 });

const appels: string[] = [];
let aiguille: (url: string) => Response = (u) => (/fal\.(run|ai)/.test(u) ? verrou() : imageGemini());
globalThis.fetch = ((u: unknown) => {
  appels.push(String(u));
  return Promise.resolve(aiguille(String(u)));
}) as typeof fetch;

// Une pièce rouge sur un fond blanc uni : le contraste sait la détourer.
function photoSimple(): Raster {
  const w = 200, h = 200, data = new Uint8Array(w * h * 4).fill(255);
  // Une forme arrondie : un rectangle plein remplirait tout son cadre, ce que le contrôle « couverture » refuse.
  for (let y = 40; y < 160; y++) for (let x = 50; x < 150; x++) if (((x - 100) / 50) ** 2 + ((y - 100) / 60) ** 2 <= 1) data.set([190, 30, 40, 255], (y * w + x) * 4);
  return { width: w, height: h, data };
}

Deno.test('découpe : fal.ai verrouillé, la pièce passe au contraste au lieu d’échouer', async () => {
  appels.length = 0;
  const raster = photoSimple();
  const d = await decouper({ bytes: new Uint8Array([0xff, 0xd8, 0xff]), mime: 'image/jpeg' }, raster, {
    name: 'Pull rouge', kind: 'pull', colors: ['rouge'], hex: ['#BE1E28'], box: [0.2, 0.15, 0.6, 0.7], where: '', prompt: '',
  } as never, { strong: false, relancerSiPanne: true });
  if (!appels.some((u) => u.includes('fal.run'))) throw new Error('SAM 3 n’a pas été appelé');
  if (!d.sam?.refus) throw new Error('le refus de fal.ai n’est pas noté');
  if (!d.cands.some((c) => c.method === 'contraste')) throw new Error('pas de repli sur le contraste');
  if (!d.best) throw new Error(`aucune pièce : ${JSON.stringify(d.essais)}`);
});

Deno.test('dessin : fal.ai verrouillé, le relais suivant dessine aussitôt', async () => {
  appels.length = 0;
  const t = Date.now();
  const r = await dessiner('Dessine la pièce.', [{ bytes: new Uint8Array([0xff, 0xd8, 0xff]), mime: 'image/jpeg' }], { model: 'modele-offre' }, 30_000);
  if (r.model !== 'modele-offre') throw new Error(`gagnant ${r.model}`);
  if (!appels[0].includes('fal.run')) throw new Error(`fal.ai devait passer en premier : ${appels[0]}`);
  if (Date.now() - t > 5_000) throw new Error('le relais a attendu au lieu de partir aussitôt');
});

Deno.test('diagnostic : un compte fal.ai verrouillé est signalé', async () => {
  const s = await sondeFal((() => Promise.resolve(verrou())) as typeof fetch);
  if (s.cle !== 'refusée' || s.solde_epuise !== true) throw new Error(JSON.stringify(s));
});

Deno.test('diagnostic : solde lu, bas sous 2 $', async () => {
  const rep = (v: number) => (() => Promise.resolve(new Response(JSON.stringify({ username: 'x', credits: { current_balance: v, currency: 'USD' } }), { status: 200 }))) as typeof fetch;
  const bas = await sondeFal(rep(1.2));
  const bon = await sondeFal(rep(24.5));
  if (bas.solde !== 1.2 || bas.solde_bas !== true || bas.solde_epuise !== false) throw new Error(JSON.stringify(bas));
  if (bon.solde_bas !== false) throw new Error(JSON.stringify(bon));
});

Deno.test('diagnostic : une clé sans droit de facturation ne passe pas pour refusée', async () => {
  const s = await sondeFal((() => Promise.resolve(new Response('{"detail":"Missing permission billing:usage:read"}', { status: 403 }))) as typeof fetch);
  if (s.cle !== 'inconnue') throw new Error(JSON.stringify(s));
});
