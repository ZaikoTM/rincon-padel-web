-- ============================================================
-- RINCÓN PÁDEL — Esquema inicial (turnos, clases, torneos)
-- Ejecutar en un proyecto Supabase NUEVO (SQL Editor o `supabase db push`).
-- ============================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------
-- Perfiles (1 por usuario de Supabase Auth)
-- ------------------------------------------------------------
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  apellido text not null default '',
  celular text unique,
  email text,
  rol text not null default 'jugador' check (rol in ('jugador', 'admin')),
  creado_en timestamptz not null default now()
);

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'admin');
$$;

-- Crea el perfil al registrarse (datos de options.data del signUp)
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, nombre, apellido, celular, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', ''),
    coalesce(new.raw_user_meta_data ->> 'apellido', ''),
    nullif(new.raw_user_meta_data ->> 'celular', ''),
    new.email
  );
  return new;
end $$;

create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- Un jugador no puede cambiarse el rol a sí mismo
create or replace function public.proteger_rol() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() nulo = SQL Editor o servidor (service role): permitido
  if new.rol is distinct from old.rol and auth.uid() is not null and not public.es_admin() then
    raise exception 'No podés cambiar el rol';
  end if;
  return new;
end $$;
create trigger perfiles_proteger_rol before update on public.perfiles
  for each row execute function public.proteger_rol();

-- ------------------------------------------------------------
-- Configuración del club y tarifas
-- ------------------------------------------------------------
create table public.config_club (
  id int primary key default 1 check (id = 1),
  primer_inicio time not null default '08:00',
  ultimo_inicio time not null default '00:30',   -- del día siguiente
  paso_min int not null default 30,
  porcentaje_sena int not null default 50,
  minutos_retencion int not null default 10,
  horas_cancelacion int not null default 24
);

create table public.tarifas (
  duracion_min int primary key,
  precio numeric(12, 2) not null,
  activo boolean not null default true
);

-- ------------------------------------------------------------
-- Reservas (turnos y clases). 1 sola cancha.
-- ------------------------------------------------------------
create table public.profesores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  foto_url text default '',
  whatsapp text,
  descripcion text default '',
  precio_clase numeric(12, 2) default 0,
  activo boolean not null default true,
  orden int not null default 0,
  creado_en timestamptz not null default now()
);

create table public.reservas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'turno' check (tipo in ('turno', 'clase')),
  profesor_id uuid references public.profesores (id) on delete set null,
  inicio timestamptz not null,
  fin timestamptz not null,
  duracion_min int not null,
  perfil_id uuid references public.perfiles (id) on delete set null,
  nombre text not null,
  celular text,
  canal text not null default 'web' check (canal in ('web', 'whatsapp', 'admin')),
  estado text not null default 'pendiente_pago'
    check (estado in ('pendiente_pago', 'confirmada', 'jugada', 'ausente', 'cancelada', 'expirada', 'pago_sin_turno')),
  precio_total numeric(12, 2) not null default 0,
  sena numeric(12, 2) not null default 0,
  sena_pagada boolean not null default false,
  saldo_cobrado boolean not null default false,
  vence_retencion timestamptz,
  mp_preference_id text,
  mp_payment_id text,
  notas text,
  creada_en timestamptz not null default now(),
  cancelada_en timestamptz,
  check (fin > inicio),
  -- ⛔ Imposible reservar dos veces el mismo horario (lo garantiza la base)
  constraint reservas_sin_superposicion exclude using gist (tstzrange(inicio, fin) with &&)
    where (estado in ('pendiente_pago', 'confirmada', 'jugada'))
);
create index reservas_inicio_idx on public.reservas (inicio);
create index reservas_perfil_idx on public.reservas (perfil_id);

create table public.bloqueos (
  id uuid primary key default gen_random_uuid(),
  inicio timestamptz not null,
  fin timestamptz not null,
  motivo text,
  torneo_id uuid,
  creado_en timestamptz not null default now()
);

create table public.turnos_fijos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  celular text,
  dia_semana int not null check (dia_semana between 0 and 6),  -- 0 = domingo
  hora time not null,
  duracion_min int not null default 90,
  desde date not null default current_date,
  hasta date,
  excepciones date[] not null default '{}',
  activo boolean not null default true,
  notas text,
  creado_en timestamptz not null default now()
);

create table public.horarios_clase (
  id uuid primary key default gen_random_uuid(),
  profesor_id uuid not null references public.profesores (id) on delete cascade,
  dia_semana int not null check (dia_semana between 0 and 6),
  hora time not null,
  duracion_min int not null default 60,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

-- Encargados que reciben el aviso por WhatsApp (solo los ve el admin / el servidor)
create table public.encargados (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  whatsapp text not null,
  callmebot_apikey text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  destinatario text,
  mensaje text,
  estado text not null default 'pendiente',
  error text,
  creado_en timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Torneos
-- ------------------------------------------------------------
create table public.categorias (
  codigo text primary key,
  orden int not null default 0
);

create table public.torneos (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  nombre text not null,
  descripcion text default '',
  fecha_inicio date not null,
  fecha_fin date,
  estado text not null default 'borrador' check (estado in ('borrador', 'inscripcion', 'en_curso', 'finalizado')),
  precio_inscripcion numeric(12, 2) default 0,
  categorias text[] not null default '{}',
  afiche_url text default '',
  duracion_partido_min int not null default 75,
  es_puntuable boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.bloqueos add constraint bloqueos_torneo_fk foreign key (torneo_id) references public.torneos (id) on delete cascade;

create table public.inscripciones (
  id uuid primary key default gen_random_uuid(),
  torneo_id uuid not null references public.torneos (id) on delete cascade,
  categoria text not null,
  jugador1 text not null,
  celular1 text,
  jugador2 text not null,
  celular2 text,
  disponibilidad text default '',
  perfil_id uuid references public.perfiles (id) on delete set null,
  pago_confirmado boolean not null default false,
  creada_en timestamptz not null default now()
);

create table public.zonas (
  id uuid primary key default gen_random_uuid(),
  torneo_id uuid not null references public.torneos (id) on delete cascade,
  categoria text not null,
  nombre text not null,
  parejas uuid[] not null default '{}',
  creado_en timestamptz not null default now()
);

create table public.partidos (
  id uuid primary key default gen_random_uuid(),
  torneo_id uuid not null references public.torneos (id) on delete cascade,
  categoria text not null,
  fase text not null check (fase in ('zona', 'llave')),
  zona_id uuid references public.zonas (id) on delete cascade,
  llave_id text,          -- ej. R0-3
  ronda int,
  ronda_nombre text,
  pos int,
  siguiente text,         -- llave_id del partido al que pasa el ganador
  slot int,               -- 1 = arriba, 2 = abajo
  pareja1 uuid references public.inscripciones (id) on delete set null,
  pareja2 uuid references public.inscripciones (id) on delete set null,
  bye boolean not null default false,
  inicio timestamptz,
  fin timestamptz,
  sets jsonb,             -- [[6,4],[3,6],[10,8]]
  ganador uuid references public.inscripciones (id) on delete set null,
  estado text not null default 'programado',
  creado_en timestamptz not null default now()
);
create index partidos_torneo_idx on public.partidos (torneo_id);

-- Vista pública de inscriptos (sin teléfonos)
create view public.inscripciones_publicas with (security_invoker = false) as
  select id, torneo_id, categoria, jugador1, jugador2, pago_confirmado, creada_en from public.inscripciones;

-- ============================================================
-- Funciones (RPC)
-- ============================================================

-- Ocupación pública de la cancha (sin datos personales)
create or replace function public.ocupacion_publica(p_desde timestamptz, p_hasta timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reservas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'estado', estado, 'vence_retencion', vence_retencion))
      from reservas where fin > p_desde and inicio < p_hasta and estado in ('pendiente_pago', 'confirmada', 'jugada')), '[]'::jsonb),
    'bloqueos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'motivo', motivo, 'torneo_id', torneo_id))
      from bloqueos where fin > p_desde and inicio < p_hasta), '[]'::jsonb),
    'fijos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dia_semana', dia_semana, 'hora', to_char(hora, 'HH24:MI'),
        'duracion_min', duracion_min, 'desde', desde, 'hasta', hasta, 'excepciones', excepciones, 'activo', activo))
      from turnos_fijos where activo), '[]'::jsonb)
  );
$$;

-- Datos de una reserva para la pantalla de comprobante (quien tiene el id)
create or replace function public.reserva_publica(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(r) - 'mp_preference_id' - 'perfil_id' - 'notas'
  from reservas r where id = p_id;
$$;

-- ¿Choca con un turno fijo? (revisa el día y el anterior, por los turnos después de medianoche)
create or replace function public.choca_con_fijo(p_inicio timestamptz, p_fin timestamptz)
returns boolean language plpgsql stable set search_path = public as $$
declare
  f record; d date; fi timestamptz;
begin
  for f in select * from turnos_fijos where activo loop
    foreach d in array array[(p_inicio at time zone 'America/Argentina/Buenos_Aires')::date - 1, (p_inicio at time zone 'America/Argentina/Buenos_Aires')::date] loop
      continue when extract(dow from d) <> f.dia_semana or d < f.desde or (f.hasta is not null and d > f.hasta) or d = any (f.excepciones);
      fi := ((d + f.hora + case when f.hora < '08:00' then interval '1 day' else interval '0' end)::timestamp) at time zone 'America/Argentina/Buenos_Aires';
      if tstzrange(fi, fi + make_interval(mins => f.duracion_min)) && tstzrange(p_inicio, p_fin) then
        return true;
      end if;
    end loop;
  end loop;
  return false;
end $$;

-- Crea una reserva retenida mientras se paga. La llama la Edge Function crear-reserva (service role).
create or replace function public.crear_reserva_pendiente(
  p_inicio timestamptz, p_duracion int, p_nombre text, p_celular text, p_perfil uuid, p_canal text default 'web'
) returns public.reservas language plpgsql security definer set search_path = public as $$
declare
  c config_club; t tarifas; r reservas; v_fin timestamptz; hora_local time;
begin
  select * into c from config_club where id = 1;
  select * into t from tarifas where duracion_min = p_duracion and activo;
  if t is null then raise exception 'Duración no disponible'; end if;
  if p_inicio < now() then raise exception 'Ese horario ya pasó'; end if;
  hora_local := (p_inicio at time zone 'America/Argentina/Buenos_Aires')::time;
  if extract(minute from hora_local)::int % c.paso_min <> 0
     or (hora_local < c.primer_inicio and hora_local > c.ultimo_inicio) then
    raise exception 'Horario fuera del rango del club';
  end if;
  v_fin := p_inicio + make_interval(mins => p_duracion);

  -- Liberar retenciones vencidas
  update reservas set estado = 'expirada' where estado = 'pendiente_pago' and vence_retencion < now();

  if exists (select 1 from bloqueos where tstzrange(inicio, fin) && tstzrange(p_inicio, v_fin)) or public.choca_con_fijo(p_inicio, v_fin) then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.';
  end if;

  begin
    insert into reservas (inicio, fin, duracion_min, nombre, celular, perfil_id, canal, estado, precio_total, sena, vence_retencion)
    values (p_inicio, v_fin, p_duracion, p_nombre, p_celular, p_perfil, p_canal, 'pendiente_pago', t.precio,
            round(t.precio * c.porcentaje_sena / 100.0), now() + make_interval(mins => c.minutos_retencion))
    returning * into r;
  exception when exclusion_violation then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.';
  end;
  return r;
end $$;
revoke execute on function public.crear_reserva_pendiente from public, anon, authenticated;
grant execute on function public.crear_reserva_pendiente to service_role;

-- Reserva de clase (sin seña online). La llama la Edge Function reservar-clase.
create or replace function public.reservar_clase(
  p_profesor uuid, p_inicio timestamptz, p_fin timestamptz, p_nombre text, p_celular text, p_perfil uuid
) returns public.reservas language plpgsql security definer set search_path = public as $$
declare p profesores; r reservas; hora_local time;
begin
  select * into p from profesores where id = p_profesor and activo;
  if p is null then raise exception 'Profe no encontrado'; end if;
  hora_local := (p_inicio at time zone 'America/Argentina/Buenos_Aires')::time;
  if not exists (select 1 from horarios_clase h where h.profesor_id = p_profesor and h.activo and h.hora = hora_local
                 and h.dia_semana = extract(dow from (p_inicio at time zone 'America/Argentina/Buenos_Aires'))) then
    raise exception 'Ese horario no es de clase';
  end if;
  update reservas set estado = 'expirada' where estado = 'pendiente_pago' and vence_retencion < now();
  if exists (select 1 from bloqueos where tstzrange(inicio, fin) && tstzrange(p_inicio, p_fin)) or public.choca_con_fijo(p_inicio, p_fin) then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.';
  end if;
  begin
    insert into reservas (tipo, profesor_id, inicio, fin, duracion_min, nombre, celular, perfil_id, canal, estado, precio_total)
    values ('clase', p_profesor, p_inicio, p_fin, extract(epoch from p_fin - p_inicio)::int / 60, 'Clase ' || p.nombre || ' · ' || p_nombre,
            p_celular, p_perfil, 'web', 'confirmada', coalesce(p.precio_clase, 0))
    returning * into r;
  exception when exclusion_violation then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.';
  end;
  return r;
end $$;
revoke execute on function public.reservar_clase from public, anon, authenticated;
grant execute on function public.reservar_clase to service_role;

-- El jugador cancela su reserva (con la anticipación mínima)
create or replace function public.cancelar_mi_reserva(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r reservas; c config_club;
begin
  select * into r from reservas where id = p_id;
  select * into c from config_club where id = 1;
  if r is null or r.perfil_id is distinct from auth.uid() then raise exception 'Reserva no encontrada'; end if;
  if r.estado <> 'confirmada' then raise exception 'La reserva no está confirmada'; end if;
  if r.inicio - now() < make_interval(hours => c.horas_cancelacion) then
    raise exception 'Solo se puede cancelar con % h de anticipación. Escribile al club.', c.horas_cancelacion;
  end if;
  update reservas set estado = 'cancelada', cancelada_en = now() where id = p_id;
end $$;

-- Inscripción pública a un torneo
create or replace function public.inscribir_pareja(
  p_torneo uuid, p_categoria text, p_jugador1 text, p_celular1 text, p_jugador2 text, p_celular2 text, p_disponibilidad text
) returns uuid language plpgsql security definer set search_path = public as $$
declare t torneos; v_id uuid;
begin
  select * into t from torneos where id = p_torneo;
  if t is null or (t.estado <> 'inscripcion' and not public.es_admin()) then raise exception 'La inscripción está cerrada'; end if;
  if not (p_categoria = any (t.categorias)) then raise exception 'Categoría inválida'; end if;
  insert into inscripciones (torneo_id, categoria, jugador1, celular1, jugador2, celular2, disponibilidad, perfil_id)
  values (p_torneo, p_categoria, trim(p_jugador1), p_celular1, trim(p_jugador2), p_celular2, coalesce(p_disponibilidad, ''), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- ============================================================
-- Seguridad (Row Level Security)
-- ============================================================
alter table public.perfiles enable row level security;
alter table public.config_club enable row level security;
alter table public.tarifas enable row level security;
alter table public.reservas enable row level security;
alter table public.bloqueos enable row level security;
alter table public.turnos_fijos enable row level security;
alter table public.encargados enable row level security;
alter table public.avisos enable row level security;
alter table public.profesores enable row level security;
alter table public.horarios_clase enable row level security;
alter table public.categorias enable row level security;
alter table public.torneos enable row level security;
alter table public.inscripciones enable row level security;
alter table public.zonas enable row level security;
alter table public.partidos enable row level security;

-- Perfiles: cada uno el suyo; el admin todos
create policy perfiles_ver on public.perfiles for select using (id = auth.uid() or public.es_admin());
create policy perfiles_editar on public.perfiles for update using (id = auth.uid() or public.es_admin());

-- Lectura pública + escritura solo admin
do $$
declare tabla text;
begin
  foreach tabla in array array['config_club', 'tarifas', 'profesores', 'horarios_clase', 'categorias', 'zonas', 'partidos'] loop
    execute format('create policy %1$s_ver on public.%1$s for select using (true)', tabla);
    execute format('create policy %1$s_admin on public.%1$s for all using (public.es_admin()) with check (public.es_admin())', tabla);
  end loop;
  foreach tabla in array array['bloqueos', 'turnos_fijos', 'encargados', 'avisos', 'inscripciones'] loop
    execute format('create policy %1$s_admin on public.%1$s for all using (public.es_admin()) with check (public.es_admin())', tabla);
  end loop;
end $$;

-- Torneos: públicos salvo borradores
create policy torneos_ver on public.torneos for select using (estado <> 'borrador' or public.es_admin());
create policy torneos_admin on public.torneos for all using (public.es_admin()) with check (public.es_admin());

-- Reservas: el jugador ve las suyas; el admin todo
create policy reservas_ver on public.reservas for select using (perfil_id = auth.uid() or public.es_admin());
create policy reservas_admin on public.reservas for all using (public.es_admin()) with check (public.es_admin());

grant select on public.inscripciones_publicas to anon, authenticated;

-- ============================================================
-- Datos iniciales
-- ============================================================
insert into public.config_club (id) values (1);
insert into public.tarifas (duracion_min, precio) values (90, 20000), (120, 25000);
insert into public.categorias (codigo, orden) values
  ('8C', 1), ('7C', 2), ('6C', 3), ('5C', 4), ('4C', 5), ('3C', 6),
  ('8D', 7), ('7D', 8), ('6D', 9), ('5D', 10),
  ('S12C', 11), ('S10C', 12), ('S9C', 13), ('S12D', 14), ('S10D', 15), ('Mixto', 16);
-- Encargados que reciben el aviso de cada reserva (la clave de CallMeBot se carga después desde el panel)
insert into public.encargados (nombre, whatsapp) values ('Augusto', '5493455454907'), ('Horacio', '5493455402187');
-- Profe de clases (se paga directo al profe; foto, precio y horarios se cargan desde el panel)
insert into public.profesores (nombre, whatsapp, descripcion, orden) values
  ('Profe Augusto', '5493455454907', 'Clases individuales y grupales para todos los niveles. La clase se paga directamente al profe. Consultas por WhatsApp.', 1);

-- Para hacer admin a alguien (después de que cree su cuenta en la web):
-- update public.perfiles set rol = 'admin' where email = 'EMAIL_DEL_ADMIN';
