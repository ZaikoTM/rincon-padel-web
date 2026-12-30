-- ============================================================
-- RINCÓN PÁDEL — INSTALAR TODO (las 4 migraciones + perfiles de usuarios existentes)
-- Pegar completo en Supabase → SQL Editor → Run. Se puede correr sobre un proyecto vacío.
-- ============================================================

-- >>>>>>>>>> supabase/migrations/20261214120000_esquema_inicial.sql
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
  select jsonb_build_object(
    'id', r.id, 'tipo', r.tipo, 'inicio', r.inicio, 'fin', r.fin, 'duracion_min', r.duracion_min,
    'estado', r.estado, 'precio_total', r.precio_total, 'sena', r.sena, 'sena_pagada', r.sena_pagada,
    'vence_retencion', r.vence_retencion,
    'nombre', case when r.perfil_id = auth.uid() or public.es_admin() then r.nombre end)
  from reservas r where r.id = p_id;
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


-- >>>>>>>>>> supabase/migrations/20261214180000_club_clases_torneos.sql
-- ============================================================
-- RINCÓN PÁDEL — v3: clases fijas, torneos configurables, zonas ganadores/perdedores,
-- resultados en vivo, fotos de partidos y flyers (Storage).
-- ============================================================

-- Turnos fijos: también pueden ser clases fijas de un profe (ocupan la cancha igual que un turno fijo).
alter table public.turnos_fijos
  add column if not exists tipo text not null default 'turno' check (tipo in ('turno', 'clase')),
  add column if not exists profesor_id uuid references public.profesores (id) on delete set null;

-- Torneos: formato de partido, formato de zonas, ventaja del 1º, cupo y cierre de inscripción.
alter table public.torneos
  add column if not exists formato_partido text not null default 'tradicional' check (formato_partido in ('tradicional', 'americano4')),
  add column if not exists formato_zonas text not null default 'gp' check (formato_zonas in ('gp', 'todos')),
  add column if not exists ventaja_primero boolean not null default true,
  add column if not exists limite_parejas int check (limite_parejas is null or limite_parejas > 0),
  add column if not exists cierre_inscripcion timestamptz;

-- Zonas: formato (gp = ganadores/perdedores, todos = todos contra todos) y posiciones definidas a mano por el admin.
alter table public.zonas
  add column if not exists formato text not null default 'todos' check (formato in ('gp', 'todos')),
  add column if not exists posiciones uuid[],
  add column if not exists clasifican int;

-- Partidos: ronda dentro de la zona, cruce (r1a, r1b, ganadores, perdedores), en vivo y fotos.
alter table public.partidos
  add column if not exists zona_ronda int,
  add column if not exists zona_cruce text check (zona_cruce is null or zona_cruce in ('r1a', 'r1b', 'ganadores', 'perdedores')),
  add column if not exists en_vivo boolean not null default false,
  add column if not exists marcador_vivo text,
  add column if not exists fotos text[] not null default '{}';

-- Inscripción: respeta cierre y cupo por categoría (el admin puede saltearlos).
create or replace function public.inscribir_pareja(
  p_torneo uuid, p_categoria text, p_jugador1 text, p_celular1 text, p_jugador2 text, p_celular2 text, p_disponibilidad text
) returns uuid language plpgsql security definer set search_path = public as $$
declare t torneos; v_id uuid; v_cant int;
begin
  select * into t from torneos where id = p_torneo;
  if t is null then raise exception 'Torneo inexistente'; end if;
  if not public.es_admin() then
    if t.estado <> 'inscripcion' then raise exception 'La inscripción está cerrada'; end if;
    if t.cierre_inscripcion is not null and t.cierre_inscripcion < now() then raise exception 'La inscripción cerró'; end if;
    if t.limite_parejas is not null then
      select count(*) into v_cant from inscripciones where torneo_id = p_torneo and categoria = p_categoria;
      if v_cant >= t.limite_parejas then raise exception 'Cupo completo en %', p_categoria; end if;
    end if;
  end if;
  if not (p_categoria = any (t.categorias)) then raise exception 'Categoría inválida'; end if;
  insert into inscripciones (torneo_id, categoria, jugador1, celular1, jugador2, celular2, disponibilidad, perfil_id)
  values (p_torneo, p_categoria, trim(p_jugador1), p_celular1, trim(p_jugador2), p_celular2, coalesce(p_disponibilidad, ''), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Storage: bucket público "publico" para flyers, fotos de partidos y fotos de profes.
-- Cualquiera puede ver; solo los admins suben, cambian o borran.
insert into storage.buckets (id, name, public)
values ('publico', 'publico', true)
on conflict (id) do update set public = true;

drop policy if exists "publico: lectura" on storage.objects;
create policy "publico: lectura" on storage.objects for select using (bucket_id = 'publico');
drop policy if exists "publico: admin sube" on storage.objects;
create policy "publico: admin sube" on storage.objects for insert to authenticated with check (bucket_id = 'publico' and public.es_admin());
drop policy if exists "publico: admin cambia" on storage.objects;
create policy "publico: admin cambia" on storage.objects for update to authenticated using (bucket_id = 'publico' and public.es_admin());
drop policy if exists "publico: admin borra" on storage.objects;
create policy "publico: admin borra" on storage.objects for delete to authenticated using (bucket_id = 'publico' and public.es_admin());

-- Resultados en vivo para quien tenga la página abierta (la web igual se actualiza sola cada 20 s).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.partidos;
    exception when duplicate_object then null;
    end;
  end if;
end $$;


-- >>>>>>>>>> supabase/migrations/20261214200000_publicaciones.sql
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


-- >>>>>>>>>> supabase/migrations/20261214210000_turnos_fijos_del_club.sql
-- ============================================================
-- RINCÓN PÁDEL — Turnos fijos semanales del club (lista de Estanislao, 14/12/2026)
-- 0 = domingo, 2 = martes, 3 = miércoles, 4 = jueves, 5 = viernes.
-- Se puede correr más de una vez: no duplica. Los celulares se completan después desde el panel.
-- ============================================================
insert into public.turnos_fijos (nombre, dia_semana, hora, duracion_min, tipo)
select v.nombre, v.dia, v.hora::time, v.dur, 'turno'
from (values
  ('Joaquín',       2, '17:30', 120),
  ('Horacio',       2, '19:30', 120),
  ('Nacho',         2, '21:30',  90),
  ('Valentín Nass', 3, '22:00', 120),
  ('Joaquín',       4, '17:00', 120),
  ('Horacio',       4, '19:00', 120),
  ('Valentín Nass', 5, '22:00', 120)
) as v (nombre, dia, hora, dur)
where not exists (
  select 1 from public.turnos_fijos f
  where f.dia_semana = v.dia and f.hora = v.hora::time and f.activo
);


-- >>>>>>>>>> supabase/migrations/20261214230000_cuentas_jugadores.sql
-- ============================================================
-- RINCÓN PÁDEL — Cuentas de jugadores
-- Foto de perfil, redes, categoría y posición de juego.
-- Se puede correr más de una vez.
-- ============================================================
alter table public.perfiles add column if not exists foto_url text;
alter table public.perfiles add column if not exists instagram text;
alter table public.perfiles add column if not exists facebook text;
alter table public.perfiles add column if not exists categoria text;
alter table public.perfiles add column if not exists posicion text;
alter table public.perfiles add column if not exists sobre_mi text;

alter table public.perfiles drop constraint if exists perfiles_posicion_check;
alter table public.perfiles add constraint perfiles_posicion_check
  check (posicion is null or posicion in ('drive', 'reves', 'ambos'));
alter table public.perfiles drop constraint if exists perfiles_largos_check;
alter table public.perfiles add constraint perfiles_largos_check
  check (coalesce(length(instagram), 0) <= 60 and coalesce(length(facebook), 0) <= 200
     and coalesce(length(sobre_mi), 0) <= 300 and coalesce(length(foto_url), 0) <= 500);

-- Fotos de perfil: cada jugador sube solo dentro de su carpeta publico/perfiles/<su id>/
drop policy if exists "publico: jugador sube su foto" on storage.objects;
create policy "publico: jugador sube su foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'publico' and (storage.foldername(name))[1] = 'perfiles'
              and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "publico: jugador borra su foto" on storage.objects;
create policy "publico: jugador borra su foto" on storage.objects for delete to authenticated
  using (bucket_id = 'publico' and (storage.foldername(name))[1] = 'perfiles'
         and (storage.foldername(name))[2] = auth.uid()::text);

-- Apodo / nombre visible (ej. "Aguswei7")
alter table public.perfiles add column if not exists apodo text;
alter table public.perfiles drop constraint if exists perfiles_apodo_check;
alter table public.perfiles add constraint perfiles_apodo_check check (apodo is null or length(apodo) between 2 and 30);

-- Registro con Google: toma nombre, apellido y foto de la cuenta de Google si no vienen del formulario.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  completo text := coalesce(m ->> 'full_name', m ->> 'name', '');
begin
  insert into public.perfiles (id, nombre, apellido, celular, email, foto_url)
  values (
    new.id,
    coalesce(nullif(m ->> 'nombre', ''), nullif(m ->> 'given_name', ''), split_part(completo, ' ', 1), ''),
    coalesce(nullif(m ->> 'apellido', ''), nullif(m ->> 'family_name', ''), nullif(trim(substr(completo, length(split_part(completo, ' ', 1)) + 1)), ''), ''),
    nullif(m ->> 'celular', ''),
    new.email,
    nullif(coalesce(m ->> 'avatar_url', m ->> 'picture'), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- >>>>>>>>>> supabase/migrations/20261215000000_club_consultas_alertas_avisos.sql
-- ============================================================
-- RINCÓN PÁDEL — Consultas (eventos / asistente), alertas de turnos,
-- notificaciones del admin (campanita) y registro de cambios.
-- Se puede correr más de una vez.
-- ============================================================

-- ---------- Consultas: alquiler para eventos, preguntas del asistente ----------
create table if not exists public.consultas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'evento' check (tipo in ('evento', 'asistente', 'contacto')),
  nombre text not null check (length(nombre) between 2 and 80),
  celular text check (celular is null or celular ~ '^549[0-9]{10}$'),
  fecha date,
  personas int check (personas is null or personas between 1 and 500),
  mensaje text check (length(coalesce(mensaje, '')) <= 1000),
  estado text not null default 'nueva' check (estado in ('nueva', 'respondida', 'archivada')),
  perfil_id uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now()
);
alter table public.consultas enable row level security;
drop policy if exists consultas_crear on public.consultas;
create policy consultas_crear on public.consultas for insert to anon, authenticated
  with check (estado = 'nueva' and (perfil_id is null or perfil_id = auth.uid()));
drop policy if exists consultas_admin on public.consultas;
create policy consultas_admin on public.consultas for all using (public.es_admin()) with check (public.es_admin());

-- ---------- Alertas de turnos: "avisame si se libera" ----------
create table if not exists public.alertas_turno (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid references public.perfiles (id) on delete cascade,
  nombre text not null check (length(nombre) between 2 and 80),
  celular text not null check (celular ~ '^549[0-9]{10}$'),
  fecha date not null,
  desde_min int not null check (desde_min between 0 and 1500),
  hasta_min int not null check (hasta_min between 30 and 1560 and hasta_min > desde_min),
  duracion_min int not null default 90 check (duracion_min in (60, 90, 120)),
  estado text not null default 'activa' check (estado in ('activa', 'avisada', 'cancelada')),
  creado_en timestamptz not null default now()
);
create index if not exists alertas_turno_fecha_idx on public.alertas_turno (fecha) where estado = 'activa';
alter table public.alertas_turno enable row level security;
drop policy if exists alertas_crear on public.alertas_turno;
create policy alertas_crear on public.alertas_turno for insert to anon, authenticated
  with check (estado = 'activa' and fecha >= (now() at time zone 'America/Argentina/Buenos_Aires')::date - 1
              and (perfil_id is null or perfil_id = auth.uid()));
drop policy if exists alertas_ver on public.alertas_turno;
create policy alertas_ver on public.alertas_turno for select using (perfil_id = auth.uid() or public.es_admin());
drop policy if exists alertas_cancelar on public.alertas_turno;
create policy alertas_cancelar on public.alertas_turno for update using (perfil_id = auth.uid() or public.es_admin())
  with check (perfil_id = auth.uid() or public.es_admin());
drop policy if exists alertas_admin_borra on public.alertas_turno;
create policy alertas_admin_borra on public.alertas_turno for delete using (public.es_admin());

-- ---------- Notificaciones del admin (campanita) ----------
create table if not exists public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  titulo text not null,
  detalle text,
  enlace text,
  leida boolean not null default false,
  creado_en timestamptz not null default now()
);
create index if not exists notificaciones_fecha_idx on public.notificaciones (creado_en desc);
alter table public.notificaciones enable row level security;
drop policy if exists notificaciones_admin on public.notificaciones;
create policy notificaciones_admin on public.notificaciones for all using (public.es_admin()) with check (public.es_admin());

create or replace function public.notificar_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t text; d text; e text; tipo text;
  hora text;
begin
  if tg_table_name = 'reservas' then
    hora := to_char(new.inicio at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI');
    if tg_op = 'INSERT' and new.estado = 'confirmada' then
      tipo := 'reserva'; t := 'Nueva reserva'; d := new.nombre || ' · ' || hora;
    elsif tg_op = 'UPDATE' and new.estado = 'confirmada' and old.estado is distinct from 'confirmada' then
      tipo := 'pago'; t := 'Seña pagada'; d := new.nombre || ' · ' || hora;
    elsif tg_op = 'UPDATE' and new.estado = 'cancelada' and old.estado is distinct from 'cancelada' then
      tipo := 'cancelacion'; t := 'Turno cancelado'; d := new.nombre || ' · ' || hora;
    else
      return new;
    end if;
    e := 'admin.html#agenda';
  elsif tg_table_name = 'inscripciones' then
    if tg_op <> 'INSERT' then return new; end if;
    tipo := 'inscripcion'; t := 'Nueva inscripción';
    d := new.jugador1 || ' y ' || new.jugador2 || ' · ' || new.categoria;
    e := 'admin-torneos.html?id=' || new.torneo_id;
  elsif tg_table_name = 'consultas' then
    tipo := 'consulta';
    t := case new.tipo when 'evento' then 'Consulta por evento' else 'Nueva consulta' end;
    d := new.nombre || coalesce(' · ' || to_char(new.fecha, 'DD/MM'), '') || coalesce(' · ' || left(new.mensaje, 80), '');
    e := 'admin.html#consultas';
  elsif tg_table_name = 'alertas_turno' then
    tipo := 'alerta'; t := 'Alerta de turno';
    d := new.nombre || ' quiere jugar el ' || to_char(new.fecha, 'DD/MM');
    e := 'admin.html#consultas';
  else
    return new;
  end if;
  insert into public.notificaciones (tipo, titulo, detalle, enlace) values (tipo, t, d, e);
  return new;
end $$;

drop trigger if exists avisar_admin on public.reservas;
create trigger avisar_admin after insert or update of estado on public.reservas for each row execute function public.notificar_admin();
drop trigger if exists avisar_admin on public.inscripciones;
create trigger avisar_admin after insert on public.inscripciones for each row execute function public.notificar_admin();
drop trigger if exists avisar_admin on public.consultas;
create trigger avisar_admin after insert on public.consultas for each row execute function public.notificar_admin();
drop trigger if exists avisar_admin on public.alertas_turno;
create trigger avisar_admin after insert on public.alertas_turno for each row execute function public.notificar_admin();

-- ---------- Registro de cambios (quién editó o borró qué) ----------
create table if not exists public.registro_cambios (
  id bigint generated always as identity primary key,
  tabla text not null,
  accion text not null,
  fila_id text,
  usuario_id uuid,
  usuario text,
  antes jsonb,
  despues jsonb,
  creado_en timestamptz not null default now()
);
create index if not exists registro_cambios_fecha_idx on public.registro_cambios (creado_en desc);
alter table public.registro_cambios enable row level security;
drop policy if exists registro_ver on public.registro_cambios;
create policy registro_ver on public.registro_cambios for select using (public.es_admin());
-- Nadie lo puede editar ni borrar desde la web (solo lo escribe el trigger).

create or replace function public.registrar_cambio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  quien text;
begin
  -- Solo registra lo que hace un admin (los cambios automáticos y de jugadores no llenan el registro).
  if uid is null or not public.es_admin() then
    return coalesce(new, old);
  end if;
  select coalesce(nullif(apodo, ''), trim(nombre || ' ' || apellido), email) into quien from public.perfiles where id = uid;
  insert into public.registro_cambios (tabla, accion, fila_id, usuario_id, usuario, antes, despues)
  values (
    tg_table_name,
    lower(tg_op),
    coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id', ''),
    uid, quien,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['reservas', 'turnos_fijos', 'bloqueos', 'torneos', 'inscripciones', 'partidos', 'zonas', 'tarifas', 'config_club', 'profesores', 'horarios_clase', 'perfiles', 'consultas']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists registrar_cambio on public.%I', t);
      execute format('create trigger registrar_cambio after insert or update or delete on public.%I for each row execute function public.registrar_cambio()', t);
    end if;
  end loop;
end $$;

-- ---------- Galería: también videos ----------
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.publicaciones'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%instagram%foto%' and pg_get_constraintdef(oid) not like '%www%';
  if c is not null then execute format('alter table public.publicaciones drop constraint %I', c); end if;
end $$;
alter table public.publicaciones drop constraint if exists publicaciones_tipo_check;
alter table public.publicaciones add constraint publicaciones_tipo_check check (tipo in ('instagram', 'foto', 'video'));

-- >>>>>>>>>> supabase/migrations/20261215010000_notificaciones_push.sql
-- Notificaciones push al celular de los administradores (web instalada). Se puede correr más de una vez.
create table if not exists public.push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  dispositivo text,
  creada_en timestamptz not null default now()
);
alter table public.push_suscripciones enable row level security;
drop policy if exists "push: admin ve todo" on public.push_suscripciones;
create policy "push: admin ve todo" on public.push_suscripciones for select to authenticated using (public.es_admin());
drop policy if exists "push: cada uno borra las suyas" on public.push_suscripciones;
create policy "push: cada uno borra las suyas" on public.push_suscripciones for delete to authenticated using (perfil_id = auth.uid());
-- El alta la hace la función "push" (service role), solo para administradores.

-- >>>>>>>>>> supabase/migrations/20261215020000_alumnos.sql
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

-- >>>>>>>>>> supabase/migrations/20261215030000_clases_publicas.sql
-- La página Clases muestra las clases ya cargadas por el admin (sin nombres ni teléfonos):
-- la ocupación pública ahora dice si cada reserva o turno fijo es una clase y de qué profe.
create or replace function public.ocupacion_publica(p_desde timestamptz, p_hasta timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reservas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'estado', estado, 'vence_retencion', vence_retencion,
        'tipo', tipo, 'profesor_id', profesor_id))
      from reservas where fin > p_desde and inicio < p_hasta and estado in ('pendiente_pago', 'confirmada', 'jugada')), '[]'::jsonb),
    'bloqueos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'motivo', motivo, 'torneo_id', torneo_id))
      from bloqueos where fin > p_desde and inicio < p_hasta), '[]'::jsonb),
    'fijos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dia_semana', dia_semana, 'hora', to_char(hora, 'HH24:MI'),
        'duracion_min', duracion_min, 'desde', desde, 'hasta', hasta, 'excepciones', excepciones, 'activo', activo,
        'tipo', tipo, 'profesor_id', profesor_id))
      from turnos_fijos where activo), '[]'::jsonb)
  );
$$;
grant execute on function public.ocupacion_publica(timestamptz, timestamptz) to anon, authenticated;

-- >>>>>>>>>> supabase/migrations/20261215040000_jugadores.sql
-- =====================================================================
-- Registro de JUGADORES del club (para el ranking y los torneos).
-- * Ficha con nombre, apellido, categorías por rama (ej. {8C,7D}) y celular.
-- * El celular y la edición son SOLO del admin. Al público le llega la vista
--   jugadores_publicos (sin celular, sin notas).
-- * Cada ficha puede quedar asociada a un usuario (perfil). Lo hace el admin, o el
--   jugador la reclama: si su celular coincide se asocia sola; si no, queda pendiente
--   para que el admin la apruebe.
-- * Las inscripciones a torneos se vinculan con la ficha (jugador1_id / jugador2_id).
-- Idempotente: se puede correr más de una vez.
-- =====================================================================

-- Clave para reconocer al mismo jugador aunque escriban "Gimenez Valentín" o "valentin gimenez".
create or replace function public.clave_jugador(p text) returns text
language sql immutable as $$
  select coalesce(string_agg(w, ' ' order by w), '')
  from regexp_split_to_table(
    regexp_replace(lower(translate(coalesce(p, ''), 'ÁÉÍÓÚÀÈÌÒÙÄËÏÖÜÂÊÎÔÛÑáéíóúàèìòùäëïöüâêîôûñ', 'AEIOUAEIOUAEIOUAEIOUNaeiouaeiouaeiouaeioun')), '[^a-z0-9 ]', ' ', 'g'),
    '\s+') as w
  where w <> '';
$$;

create table if not exists public.jugadores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  apellido text not null default '',
  celular text,
  categorias text[] not null default '{}',
  perfil_id uuid unique references public.perfiles (id) on delete set null,
  solicitud_perfil_id uuid references public.perfiles (id) on delete set null,
  notas text not null default '',
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create index if not exists jugadores_clave_idx on public.jugadores (public.clave_jugador(nombre || ' ' || apellido));

alter table public.jugadores enable row level security;
drop policy if exists jugadores_admin on public.jugadores;
create policy jugadores_admin on public.jugadores for all using (public.es_admin()) with check (public.es_admin());
drop policy if exists jugadores_propio on public.jugadores;
create policy jugadores_propio on public.jugadores for select using (perfil_id = auth.uid());
revoke all on public.jugadores from anon;
grant select, insert, update, delete on public.jugadores to authenticated;

-- Vista pública: solo nombre, apellido y categorías.
create or replace view public.jugadores_publicos with (security_invoker = false) as
  select id, nombre, apellido, categorias, (perfil_id is not null) as tiene_cuenta, activo
  from public.jugadores;
grant select on public.jugadores_publicos to anon, authenticated;

-- Inscripciones vinculadas a la ficha de cada jugador.
alter table public.inscripciones add column if not exists jugador1_id uuid references public.jugadores (id) on delete set null;
alter table public.inscripciones add column if not exists jugador2_id uuid references public.jugadores (id) on delete set null;
create or replace view public.inscripciones_publicas with (security_invoker = false) as
  select id, torneo_id, categoria, jugador1, jugador2, pago_confirmado, creada_en, jugador1_id, jugador2_id from public.inscripciones;
grant select on public.inscripciones_publicas to anon, authenticated;

-- Busca la ficha por nombre; si no existe la crea con la categoría del torneo (solo categorías
-- normales tipo 8C / 7D; las Sumas y el Mixto no son categoría de un jugador).
create or replace function public.ficha_jugador(p_nombre text, p_categoria text, p_celular text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_clave text := public.clave_jugador(p_nombre); v_partes text[]; v_cat text := upper(coalesce(p_categoria, ''));
begin
  if v_clave = '' then return null; end if;
  select id into v_id from jugadores where public.clave_jugador(nombre || ' ' || apellido) = v_clave order by creado_en limit 1;
  if v_id is null then
    -- "Apellido Nombre" es como se anotan casi todos: la primera palabra va como apellido.
    v_partes := regexp_split_to_array(btrim(regexp_replace(p_nombre, '\s+', ' ', 'g')), ' ');
    insert into jugadores (nombre, apellido, celular, categorias)
    values (
      case when array_length(v_partes, 1) > 1 then array_to_string(v_partes[2:], ' ') else v_partes[1] end,
      case when array_length(v_partes, 1) > 1 then v_partes[1] else '' end,
      nullif(p_celular, ''),
      case when v_cat ~ '^[0-9]+[CD]$' then array[v_cat] else '{}'::text[] end)
    returning id into v_id;
  else
    update jugadores set
      celular = coalesce(celular, nullif(p_celular, '')),
      categorias = case when v_cat ~ '^[0-9]+[CD]$' and not (v_cat = any (categorias))
                         and not exists (select 1 from unnest(categorias) c where right(c, 1) = right(v_cat, 1))
                        then categorias || v_cat else categorias end
    where id = v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.ficha_jugador(text, text, text) from public, anon, authenticated;

create or replace function public.vincular_inscripcion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.jugador1_id is null or (tg_op = 'UPDATE' and new.jugador1 is distinct from old.jugador1) then
    new.jugador1_id := public.ficha_jugador(new.jugador1, new.categoria, new.celular1);
  end if;
  if new.jugador2_id is null or (tg_op = 'UPDATE' and new.jugador2 is distinct from old.jugador2) then
    new.jugador2_id := public.ficha_jugador(new.jugador2, new.categoria, new.celular2);
  end if;
  return new;
end $$;
drop trigger if exists vincular_inscripcion on public.inscripciones;
create trigger vincular_inscripcion before insert or update of jugador1, jugador2, jugador1_id, jugador2_id on public.inscripciones
  for each row execute function public.vincular_inscripcion();

-- El jugador reclama su ficha desde Mi cuenta.
create or replace function public.reclamar_jugador(p_jugador uuid) returns text
language plpgsql security definer set search_path = public as $$
declare j jugadores; mi_cel text;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  if exists (select 1 from jugadores where perfil_id = auth.uid()) then raise exception 'Tu cuenta ya está asociada a un jugador'; end if;
  select * into j from jugadores where id = p_jugador;
  if j.id is null then raise exception 'No existe ese jugador'; end if;
  if j.perfil_id is not null then raise exception 'Ese jugador ya está asociado a otra cuenta. Avisale al club.'; end if;
  select celular into mi_cel from perfiles where id = auth.uid();
  if j.celular is not null and mi_cel is not null and right(regexp_replace(j.celular, '\D', '', 'g'), 10) = right(regexp_replace(mi_cel, '\D', '', 'g'), 10) then
    update jugadores set perfil_id = auth.uid(), solicitud_perfil_id = null where id = p_jugador;
    return 'asociado';
  end if;
  update jugadores set solicitud_perfil_id = auth.uid() where id = p_jugador;
  return 'pendiente';
end $$;
revoke all on function public.reclamar_jugador(uuid) from public, anon;
grant execute on function public.reclamar_jugador(uuid) to authenticated;

-- Mi ficha / mi pedido pendiente (para Mi cuenta).
create or replace function public.mi_jugador() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'asociado', (select row_to_json(x) from (select id, nombre, apellido, categorias from jugadores where perfil_id = auth.uid()) x),
    'pendiente', (select row_to_json(x) from (select id, nombre, apellido, categorias from jugadores where solicitud_perfil_id = auth.uid() and perfil_id is null limit 1) x));
$$;
revoke all on function public.mi_jugador() from public, anon;
grant execute on function public.mi_jugador() to authenticated;

-- Registro de cambios (si existe la función).
do $$
begin
  if to_regprocedure('public.registrar_cambio()') is null then return; end if;
  drop trigger if exists registrar_cambio on public.jugadores;
  create trigger registrar_cambio after insert or update or delete on public.jugadores for each row execute function public.registrar_cambio();
end $$;

-- ---------------------------------------------------------------------
-- Carga inicial: jugadores del Torneo Principiantes Libres (8ª Caballeros).
-- Daiana Segovia también es 7ª Damas.
-- ---------------------------------------------------------------------
insert into public.jugadores (nombre, apellido, categorias)
select v.nombre, v.apellido, v.categorias
from (values
  ('Valentin', 'Gimenez', array['8C']), ('Nicolas', 'Gimenez', array['8C']),
  ('Agustin', 'Fernandez', array['8C']), ('Santi', 'Fernandez', array['8C']),
  ('Jeremias', 'Piñero', array['8C']), ('Tobias', 'Piñero', array['8C']),
  ('Juani', 'Quindt', array['8C']), ('Valentin', 'Nass', array['8C']),
  ('Juan Cruz', 'Melchiori', array['8C']), ('Federico', 'Diaz', array['8C']),
  ('Nacho', 'Alzugaray', array['8C']), ('Leo', 'Suarez', array['8C']),
  ('Daniel', 'Segovia', array['8C']), ('Daiana', 'Segovia', array['8C', '7D']),
  ('Luciano', 'Azogaray', array['8C']), ('Bautista', 'Azogaray', array['8C']),
  ('Gonzalo', 'Kinen', array['8C']), ('Valentin', 'Duarte', array['8C']),
  ('Rodrigo', 'Ullua', array['8C']), ('Nahuel', 'Parada', array['8C']),
  ('Facu', 'Ferro', array['8C']), ('Lorenzo', 'Bargas', array['8C'])
) as v (nombre, apellido, categorias)
where not exists (
  select 1 from public.jugadores j
  where public.clave_jugador(j.nombre || ' ' || j.apellido) = public.clave_jugador(v.nombre || ' ' || v.apellido)
);
-- Daiana: asegurar 7D aunque ya existiera.
update public.jugadores set categorias = categorias || '7D'::text
where public.clave_jugador(nombre || ' ' || apellido) = public.clave_jugador('Daiana Segovia') and not ('7D' = any (categorias));

-- Vincular las inscripciones que ya existen (y crear fichas de las que falten).
update public.inscripciones set jugador1_id = null where jugador1_id is null;

-- >>>>>>>>>> supabase/migrations/20261216000000_bloqueos_eventos.sql
-- =====================================================================
-- Horarios ocupados por torneos / eventos, visibles en la web pública.
-- * bloqueos.etiqueta: texto público ("Torneo Principiantes Libres"). Si es null, la web
--   solo muestra "ocupado". El motivo queda privado (solo admin): la RPC pública ya no lo devuelve.
-- * Carga los dos eventos del fin de semana 19 y 20 de diciembre de 2026.
-- Idempotente.
-- =====================================================================
alter table public.bloqueos add column if not exists etiqueta text;

create or replace function public.ocupacion_publica(p_desde timestamptz, p_hasta timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reservas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'estado', estado, 'vence_retencion', vence_retencion,
        'tipo', tipo, 'profesor_id', profesor_id))
      from reservas where fin > p_desde and inicio < p_hasta and estado in ('pendiente_pago', 'confirmada', 'jugada')), '[]'::jsonb),
    'bloqueos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'etiqueta', etiqueta, 'torneo_id', torneo_id))
      from bloqueos where fin > p_desde and inicio < p_hasta), '[]'::jsonb),
    'fijos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dia_semana', dia_semana, 'hora', to_char(hora, 'HH24:MI'),
        'duracion_min', duracion_min, 'desde', desde, 'hasta', hasta, 'excepciones', excepciones, 'activo', activo,
        'tipo', tipo, 'profesor_id', profesor_id))
      from turnos_fijos where activo), '[]'::jsonb)
  );
$$;
grant execute on function public.ocupacion_publica(timestamptz, timestamptz) to anon, authenticated;

-- Sábado 19/12: CPV desde las 20:30 hasta el cierre (02:30).
insert into public.bloqueos (inicio, fin, motivo, etiqueta)
select '2026-12-19 20:30-03', '2026-12-20 02:30-03',
       'CPV: Tu Bazar en Línea vs Veremos que sale (Suma 12 y Suma 11)',
       'CPV · Tu Bazar en Línea vs Veremos que sale · Suma 12 y Suma 11'
where not exists (select 1 from public.bloqueos where inicio = '2026-12-19 20:30-03' and etiqueta like 'CPV%');

-- Domingo 20/12: todo el día, Torneo Principiantes Libres.
insert into public.bloqueos (inicio, fin, motivo, etiqueta, torneo_id)
select '2026-12-20 08:00-03', '2026-12-21 02:30-03', 'Torneo Principiantes Libres', 'Torneo Principiantes Libres',
       (select id from public.torneos where slug = 'torneo-principiantes-libres-diciembre-2026-12-20' limit 1)
where not exists (select 1 from public.bloqueos where inicio = '2026-12-20 08:00-03' and etiqueta = 'Torneo Principiantes Libres');

-- >>>>>>>>>> supabase/migrations/20261216010000_eventos_flyer.sql
-- Eventos con flyer y detalle público (ej. equipos del CPV). Idempotente.
alter table public.bloqueos add column if not exists imagen_url text;
alter table public.bloqueos add column if not exists detalle text;

create or replace function public.ocupacion_publica(p_desde timestamptz, p_hasta timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reservas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'estado', estado, 'vence_retencion', vence_retencion,
        'tipo', tipo, 'profesor_id', profesor_id))
      from reservas where fin > p_desde and inicio < p_hasta and estado in ('pendiente_pago', 'confirmada', 'jugada')), '[]'::jsonb),
    'bloqueos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'etiqueta', etiqueta, 'torneo_id', torneo_id,
        'imagen_url', case when etiqueta is not null then imagen_url end, 'detalle', case when etiqueta is not null then detalle end))
      from bloqueos where fin > p_desde and inicio < p_hasta), '[]'::jsonb),
    'fijos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dia_semana', dia_semana, 'hora', to_char(hora, 'HH24:MI'),
        'duracion_min', duracion_min, 'desde', desde, 'hasta', hasta, 'excepciones', excepciones, 'activo', activo,
        'tipo', tipo, 'profesor_id', profesor_id))
      from turnos_fijos where activo), '[]'::jsonb)
  );
$$;
grant execute on function public.ocupacion_publica(timestamptz, timestamptz) to anon, authenticated;

-- Flyer y equipos del CPV del sábado 19/12.
update public.bloqueos set
  imagen_url = '/assets/eventos/cpv-2026-12-19.webp',
  detalle = E'VEREMOS QUE SALE\n5ª (Capitán) López Bocucha\n6ª Benítez Maxi\n7ª Ponce Alfredo\n7ª (Joker) Sauan Mica\n\nTU BAZAR EN LÍNEA\n5ª (Capitán) Cuberli Mauro\n6ª González Brian\n7ª Zapata Gaby\n7ª (Joker) Martínez Santiago'
where inicio = '2026-12-19 20:30-03' and etiqueta like 'CPV%';

-- >>>>>>>>>> supabase/migrations/20261216020000_inscripcion_por_jugador.sql
-- La inscripción de torneos pasa a cobrarse POR JUGADOR (antes: por pareja).
-- precio_inscripcion ahora es el valor por jugador; una pareja paga el doble.
comment on column public.torneos.precio_inscripcion is 'Precio de inscripción POR JUGADOR (una pareja paga el doble).';

-- Torneo Principiantes Libres (20/12): estaba cargado $50.000 por pareja → $25.000 por jugador.
update public.torneos
   set precio_inscripcion = 25000
 where slug = 'torneo-principiantes-libres-diciembre-2026-12-20'
   and precio_inscripcion = 50000;

-- >>>>>>>>>> supabase/migrations/20261216030000_flyer_cpv_logo.sql
-- Flyer del CPV (sáb 19/12) con el logo del CPV arriba en lugar del de Rincón Pádel.
update public.bloqueos
   set imagen_url = '/assets/eventos/cpv-2026-12-19-v2.webp'
 where imagen_url = '/assets/eventos/cpv-2026-12-19.webp';

-- >>>>>>>>>> supabase/migrations/20261216040000_jugadores_disponibles.sql
-- =====================================================================
-- Jugadores disponibles para turnos ("Quiero jugar"), SIN cuentas.
-- El jugador publica día, rango horario, categoría, posición y WhatsApp
-- (el WhatsApp es público a propósito: lo publica él para que lo contacten).
-- Se publica y se borra SOLO por RPC (validación + anti-spam + código para borrar).
-- La tabla no se puede leer directo desde la web: se lee la vista pública,
-- que no muestra el código, la huella anti-spam ni los avisos vencidos/ocultos.
-- =====================================================================

create table if not exists public.disponibles (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 2 and 60),
  fecha date not null,
  desde smallint not null check (desde between 480 and 1590),
  hasta smallint not null check (hasta between 510 and 1590),
  categoria text not null check (char_length(categoria) between 1 and 20),
  posicion text not null check (posicion in ('drive', 'reves', 'cualquiera')),
  celular text not null check (celular ~ '^549[0-9]{10}$'),
  busca text not null default 'pareja' check (busca in ('pareja', 'rivales', 'completar')),
  nota text check (nota is null or char_length(nota) <= 140),
  codigo_hash text not null,
  huella text,
  oculto boolean not null default false,
  creado_en timestamptz not null default now(),
  check (hasta > desde)
);
create index if not exists disponibles_fecha_idx on public.disponibles (fecha);
create index if not exists disponibles_huella_idx on public.disponibles (huella, creado_en);

alter table public.disponibles enable row level security;
-- Solo el admin ve/edita/borra la tabla completa (moderación desde el Panel).
drop policy if exists "disponibles: admin" on public.disponibles;
create policy "disponibles: admin" on public.disponibles for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.disponibles from anon;

-- Momento en que termina un aviso (hasta puede pasar la medianoche: 1590 = 02:30 del día siguiente).
create or replace function public.disponible_fin(p_fecha date, p_hasta smallint) returns timestamptz
language sql immutable as $$
  select (p_fecha::timestamp + make_interval(mins => p_hasta)) at time zone 'America/Argentina/Buenos_Aires'
$$;

-- Vista pública: solo avisos vigentes y visibles, sin código ni huella.
create or replace view public.disponibles_publicos with (security_invoker = false) as
  select id, nombre, fecha, desde, hasta, categoria, posicion, celular, busca, nota, creado_en
    from public.disponibles
   where not oculto and public.disponible_fin(fecha, hasta) > now();
grant select on public.disponibles_publicos to anon, authenticated;

-- Publicar un aviso. Devuelve { id, codigo } (el código sirve para borrarlo después).
create or replace function public.publicar_disponible(
  p_nombre text, p_fecha date, p_desde int, p_hasta int, p_categoria text,
  p_posicion text, p_celular text, p_busca text default 'pareja', p_nota text default null, p_dispositivo text default null
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_ip text;
  v_huella text;
  v_codigo text;
  v_id uuid;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  p_nombre := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  p_nota := nullif(btrim(coalesce(p_nota, '')), '');
  if char_length(p_nombre) < 2 or char_length(p_nombre) > 60 then raise exception 'Poné tu nombre (2 a 60 letras).'; end if;
  if p_nombre ~* '(https?://|www\.)' or coalesce(p_nota, '') ~* '(https?://|www\.)' then raise exception 'No se pueden poner links.'; end if;
  if p_fecha is null or p_fecha < v_hoy or p_fecha > v_hoy + 14 then raise exception 'Elegí un día entre hoy y las próximas 2 semanas.'; end if;
  if p_desde is null or p_hasta is null or p_desde < 480 or p_hasta > 1590 or p_hasta - p_desde < 60 then
    raise exception 'El rango horario tiene que ser de al menos 1 hora, entre las 08:00 y el cierre.';
  end if;
  if public.disponible_fin(p_fecha, p_hasta::smallint) <= now() then raise exception 'Ese horario ya pasó.'; end if;
  if p_posicion not in ('drive', 'reves', 'cualquiera') then raise exception 'Elegí tu posición.'; end if;
  if coalesce(p_busca, 'pareja') not in ('pareja', 'rivales', 'completar') then raise exception 'Opción inválida.'; end if;
  if p_celular !~ '^549[0-9]{10}$' then raise exception 'Revisá el WhatsApp (código de área + número).'; end if;
  if char_length(coalesce(p_categoria, '')) not between 1 and 20 then raise exception 'Elegí tu categoría.'; end if;
  if char_length(coalesce(p_nota, '')) > 140 then raise exception 'La nota puede tener hasta 140 letras.'; end if;

  -- Anti-spam: huella = IP (del proxy de Supabase) + identificador del dispositivo.
  begin
    v_ip := btrim(split_part(coalesce(
      current_setting('request.headers', true)::json ->> 'cf-connecting-ip',
      current_setting('request.headers', true)::json ->> 'x-real-ip',
      current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1));
  exception when others then v_ip := '';
  end;
  v_huella := md5(coalesce(v_ip, '') || '|' || coalesce(left(p_dispositivo, 64), ''));
  if (select count(*) from public.disponibles where huella = v_huella and creado_en > now() - interval '1 hour') >= 3
     or (select count(*) from public.disponibles where huella = v_huella and creado_en > now() - interval '1 day') >= 8 then
    raise exception 'Publicaste muchos avisos seguidos. Probá más tarde.';
  end if;
  if (select count(*) from public.disponibles where celular = p_celular and not oculto and public.disponible_fin(fecha, hasta) > now()) >= 4 then
    raise exception 'Ese WhatsApp ya tiene 4 avisos activos. Borrá alguno para publicar otro.';
  end if;
  if exists (select 1 from public.disponibles where celular = p_celular and fecha = p_fecha and desde < p_hasta and p_desde < hasta and not oculto) then
    raise exception 'Ya tenés un aviso ese día en ese horario.';
  end if;

  v_codigo := upper(substr(md5(gen_random_uuid()::text), 1, 6));
  insert into public.disponibles (nombre, fecha, desde, hasta, categoria, posicion, celular, busca, nota, codigo_hash, huella)
  values (p_nombre, p_fecha, p_desde, p_hasta, p_categoria, p_posicion, p_celular, coalesce(p_busca, 'pareja'), p_nota, md5(v_codigo), v_huella)
  returning id into v_id;
  return json_build_object('id', v_id, 'codigo', v_codigo);
end $$;

-- Borrar el propio aviso con el código que se le dio al publicarlo.
create or replace function public.borrar_disponible(p_id uuid, p_codigo text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from public.disponibles where id = p_id and codigo_hash = md5(upper(btrim(coalesce(p_codigo, ''))));
  if not found then raise exception 'El código no coincide con ese aviso.'; end if;
  return true;
end $$;

revoke all on function public.publicar_disponible(text, date, int, int, text, text, text, text, text, text) from public;
grant execute on function public.publicar_disponible(text, date, int, int, text, text, text, text, text, text) to anon, authenticated;
revoke all on function public.borrar_disponible(uuid, text) from public;
grant execute on function public.borrar_disponible(uuid, text) to anon, authenticated;

-- >>>>>>>>>> supabase/migrations/20261216050000_fotos_clases.sql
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

-- >>>>>>>>>> supabase/migrations/20261217000000_resenas.sql
-- =====================================================================
-- Reseñas de jugadores en la web (con cuenta, una por jugador).
-- Se publican recién cuando el admin las aprueba desde el Panel.
-- El nombre que se muestra sale del perfil (no se puede inventar otro).
-- =====================================================================
create table if not exists public.resenas (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null unique default auth.uid() references public.perfiles (id) on delete cascade,
  nombre text not null default '',
  estrellas smallint not null check (estrellas between 1 and 5),
  texto text not null check (char_length(texto) between 10 and 500),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  respuesta text check (respuesta is null or char_length(respuesta) <= 500),
  creado_en timestamptz not null default now(),
  editado_en timestamptz
);
create index if not exists resenas_estado_idx on public.resenas (estado, creado_en desc);

-- Nombre desde el perfil ("Juan P."), y si la edita el jugador vuelve a revisión.
create or replace function public.resena_antes() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not public.es_admin() then
    select nombre, apellido into p from public.perfiles where id = new.perfil_id;
    new.nombre := btrim(coalesce(p.nombre, '') || coalesce(' ' || nullif(left(btrim(p.apellido), 1), '') || '.', ''));
    if new.nombre = '' then new.nombre := 'Jugador'; end if;
    new.estado := 'pendiente';
    new.respuesta := case when tg_op = 'UPDATE' then old.respuesta else null end;
    if tg_op = 'UPDATE' then new.editado_en := now(); new.perfil_id := old.perfil_id; new.creado_en := old.creado_en; end if;
  end if;
  return new;
end $$;
drop trigger if exists resena_antes on public.resenas;
create trigger resena_antes before insert or update on public.resenas for each row execute function public.resena_antes();

alter table public.resenas enable row level security;
drop policy if exists "resenas: ver aprobadas" on public.resenas;
create policy "resenas: ver aprobadas" on public.resenas for select using (estado = 'aprobada' or perfil_id = auth.uid() or public.es_admin());
drop policy if exists "resenas: escribir la mia" on public.resenas;
create policy "resenas: escribir la mia" on public.resenas for insert to authenticated with check (perfil_id = auth.uid());
drop policy if exists "resenas: editar la mia" on public.resenas;
create policy "resenas: editar la mia" on public.resenas for update to authenticated using (perfil_id = auth.uid() or public.es_admin()) with check (perfil_id = auth.uid() or public.es_admin());
drop policy if exists "resenas: borrar" on public.resenas;
create policy "resenas: borrar" on public.resenas for delete to authenticated using (perfil_id = auth.uid() or public.es_admin());
grant select on public.resenas to anon, authenticated;
grant insert, update, delete on public.resenas to authenticated;

-- >>>>>>>>>> supabase/migrations/20261217010000_precios_clases.sql
-- Precios de las clases (se muestran en la página Clases; el admin los edita en Panel → Clases).
create table if not exists public.precios_clases (
  id uuid primary key default gen_random_uuid(),
  grupo text not null default 'adultos' check (grupo in ('adultos','ninos')),
  nombre text not null check (char_length(nombre) between 1 and 60),
  precio integer not null check (precio >= 0),
  unidad text check (unidad is null or char_length(unidad) <= 40),
  detalle text check (detalle is null or char_length(detalle) <= 120),
  orden int not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.precios_clases enable row level security;
drop policy if exists "precios_clases: lectura" on public.precios_clases;
create policy "precios_clases: lectura" on public.precios_clases for select using (activo or public.es_admin());
drop policy if exists "precios_clases: admin" on public.precios_clases;
create policy "precios_clases: admin" on public.precios_clases for all to authenticated using (public.es_admin()) with check (public.es_admin());
grant select on public.precios_clases to anon, authenticated;
grant insert, update, delete on public.precios_clases to authenticated;

insert into public.precios_clases (grupo, nombre, precio, unidad, detalle, orden)
select * from (values
  ('adultos','Individual',15000,'por clase',null,1),
  ('adultos','2 personas',12000,'c/u por clase',null,2),
  ('adultos','3 personas',8000,'c/u por clase',null,3),
  ('ninos','Clase',7500,'por clase',null,4),
  ('ninos','Pack mensual',50000,'por mes','8 clases en el mes garantizadas',5)
) v(grupo, nombre, precio, unidad, detalle, orden)
where not exists (select 1 from public.precios_clases);

-- >>>>>>>>>> supabase/migrations/20261217020000_mover_mi_reserva.sql
-- El jugador cambia el día u horario de su turno (misma duración; la seña pagada pasa al nuevo horario).
-- Se puede con la misma anticipación que para cancelar (config_club.horas_cancelacion, hoy 24 h).
create or replace function public.mover_mi_reserva(p_id uuid, p_inicio timestamptz) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r reservas; c config_club; v_fin timestamptz; hora_local time; antes text;
begin
  select * into r from reservas where id = p_id for update;
  select * into c from config_club where id = 1;
  if r is null or r.perfil_id is distinct from auth.uid() then raise exception 'Reserva no encontrada'; end if;
  if r.tipo <> 'turno' then raise exception 'Las clases se cambian hablando con el profe.'; end if;
  if r.estado <> 'confirmada' then raise exception 'La reserva no está confirmada'; end if;
  if r.inicio - now() < make_interval(hours => c.horas_cancelacion) then
    raise exception 'Solo se puede cambiar con % h de anticipación. Escribile al club.', c.horas_cancelacion;
  end if;
  if p_inicio < now() + interval '1 hour' then raise exception 'Elegí un horario que no haya pasado.'; end if;
  if p_inicio > now() + interval '30 days' then raise exception 'Podés pasarlo hasta 30 días para adelante.'; end if;
  hora_local := (p_inicio at time zone 'America/Argentina/Buenos_Aires')::time;
  if extract(minute from hora_local)::int % c.paso_min <> 0
     or (hora_local < c.primer_inicio and hora_local > c.ultimo_inicio) then
    raise exception 'Horario fuera del rango del club';
  end if;
  v_fin := p_inicio + make_interval(mins => r.duracion_min);
  if exists (select 1 from bloqueos where tstzrange(inicio, fin) && tstzrange(p_inicio, v_fin)) or public.choca_con_fijo(p_inicio, v_fin) then
    raise exception 'Ese horario está ocupado. Elegí otro.';
  end if;
  antes := to_char(r.inicio at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI');
  begin
    update reservas set inicio = p_inicio, fin = v_fin where id = p_id returning * into r;
  exception when exclusion_violation then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.';
  end;
  insert into public.notificaciones (tipo, titulo, detalle, enlace)
  values ('reserva', 'Turno cambiado', r.nombre || ' · ' || antes || ' → ' || to_char(p_inicio at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI'), 'admin.html#agenda');
  return r;
end $$;
revoke execute on function public.mover_mi_reserva(uuid, timestamptz) from public, anon;
grant execute on function public.mover_mi_reserva(uuid, timestamptz) to authenticated;

-- >>>>>>>>>> supabase/migrations/20261217030000_push_novedades.sql
-- Avisos push de novedades para jugadores (con permiso): torneos nuevos, horarios liberados, eventos.
-- La misma tabla de los administradores, con dos marcas: admin (avisos de reservas) y novedades (avisos del club).
alter table public.push_suscripciones add column if not exists admin boolean not null default true;
alter table public.push_suscripciones add column if not exists novedades boolean not null default false;
alter table public.push_suscripciones alter column perfil_id drop not null;
create index if not exists push_novedades_idx on public.push_suscripciones (novedades) where novedades;
-- El alta/baja la sigue haciendo la función "push" (service role). Nadie lee la tabla desde la web salvo el admin.

-- >>>>>>>>>> supabase/migrations/20261217040000_perfil_publico.sql
-- Perfil público del jugador (en Ranking → Jugadores). El jugador elige qué se muestra; el celular NUNCA es público.
alter table public.perfiles add column if not exists perfil_publico boolean not null default true;  -- foto, posición, apodo y "sobre mí"
alter table public.perfiles add column if not exists publico_redes boolean not null default false; -- Instagram y Facebook

-- La vista pública suma datos del perfil SOLO si la ficha está asociada a una cuenta y el jugador lo permite.
drop view if exists public.jugadores_publicos;
create view public.jugadores_publicos with (security_invoker = false) as
  select j.id, j.nombre, j.apellido, j.categorias, (j.perfil_id is not null) as tiene_cuenta, j.activo,
         case when p.perfil_publico then p.foto_url end as foto_url,
         case when p.perfil_publico then p.posicion end as posicion,
         case when p.perfil_publico then p.apodo end as apodo,
         case when p.perfil_publico then p.sobre_mi end as sobre_mi,
         case when p.perfil_publico and p.publico_redes then p.instagram end as instagram,
         case when p.perfil_publico and p.publico_redes then p.facebook end as facebook
  from public.jugadores j
  left join public.perfiles p on p.id = j.perfil_id;
grant select on public.jugadores_publicos to anon, authenticated;

-- >>>>>>>>>> supabase/migrations/20261217050000_eventos.sql
-- Próximos eventos (Inicio, debajo de "Libres hoy"): torneos, partidos especiales y juntadas con flyer.
-- Los carga el admin en Panel → Eventos. Los pasados se ocultan solos en la web.
create table if not exists public.eventos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 80),
  subtitulo text check (subtitulo is null or char_length(subtitulo) <= 140),
  fecha date not null,
  fecha_fin date,
  desde smallint check (desde is null or desde between 0 and 1590),   -- minutos del día (null = todo el día)
  hasta smallint check (hasta is null or hasta between 0 and 1590),   -- 1590 = 02:30 (cierre)
  detalle text check (detalle is null or char_length(detalle) <= 1200),
  imagen_url text,
  enlace text check (enlace is null or enlace ~ '^(https://|[a-z0-9-]+\.html)'),
  torneo_id uuid references public.torneos (id) on delete set null,
  orden int not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.eventos enable row level security;
drop policy if exists "eventos: lectura" on public.eventos;
create policy "eventos: lectura" on public.eventos for select using (activo or public.es_admin());
drop policy if exists "eventos: admin" on public.eventos;
create policy "eventos: admin" on public.eventos for all to authenticated using (public.es_admin()) with check (public.es_admin());
grant select on public.eventos to anon, authenticated;
grant insert, update, delete on public.eventos to authenticated;

-- Carga inicial: CPV (sáb 19/12) y Torneo Principiantes Libres (dom 20/12), con los flyers que ya están en la web.
insert into public.eventos (titulo, subtitulo, fecha, desde, hasta, detalle, imagen_url, orden)
select 'CPV en Rincón Pádel', 'Tu Bazar en Línea vs Veremos que sale · Suma 12 y Suma 11', '2026-12-19', 1230, 1590,
       (select detalle from public.bloqueos where inicio = '2026-12-19 20:30-03' and etiqueta like 'CPV%' limit 1),
       '/assets/eventos/cpv-2026-12-19-v2.webp', 1
where not exists (select 1 from public.eventos where fecha = '2026-12-19' and titulo like 'CPV%');

insert into public.eventos (titulo, subtitulo, fecha, desde, hasta, imagen_url, enlace, torneo_id, orden)
select 'Torneo Principiantes Libres', '8ª Caballeros · Inscripción $25.000 por jugador', '2026-12-20', null, null,
       coalesce((select imagen_url from public.bloqueos where inicio = '2026-12-20 08:00-03' and etiqueta = 'Torneo Principiantes Libres' limit 1), t.afiche_url),
       case when t.slug is not null then 'torneo.html?t=' || t.slug end, t.id, 2
from (select null::int as x) uno
left join public.torneos t on t.slug = 'torneo-principiantes-libres-diciembre-2026-12-20'
where not exists (select 1 from public.eventos where fecha = '2026-12-20' and titulo = 'Torneo Principiantes Libres');

-- >>>>>>>>>> supabase/migrations/20261217060000_jugadores_con_cuentas.sql
-- Ranking → Jugadores muestra a TODOS los jugadores registrados (cuentas de la web), aunque no hayan jugado torneos.
-- Se suman las cuentas que todavía no tienen ficha de jugador (ni asociada ni con el mismo nombre y apellido).
-- Nunca se muestran celular ni email. Foto, posición, apodo y "sobre mí" solo si el jugador lo permite.
drop view if exists public.jugadores_publicos;
create view public.jugadores_publicos with (security_invoker = false) as
  select j.id, j.nombre, j.apellido, j.categorias, (j.perfil_id is not null) as tiene_cuenta, j.activo,
         case when p.perfil_publico then p.foto_url end as foto_url,
         case when p.perfil_publico then p.posicion end as posicion,
         case when p.perfil_publico then p.apodo end as apodo,
         case when p.perfil_publico then p.sobre_mi end as sobre_mi,
         case when p.perfil_publico and p.publico_redes then p.instagram end as instagram,
         case when p.perfil_publico and p.publico_redes then p.facebook end as facebook
  from public.jugadores j
  left join public.perfiles p on p.id = j.perfil_id
  union all
  select p.id, btrim(p.nombre), btrim(p.apellido),
         case when p.categoria ~ '^[0-9]+[CD]$' then array[p.categoria] else '{}'::text[] end,
         true, true,
         case when p.perfil_publico then p.foto_url end,
         case when p.perfil_publico then p.posicion end,
         case when p.perfil_publico then p.apodo end,
         case when p.perfil_publico then p.sobre_mi end,
         case when p.perfil_publico and p.publico_redes then p.instagram end,
         case when p.perfil_publico and p.publico_redes then p.facebook end
  from public.perfiles p
  where coalesce(btrim(p.nombre), '') <> '' and coalesce(btrim(p.apellido), '') <> ''
    and not exists (select 1 from public.jugadores j where j.perfil_id = p.id or j.solicitud_perfil_id = p.id)
    and not exists (select 1 from public.jugadores j where public.clave_jugador(j.nombre || ' ' || j.apellido) = public.clave_jugador(p.nombre || ' ' || p.apellido));
grant select on public.jugadores_publicos to anon, authenticated;

-- >>>>>>>>>> supabase/migrations/20261217070000_apellido_primero.sql
-- En toda la web los nombres van "Apellido Nombre".
-- 1) Fichas cargadas al revés (el apellido quedó como nombre): se dan vuelta.
update public.jugadores set nombre = apellido, apellido = nombre
 where (public.clave_jugador(nombre), public.clave_jugador(apellido)) in
       (('rothar', 'ivan'), ('poque', 'martin'), ('declercq', 'mauro'), ('flor', 'fabian'));

-- 2) Inscripciones: el texto de cada jugador pasa a ser el de su ficha ("Apellido Nombre").
--    La ficha se reconoce igual (la clave no depende del orden de las palabras).
create or replace function public.vincular_inscripcion() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if new.jugador1_id is null or (tg_op = 'UPDATE' and new.jugador1 is distinct from old.jugador1) then
    new.jugador1_id := public.ficha_jugador(new.jugador1, new.categoria, new.celular1);
  end if;
  if new.jugador2_id is null or (tg_op = 'UPDATE' and new.jugador2 is distinct from old.jugador2) then
    new.jugador2_id := public.ficha_jugador(new.jugador2, new.categoria, new.celular2);
  end if;
  select nullif(btrim(apellido || ' ' || nombre), '') into v from jugadores where id = new.jugador1_id;
  if v is not null then new.jugador1 := v; end if;
  select nullif(btrim(apellido || ' ' || nombre), '') into v from jugadores where id = new.jugador2_id;
  if v is not null then new.jugador2 := v; end if;
  return new;
end $$;

update public.inscripciones i set jugador1 = btrim(j.apellido || ' ' || j.nombre)
  from public.jugadores j where j.id = i.jugador1_id and btrim(j.apellido || ' ' || j.nombre) <> '' and i.jugador1 is distinct from btrim(j.apellido || ' ' || j.nombre);
update public.inscripciones i set jugador2 = btrim(j.apellido || ' ' || j.nombre)
  from public.jugadores j where j.id = i.jugador2_id and btrim(j.apellido || ' ' || j.nombre) <> '' and i.jugador2 is distinct from btrim(j.apellido || ' ' || j.nombre);

-- 3) Reservas hechas con cuenta: el nombre pasa a "Apellido Nombre" según el perfil.
update public.reservas r set nombre = btrim(p.apellido || ' ' || p.nombre)
  from public.perfiles p
 where p.id = r.perfil_id and coalesce(btrim(p.apellido), '') <> '' and coalesce(btrim(p.nombre), '') <> ''
   and public.clave_jugador(r.nombre) = public.clave_jugador(p.nombre || ' ' || p.apellido)
   and r.nombre is distinct from btrim(p.apellido || ' ' || p.nombre);

-- >>>>>>>>>> supabase/herramientas/perfiles-usuarios-existentes.sql
-- ============================================================
-- RINCÓN PÁDEL — Crear el perfil de los usuarios que ya existían en el proyecto viejo
-- Correr UNA vez, después de las 4 migraciones. Se puede repetir sin problema.
-- (El celular queda vacío: cada uno lo completa en "Mi cuenta".)
-- ============================================================
insert into public.perfiles (id, nombre, apellido, email)
select u.id,
       coalesce(u.raw_user_meta_data ->> 'nombre', u.raw_user_meta_data ->> 'name', ''),
       coalesce(u.raw_user_meta_data ->> 'apellido', ''),
       u.email
from auth.users u
on conflict (id) do nothing;

select count(*) as perfiles from public.perfiles;

