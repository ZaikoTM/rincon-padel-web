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
