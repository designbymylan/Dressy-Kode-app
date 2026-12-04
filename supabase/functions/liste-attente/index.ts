/**
 * La liste d'attente du site (29/11), demandée par l'utilisateur : une adresse
 * e-mail laissée sur la page d'accueil entre dans la table `waitlist` (fermée
 * au client), devient un contact du segment Resend « Waitlist Dresskode » et
 * reçoit un e-mail de bienvenue. Les e-mails suivants (ouverture des places,
 * nouveautés) partent en Broadcast depuis Resend, vers ce segment.
 *
 * Routes (une seule fonction, déployée SANS vérification JWT : le formulaire
 * est public ; elle ne lit jamais une adresse pour quelqu'un d'autre) :
 * - POST {email, origine, site}   inscription (`site` est un piège à robots :
 *   rempli, on répond oui et on ne garde rien) ;
 * - GET  ?desinscrire=<jeton>     renvoie vers le site (SITE_URL/?desinscrire=),
 *   qui montre « Quitter la liste ? » et un bouton : Supabase sert le HTML de
 *   ses fonctions en texte brut, et un lecteur de liens dans une boîte mail
 *   n'est ainsi jamais pris pour un clic ;
 * - POST ?desinscrire=<jeton>     désinscription (le bouton du site, ou
 *   « en un clic » d'une messagerie, RFC 8058) : le contact est retiré de
 *   Resend, la ligne effacée ;
 * - POST ?menage=1                réveil de la nuit (pg_cron) : ce qui n'a pas
 *   pu partir chez Resend repart, et une inscription de plus de 3 ans est
 *   retirée (durée des prospects, CNIL) ;
 * - GET  ?etat                    { resend: true|false } : la clé est-elle posée.
 *
 * Secrets : RESEND_API_KEY (obligatoire pour envoyer ; sans elle, les
 * adresses sont gardées et partiront au premier passage qui l'a), puis,
 * facultatifs, RESEND_SEGMENT_ID, RESEND_FROM, RESEND_TEMPLATE, SITE_URL.
 *
 * E-mail de bienvenue (04/12) : le modèle Resend « Waitlist Confirmation »
 * (alias `waitlist-confirmation`, variable UNSUBSCRIBE_URL) part à l'inscription,
 * depuis cette fonction et non depuis une Automation Resend : l'envoi est ainsi
 * relancé la nuit s'il échoue (`welcome_sent_at`) et jamais doublé. Si le modèle
 * est refusé, l'e-mail de `composer.ts` part à la place.
 */
import { createClient } from '@supabase/supabase-js';
import { envKey, secret } from '../_shared/env.ts';
import { adresse, bienvenue, origine } from './composer.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, envKey('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const RESEND = 'https://api.resend.com';
/** Le segment « Waitlist Dresskode » créé dans Resend le 29/11. */
const SEGMENT = () => secret('RESEND_SEGMENT_ID') ?? '388ff26b-4b86-4a12-be81-f85d1215e60b';
const FROM = () => secret('RESEND_FROM') ?? 'Dresskode <bonjour@mail.dresskode.online>';
/** Le modèle Resend « Waitlist Confirmation » (alias), variable UNSUBSCRIBE_URL (04/12). */
const MODELE = () => secret('RESEND_TEMPLATE') ?? 'waitlist-confirmation';
// « dresskode.online » posé sans https:// donnait des liens relatifs (e-mail et redirection cassés, 30/11)
const SITE = () => {
  const brut = (secret('SITE_URL') ?? 'https://dresskode.online').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(brut) ? brut : `https://${brut}`;
};
const SELF = `${Deno.env.get('SUPABASE_URL')}/functions/v1/liste-attente`;
const CONSENT = 'liste-1';
/** Plus d'inscriptions que ça en 10 minutes : on dit d'attendre (un robot, sans doute). */
const PLAFOND_10_MIN = 120;
const TROIS_ANS_MS = 3 * 365 * 86_400_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
  'Access-Control-Max-Age': '86400',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const JETON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ligne = { id: string; email: string; token: string; welcome_sent_at: string | null; unsubscribed_at: string | null; resend_contact_id: string | null; created_at: string };
const COLONNES = 'id, email, token, welcome_sent_at, unsubscribed_at, resend_contact_id, created_at';

/** Un appel à Resend, espacé de 0,6 s (Resend accepte quelques requêtes par seconde). */
async function resend(path: string, init: { method: string; body?: unknown; idem?: string }): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const key = secret('RESEND_API_KEY');
  if (!key) return { ok: false, status: 0, data: {} };
  await pause(600);
  const r = await fetch(RESEND + path, {
    method: init.method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.idem ? { 'Idempotency-Key': init.idem } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) console.warn('[liste-attente] resend', init.method, path.replace(/\/contacts\/[^/]+/, '/contacts/…'), r.status, JSON.stringify(data).slice(0, 200));
  return { ok: r.ok, status: r.status, data };
}

/** Le contact entre (ou revient) dans le segment, abonné. */
async function contact(l: Ligne): Promise<string | null> {
  const cree = await resend('/contacts', { method: 'POST', body: { email: l.email, unsubscribed: false, segments: [{ id: SEGMENT() }] } });
  if (cree.ok) return String(cree.data.id ?? '') || null;
  if (cree.status === 401 || cree.status === 403 || cree.status === 0) return null;
  // Déjà connu de Resend (réinscription, autre segment) : on le réabonne et on l'ajoute au segment.
  const cle = encodeURIComponent(l.email);
  const maj = await resend(`/contacts/${cle}`, { method: 'PATCH', body: { unsubscribed: false } });
  if (!maj.ok) return null;
  await resend(`/contacts/${cle}/segments/${SEGMENT()}`, { method: 'POST' });
  return String(maj.data.id ?? '') || l.resend_contact_id || 'connu';
}

/** Contact puis e-mail de bienvenue, une seule fois (clé d'idempotence par inscription). */
async function accueillir(l: Ligne): Promise<boolean> {
  const id = await contact(l);
  if (!id) return false;
  const lien = `${SELF}?desinscrire=${l.token}`;
  const commun = { from: FROM(), to: [l.email], headers: { 'List-Unsubscribe': `<${lien}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }, tags: [{ name: 'type', value: 'liste_bienvenue' }] };
  // Le modèle publié dans Resend (« Waitlist Confirmation ») d'abord ; s'il est refusé (modèle pas publié,
  // variable inconnue), l'e-mail du code part à la place : une inscription ne reste jamais sans réponse.
  let envoi = await resend('/emails', {
    method: 'POST',
    idem: `liste-bienvenue-${l.id}`,
    body: { ...commun, template: { id: MODELE(), variables: { UNSUBSCRIBE_URL: lien } } },
  });
  if (!envoi.ok && envoi.status >= 400 && envoi.status < 500 && envoi.status !== 429 && envoi.status !== 401 && envoi.status !== 403) {
    const m = bienvenue({ site: SITE(), desinscrire: lien });
    envoi = await resend('/emails', {
      method: 'POST',
      idem: `liste-bienvenue-${l.id}-code`,
      body: { ...commun, subject: m.subject, html: m.html, text: m.text },
    });
  }
  await admin.from('waitlist').update({ resend_contact_id: id, ...(envoi.ok ? { welcome_sent_at: new Date().toISOString() } : {}) }).eq('id', l.id);
  return envoi.ok;
}

/** Retire l'adresse de Resend, puis de la base. Si Resend ne répond pas, la ligne reste marquée et repartira la nuit. */
async function retirer(l: Ligne): Promise<void> {
  if (secret('RESEND_API_KEY')) {
    const cle = encodeURIComponent(l.email);
    const desabo = await resend(`/contacts/${cle}`, { method: 'PATCH', body: { unsubscribed: true } });
    if (!desabo.ok && desabo.status !== 404) {
      await admin.from('waitlist').update({ unsubscribed_at: l.unsubscribed_at ?? new Date().toISOString() }).eq('id', l.id);
      return;
    }
    await resend(`/contacts/${cle}`, { method: 'DELETE' });
  } else if (l.resend_contact_id) {
    // Déjà chez Resend mais plus de clé pour l'en retirer : on garde la trace jusqu'au prochain passage.
    await admin.from('waitlist').update({ unsubscribed_at: l.unsubscribed_at ?? new Date().toISOString() }).eq('id', l.id);
    return;
  }
  await admin.from('waitlist').delete().eq('id', l.id);
}

/** Ce qui attend : bienvenues pas encore parties, retraits pas encore faits, inscriptions de plus de 3 ans. */
async function rattraper(max: number): Promise<{ accueillis: number; retires: number }> {
  if (!secret('RESEND_API_KEY')) return { accueillis: 0, retires: 0 };
  const vieux = new Date(Date.now() - TROIS_ANS_MS).toISOString();
  await admin.from('waitlist').update({ unsubscribed_at: new Date().toISOString() }).is('unsubscribed_at', null).lt('created_at', vieux);
  const { data: partants } = await admin.from('waitlist').select(COLONNES).not('unsubscribed_at', 'is', null).limit(max);
  for (const l of (partants ?? []) as Ligne[]) await retirer(l);
  const avant = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data: attente } = await admin.from('waitlist').select(COLONNES).is('welcome_sent_at', null).is('unsubscribed_at', null).lt('created_at', avant).order('created_at').limit(max);
  let accueillis = 0;
  for (const l of (attente ?? []) as Ligne[]) if (await accueillir(l)) accueillis++;
  return { accueillis, retires: partants?.length ?? 0 };
}

/** Le travail chez Resend se fait après la réponse : le formulaire répond tout de suite. */
function ensuite(p: Promise<unknown>) {
  const run = p.catch((e) => console.error('[liste-attente]', e instanceof Error ? e.message : e));
  const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  if (rt) rt.waitUntil(run);
  return rt ? undefined : run;
}

async function inscrire(req: Request): Promise<Response> {
  const corps = (await req.json().catch(() => ({}))) as { email?: unknown; origine?: unknown; site?: unknown };
  if (typeof corps.site === 'string' && corps.site.trim()) return json({ ok: true });
  const email = adresse(corps.email);
  if (!email) return json({ ok: false, erreur: 'adresse' }, 400);

  const depuis = new Date(Date.now() - 10 * 60_000).toISOString();
  const { count } = await admin.from('waitlist').select('id', { count: 'exact', head: true }).gte('created_at', depuis);
  if ((count ?? 0) > PLAFOND_10_MIN) return json({ ok: false, erreur: 'occupe' }, 429);

  const { data: deja } = await admin.from('waitlist').select(COLONNES).eq('email', email).maybeSingle();
  let ligne = deja as Ligne | null;
  if (ligne && !ligne.unsubscribed_at) {
    // Déjà inscrite : rien de nouveau, et pas de second e-mail (sauf si le premier n'est jamais parti).
    if (!ligne.welcome_sent_at) await ensuite(accueillir(ligne));
    return json({ ok: true, deja: true });
  }
  if (ligne) {
    // Revenue après une désinscription pas encore finie chez Resend : nouvelle inscription, nouvel accord.
    const { data } = await admin.from('waitlist').update({ unsubscribed_at: null, welcome_sent_at: null, origine: origine(corps.origine), consent_version: CONSENT, consented_at: new Date().toISOString() }).eq('id', ligne.id).select(COLONNES).single();
    ligne = data as Ligne;
  } else {
    const { data, error } = await admin.from('waitlist').insert({ email, origine: origine(corps.origine), consent_version: CONSENT }).select(COLONNES).single();
    if (error) {
      // Deux envois du même formulaire en même temps : la contrainte d'unicité tranche, c'est un succès.
      if (error.code === '23505') return json({ ok: true, deja: true });
      throw new Error(`inscription : ${error.message}`);
    }
    ligne = data as Ligne;
  }
  await ensuite((async () => {
    await accueillir(ligne!);
    await rattraper(2);
  })());
  return json({ ok: true });
}

async function desinscrire(req: Request, jeton: string): Promise<Response> {
  if (req.method === 'GET') {
    const vers = JETON.test(jeton) ? `${SITE()}/?desinscrire=${jeton}#desinscription` : SITE();
    return new Response(null, { status: 303, headers: { Location: vers, 'Cache-Control': 'no-store' } });
  }
  if (!JETON.test(jeton)) return json({ ok: false, fait: false }, 404);
  const { data } = await admin.from('waitlist').select(COLONNES).eq('token', jeton).maybeSingle();
  const l = data as Ligne | null;
  if (l) await retirer(l);
  // Lien déjà utilisé : la personne n'est plus sur la liste, c'est le résultat voulu.
  return json({ ok: true, fait: !!l });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    const url = new URL(req.url);
    const jeton = url.searchParams.get('desinscrire');
    if (jeton !== null) return await desinscrire(req, jeton);
    if (req.method === 'GET' && url.searchParams.has('etat')) return json({ ok: true, resend: !!secret('RESEND_API_KEY') });
    if (req.method === 'POST' && url.searchParams.has('menage')) {
      const bilan = await rattraper(15);
      console.log('[liste-attente] ménage', JSON.stringify(bilan));
      return json({ ok: true, ...bilan });
    }
    if (req.method === 'POST') return await inscrire(req);
    return json({ ok: false }, 405);
  } catch (e) {
    console.error('[liste-attente]', e instanceof Error ? e.message : e);
    return json({ ok: false, erreur: 'serveur' }, 500);
  }
});
