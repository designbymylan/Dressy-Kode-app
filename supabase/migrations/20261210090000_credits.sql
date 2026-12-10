-- Crédits unifiés (option C, décision de l'utilisateur du 09/12).
--
-- Pour la personne, une seule monnaie : les crédits. Les packs de places
-- deviennent des packs de crédits (mêmes identifiants `petit` et `moyen`,
-- mêmes prix, mêmes clés Stripe `dressy_places_<pack>`).
--
--   1 crédit = 1 pièce ajoutée au-delà des places de l'offre,
--            ou 1 question à Kodi au-delà des questions incluses du mois
--   (ratio réglable dans credit_cost()).
--
-- - Une pièce payée par un crédit devient une place permanente :
--   piece_limit = places de l'offre + pièces payées en crédits. Retirer une
--   pièce libère une place, sans rendre de crédit.
-- - Une pièce qui échoue avant d'exister (tâche ai_jobs « failed » sans
--   pièce) rend son crédit : contre-écriture +1, motif 'piece', même `ref`.
--   La place achetée disparaît avec, le total montré ne bouge donc pas.
-- - Une question payée que Kodi n'a pas pu traiter (la fonction `kode`
--   l'efface aussitôt) rend son crédit de la même façon (motif 'kodi').
-- - Une question au-delà des questions du mois prend d'abord un crédit
--   acheté, sinon une place libre de l'offre (motif 'kodi_place', delta -1) :
--   cette place disparaît durablement (piece_limit baisse de 1), comme une
--   place payée en pièce reste durablement. Toute dépense fait donc baisser de
--   1 le total montré (places + achetés). Une ligne 'kodi_place' ne compte pas
--   dans le solde des crédits achetés. Effacée parce que Kodi a échoué, la
--   question rend ce qu'elle a pris, place ou crédit.
-- - Générations « Image propre » : inchangées, jamais payées en crédits.
--
-- Concurrence : toute écriture qui dépense passe par credit_take() ou par
-- kode_ask(), sous les verrous ; le déclencheur credit_ledger_guard refuse en
-- plus toute ligne négative qui ferait passer le solde (ou les places) sous
-- zéro. Ordre des verrous, toujours le même : 'kode:', puis 'pieces:', puis
-- 'credits:' (chacun pouvant manquer).

-- ---------------------------------------------------------------- journal

create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  delta int not null check (delta <> 0),
  motif text not null check (motif in ('pack', 'piece', 'kodi', 'kodi_place', 'geste')),
  pack text check (pack in ('petit', 'moyen')),
  -- La session de paiement Stripe : un webhook rejoué ne crédite qu'une fois.
  stripe_session_id text unique,
  -- La pièce (tâche ai_jobs ou pièce garments) ou la question (kode_messages) payée.
  ref uuid,
  created_at timestamptz not null default now(),
  constraint credit_ledger_pack_coherent check (motif <> 'pack' or (delta > 0 and pack is not null))
);
create index credit_ledger_space_idx on public.credit_ledger (space_id, motif, ref);
-- Une question ne se paie qu'une fois (crédit acheté ou place de l'offre).
create unique index credit_ledger_kodi_once on public.credit_ledger (ref) where motif in ('kodi', 'kodi_place') and delta < 0;

comment on table public.credit_ledger is
  'Crédits (09/12) : +N par pack payé (motif pack) ou offert (geste), -1 par pièce au-delà des places de l''offre (piece) ou par question au-delà des questions du mois (kodi), ou une place libre de l''offre prise par une telle question faute de crédit acheté (kodi_place, hors solde, compté dans piece_limit), +1 en retour quand la pièce ou la question n''aboutit pas. Écrit seulement par la base et le webhook Stripe.';

alter table public.credit_ledger enable row level security;
create policy credit_ledger_select_member on public.credit_ledger
  for select to authenticated using (public.is_space_member(space_id));
revoke all on public.credit_ledger from anon;
revoke insert, update, delete, truncate, references, trigger on public.credit_ledger from authenticated;
-- Un journal ne se réécrit pas : on ajoute une ligne, on n'en modifie aucune.
revoke update on public.credit_ledger from service_role;

-- Les packs de places déjà payés deviennent des crédits (aucun en production
-- le 09/12). La table reste, en lecture, pour l'historique.
insert into public.credit_ledger (space_id, delta, motif, pack, stripe_session_id, created_at)
select p.space_id, p.places, 'pack', p.pack, p.stripe_session_id, p.created_at
from public.place_packs p
on conflict (stripe_session_id) do nothing;

comment on table public.place_packs is
  'Remplacée le 10/12 par credit_ledger (motif pack) : plus lue ni écrite. Gardée pour l''historique.';

-- ---------------------------------------------------------------- coût et solde

-- Le seul réglage du ratio : ce que coûte une pièce ou une question.
create or replace function public.credit_cost(motif text)
returns int
language plpgsql
immutable
set search_path = pg_temp
as $$
begin
  case motif
    when 'piece' then return 1;
    when 'kodi' then return 1;
    else raise exception 'motif de crédit inconnu : %', motif;
  end case;
end
$$;

-- Les crédits achetés non dépensés (les places de l'offre prises par une
-- question, motif 'kodi_place', n'en sont pas). Lu sous la RLS : un client ne
-- voit que les espaces dont il est membre (0 sinon).
create or replace function public.credit_balance(target uuid)
returns int
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(sum(c.delta), 0)::int from public.credit_ledger c
  where c.space_id = credit_balance.target and c.motif <> 'kodi_place';
$$;

revoke all on function public.credit_cost(text) from public, anon;
revoke all on function public.credit_balance(uuid) from public, anon;
grant execute on function public.credit_cost(text) to authenticated, service_role;
grant execute on function public.credit_balance(uuid) to authenticated, service_role;

-- Filet : aucune ligne négative ne passe si le solde ne la couvre pas, qui
-- que soit l'auteur de l'insertion. Pour une place prise par une question
-- (kodi_place), ce sont les places restantes de l'offre qui doivent la couvrir.
create or replace function public.credit_ledger_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  solde int;
begin
  if new.delta < 0 and new.motif = 'kodi_place' then
    -- pieces_left prend le verrou 'pieces:' (jamais après 'credits:' ici).
    solde := public.pieces_left(new.space_id);
    if solde is not null and solde + new.delta < 0 then
      raise exception 'Plus aucune place libre.' using errcode = 'P0001', hint = 'credits';
    end if;
  elsif new.delta < 0 then
    perform pg_advisory_xact_lock(hashtextextended('credits:' || new.space_id::text, 0));
    select coalesce(sum(c.delta), 0) into solde from public.credit_ledger c
    where c.space_id = new.space_id and c.motif <> 'kodi_place';
    if solde + new.delta < 0 then
      raise exception 'Solde de crédits insuffisant.' using errcode = 'P0001', hint = 'credits';
    end if;
  end if;
  return new;
end
$$;

create trigger credit_ledger_guard
  before insert on public.credit_ledger
  for each row execute function public.credit_ledger_guard();

-- Dépense un crédit pour `ref` (une pièce, une question). Vrai si c'est fait,
-- ou si ce `ref` est déjà payé (rien n'est pris deux fois) ; faux s'il ne
-- reste pas assez de crédits.
create or replace function public.credit_take(target uuid, motif text, ref uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  cout int := public.credit_cost(credit_take.motif);
  solde int;
  du int;
begin
  perform pg_advisory_xact_lock(hashtextextended('credits:' || credit_take.target::text, 0));
  if credit_take.ref is not null then
    select coalesce(sum(c.delta), 0) into du from public.credit_ledger c
    where c.space_id = credit_take.target and c.motif = credit_take.motif and c.ref = credit_take.ref;
    if du < 0 then return true; end if;
  end if;
  select coalesce(sum(c.delta), 0) into solde from public.credit_ledger c
  where c.space_id = credit_take.target and c.motif <> 'kodi_place';
  if solde < cout then return false; end if;
  insert into public.credit_ledger (space_id, delta, motif, ref)
  values (credit_take.target, -cout, credit_take.motif, credit_take.ref);
  return true;
end
$$;

-- Rend ce qui a été pris pour `ref`, une seule fois. Vrai si un crédit est rendu.
create or replace function public.credit_refund(target uuid, motif text, ref uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  du int;
begin
  if credit_refund.ref is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('credits:' || credit_refund.target::text, 0));
  select coalesce(sum(c.delta), 0) into du from public.credit_ledger c
  where c.space_id = credit_refund.target and c.motif = credit_refund.motif and c.ref = credit_refund.ref;
  if du >= 0 then return false; end if;
  insert into public.credit_ledger (space_id, delta, motif, ref)
  values (credit_refund.target, -du, credit_refund.motif, credit_refund.ref);
  return true;
end
$$;

revoke all on function public.credit_ledger_guard() from public, anon, authenticated;
revoke all on function public.credit_take(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.credit_refund(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.credit_take(uuid, text, uuid) to service_role;
grant execute on function public.credit_refund(uuid, text, uuid) to service_role;

-- ---------------------------------------------------------------- places

-- Places de l'offre, plus une place par pièce payée en crédits (débits moins
-- retours), moins les places prises par des questions à Kodi (kodi_place,
-- débits moins retours). Compté en pièces, pas en crédits : le ratio peut
-- changer sans toucher aux places déjà achetées. null = sans limite (créateur).
create or replace function public.piece_limit(target uuid)
returns int
language sql
stable
set search_path = public, pg_temp
as $$
  select l.pieces + coalesce((
    select (-coalesce(sum(sign(c.delta)) filter (where c.motif = 'piece'), 0)
            + coalesce(sum(c.delta) filter (where c.motif = 'kodi_place'), 0))::int
    from public.credit_ledger c
    where c.space_id = piece_limit.target and c.motif in ('piece', 'kodi_place')
  ), 0)
  from public.plan_limits(public.space_plan(piece_limit.target)) l;
$$;

-- Les places restantes de l'offre (peut être négatif après un changement
-- d'offre). Le verrou est pris AVANT de lire la limite : une pièce payée ou
-- rendue en même temps la fait bouger.
create or replace function public.pieces_left(target uuid)
returns int
language plpgsql
set search_path = public, pg_temp
as $$
declare
  lim int;
  n int;
begin
  perform pg_advisory_xact_lock(hashtextextended('pieces:' || pieces_left.target::text, 0));
  lim := public.piece_limit(pieces_left.target);
  if lim is null then return null; end if;
  select
    (select count(*) from public.garments g where g.space_id = pieces_left.target and g.status <> 'archived')
    + (select count(*) from public.ai_jobs j
       where j.space_id = pieces_left.target and j.garment_id is null and j.status not in ('done', 'failed'))
  into n;
  return lim - n;
end
$$;

revoke all on function public.piece_limit(uuid) from public, anon;
revoke all on function public.pieces_left(uuid) from public, anon;
grant execute on function public.piece_limit(uuid) to authenticated, service_role;
grant execute on function public.pieces_left(uuid) to authenticated, service_role;

-- Une pièce de plus dans l'espace : une place de l'offre s'il en reste, sinon
-- un crédit (pris pour `ref`), sinon le refus « dressing plein » (hint
-- 'pieces'). Appelée seulement par les déclencheurs (ou le service).
create or replace function public.piece_place(target uuid, ref uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  reste int;
begin
  if pg_trigger_depth() = 0 and coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
  reste := public.pieces_left(piece_place.target);
  if reste is null or reste > 0 then return; end if;
  if public.credit_take(piece_place.target, 'piece', piece_place.ref) then return; end if;
  raise exception 'Ton dressing est plein et il ne te reste aucun crédit.'
    using errcode = 'P0001', hint = 'pieces';
end
$$;

revoke all on function public.piece_place(uuid, uuid) from public, anon;
-- Les déclencheurs tournent avec le rôle de l'appelant : il lui faut le droit
-- d'exécuter, la fonction refuse elle-même tout appel direct.
grant execute on function public.piece_place(uuid, uuid) to authenticated, service_role;

-- Une pièce ajoutée à la main par le client. L'agent range une pièce déjà
-- comptée (sa tâche l'a été) : le service n'est pas compté deux fois.
create or replace function public.garments_plan_limit()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user = 'service_role' or (select auth.role()) = 'service_role' then
    return new;
  end if;
  perform public.piece_place(new.space_id, new.id);
  return new;
end
$$;

-- Une photo confiée à Kodi, ou une pièce repérée en plus sur la même photo
-- (tâche fille créée par l'agent) : chacune est une pièce de plus.
-- ai_jobs_before_insert vide garment_id (il passe avant, ordre alphabétique) :
-- une nouvelle tâche n'est jamais la reprise d'une pièce existante. Les
-- reprises (redo, clean, dessin_auto) modifient la tâche existante, sans
-- insertion : elles ne prennent rien.
create or replace function public.ai_jobs_plan_limit()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.garment_id is null then
    perform public.piece_place(new.space_id, new.id);
  end if;
  return new;
end
$$;

-- « Réessayer » une pièce en échec (retry_ai_job) : elle reprend une place, ou
-- un crédit (le sien a été rendu à l'échec).
create or replace function public.ai_jobs_requeue_place()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform public.piece_place(new.space_id, new.id);
  return new;
end
$$;

create trigger ai_jobs_requeue_place
  before update of status on public.ai_jobs
  for each row
  when (old.status = 'failed' and new.status <> 'failed' and new.garment_id is null)
  execute function public.ai_jobs_requeue_place();

-- Une pièce qui échoue avant d'exister rend le crédit qu'elle avait pris.
-- (Sans crédit pris, rien à rendre : sa place de l'offre se libère seule.)
create or replace function public.ai_jobs_refund_credit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('pieces:' || new.space_id::text, 0));
  perform public.credit_refund(new.space_id, 'piece', new.id);
  return null;
end
$$;

create trigger ai_jobs_refund_credit
  after update of status on public.ai_jobs
  for each row
  when (new.status = 'failed' and old.status <> 'failed' and new.garment_id is null)
  execute function public.ai_jobs_refund_credit();

revoke all on function public.garments_plan_limit() from public, anon, authenticated;
revoke all on function public.ai_jobs_plan_limit() from public, anon, authenticated;
revoke all on function public.ai_jobs_requeue_place() from public, anon, authenticated;
revoke all on function public.ai_jobs_refund_credit() from public, anon, authenticated;

-- ---------------------------------------------------------------- Kodi

-- Les questions du mois qui comptent : ni les réponses gratuites (meta.gratuit)
-- ni celles payées par un crédit (meta.credit).
create or replace function public.kode_usage(target uuid)
returns table (used int, quota int)
language sql
stable
set search_path = public, pg_temp
as $$
  select
    (
      select count(*)::int from public.kode_messages
      where space_id = target
        and author = 'user'
        and coalesce(meta->>'gratuit', '') = ''
        and coalesce(meta->>'credit', '') <> 'true'
        and created_at >= (date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
    ),
    (select l.kode from public.plan_limits(public.space_plan(target)) l);
$$;

-- Questions incluses épuisées (ou les 300 de l'usage raisonnable de
-- Sapologue, dès le 15/12/2026) : la question prend d'abord un crédit acheté
-- (ligne motif 'kodi'), sinon une place libre de l'offre (ligne motif
-- 'kodi_place', la limite de pièces baisse d'autant), ref = id de la question,
-- meta.credit = true ; sinon le refus habituel (hint 'quota').
create or replace function public.kode_ask(target uuid, question text, peut_etre_gratuite boolean default true)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  u record;
  derniere record;
  gratuit text;
  limite int;
  places int;
  paye boolean := false;
  new_id uuid := gen_random_uuid();
begin
  perform pg_advisory_xact_lock(hashtextextended('kode:' || target::text, 0));

  -- La dernière bulle de la conversation est une question de Kodi : y répondre est gratuit.
  if peut_etre_gratuite then
    select m.author, m.meta into derniere
    from public.kode_messages m
    where m.space_id = target and not m.archived
    order by m.created_at desc
    limit 1;
    if derniere.author = 'kode' and coalesce(btrim(derniere.meta->>'question'), '') <> '' then
      gratuit := 'reponse_question';
    end if;
  end if;

  if gratuit is null then
    select * into u from public.kode_usage(target);
    limite := u.quota;
    -- Usage raisonnable de Sapologue (conditions 1.3), à partir du 15/12/2026.
    if limite is null
      and public.space_plan(target) = 'atelier'
      and now() >= timestamptz '2026-12-15 00:00:00 Europe/Paris' then
      limite := 300;
    end if;

    if limite is not null and u.used >= limite then
      -- Verrou 'pieces:' (dans pieces_left) avant 'credits:' (dans credit_take).
      places := public.pieces_left(target);
      paye := public.credit_take(target, 'kodi', new_id);
      if not paye and places is not null and places >= public.credit_cost('kodi') then
        insert into public.credit_ledger (space_id, delta, motif, ref)
        values (target, -public.credit_cost('kodi'), 'kodi_place', new_id);
        paye := true;
      end if;
      if not paye then
        if u.quota is null then
          raise exception 'Tu as posé 300 questions à Kodi ce mois-ci, la limite d’un usage raisonnable, et il ne te reste aucun crédit. Tes questions reviennent le 1er du mois.'
            using errcode = 'P0001', hint = 'quota';
        end if;
        raise exception 'Tu as posé tes % questions du mois à Kodi et il ne te reste aucun crédit. Tes questions reviennent le 1er du mois.',
          u.quota
          using errcode = 'P0001', hint = 'quota';
      end if;
    end if;
  end if;

  insert into public.kode_messages (id, space_id, author, body, meta)
  values (
    new_id, target, 'user', left(btrim(question), 600),
    case
      when gratuit is not null then jsonb_build_object('gratuit', gratuit)
      when paye then jsonb_build_object('credit', true)
      else '{}'::jsonb
    end
  );
  return new_id;
end
$$;
revoke all on function public.kode_ask(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.kode_ask(uuid, text, boolean) to service_role;

-- Une question payée que Kodi n'a pas pu traiter est effacée aussitôt par la
-- fonction `kode` : ce qu'elle a pris revient (le crédit acheté ou la place
-- de l'offre). Seulement pour un effacement direct
-- et récent : ni le ménage des conversations (des mois plus tard), ni la
-- suppression d'un compte (en cascade) ne rendent quoi que ce soit.
create or replace function public.kode_messages_refund_credit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if pg_trigger_depth() = 1
    and old.created_at > now() - interval '1 hour'
    and exists (select 1 from public.spaces s where s.id = old.space_id) then
    perform pg_advisory_xact_lock(hashtextextended('kode:' || old.space_id::text, 0));
    perform pg_advisory_xact_lock(hashtextextended('pieces:' || old.space_id::text, 0));
    perform public.credit_refund(old.space_id, 'kodi', old.id);
    perform public.credit_refund(old.space_id, 'kodi_place', old.id);
  end if;
  return null;
end
$$;

create trigger kode_messages_refund_credit
  after delete on public.kode_messages
  for each row
  when (old.author = 'user' and old.meta->>'credit' = 'true')
  execute function public.kode_messages_refund_credit();

revoke all on function public.kode_messages_refund_credit() from public, anon, authenticated;

-- ---------------------------------------------------------------- ce que l'app affiche

-- credits      : places restantes de l'offre + crédits achetés ; null = sans limite (créateur)
-- achetes      : crédits achetés non dépensés (credit_balance)
-- places       : places restantes de l'offre, jamais négatif ; null = sans limite
-- kodi_restantes : questions incluses restantes ce mois ; null = sans limite
--                  (Sapologue : 0 une fois les 300 de l'usage raisonnable posées)
create or replace function public.credit_status(target uuid)
returns table (credits int, achetes int, places int, kodi_restantes int)
language plpgsql
set search_path = public, pg_temp
as $$
declare
  a int;
  p int;
  k int;
  u record;
begin
  if coalesce((select auth.role()), '') <> 'service_role' and not public.is_space_member(credit_status.target) then
    raise exception 'Espace introuvable.' using errcode = 'P0001';
  end if;

  a := public.credit_balance(credit_status.target);
  p := public.pieces_left(credit_status.target);
  if p is not null then p := greatest(p, 0); end if;

  select * into u from public.kode_usage(credit_status.target);
  if u.quota is not null then
    k := greatest(u.quota - u.used, 0);
  elsif public.space_plan(credit_status.target) = 'atelier'
    and now() >= timestamptz '2026-12-15 00:00:00 Europe/Paris'
    and u.used >= 300 then
    k := 0;
  end if;

  return query select p + a, a, p, k;
end
$$;

revoke all on function public.credit_status(uuid) from public, anon;
grant execute on function public.credit_status(uuid) to authenticated, service_role;
