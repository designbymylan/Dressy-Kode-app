-- Chaque compte a-t-il tout ce que l'app attend ? (11/12, demandé par
-- l'utilisateur : une mise à jour vaut pour TOUS les comptes, à chaque fois.)
-- Lancé par le workflow « Publier » après les migrations : une ligne = un
-- compte incomplet, et le workflow échoue. Une nouveauté qui ajoute une donnée
-- par compte ajoute ici sa vérification, et sa migration remplit les anciens.
with c as (
  select u.id,
         sp.id as space_id
  from auth.users u
  left join public.spaces sp on sp.owner_id = u.id
)
select c.id as compte,  -- jamais l'e-mail : les journaux du dépôt public sont publics
       concat_ws(', ',
         case when not exists (select 1 from public.profiles p where p.id = c.id) then 'profil' end,
         case when c.space_id is null then 'espace' end,
         case when c.space_id is not null and not exists (select 1 from public.space_members m where m.space_id = c.space_id and m.profile_id = c.id) then 'membre de son espace' end,
         case when c.space_id is not null and not exists (select 1 from public.settings s where s.space_id = c.space_id) then 'réglages' end,
         case when c.space_id is not null and not exists (select 1 from public.style_profile s where s.space_id = c.space_id) then 'profil de style' end,
         case when c.space_id is not null and not exists (select 1 from public.silhouettes s where s.space_id = c.space_id) then 'silhouette' end,
         case when not exists (select 1 from public.generation_quota q where q.user_id = c.id) then 'quota' end
       ) as manque
from c
where not exists (select 1 from public.profiles p where p.id = c.id)
   or c.space_id is null
   or not exists (select 1 from public.space_members m where m.space_id = c.space_id and m.profile_id = c.id)
   or not exists (select 1 from public.settings s where s.space_id = c.space_id)
   or not exists (select 1 from public.style_profile s where s.space_id = c.space_id)
   or not exists (select 1 from public.silhouettes s where s.space_id = c.space_id)
   or not exists (select 1 from public.generation_quota q where q.user_id = c.id);
