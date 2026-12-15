-- Alumnos y grupos del profe: ficha, planes de trabajo y seguimiento semana a semana.
-- Todo es PRIVADO: solo lo ven y lo editan los administradores. Se puede correr más de una vez.

create table if not exists public.alumnos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  apellido text not null default '',
  celular text,
  categoria text,
  nivel text,                       -- inicial / intermedio / avanzado / competencia
  objetivo text not null default '', -- objetivo general del alumno
  notas text not null default '',    -- lesiones, disponibilidad, etc.
  perfil_id uuid references public.perfiles(id) on delete set null,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create index if not exists alumnos_nombre_idx on public.alumnos (lower(apellido), lower(nombre));

-- Grupos (ej. "Niños principiantes"): tienen sus alumnos, su plan y su seguimiento.
create table if not exists public.alumno_grupos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text not null default '',
  nivel text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create table if not exists public.alumno_grupo_miembros (
  grupo_id uuid not null references public.alumno_grupos(id) on delete cascade,
  alumno_id uuid not null references public.alumnos(id) on delete cascade,
  primary key (grupo_id, alumno_id)
);

create table if not exists public.alumno_planes (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid references public.alumnos(id) on delete cascade,
  grupo_id uuid references public.alumno_grupos(id) on delete cascade,
  titulo text not null,
  objetivo text not null default '',
  desde date not null default current_date,
  hasta date,
  -- [{ "texto": "Salida de pared de revés", "hecho": false }]
  objetivos jsonb not null default '[]'::jsonb,
  estado text not null default 'activo' check (estado in ('activo', 'terminado')),
  creado_en timestamptz not null default now(),
  constraint alumno_planes_dueno check ((alumno_id is null) <> (grupo_id is null))
);
create index if not exists alumno_planes_alumno_idx on public.alumno_planes (alumno_id, desde desc);

create table if not exists public.alumno_semanas (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid references public.alumnos(id) on delete cascade,
  grupo_id uuid references public.alumno_grupos(id) on delete cascade,
  plan_id uuid references public.alumno_planes(id) on delete set null,
  semana date not null,              -- lunes de la semana
  trabajar text not null default '', -- lo que se va a trabajar
  hecho text not null default '',    -- cómo le fue / notas de la clase
  -- Evaluación opcional de 1 a 10 por golpe: { "derecha": 6, "reves": 5, ... }
  evaluacion jsonb,
  creado_en timestamptz not null default now(),
  constraint alumno_semanas_dueno check ((alumno_id is null) <> (grupo_id is null))
);
create index if not exists alumno_semanas_alumno_idx on public.alumno_semanas (alumno_id, semana desc);
create index if not exists alumno_planes_grupo_idx on public.alumno_planes (grupo_id, desde desc);
create index if not exists alumno_semanas_grupo_idx on public.alumno_semanas (grupo_id, semana desc);

-- Cada clase programada puede quedar asociada a un alumno o a un grupo de la lista.
alter table public.reservas add column if not exists alumno_id uuid references public.alumnos(id) on delete set null;
alter table public.reservas add column if not exists grupo_id uuid references public.alumno_grupos(id) on delete set null;
create index if not exists reservas_alumno_idx on public.reservas (alumno_id) where alumno_id is not null;

alter table public.alumnos enable row level security;
alter table public.alumno_planes enable row level security;
alter table public.alumno_semanas enable row level security;
alter table public.alumno_grupos enable row level security;
alter table public.alumno_grupo_miembros enable row level security;
drop policy if exists alumno_grupos_admin on public.alumno_grupos;
create policy alumno_grupos_admin on public.alumno_grupos for all using (public.es_admin()) with check (public.es_admin());
drop policy if exists alumno_grupo_miembros_admin on public.alumno_grupo_miembros;
create policy alumno_grupo_miembros_admin on public.alumno_grupo_miembros for all using (public.es_admin()) with check (public.es_admin());
drop policy if exists alumnos_admin on public.alumnos;
create policy alumnos_admin on public.alumnos for all using (public.es_admin()) with check (public.es_admin());
drop policy if exists alumno_planes_admin on public.alumno_planes;
create policy alumno_planes_admin on public.alumno_planes for all using (public.es_admin()) with check (public.es_admin());
drop policy if exists alumno_semanas_admin on public.alumno_semanas;
create policy alumno_semanas_admin on public.alumno_semanas for all using (public.es_admin()) with check (public.es_admin());
revoke all on public.alumnos, public.alumno_planes, public.alumno_semanas, public.alumno_grupos, public.alumno_grupo_miembros from anon;
grant select, insert, update, delete on public.alumnos, public.alumno_planes, public.alumno_semanas, public.alumno_grupos, public.alumno_grupo_miembros to authenticated;

-- Registro de cambios (si existe la función).
do $$
declare t text;
begin
  if to_regprocedure('public.registrar_cambio()') is null then return; end if;
  foreach t in array array['alumnos', 'alumno_planes', 'alumno_semanas', 'alumno_grupos', 'alumno_grupo_miembros']
  loop
    execute format('drop trigger if exists registrar_cambio on public.%I', t);
    execute format('create trigger registrar_cambio after insert or update or delete on public.%I for each row execute function public.registrar_cambio()', t);
  end loop;
end $$;
