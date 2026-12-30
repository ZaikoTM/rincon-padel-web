-- Biblioteca de ejercicios del profe ("Cómo hacerlo"). Todo PRIVADO: solo administradores. Se puede correr más de una vez.
create table if not exists public.ejercicios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  golpe text,                          -- clave de GOLPES (reves, vibora...) o vacío si son varios
  publico text,                        -- ninos / adultos, o vacío si sirve para todos
  nivel text,                          -- Principiante / Intermedio / Avanzado
  idea text not null default '',       -- de qué se trata y para qué sirve
  hacer text not null default '',      -- qué hace el profe, un paso por renglón
  explicar text not null default '',   -- cómo se lo explica al alumno
  corregir text not null default '',   -- qué mirar y cómo corregirlo
  zurdo text not null default '',      -- qué cambia con un zurdo
  esquema jsonb not null default '[]'::jsonb, -- dibujo de la jugada, para un diestro (js/padel/ejercicios.js)
  video_url text,                      -- enlace de YouTube
  video_archivo text,                  -- ruta dentro del depósito privado, no una dirección web
  creado_en timestamptz not null default now()
);
-- Por si la tabla ya se había creado con la primera versión de este archivo.
alter table public.ejercicios add column if not exists publico text;
alter table public.ejercicios add column if not exists nivel text;
alter table public.ejercicios add column if not exists idea text not null default '';
alter table public.ejercicios add column if not exists zurdo text not null default '';
alter table public.alumnos add column if not exists mano text; -- diestro / zurdo
alter table public.ejercicios enable row level security;
drop policy if exists ejercicios_admin on public.ejercicios;
create policy ejercicios_admin on public.ejercicios for all using (public.es_admin()) with check (public.es_admin());
revoke all on public.ejercicios from anon;
grant select, insert, update, delete on public.ejercicios to authenticated;

-- La semana se queda con los ejercicios de la clase (si se hizo, puntaje y comentario) y con el cierre: cómo la vio el profe,
-- cómo la vio el alumno y qué mejorar.
alter table public.alumno_semanas add column if not exists ejercicios jsonb not null default '[]'::jsonb;
alter table public.alumno_semanas add column if not exists cierre jsonb;

-- Videos propios: depósito privado, con el mismo candado que las fotos de alumnos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ejercicios', 'ejercicios', false, 52428800, array['video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "ejercicios: solo admin" on storage.objects;
create policy "ejercicios: solo admin" on storage.objects for all to authenticated
  using (bucket_id = 'ejercicios' and public.es_admin()) with check (bucket_id = 'ejercicios' and public.es_admin());
drop policy if exists "ejercicios: candado" on storage.objects;
create policy "ejercicios: candado" on storage.objects as restrictive for all to public
  using (case when bucket_id = 'ejercicios' then public.es_admin() else true end)
  with check (case when bucket_id = 'ejercicios' then public.es_admin() else true end);

do $$
begin
  if to_regprocedure('public.registrar_cambio()') is null then return; end if;
  drop trigger if exists registrar_cambio on public.ejercicios;
  create trigger registrar_cambio after insert or update or delete on public.ejercicios for each row execute function public.registrar_cambio();
end $$;
notify pgrst, 'reload schema';
