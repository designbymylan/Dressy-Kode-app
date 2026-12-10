-- Sapologue au-delà des 300 questions de l'usage raisonnable. La règle
-- s'applique dès le 15/12/2026 : tools/test-quotas.sh recharge kode_ask et
-- credit_status avec une date de départ passée avant ce fichier.
\set ON_ERROR_STOP on
\set QUIET on

insert into public.profiles values ('00000000-0000-0000-0000-0000000000a5');
insert into public.spaces values ('00000000-0000-0000-0000-0000000000b5');
insert into public.space_members values ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000a5');
insert into public.subscriptions values ('sub_s', '00000000-0000-0000-0000-0000000000b5', 'atelier', 'mois', 'active');

do $$ declare err text; h text; q uuid; r record; begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  insert into public.kode_messages (space_id, author, body)
  select '00000000-0000-0000-0000-0000000000b5', 'user', 'q' from generate_series(1, 299);
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b5');
  if r.kodi_restantes is not null then raise exception 'ECHEC : Sapologue sous 300 : questions sans limite (null), obtenu %', r.kodi_restantes; end if;
  perform public.kode_ask('00000000-0000-0000-0000-0000000000b5', 'la 300e');
  -- Aucun crédit acheté : la 301e prend une place libre de l'offre (100 -> 99).
  q := public.kode_ask('00000000-0000-0000-0000-0000000000b5', 'la 301e');
  if public.piece_limit('00000000-0000-0000-0000-0000000000b5') <> 99 then raise exception 'ECHEC : Sapologue, la 301e prend une place'; end if;
  delete from public.kode_messages where id = q;
  -- Dressing plein, aucun crédit : refus.
  insert into public.garments (space_id) select '00000000-0000-0000-0000-0000000000b5' from generate_series(1, 100);
  begin
    perform public.kode_ask('00000000-0000-0000-0000-0000000000b5', 'la 301e');
    raise exception 'ECHEC : 301e question sans crédit';
  exception when sqlstate 'P0001' then
    get stacked diagnostics err = message_text, h = pg_exception_hint;
    if err <> 'Tu as posé 300 questions à Kodi ce mois-ci, la limite d’un usage raisonnable, et il ne te reste aucun crédit. Tes questions reviennent le 1er du mois.' or h <> 'quota' then
      raise exception 'ECHEC : message (%) ou repère (%)', err, h;
    end if;
  end;
  insert into public.credit_ledger (space_id, delta, motif, pack, stripe_session_id) values ('00000000-0000-0000-0000-0000000000b5', 10, 'pack', 'petit', 'cs_s');
  q := public.kode_ask('00000000-0000-0000-0000-0000000000b5', 'la 301e');
  q := public.kode_ask('00000000-0000-0000-0000-0000000000b5', 'la 302e');
  select * into r from public.credit_status('00000000-0000-0000-0000-0000000000b5');
  if not (r.achetes = 8 and r.kodi_restantes = 0) then raise exception 'ECHEC : au-delà de 300, chaque question prend 1 crédit (%)', row_to_json(r); end if;
  raise notice 'ok    Sapologue : 300 questions, puis une place libre ou 1 crédit par question ; à zéro, le refus cite les crédits (quota)';
end $$;
