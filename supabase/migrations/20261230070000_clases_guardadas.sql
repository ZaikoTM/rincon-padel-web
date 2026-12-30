-- "Mis clases" y ejercicios favoritos del profe. PRIVADO: solo administradores. Se puede correr más de una vez.
create table if not exists public.clases_guardadas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  trabajar text not null default '',           -- lo que quiere acordarse
  ejercicios jsonb not null default '[]',      -- [{ id, parte, min }], sin puntajes ni datos de alumnos
  publico text,
  nivel text,
  creado_en timestamptz not null default now()
);
alter table public.clases_guardadas enable row level security;
drop policy if exists clases_guardadas_admin on public.clases_guardadas;
create policy clases_guardadas_admin on public.clases_guardadas for all using (public.es_admin()) with check (public.es_admin());
revoke all on public.clases_guardadas from anon;
grant select, insert, update, delete on public.clases_guardadas to authenticated;

alter table public.ejercicios add column if not exists favorito boolean not null default false;
