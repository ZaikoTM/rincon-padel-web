-- ============================================================
-- RINCÓN PÁDEL — rp-v36: lista de espera (turnos y torneos), "Falta uno"
-- y seña de inscripción opcional por torneo.
-- Se puede correr más de una vez. No cambia ningún torneo existente
-- (la seña arranca apagada en todos).
-- ============================================================

-- ============================================================
-- 1) LISTA DE ESPERA DE TURNOS (sobre alertas_turno: "Avisame si se libera")
--    Cuando se libera un horario (cancelación, vencimiento, turno fijo que no
--    viene, bloqueo quitado), la base lo detecta sola, marca la alerta y deja
--    el aviso para el admin. La función "push" manda la notificación al
--    celular del jugador (si la activó) y a los admins.
-- ============================================================
alter table public.alertas_turno
  add column if not exists push_endpoint text check (push_endpoint is null or length(push_endpoint) < 1000),
  add column if not exists liberada_en timestamptz,
  add column if not exists hora_libre int,
  add column if not exists push_enviado boolean not null default true;

-- El público solo puede crear alertas "limpias" (sin marcar como liberadas).
drop policy if exists alertas_crear on public.alertas_turno;
create policy alertas_crear on public.alertas_turno for insert to anon, authenticated
  with check (estado = 'activa' and fecha >= (now() at time zone 'America/Argentina/Buenos_Aires')::date - 1
              and liberada_en is null and hora_libre is null
              and (perfil_id is null or perfil_id = auth.uid()));

-- ¿Está libre la cancha en ese rango? (reservas activas, bloqueos y turnos/clases fijas)
create or replace function public.horario_libre(p_inicio timestamptz, p_fin timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select p_inicio > now()
     and not exists (
       select 1 from reservas r
        where tstzrange(r.inicio, r.fin) && tstzrange(p_inicio, p_fin)
          and (r.estado in ('confirmada', 'jugada')
               or (r.estado = 'pendiente_pago' and (r.vence_retencion is null or r.vence_retencion > now()))))
     and not exists (select 1 from bloqueos b where tstzrange(b.inicio, b.fin) && tstzrange(p_inicio, p_fin))
     and not public.choca_con_fijo(p_inicio, p_fin);
$$;
revoke execute on function public.horario_libre(timestamptz, timestamptz) from public, anon, authenticated;

-- Revisa TODAS las alertas activas de hoy en adelante. Devuelve cuántas se liberaron recién.
create or replace function public.revisar_lista_espera() returns int
language plpgsql security definer set search_path = public as $$
declare
  a alertas_turno;
  s int; v_hora int; ini timestamptz; v_n int := 0;
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  for a in select * from alertas_turno where estado = 'activa' and fecha >= hoy - 1 order by creado_en loop
    v_hora := null;
    s := a.desde_min + ((30 - a.desde_min % 30) % 30);
    while s + a.duracion_min <= a.hasta_min loop
      ini := (a.fecha::timestamp + make_interval(mins => s)) at time zone 'America/Argentina/Buenos_Aires';
      if public.horario_libre(ini, ini + make_interval(mins => a.duracion_min)) then v_hora := s; exit; end if;
      s := s + 30;
    end loop;

    if v_hora is null then
      -- Se volvió a ocupar: queda lista para avisar de nuevo si se libera otra vez.
      if a.liberada_en is not null then
        update alertas_turno set liberada_en = null, hora_libre = null, push_enviado = true where id = a.id;
      end if;
    elsif a.liberada_en is null then
      update alertas_turno set liberada_en = now(), hora_libre = v_hora, push_enviado = false where id = a.id;
      insert into notificaciones (tipo, titulo, detalle, enlace) values (
        'alerta', '🔔 Se liberó un horario',
        a.nombre || ' esperaba el ' || to_char(a.fecha, 'DD/MM') || ': libre a las ' ||
          lpad(((v_hora / 60) % 24)::text, 2, '0') || ':' || lpad((v_hora % 60)::text, 2, '0') || '. Avisale por WhatsApp.',
        'admin.html#consultas');
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;
revoke execute on function public.revisar_lista_espera() from public, anon, authenticated;

-- Para la función "push": primero libera las retenciones vencidas y revisa.
create or replace function public.revisar_lista_espera_completa() returns int
language plpgsql security definer set search_path = public as $$
begin
  update reservas set estado = 'expirada' where estado = 'pendiente_pago' and vence_retencion < now();
  return public.revisar_lista_espera();
end $$;
revoke execute on function public.revisar_lista_espera_completa() from public, anon, authenticated;
grant execute on function public.revisar_lista_espera_completa() to service_role;

-- Disparador (una vez por operación): nunca hace fallar la operación original.
create or replace function public.tg_revisar_lista_espera() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if exists (select 1 from alertas_turno where estado = 'activa') then
      perform public.revisar_lista_espera();
    end if;
  exception when others then
    raise warning 'lista de espera: %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists revisar_lista_espera on public.reservas;
create trigger revisar_lista_espera after insert or update or delete on public.reservas
  for each statement execute function public.tg_revisar_lista_espera();
drop trigger if exists revisar_lista_espera on public.bloqueos;
create trigger revisar_lista_espera after insert or update or delete on public.bloqueos
  for each statement execute function public.tg_revisar_lista_espera();
drop trigger if exists revisar_lista_espera on public.turnos_fijos;
create trigger revisar_lista_espera after insert or update or delete on public.turnos_fijos
  for each statement execute function public.tg_revisar_lista_espera();
-- Al crear una alerta, si ya hay lugar se marca enseguida.
drop trigger if exists revisar_lista_espera on public.alertas_turno;
create trigger revisar_lista_espera after insert on public.alertas_turno
  for each statement execute function public.tg_revisar_lista_espera();


-- ============================================================
-- 2) SEÑA DE INSCRIPCIÓN (opcional por torneo, apagada por defecto)
--    sena_modo: null = sin seña · 'fijo' = $ por jugador · 'porcentaje' = % de la
--    inscripción · 'completa' = la inscripción entera. Cobro manual (planilla).
--    Baja ANTES del cierre: se devuelve todo. Baja DESPUÉS del cierre: la seña
--    queda para el club (y entra en la recaudación de la planilla).
-- ============================================================
alter table public.torneos
  add column if not exists sena_modo text check (sena_modo is null or sena_modo in ('fijo', 'porcentaje', 'completa')),
  add column if not exists sena_valor numeric(12, 2) not null default 0 check (sena_valor >= 0);

create or replace function public.sena_por_jugador(t public.torneos) returns numeric
language sql immutable as $$
  select case t.sena_modo
    when 'fijo' then least(t.sena_valor, coalesce(t.precio_inscripcion, 0))
    when 'porcentaje' then round(coalesce(t.precio_inscripcion, 0) * least(t.sena_valor, 100) / 100.0)
    when 'completa' then coalesce(t.precio_inscripcion, 0)
    else 0 end
$$;

-- Bajas: queda registro de lo que se cobró, la seña retenida y lo que hay que devolver
-- (al borrar una inscripción, sus pagos de la planilla se borran con ella).
create table if not exists public.inscripcion_bajas (
  id uuid primary key default gen_random_uuid(),
  torneo_id uuid not null,               -- sin FK a propósito (no traba el borrado del torneo)
  inscripcion_id uuid,
  categoria text not null,
  jugador1 text not null,
  jugador2 text not null,
  celular1 text,
  celular2 text,
  tardia boolean not null default false, -- se dio de baja después del cierre de inscripción
  cobrado numeric(12, 2) not null default 0,
  sena_retenida numeric(12, 2) not null default 0,
  a_devolver numeric(12, 2) not null default 0,
  devuelto boolean not null default false,
  nota text not null default '',
  baja_en timestamptz not null default now()
);
create index if not exists inscripcion_bajas_torneo_idx on public.inscripcion_bajas (torneo_id);
alter table public.inscripcion_bajas enable row level security;
drop policy if exists inscripcion_bajas_admin on public.inscripcion_bajas;
create policy inscripcion_bajas_admin on public.inscripcion_bajas
  for all using (public.es_admin()) with check (public.es_admin());
revoke all on public.inscripcion_bajas from anon;
grant select, insert, update, delete on public.inscripcion_bajas to authenticated;

create or replace function public.registrar_baja_inscripcion() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t torneos; v_sena numeric; v_tardia boolean; c1 numeric := 0; c2 numeric := 0; r1 numeric := 0; r2 numeric := 0;
begin
  select * into t from torneos where id = old.torneo_id;
  if t is null then return old; end if;                 -- se está borrando el torneo entero
  select coalesce(sum(monto_transferencia + monto_efectivo) filter (where jugador = 1), 0),
         coalesce(sum(monto_transferencia + monto_efectivo) filter (where jugador = 2), 0)
    into c1, c2 from inscripcion_pagos where inscripcion_id = old.id;
  v_sena := public.sena_por_jugador(t);
  v_tardia := t.cierre_inscripcion is not null and now() > t.cierre_inscripcion;
  if t.sena_modo is null and c1 + c2 = 0 then return old; end if;
  if t.sena_modo is not null and v_tardia then
    r1 := least(c1, v_sena); r2 := least(c2, v_sena);
  end if;
  insert into inscripcion_bajas (torneo_id, inscripcion_id, categoria, jugador1, jugador2, celular1, celular2,
                                 tardia, cobrado, sena_retenida, a_devolver)
  values (old.torneo_id, old.id, old.categoria, old.jugador1, old.jugador2, old.celular1, old.celular2,
          v_tardia, c1 + c2, r1 + r2, (c1 + c2) - (r1 + r2));
  return old;
exception when undefined_table then
  return old;                                            -- todavía no existe la planilla
end $$;
drop trigger if exists registrar_baja on public.inscripciones;
create trigger registrar_baja before delete on public.inscripciones
  for each row execute function public.registrar_baja_inscripcion();


-- ============================================================
-- 3) LISTA DE ESPERA DE TORNEOS
--    Si una categoría tiene el cupo lleno, la pareja se anota en espera.
--    Cuando se libera un lugar (baja o más cupo) y la inscripción sigue abierta,
--    la primera pareja de la lista ENTRA SOLA como inscripta (pendiente de pago,
--    igual que cualquier inscripción) y se avisa al jugador y al admin.
-- ============================================================
create table if not exists public.espera_torneo (
  id uuid primary key default gen_random_uuid(),
  torneo_id uuid not null references public.torneos (id) on delete cascade,
  categoria text not null,
  jugador1 text not null check (char_length(jugador1) between 3 and 80),
  celular1 text not null check (celular1 ~ '^549[0-9]{10}$'),
  jugador2 text not null check (char_length(jugador2) between 3 and 80),
  celular2 text check (celular2 is null or celular2 ~ '^549[0-9]{10}$'),
  disponibilidad text not null default '' check (char_length(disponibilidad) <= 300),
  perfil_id uuid references public.perfiles (id) on delete set null,
  push_endpoint text check (push_endpoint is null or length(push_endpoint) < 1000),
  estado text not null default 'esperando' check (estado in ('esperando', 'inscripta', 'cancelada')),
  inscripcion_id uuid references public.inscripciones (id) on delete set null,
  entro_en timestamptz,
  push_enviado boolean not null default true,
  creado_en timestamptz not null default now()
);
create index if not exists espera_torneo_idx on public.espera_torneo (torneo_id, categoria, creado_en) where estado = 'esperando';
alter table public.espera_torneo enable row level security;
drop policy if exists espera_torneo_admin on public.espera_torneo;
create policy espera_torneo_admin on public.espera_torneo for all using (public.es_admin()) with check (public.es_admin());
drop policy if exists espera_torneo_mia on public.espera_torneo;
create policy espera_torneo_mia on public.espera_torneo for select using (perfil_id = auth.uid());
revoke all on public.espera_torneo from anon;

-- Vista pública: solo nombres y puesto (sin celulares).
create or replace view public.espera_torneo_publica with (security_invoker = false) as
  select id, torneo_id, categoria, jugador1, jugador2, creado_en,
         row_number() over (partition by torneo_id, categoria order by creado_en) as puesto
    from public.espera_torneo where estado = 'esperando';
grant select on public.espera_torneo_publica to anon, authenticated;

-- Anotarse en la lista de espera (solo si el cupo está lleno). Devuelve { id, puesto }.
create or replace function public.anotar_espera_torneo(
  p_torneo uuid, p_categoria text, p_jugador1 text, p_celular1 text, p_jugador2 text, p_celular2 text,
  p_disponibilidad text default '', p_push_endpoint text default null
) returns json language plpgsql security definer set search_path = public as $$
declare t torneos; v_cant int; v_id uuid; v_puesto int;
begin
  select * into t from torneos where id = p_torneo;
  if t is null then raise exception 'Torneo inexistente'; end if;
  if t.estado <> 'inscripcion' then raise exception 'La inscripción está cerrada'; end if;
  if t.cierre_inscripcion is not null and t.cierre_inscripcion < now() then raise exception 'La inscripción cerró'; end if;
  if not (p_categoria = any (t.categorias)) then raise exception 'Categoría inválida'; end if;
  select count(*) into v_cant from inscripciones where torneo_id = p_torneo and categoria = p_categoria;
  if t.limite_parejas is null or v_cant < t.limite_parejas then
    raise exception 'Todavía hay lugar en %: inscribite directamente.', p_categoria;
  end if;
  p_jugador1 := btrim(regexp_replace(coalesce(p_jugador1, ''), '\s+', ' ', 'g'));
  p_jugador2 := btrim(regexp_replace(coalesce(p_jugador2, ''), '\s+', ' ', 'g'));
  if p_celular1 !~ '^549[0-9]{10}$' then raise exception 'Revisá el celular (código de área + número).'; end if;
  if exists (select 1 from espera_torneo where torneo_id = p_torneo and categoria = p_categoria and estado = 'esperando'
              and (lower(jugador1) in (lower(p_jugador1), lower(p_jugador2)) or lower(jugador2) in (lower(p_jugador1), lower(p_jugador2)))) then
    raise exception 'Esa pareja (o uno de los jugadores) ya está en la lista de espera de %.', p_categoria;
  end if;
  if (select count(*) from espera_torneo where torneo_id = p_torneo and celular1 = p_celular1 and estado = 'esperando') >= 3 then
    raise exception 'Ese celular ya anotó 3 parejas en espera en este torneo.';
  end if;
  insert into espera_torneo (torneo_id, categoria, jugador1, celular1, jugador2, celular2, disponibilidad, perfil_id, push_endpoint)
  values (p_torneo, p_categoria, p_jugador1, p_celular1, p_jugador2, nullif(p_celular2, ''), left(coalesce(p_disponibilidad, ''), 300),
          auth.uid(), nullif(left(coalesce(p_push_endpoint, ''), 999), ''))
  returning id into v_id;
  select count(*) into v_puesto from espera_torneo where torneo_id = p_torneo and categoria = p_categoria and estado = 'esperando'
    and creado_en <= (select creado_en from espera_torneo where id = v_id);
  insert into notificaciones (tipo, titulo, detalle, enlace)
  values ('inscripcion', 'Lista de espera', p_jugador1 || ' y ' || p_jugador2 || ' · ' || p_categoria || ' (puesto ' || v_puesto || ')',
          'admin-torneos.html?id=' || p_torneo);
  return json_build_object('id', v_id, 'puesto', v_puesto);
end $$;
revoke all on function public.anotar_espera_torneo(uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.anotar_espera_torneo(uuid, text, text, text, text, text, text, text) to anon, authenticated;

-- Pasa parejas de la lista a inscriptas mientras haya lugar. Devuelve cuántas entraron.
create or replace function public.completar_cupo_desde_espera(p_torneo uuid, p_categoria text) returns int
language plpgsql security definer set search_path = public as $$
declare t torneos; e espera_torneo; v_cant int; v_id uuid; v_n int := 0;
begin
  select * into t from torneos where id = p_torneo;
  if t is null or t.estado <> 'inscripcion' or t.limite_parejas is null then return 0; end if;
  loop
    select count(*) into v_cant from inscripciones where torneo_id = p_torneo and categoria = p_categoria;
    exit when v_cant >= t.limite_parejas;
    select * into e from espera_torneo where torneo_id = p_torneo and categoria = p_categoria and estado = 'esperando'
      order by creado_en limit 1 for update skip locked;
    exit when e.id is null;
    insert into inscripciones (torneo_id, categoria, jugador1, celular1, jugador2, celular2, disponibilidad, perfil_id)
    values (p_torneo, p_categoria, e.jugador1, e.celular1, e.jugador2, e.celular2, e.disponibilidad, e.perfil_id)
    returning id into v_id;
    update espera_torneo set estado = 'inscripta', inscripcion_id = v_id, entro_en = now(),
      push_enviado = (push_endpoint is null) where id = e.id;
    insert into notificaciones (tipo, titulo, detalle, enlace)
    values ('inscripcion', '✅ Entró de la lista de espera', e.jugador1 || ' y ' || e.jugador2 || ' · ' || p_categoria || '. Avisales por WhatsApp.',
            'admin-torneos.html?id=' || p_torneo);
    v_n := v_n + 1;
    e := null;
  end loop;
  return v_n;
end $$;
revoke execute on function public.completar_cupo_desde_espera(uuid, text) from public, anon, authenticated;

create or replace function public.tg_cupo_liberado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_table_name = 'inscripciones' then
      if tg_op = 'DELETE' then
        perform public.completar_cupo_desde_espera(old.torneo_id, old.categoria);
      elsif new.categoria is distinct from old.categoria then
        perform public.completar_cupo_desde_espera(old.torneo_id, old.categoria);
      end if;
    elsif tg_table_name = 'torneos' then
      -- Más cupo, o se reabrió la inscripción: entra la gente que esperaba.
      if new.limite_parejas is distinct from old.limite_parejas or new.estado is distinct from old.estado then
        perform public.completar_cupo_desde_espera(new.id, c) from unnest(new.categorias) c;
      end if;
    end if;
  exception when others then
    raise warning 'lista de espera torneo: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists cupo_liberado on public.inscripciones;
create trigger cupo_liberado after delete or update of categoria on public.inscripciones
  for each row execute function public.tg_cupo_liberado();
drop trigger if exists cupo_liberado on public.torneos;
create trigger cupo_liberado after update of limite_parejas, estado on public.torneos
  for each row execute function public.tg_cupo_liberado();


-- ============================================================
-- 4) "FALTA UNO": partidos armados a los que les falta 1, 2 o 3 jugadores.
--    Usa la misma sección "Quiero jugar" (busca = 'falta').
-- ============================================================
alter table public.disponibles add column if not exists faltan smallint check (faltan is null or faltan between 1 and 3);
alter table public.disponibles add column if not exists con_turno boolean not null default false;
alter table public.disponibles drop constraint if exists disponibles_busca_check;
alter table public.disponibles add constraint disponibles_busca_check check (busca in ('pareja', 'rivales', 'completar', 'falta'));

create or replace view public.disponibles_publicos with (security_invoker = false) as
  select id, nombre, fecha, desde, hasta, categoria, posicion, celular, busca, nota, creado_en, faltan, con_turno
    from public.disponibles
   where not oculto and public.disponible_fin(fecha, hasta) > now();
grant select on public.disponibles_publicos to anon, authenticated;

drop function if exists public.publicar_disponible(text, date, int, int, text, text, text, text, text, text);
create or replace function public.publicar_disponible(
  p_nombre text, p_fecha date, p_desde int, p_hasta int, p_categoria text,
  p_posicion text, p_celular text, p_busca text default 'pareja', p_nota text default null, p_dispositivo text default null,
  p_faltan int default null, p_con_turno boolean default false
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_ip text;
  v_huella text;
  v_codigo text;
  v_id uuid;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_falta boolean := coalesce(p_busca, '') = 'falta';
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
  if coalesce(p_busca, 'pareja') not in ('pareja', 'rivales', 'completar', 'falta') then raise exception 'Opción inválida.'; end if;
  if v_falta and (p_faltan is null or p_faltan not between 1 and 3) then raise exception '¿Cuántos jugadores les faltan? (1 a 3)'; end if;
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
  insert into public.disponibles (nombre, fecha, desde, hasta, categoria, posicion, celular, busca, nota, codigo_hash, huella, faltan, con_turno)
  values (p_nombre, p_fecha, p_desde, p_hasta, p_categoria, p_posicion, p_celular, coalesce(p_busca, 'pareja'), p_nota, md5(v_codigo), v_huella,
          case when v_falta then p_faltan end, v_falta and coalesce(p_con_turno, false))
  returning id into v_id;
  return json_build_object('id', v_id, 'codigo', v_codigo);
end $$;
revoke all on function public.publicar_disponible(text, date, int, int, text, text, text, text, text, text, int, boolean) from public;
grant execute on function public.publicar_disponible(text, date, int, int, text, text, text, text, text, text, int, boolean) to anon, authenticated;

-- "Ya somos 4": el que publicó un Falta uno puede bajar cuántos faltan (o cerrarlo) con su código.
create or replace function public.actualizar_falta_uno(p_id uuid, p_codigo text, p_faltan int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_faltan is null or p_faltan < 0 or p_faltan > 3 then raise exception 'Cantidad inválida.'; end if;
  if p_faltan = 0 then
    delete from public.disponibles where id = p_id and busca = 'falta' and codigo_hash = md5(upper(btrim(coalesce(p_codigo, ''))));
  else
    update public.disponibles set faltan = p_faltan
     where id = p_id and busca = 'falta' and codigo_hash = md5(upper(btrim(coalesce(p_codigo, ''))));
  end if;
  if not found then raise exception 'El código no coincide con ese aviso.'; end if;
  return true;
end $$;
revoke all on function public.actualizar_falta_uno(uuid, text, int) from public;
grant execute on function public.actualizar_falta_uno(uuid, text, int) to anon, authenticated;

notify pgrst, 'reload schema';
