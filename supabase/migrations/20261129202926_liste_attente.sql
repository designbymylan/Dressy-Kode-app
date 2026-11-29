-- La liste d'attente du site (29/11), demandée par l'utilisateur. Une adresse
-- laissée sur la page d'accueil, rien d'autre : ni prénom ni compte. Elle est
-- envoyée à Resend (segment « Waitlist Dresskode ») par la fonction
-- `liste-attente`, qui seule écrit ici (clé de service). Fermée au client.
--
-- Durée (registre §12) : jusqu'à la désinscription, au plus 3 ans après
-- l'inscription (prospects, recommandation CNIL). Le retrait chez Resend et
-- l'effacement de la ligne passent par la fonction, réveillée chaque nuit.
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 6 and 254 and email = lower(email)),
  origine text not null default 'site' check (origine ~ '^[a-z0-9-]{1,24}$'),
  -- Le texte d'information montré à côté du formulaire, et quand l'adresse a été laissée.
  consent_version text not null,
  consented_at timestamptz not null default now(),
  -- Le jeton du lien « Te désinscrire », jamais l'adresse elle-même.
  token uuid not null unique default gen_random_uuid(),
  resend_contact_id text,
  welcome_sent_at timestamptz,
  -- Désinscription demandée mais pas encore faite chez Resend (panne) : repart la nuit.
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists waitlist_attente_idx on public.waitlist (created_at) where welcome_sent_at is null;
alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;
comment on table public.waitlist is 'Liste d''attente du site : e-mail, origine du formulaire, preuve d''information, synchronisation Resend. Fermée au client ; seule la fonction liste-attente écrit. Registre RGPD §12.';

create or replace function public.liste_attente_url()
returns text
language sql
immutable
set search_path = pg_temp
as $$ select 'https://pxjlbtevrexlckhxskdn.supabase.co/functions/v1/liste-attente?menage=1' $$;
revoke all on function public.liste_attente_url() from public, anon, authenticated;

select cron.schedule(
  'liste-attente-menage',
  '53 3 * * *',
  $$ select net.http_post(url := public.liste_attente_url(), body := '{}'::jsonb, timeout_milliseconds := 60000) $$
);
