-- space_is_creator et space_acces_offert sont SECURITY DEFINER et appelables
-- par `authenticated` (space_plan, en SECURITY INVOKER, en a besoin). Sans
-- garde, un utilisateur connecté qui connaît l'UUID d'un espace pouvait savoir
-- si son propriétaire est administrateur ou a un accès offert.
-- Garde : un utilisateur final (authenticated) doit être membre de l'espace.
-- service_role (edge functions) et les appels sans JWT (cron, triggers
-- internes) ne sont pas restreints.

create or replace function public.space_is_creator(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    coalesce((select auth.role()), '') not in ('authenticated', 'anon')
    or public.is_space_member(target)
  ) and exists (
    select 1 from public.spaces s join public.admins a on a.user_id = s.owner_id
    where s.id = target
  );
$$;

create or replace function public.space_acces_offert(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    coalesce((select auth.role()), '') not in ('authenticated', 'anon')
    or public.is_space_member(target)
  ) and exists (
    select 1 from public.spaces s join public.acces_offerts o on o.user_id = s.owner_id
    where s.id = target
  );
$$;
