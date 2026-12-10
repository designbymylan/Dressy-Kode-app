#!/usr/bin/env bash
# Teste la logique SQL des générations (supabase/tests/quotas_generation.test.sql)
# puis celle des crédits (supabase/tests/credits*.test.sql, base « c »)
# sur une base PostgreSQL jetable : il faut PostgreSQL 15+ installé (psql, initdb).
#   bash tools/test-quotas.sh
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -n 1 || true)
[ -n "$BIN" ] || { echo "PostgreSQL introuvable (initdb)."; exit 1; }
D=$(mktemp -d /var/tmp/dk-quotas.XXXXXX)
chmod 755 "$D"
RUN=(); [ "$(id -u)" = 0 ] && { id postgres >/dev/null 2>&1 || { echo "Lance ce script sans être root, ou crée l'utilisateur postgres."; exit 1; }; chown postgres "$D"; RUN=(su postgres -c); }
sh_() { if [ ${#RUN[@]} -gt 0 ]; then "${RUN[@]}" "$1"; else bash -c "$1"; fi; }
trap 'sh_ "$BIN/pg_ctl -D $D/data -m immediate stop >/dev/null 2>&1" || true; rm -rf "$D"' EXIT
sh_ "$BIN/initdb -D $D/data -A trust >/dev/null && $BIN/pg_ctl -D $D/data -o '-p 5445 -k $D' -l $D/log -w start >/dev/null"
P=(psql -h "$D" -p 5445 -U postgres -v ON_ERROR_STOP=1 -q)
"${P[@]}" -c "create database t" >/dev/null
"${P[@]}" -d t -f supabase/tests/quotas_generation.stub.sql
"${P[@]}" -d t -c "create trigger garments_plan_limit before insert on public.garments for each row execute function public.garments_plan_limit(); create trigger ai_jobs_plan_limit before insert on public.ai_jobs for each row execute function public.ai_jobs_plan_limit();"
"${P[@]}" -d t -f supabase/migrations/20261101165217_quotas_generation.sql
"${P[@]}" -d t -f supabase/migrations/20261101173035_compte_createur.sql
"${P[@]}" -d t -f supabase/tests/quotas_generation.test.sql 2>&1 | grep -E "NOTICE|ERROR|ECHEC" | sed 's/^psql:[^ ]* NOTICE:  //; s/^NOTICE:  //'

# ---------------------------------------------------------------- crédits (10/12)
# Une deuxième base : les migrations dans l'ordre, un pack de places payé
# avant la migration des crédits (il doit devenir 10 crédits).
"${P[@]}" -c "create database c" >/dev/null
# (les rôles existent déjà dans la grappe : les deux premières lignes de la doublure sont sautées)
tail -n +3 supabase/tests/quotas_generation.stub.sql | "${P[@]}" -d c
"${P[@]}" -d c -f supabase/tests/credits.stub.sql
"${P[@]}" -d c -c "create trigger garments_plan_limit before insert on public.garments for each row execute function public.garments_plan_limit(); create trigger ai_jobs_plan_limit before insert on public.ai_jobs for each row execute function public.ai_jobs_plan_limit();"
"${P[@]}" -d c -f supabase/migrations/20261101165217_quotas_generation.sql
"${P[@]}" -d c -f supabase/migrations/20261101173035_compte_createur.sql
"${P[@]}" -d c -c "insert into public.profiles values ('00000000-0000-0000-0000-0000000000a1'); insert into public.spaces values ('00000000-0000-0000-0000-0000000000b1'); insert into public.space_members values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1'); insert into public.place_packs (space_id, pack, places, stripe_session_id) values ('00000000-0000-0000-0000-0000000000b1', 'petit', 10, 'cs_ancien');"
"${P[@]}" -d c -f supabase/migrations/20261210090000_credits.sql
"${P[@]}" -d c -f supabase/tests/credits.test.sql 2>&1 | grep -E "NOTICE|ERROR|ECHEC" | sed 's/^psql:[^ ]* NOTICE:  //; s/^NOTICE:  //'

# Sapologue au-delà de 300 : la règle part le 15/12/2026, la date est avancée ici.
sed "s/2026-12-15 00:00:00 Europe\/Paris/2000-01-01 00:00:00 Europe\/Paris/" supabase/migrations/20261210090000_credits.sql \
  | awk '/^create or replace function public.kode_ask/,/^grant execute on function public.kode_ask/' | "${P[@]}" -d c
sed "s/2026-12-15 00:00:00 Europe\/Paris/2000-01-01 00:00:00 Europe\/Paris/" supabase/migrations/20261210090000_credits.sql \
  | awk '/^create or replace function public.credit_status/,/^grant execute on function public.credit_status/' | "${P[@]}" -d c
"${P[@]}" -d c -f supabase/tests/credits_sapologue.test.sql 2>&1 | grep -E "NOTICE|ERROR|ECHEC" | sed 's/^psql:[^ ]* NOTICE:  //; s/^NOTICE:  //'

# Concurrence : deux ajouts en même temps pour le dernier crédit. Un seul passe,
# le solde ne descend jamais sous zéro.
"${P[@]}" -d c -c "insert into public.profiles values ('00000000-0000-0000-0000-0000000000a7'); insert into public.spaces values ('00000000-0000-0000-0000-0000000000b7'); insert into public.space_members values ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000a7'); set role service_role; insert into public.garments (space_id) select '00000000-0000-0000-0000-0000000000b7' from generate_series(1, 15); reset role; insert into public.credit_ledger (space_id, delta, motif, pack, stripe_session_id) values ('00000000-0000-0000-0000-0000000000b7', 10, 'pack', 'petit', 'cs_c'); insert into public.credit_ledger (space_id, delta, motif, ref) select '00000000-0000-0000-0000-0000000000b7', -1, 'kodi', gen_random_uuid() from generate_series(1, 9);"
AJOUT="begin; set local role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a7', true); insert into public.ai_jobs (space_id) values ('00000000-0000-0000-0000-0000000000b7'); select pg_sleep(1); commit;"
( if "${P[@]}" -d c -c "$AJOUT" >/dev/null 2>"$D/a.err"; then echo 0; else echo 1; fi >"$D/a.rc" ) &
( if "${P[@]}" -d c -c "$AJOUT" >/dev/null 2>"$D/b.err"; then echo 0; else echo 1; fi >"$D/b.rc" ) &
wait
RES=$("${P[@]}" -d c -At -c "select public.credit_balance('00000000-0000-0000-0000-0000000000b7') || '/' || (select count(*) from public.ai_jobs where space_id = '00000000-0000-0000-0000-0000000000b7')")
OK=$(( $(cat "$D/a.rc") + $(cat "$D/b.rc") ))
if [ "$RES" = "0/1" ] && [ "$OK" = 1 ] && grep -q "il ne te reste aucun crédit" "$D/a.err" "$D/b.err"; then
  echo "ok    concurrence : deux ajouts pour le dernier crédit, un seul passe, solde 0"
else
  echo "ECHEC : concurrence (solde/tâches $RES, échecs $OK)"; cat "$D/a.err" "$D/b.err"; exit 1
fi
# Concurrence : une pièce et une question au-delà du mois, en même temps, pour
# la dernière place libre, sans crédit acheté. Une seule passe, sans blocage.
"${P[@]}" -d c -c "insert into public.profiles values ('00000000-0000-0000-0000-0000000000a8'); insert into public.spaces values ('00000000-0000-0000-0000-0000000000b8'); insert into public.space_members values ('00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000a8'); set role service_role; insert into public.garments (space_id) select '00000000-0000-0000-0000-0000000000b8' from generate_series(1, 14); reset role; insert into public.kode_messages (space_id, author, body) select '00000000-0000-0000-0000-0000000000b8', 'user', 'q' from generate_series(1, 5);"
PIECE="begin; set local role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a8', true); insert into public.ai_jobs (space_id) values ('00000000-0000-0000-0000-0000000000b8'); select pg_sleep(1); commit;"
QUESTION="begin; select public.kode_ask('00000000-0000-0000-0000-0000000000b8', 'Une 6e ?'); select pg_sleep(1); commit;"
( if "${P[@]}" -d c -c "$PIECE" >/dev/null 2>"$D/c.err"; then echo 0; else echo 1; fi >"$D/c.rc" ) &
( if "${P[@]}" -d c -c "$QUESTION" >/dev/null 2>"$D/d.err"; then echo 0; else echo 1; fi >"$D/d.rc" ) &
wait
RES=$("${P[@]}" -d c -At -c "select public.pieces_left('00000000-0000-0000-0000-0000000000b8') || '/' || public.credit_balance('00000000-0000-0000-0000-0000000000b8')")
OK=$(( $(cat "$D/c.rc") + $(cat "$D/d.rc") ))
if [ "$RES" = "0/0" ] && [ "$OK" = 1 ]; then
  echo "ok    concurrence : une pièce et une question pour la dernière place, une seule passe, places 0"
else
  echo "ECHEC : concurrence place (places/solde $RES, échecs $OK)"; cat "$D/c.err" "$D/d.err"; exit 1
fi
echo "tout est bon"
