-- 08/12 : deux pièces en cours à la fois au plus, les découpes avant les dessins.
-- Sans limite, une photo à cinq ou six pièces réveillait autant de passages
-- ensemble ; la fonction dépassait son temps de calcul (« CPU Time exceeded »)
-- et tous étaient coupés, six fois de suite, jusqu'à l'échec : 40 pièces
-- perdues les 21, 22 et 24/11 (« Kode n'a pas réussi à terminer cette pièce »).
-- Les tâches en trop restent en file ; un passage qui finit réveille le suivant
-- (`reveillerLaSuite`, dressy-agent), et le ménage de chaque minute en rattrape.
create or replace function public.claim_ai_job()
returns setof public.ai_jobs
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
declare
  en_cours int;
begin
  -- Deux passages qui arrivent ensemble ne doivent pas compter les mêmes places.
  perform pg_advisory_xact_lock(hashtext('claim_ai_job'));

  -- En cours : prise depuis moins de 4 minutes (au-delà, `ai_jobs_sweep` la
  -- reprend). Un dessin qui attend sa reprise espacée a une heure de prise dans
  -- le futur (21/11) : il n'occupe pas de place.
  select count(*) into en_cours
  from public.ai_jobs
  where status in ('prompting', 'generating', 'verifying', 'selecting', 'cutout', 'uploading')
    and claimed_at > now() - interval '4 minutes'
    and claimed_at <= now();
  if en_cours >= 2 then
    return;
  end if;

  return query
  update public.ai_jobs j
  set status = 'prompting', runs = j.runs + 1, claimed_at = now()
  where j.id = (
    select id from public.ai_jobs
    where status = 'queued'
    -- Une pièce qui arrive passe avant le dessin d'une pièce déjà rangée.
    order by dessin_auto, updated_at
    limit 1
    for update skip locked
  )
  returning j.*;
end
$$;

revoke all on function public.claim_ai_job() from public, anon, authenticated;
grant execute on function public.claim_ai_job() to service_role;
