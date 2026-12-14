-- ============================================================
-- RINCÓN PÁDEL — Publicaciones del inicio (v4)
-- Links de Instagram y fotos del club / torneos que el admin carga desde el panel → "Club e Instagram".
-- Se puede correr más de una vez.
-- ============================================================
create table if not exists public.publicaciones (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('instagram', 'foto')),
  url text not null,
  titulo text,
  torneo_id uuid references public.torneos (id) on delete set null,
  creado_en timestamptz not null default now()
);
create unique index if not exists publicaciones_url_unica on public.publicaciones (url);
create index if not exists publicaciones_fecha on public.publicaciones (creado_en desc);

alter table public.publicaciones enable row level security;

drop policy if exists publicaciones_ver on public.publicaciones;
create policy publicaciones_ver on public.publicaciones for select using (true);
drop policy if exists publicaciones_admin on public.publicaciones;
create policy publicaciones_admin on public.publicaciones for all using (public.es_admin()) with check (public.es_admin());

-- Solo links de Instagram para las publicaciones de tipo instagram
alter table public.publicaciones drop constraint if exists publicaciones_ig_valido;
alter table public.publicaciones add constraint publicaciones_ig_valido
  check (tipo <> 'instagram' or url ~ '^https://www\.instagram\.com/(p|reel|tv)/[A-Za-z0-9_-]+/$');
