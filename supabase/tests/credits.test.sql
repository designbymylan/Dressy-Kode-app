-- Les crédits unifiés (migration 20261210090000_credits) sur une base
-- jetable (tools/test-quotas.sh). Chaque cas lève une exception s'il échoue.
-- Avant la migration, le script a posé un pack de places payé (cs_ancien,
-- +10) sur l'espace s1 : il doit être devenu 10 crédits.
\set ON_ERROR_STOP on
\set QUIET on

create or replace function pg_temp.ok(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ECHEC : %', label; end if;
  raise notice 'ok    %', label;
end $$;

-- Agit comme le membre `u` (rôle authenticated), le temps de la transaction.
create or replace function pg_temp.comme(u text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', u, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $$;

-- s1 : Découverte (15 places), u1. s2 : Découverte, u2. s3 : autre compte.
insert into public.profiles values ('00000000-0000-0000-0000-0000000000a2'), ('00000000-0000-0000-0000-0000000000a3')
on conflict do nothing;
insert into public.spaces values ('00000000-0000-0000-0000-0000000000b2'), ('00000000-0000-0000-0000-0000000000b3')
on conflict do nothing;
insert into public.space_members values
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a3');

\set s1 '''00000000-0000-0000-0000-0000000000b1'''
\set s2 '''00000000-0000-0000-0000-0000000000b2'''
\set s3 '''00000000-0000-0000-0000-0000000000b3'''

-- ------------------------------------------------------------ reprise des packs
select pg_temp.ok('le pack de places payé avant devient 10 crédits (motif pack)',
  (select count(*) = 1 and sum(delta) = 10 from public.credit_ledger where space_id = :s1 and motif = 'pack' and stripe_session_id = 'cs_ancien'));
select pg_temp.ok('place_packs est gardée, plus comptée dans les places', exists (select 1 from public.place_packs) and public.piece_limit(:s1) = 15);
select pg_temp.ok('credit_cost : 1 pour une pièce, 1 pour une question', public.credit_cost('piece') = 1 and public.credit_cost('kodi') = 1);

-- ------------------------------------------------------------ credit_status
do $$ declare r record; begin
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a1');
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b1');
  if not (r.credits = 25 and r.achetes = 10 and r.places = 15 and r.kodi_restantes = 5) then
    raise exception 'ECHEC : credit_status de départ (%)', row_to_json(r);
  end if;
  begin
    perform public.credit_status('00000000-0000-0000-0000-0000000000b3');
    raise exception 'ECHEC : credit_status d''un autre espace doit être refusé';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'Espace introuvable.' then raise; end if;
  end;
  raise notice 'ok    credit_status : 15 places + 10 achetés = 25, 5 questions ; un autre espace est refusé';
end $$;

-- ------------------------------------------------------------ dressing plein : un crédit par pièce
do $$ declare i int; r record; g uuid; begin
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a1');
  for i in 1..15 loop insert into public.garments (space_id) values ('00000000-0000-0000-0000-0000000000b1'); end loop;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 10 then raise exception 'ECHEC : les 15 places de l''offre ne prennent aucun crédit'; end if;
  insert into public.garments (space_id) values ('00000000-0000-0000-0000-0000000000b1') returning id into g;
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b1');
  if not (r.achetes = 9 and r.places = 0 and r.credits = 9) then raise exception 'ECHEC : la 16e pièce prend 1 crédit (%)', row_to_json(r); end if;
  if public.piece_limit('00000000-0000-0000-0000-0000000000b1') <> 16 then raise exception 'ECHEC : la pièce payée devient une place'; end if;
  if not exists (select 1 from public.credit_ledger where ref = g and motif = 'piece' and delta = -1) then raise exception 'ECHEC : ligne piece -1, ref = la pièce'; end if;
  raise notice 'ok    16e pièce : 1 crédit pris (ref = la pièce), la place devient permanente (16)';
end $$;

-- Retirer une pièce libère une place, sans rendre de crédit.
do $$ declare r record; begin
  update public.garments set status = 'archived' where id = (select id from public.garments where space_id = '00000000-0000-0000-0000-0000000000b1' limit 1);
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a1');
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b1');
  if not (r.achetes = 9 and r.places = 1) then raise exception 'ECHEC : retirer libère une place sans rendre de crédit (%)', row_to_json(r); end if;
  insert into public.garments (space_id) values ('00000000-0000-0000-0000-0000000000b1');
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 9 then raise exception 'ECHEC : la place libérée sert sans crédit'; end if;
  raise notice 'ok    retirer une pièce libère une place (aucun crédit rendu), la suivante la reprend sans crédit';
end $$;

-- ------------------------------------------------------------ photo, échec, relance
do $$ declare j uuid; gid uuid; begin
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a1');
  insert into public.ai_jobs (space_id) values ('00000000-0000-0000-0000-0000000000b1') returning id into j;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 8 then raise exception 'ECHEC : une photo confiée, dressing plein : 1 crédit'; end if;
  perform set_config('role', 'none', true);

  -- L'agent la passe en échec avant de créer la pièce : le crédit revient.
  update public.ai_jobs set status = 'failed' where id = j;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 9 or public.piece_limit('00000000-0000-0000-0000-0000000000b1') <> 16 then
    raise exception 'ECHEC : échec avant la pièce : crédit rendu et place retirée (solde %, limite %)',
      public.credit_balance('00000000-0000-0000-0000-0000000000b1'), public.piece_limit('00000000-0000-0000-0000-0000000000b1');
  end if;
  update public.ai_jobs set error = 'x' where id = j;
  update public.ai_jobs set status = 'failed' where id = j; -- rejoué : déjà en échec
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 9 then raise exception 'ECHEC : le retour ne se fait qu''une fois'; end if;

  -- « Réessayer » : la pièce reprend un crédit.
  update public.ai_jobs set status = 'queued' where id = j;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 8 then raise exception 'ECHEC : la relance reprend un crédit'; end if;
  -- Elle aboutit : la pièce est rangée par le service, rien de plus n'est pris.
  set local role service_role;
  insert into public.garments (space_id) values ('00000000-0000-0000-0000-0000000000b1') returning id into gid;
  reset role;
  update public.ai_jobs set status = 'done', garment_id = gid where id = j;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 8 then raise exception 'ECHEC : la pièce rangée ne prend rien de plus'; end if;
  -- Une reprise de la pièce (redo, clean) ne prend rien.
  update public.ai_jobs set status = 'queued', redo = 1 where id = j;
  update public.ai_jobs set status = 'done' where id = j;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 8 then raise exception 'ECHEC : une reprise ne prend rien'; end if;
  -- Une tâche avec sa pièce qui finit en échec (ménage) ne rend rien.
  update public.ai_jobs set status = 'failed' where id = j;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 8 then raise exception 'ECHEC : une pièce rangée ne rend jamais son crédit'; end if;
  raise notice 'ok    photo : 1 crédit ; échec avant la pièce : rendu une fois ; relance : repris ; reprise : rien';
end $$;

-- ------------------------------------------------------------ plusieurs pièces sur une photo (agent)
-- L'agent crée les tâches filles en une insertion, sous le rôle du service,
-- en ne gardant que ce que credit_status permet (credits = 8 ici).
do $$ declare r record; parent uuid; err text; h text; begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b1');
  if r.credits <> 8 then raise exception 'ECHEC : le service lit credit_status (%)', row_to_json(r); end if;
  perform set_config('role', 'service_role', true);
  insert into public.ai_jobs (space_id) select '00000000-0000-0000-0000-0000000000b1' from generate_series(1, 8);
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 0 then raise exception 'ECHEC : 8 pièces repérées en plus = 8 crédits (reste %)', public.credit_balance('00000000-0000-0000-0000-0000000000b1'); end if;
  begin
    insert into public.ai_jobs (space_id) values ('00000000-0000-0000-0000-0000000000b1');
    raise exception 'ECHEC : sans crédit, une pièce de plus est refusée';
  exception when sqlstate 'P0001' then
    get stacked diagnostics err = message_text, h = pg_exception_hint;
    if err <> 'Ton dressing est plein et il ne te reste aucun crédit.' or h <> 'pieces' then raise exception 'ECHEC : message (%) ou repère (%)', err, h; end if;
  end;
  -- Une insertion de plusieurs lignes est tout ou rien.
  begin
    insert into public.ai_jobs (space_id) select '00000000-0000-0000-0000-0000000000b1' from generate_series(1, 2);
    raise exception 'ECHEC : insertion groupée sans crédit';
  exception when sqlstate 'P0001' then null; end;
  perform set_config('role', 'none', true);
  if (select count(*) from public.credit_ledger where space_id = '00000000-0000-0000-0000-0000000000b1' and delta < 0 and motif = 'piece') <> 11 then
    raise exception 'ECHEC : aucune ligne de trop dans le journal';
  end if;
  raise notice 'ok    plusieurs pièces sur une photo : une par crédit, puis « Ton dressing est plein et il ne te reste aucun crédit. » (pieces)';
end $$;

select set_config('request.jwt.claim.role', 'service_role', false);
select pg_temp.ok('à zéro crédit : credits = 0, places = 0, jamais négatif',
  (select credits = 0 and achetes = 0 and places = 0 from public.credit_status(:s1)));
select set_config('request.jwt.claim.role', '', false);

-- ------------------------------------------------------------ garde-fous
do $$ begin
  begin
    insert into public.credit_ledger (space_id, delta, motif) values ('00000000-0000-0000-0000-0000000000b1', -1, 'geste');
    raise exception 'ECHEC : le solde ne passe jamais sous zéro';
  exception when sqlstate 'P0001' then null; end;
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a1');
  begin
    insert into public.credit_ledger (space_id, delta, motif) values ('00000000-0000-0000-0000-0000000000b1', 100, 'geste');
    raise exception 'ECHEC : le client n''écrit pas dans le journal';
  exception when insufficient_privilege then null; end;
  begin
    perform public.credit_take('00000000-0000-0000-0000-0000000000b1', 'piece', gen_random_uuid());
    raise exception 'ECHEC : credit_take est fermé au client';
  exception when insufficient_privilege then null; end;
  begin
    perform public.credit_refund('00000000-0000-0000-0000-0000000000b1', 'piece', gen_random_uuid());
    raise exception 'ECHEC : credit_refund est fermé au client';
  exception when insufficient_privilege then null; end;
  begin
    perform public.piece_place('00000000-0000-0000-0000-0000000000b1', gen_random_uuid());
    raise exception 'ECHEC : piece_place ne s''appelle pas directement';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.credit_ledger) = 0 then raise exception 'ECHEC : le membre lit son journal'; end if;
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a3');
  if exists (select 1 from public.credit_ledger where space_id = '00000000-0000-0000-0000-0000000000b1') then raise exception 'ECHEC : un autre compte ne lit pas ce journal'; end if;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b1') <> 0 then raise exception 'ECHEC : credit_balance sous la RLS'; end if;
  raise notice 'ok    jamais sous zéro ; journal en lecture pour les membres seulement ; fonctions internes fermées';
end $$;

-- ------------------------------------------------------------ webhook Stripe
insert into public.credit_ledger (space_id, delta, motif, pack, stripe_session_id) values (:s2, 30, 'pack', 'moyen', 'cs_2')
on conflict (stripe_session_id) do nothing;
insert into public.credit_ledger (space_id, delta, motif, pack, stripe_session_id) values (:s2, 30, 'pack', 'moyen', 'cs_2')
on conflict (stripe_session_id) do nothing;
select pg_temp.ok('un paiement rejoué ne crédite qu''une fois (+30)', public.credit_balance(:s2) = 30);
do $$ begin
  set local role service_role;
  begin
    update public.credit_ledger set delta = 100 where stripe_session_id = 'cs_2';
    raise exception 'ECHEC : le journal ne se réécrit pas';
  exception when insufficient_privilege then null; end;
  reset role;
  raise notice 'ok    le journal ne se réécrit pas, même par le service';
end $$;

-- ------------------------------------------------------------ Kodi
delete from public.credit_ledger where space_id = :s2; -- repartir de zéro (aucune ligne négative)
do $$ declare i int; q uuid; err text; h text; r record; begin
  for i in 1..5 loop perform public.kode_ask('00000000-0000-0000-0000-0000000000b2', 'Une tenue ?'); end loop;

  -- 0 crédit acheté, 15 places libres : la 6e prend une place de l'offre.
  q := public.kode_ask('00000000-0000-0000-0000-0000000000b2', 'Une 6e ?');
  if (select meta->>'credit' from public.kode_messages where id = q) <> 'true' then raise exception 'ECHEC : place prise : meta.credit = true'; end if;
  if not exists (select 1 from public.credit_ledger where ref = q and motif = 'kodi_place' and delta = -1) then raise exception 'ECHEC : ligne kodi_place -1, ref = la question'; end if;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b2') <> 0 then raise exception 'ECHEC : une place prise ne touche pas aux crédits achetés'; end if;
  if public.piece_limit('00000000-0000-0000-0000-0000000000b2') <> 14 then raise exception 'ECHEC : la place prise baisse la limite de pièces (%)', public.piece_limit('00000000-0000-0000-0000-0000000000b2'); end if;
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a2');
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b2');
  perform set_config('role', 'none', true);
  if not (r.credits = 14 and r.achetes = 0 and r.places = 14 and r.kodi_restantes = 0) then raise exception 'ECHEC : statut après une place prise (%)', row_to_json(r); end if;
  if (select used from public.kode_usage('00000000-0000-0000-0000-0000000000b2')) <> 5 then raise exception 'ECHEC : une question sur une place ne compte pas dans les questions du mois'; end if;
  -- Kodi n'a pas pu répondre : la question est effacée, la place revient.
  delete from public.kode_messages where id = q;
  if public.piece_limit('00000000-0000-0000-0000-0000000000b2') <> 15 then raise exception 'ECHEC : question effacée sans réponse : place rendue'; end if;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b2') <> 0 then raise exception 'ECHEC : rendre une place ne crée pas de crédit'; end if;

  -- 0 crédit acheté, 0 place libre : refus (quota).
  perform set_config('role', 'service_role', true);
  for i in 1..15 loop insert into public.garments (space_id) values ('00000000-0000-0000-0000-0000000000b2'); end loop;
  perform set_config('role', 'none', true);
  begin
    perform public.kode_ask('00000000-0000-0000-0000-0000000000b2', 'Une 6e ?');
    raise exception 'ECHEC : 6e question sans crédit';
  exception when sqlstate 'P0001' then
    get stacked diagnostics err = message_text, h = pg_exception_hint;
    if err <> 'Tu as posé tes 5 questions du mois à Kodi et il ne te reste aucun crédit. Tes questions reviennent le 1er du mois.' or h <> 'quota' then
      raise exception 'ECHEC : message (%) ou repère (%)', err, h;
    end if;
  end;
  if (select count(*) from public.kode_messages where space_id = '00000000-0000-0000-0000-0000000000b2') <> 5 then raise exception 'ECHEC : rien d''écrit au refus'; end if;
  if public.piece_limit('00000000-0000-0000-0000-0000000000b2') <> 15 or public.credit_balance('00000000-0000-0000-0000-0000000000b2') <> 0 then raise exception 'ECHEC : rien de pris au refus'; end if;
  delete from public.garments where space_id = '00000000-0000-0000-0000-0000000000b2';

  -- Un crédit acheté passe avant les places libres.

  insert into public.credit_ledger (space_id, delta, motif, pack, stripe_session_id) values ('00000000-0000-0000-0000-0000000000b2', 10, 'pack', 'petit', 'cs_k');
  q := public.kode_ask('00000000-0000-0000-0000-0000000000b2', 'Une 6e ?');
  if (select meta->>'credit' from public.kode_messages where id = q) <> 'true' then raise exception 'ECHEC : meta.credit = true'; end if;
  if not exists (select 1 from public.credit_ledger where ref = q and motif = 'kodi' and delta = -1) then raise exception 'ECHEC : ligne kodi -1, ref = la question'; end if;
  if exists (select 1 from public.credit_ledger where ref = q and motif = 'kodi_place') or public.piece_limit('00000000-0000-0000-0000-0000000000b2') <> 15 then raise exception 'ECHEC : le crédit acheté passe avant la place'; end if;
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000a2');
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b2');
  perform set_config('role', 'none', true);
  if not (r.achetes = 9 and r.kodi_restantes = 0 and r.credits = 15 + 9) then raise exception 'ECHEC : statut après une question payée (%)', row_to_json(r); end if;
  if (select used from public.kode_usage('00000000-0000-0000-0000-0000000000b2')) <> 5 then raise exception 'ECHEC : une question payée ne compte pas dans les questions du mois'; end if;

  -- Kodi n'a pas pu répondre : la fonction kode efface la question, le crédit revient (une fois).
  delete from public.kode_messages where id = q;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b2') <> 10 then raise exception 'ECHEC : question effacée sans réponse : crédit rendu'; end if;

  -- Une question payée effacée des mois plus tard (ménage) ne rend rien.
  q := public.kode_ask('00000000-0000-0000-0000-0000000000b2', 'Une autre ?');
  update public.kode_messages set created_at = now() - interval '3 hours' where id = q;
  delete from public.kode_messages where id = q;
  if public.credit_balance('00000000-0000-0000-0000-0000000000b2') <> 9 then raise exception 'ECHEC : le ménage ne rend pas de crédit'; end if;

  -- Répondre à la question de Kodi reste gratuit, sans crédit.
  -- (une seconde plus tard : dans ce bloc, now() est le même pour toutes les bulles)
  insert into public.kode_messages (space_id, author, body, meta, created_at) values ('00000000-0000-0000-0000-0000000000b2', 'kode', 'Pour quelle occasion ?', '{"question":"Pour quelle occasion ?"}', now() + interval '1 second');
  q := public.kode_ask('00000000-0000-0000-0000-0000000000b2', 'Un mariage');
  if (select meta->>'gratuit' from public.kode_messages where id = q) is null or public.credit_balance('00000000-0000-0000-0000-0000000000b2') <> 9 then
    raise exception 'ECHEC : la réponse à Kodi ne prend pas de crédit';
  end if;
  raise notice 'ok    Kodi : 5 incluses ; la 6e prend une place libre sans crédit acheté (limite -1, rendue si effacée), refus à 0 place et 0 crédit (quota) ; un crédit acheté passe avant, rendu si effacée aussitôt, pas par le ménage ; réponse à Kodi gratuite';
end $$;

-- Un abonné Fashion (30 questions) : la limite suit l'offre.
insert into public.subscriptions values ('sub_k', :s2, 'capsule', 'mois', 'active');
select set_config('request.jwt.claim.role', 'service_role', false);
select pg_temp.ok('Fashion : 30 - 5 = 25 questions restantes, crédits = 50 places + 9',
  (select kodi_restantes = 25 and places = 50 and credits = 59 from public.credit_status(:s2)));
select set_config('request.jwt.claim.role', '', false);
delete from public.subscriptions where id = 'sub_k';

-- ------------------------------------------------------------ offre réduite : places jamais négatives
do $$ declare i int; r record; begin
  perform set_config('role', 'service_role', true);
  for i in 1..20 loop insert into public.garments (space_id) values ('00000000-0000-0000-0000-0000000000b2'); end loop;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claim.role', 'service_role', true);
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b2');
  if not (r.places = 0 and r.credits = 9) then raise exception 'ECHEC : 20 pièces pour 15 places : places 0, crédits 9 (%)', row_to_json(r); end if;
  raise notice 'ok    plus de pièces que de places (offre réduite) : places 0, jamais négatif';
end $$;

-- ------------------------------------------------------------ compte créateur
insert into auth.users values ('00000000-0000-0000-0000-0000000000c9', 'x@example.org');
insert into public.profiles values ('00000000-0000-0000-0000-0000000000c9');
insert into public.spaces values ('00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000c9');
insert into public.space_members values ('00000000-0000-0000-0000-0000000000d9', '00000000-0000-0000-0000-0000000000c9');
insert into public.admins values ('00000000-0000-0000-0000-0000000000c9');
do $$ declare r record; i int; begin
  perform pg_temp.comme('00000000-0000-0000-0000-0000000000c9');
  for i in 1..30 loop insert into public.garments (space_id) values ('00000000-0000-0000-0000-0000000000d9'); end loop;
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000d9');
  perform set_config('role', 'none', true);
  if not (r.credits is null and r.places is null and r.achetes = 0 and r.kodi_restantes is null) then raise exception 'ECHEC : créateur sans limite (%)', row_to_json(r); end if;
  for i in 1..40 loop perform public.kode_ask('00000000-0000-0000-0000-0000000000d9', 'q'); end loop;
  if exists (select 1 from public.credit_ledger where space_id = '00000000-0000-0000-0000-0000000000d9') then raise exception 'ECHEC : le créateur ne dépense jamais de crédit'; end if;
  raise notice 'ok    créateur : crédits, places et questions sans limite (null), aucun crédit pris';
end $$;

-- ------------------------------------------------------------ suppression d'un compte
delete from public.spaces where id = :s2;
select pg_temp.ok('supprimer l''espace efface son journal, sans rien rendre', not exists (select 1 from public.credit_ledger where space_id = :s2));
