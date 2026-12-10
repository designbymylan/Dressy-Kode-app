-- Doublures en plus de quotas_generation.stub.sql pour la migration des
-- crédits (tools/test-quotas.sh) : la conversation de Kodi.
create table public.kode_messages (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  author text not null check (author in ('user', 'kode')),
  body text not null,
  meta jsonb not null default '{}'::jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
-- Comme en production : les espaces se suppriment en cascade.
alter table public.space_members drop constraint space_members_space_id_fkey,
  add foreign key (space_id) references public.spaces(id) on delete cascade;
alter table public.garments drop constraint garments_space_id_fkey,
  add foreign key (space_id) references public.spaces(id) on delete cascade;
alter table public.ai_jobs drop constraint ai_jobs_space_id_fkey,
  add foreign key (space_id) references public.spaces(id) on delete cascade;
