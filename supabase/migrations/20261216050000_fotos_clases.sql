-- Fotos del carrusel de Clases (el admin las sube desde Panel → Clases).
-- La primera foto (Profe Augusto con sus alumnos) es fija en la página; estas van después.
create table if not exists public.fotos_clases (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  pie text check (pie is null or char_length(pie) <= 120),
  orden int not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.fotos_clases enable row level security;
drop policy if exists "fotos_clases: lectura" on public.fotos_clases;
create policy "fotos_clases: lectura" on public.fotos_clases for select using (activo or public.es_admin());
drop policy if exists "fotos_clases: admin" on public.fotos_clases;
create policy "fotos_clases: admin" on public.fotos_clases for all to authenticated using (public.es_admin()) with check (public.es_admin());
grant select on public.fotos_clases to anon, authenticated;
grant insert, update, delete on public.fotos_clases to authenticated;
