-- Rincón Pádel: pegar TODO esto en Supabase -> SQL Editor -> Run (se puede correr más de una vez).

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
