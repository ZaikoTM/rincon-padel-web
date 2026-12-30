-- Videos de entrenadores para que aprenda el profe. PRIVADO: solo administradores. Se puede correr más de una vez.
create table if not exists public.videos_profes (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  entrenador text not null default '',
  golpe text,                          -- clave de TEMAS (js/servicios/videosProfes.js) o vacío
  video_url text not null,             -- enlace de YouTube
  minutos int,
  aprender text not null default '',   -- qué explica, un punto por renglón
  explicar text not null default '',   -- cómo contárselo al alumno
  notas text not null default '',      -- lo que anota el profe
  visto boolean not null default false,
  creado_en timestamptz not null default now()
);
alter table public.videos_profes enable row level security;
drop policy if exists videos_profes_admin on public.videos_profes;
create policy videos_profes_admin on public.videos_profes for all using (public.es_admin()) with check (public.es_admin());
revoke all on public.videos_profes from anon;
grant select, insert, update, delete on public.videos_profes to authenticated;

-- Para qué momento de la clase es cada ejercicio: calor / golpes / jugadas / juegos.
alter table public.ejercicios add column if not exists tipo text;
