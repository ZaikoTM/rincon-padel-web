-- =====================================================================
-- "Quiero jugar" / "Falta uno" con la cuenta del jugador.
-- Antes cada aviso se borraba con un código: si se perdía, no se podía borrar.
-- Ahora para publicar hay que ingresar y cada uno borra los suyos desde cualquier dispositivo.
-- Los avisos publicados antes, sin cuenta, se siguen borrando con su código hasta que vencen.
-- Se puede correr más de una vez.
-- =====================================================================

alter table public.disponibles add column if not exists perfil_id uuid references public.perfiles (id) on delete cascade;
alter table public.disponibles alter column codigo_hash drop not null;
create index if not exists disponibles_perfil_idx on public.disponibles (perfil_id, fecha);
-- La vista pública (disponibles_publicos) NO muestra perfil_id.

create or replace function public.publicar_disponible(
  p_nombre text, p_fecha date, p_desde int, p_hasta int, p_categoria text,
  p_posicion text, p_celular text, p_busca text default 'pareja', p_nota text default null, p_dispositivo text default null,
  p_faltan int default null, p_con_turno boolean default false
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_perfil uuid := auth.uid();
  v_id uuid;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_falta boolean := coalesce(p_busca, '') = 'falta';
begin
  if v_perfil is null or not exists (select 1 from public.perfiles where id = v_perfil) then
    raise exception 'Ingresá con tu cuenta para publicar el aviso.';
  end if;
  p_nombre := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  p_nota := nullif(btrim(coalesce(p_nota, '')), '');
  if char_length(p_nombre) < 2 or char_length(p_nombre) > 60 then raise exception 'Poné tu nombre (2 a 60 letras).'; end if;
  if p_nombre ~* '(https?://|www\.)' or coalesce(p_nota, '') ~* '(https?://|www\.)' then raise exception 'No se pueden poner links.'; end if;
  if p_fecha is null or p_fecha < v_hoy or p_fecha > v_hoy + 14 then raise exception 'Elegí un día entre hoy y las próximas 2 semanas.'; end if;
  if p_desde is null or p_hasta is null or p_desde < 480 or p_hasta > 1590 or p_hasta - p_desde < 60 then
    raise exception 'El rango horario tiene que ser de al menos 1 hora, entre las 08:00 y el cierre.';
  end if;
  if public.disponible_fin(p_fecha, p_hasta::smallint) <= now() then raise exception 'Ese horario ya pasó.'; end if;
  if p_posicion is null or p_posicion not in ('drive', 'reves', 'cualquiera') then raise exception 'Elegí tu posición.'; end if;
  if coalesce(p_busca, 'pareja') not in ('pareja', 'rivales', 'completar', 'falta') then raise exception 'Opción inválida.'; end if;
  if v_falta and (p_faltan is null or p_faltan not between 1 and 3) then raise exception '¿Cuántos jugadores les faltan? (1 a 3)'; end if;
  if p_celular is null or p_celular !~ '^549[0-9]{10}$' then raise exception 'Revisá el WhatsApp (código de área + número).'; end if;
  if char_length(coalesce(p_categoria, '')) not between 1 and 20 then raise exception 'Elegí tu categoría.'; end if;
  if char_length(coalesce(p_nota, '')) > 140 then raise exception 'La nota puede tener hasta 140 letras.'; end if;

  -- Anti-spam: por cuenta.
  if (select count(*) from public.disponibles where perfil_id = v_perfil and creado_en > now() - interval '1 hour') >= 3
     or (select count(*) from public.disponibles where perfil_id = v_perfil and creado_en > now() - interval '1 day') >= 8 then
    raise exception 'Publicaste muchos avisos seguidos. Probá más tarde.';
  end if;
  if (select count(*) from public.disponibles
       where (perfil_id = v_perfil or celular = p_celular) and not oculto and public.disponible_fin(fecha, hasta) > now()) >= 4 then
    raise exception 'Ya tenés 4 avisos activos. Borrá alguno para publicar otro.';
  end if;
  if exists (select 1 from public.disponibles
              where (perfil_id = v_perfil or celular = p_celular) and fecha = p_fecha and desde < p_hasta and p_desde < hasta and not oculto) then
    raise exception 'Ya tenés un aviso ese día en ese horario.';
  end if;

  insert into public.disponibles (perfil_id, nombre, fecha, desde, hasta, categoria, posicion, celular, busca, nota, faltan, con_turno)
  values (v_perfil, p_nombre, p_fecha, p_desde, p_hasta, p_categoria, p_posicion, p_celular, coalesce(p_busca, 'pareja'), p_nota,
          case when v_falta then p_faltan end, v_falta and coalesce(p_con_turno, false))
  returning id into v_id;
  return json_build_object('id', v_id);
end $$;
revoke all on function public.publicar_disponible(text, date, int, int, text, text, text, text, text, text, int, boolean) from public;
grant execute on function public.publicar_disponible(text, date, int, int, text, text, text, text, text, text, int, boolean) to anon, authenticated;

-- Mis avisos vigentes (también los que ocultó el club, para que el jugador sepa qué pasó).
create or replace function public.mis_disponibles()
returns table (id uuid, nombre text, fecha date, desde smallint, hasta smallint, categoria text, posicion text,
               busca text, nota text, faltan smallint, con_turno boolean, oculto boolean)
language sql stable security definer set search_path = public as $$
  select d.id, d.nombre, d.fecha, d.desde, d.hasta, d.categoria, d.posicion, d.busca, d.nota, d.faltan, d.con_turno, d.oculto
    from public.disponibles d
   where d.perfil_id = auth.uid() and public.disponible_fin(d.fecha, d.hasta) > now()
   order by d.fecha, d.desde
$$;

-- Borrar un aviso mío.
create or replace function public.borrar_mi_disponible(p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  delete from public.disponibles where id = p_id and perfil_id = auth.uid();
  if not found then raise exception 'Ese aviso ya no está o no es de tu cuenta.'; end if;
  return true;
end $$;

-- "Conseguimos uno" / "¡Ya somos 4!" en un aviso mío.
create or replace function public.actualizar_mi_falta_uno(p_id uuid, p_faltan int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_faltan is null or p_faltan < 0 or p_faltan > 3 then raise exception 'Cantidad inválida.'; end if;
  if p_faltan = 0 then
    delete from public.disponibles where id = p_id and busca = 'falta' and perfil_id = auth.uid();
  else
    update public.disponibles set faltan = p_faltan where id = p_id and busca = 'falta' and perfil_id = auth.uid();
  end if;
  if not found then raise exception 'Ese aviso ya no está o no es de tu cuenta.'; end if;
  return true;
end $$;

revoke all on function public.mis_disponibles() from public, anon;
revoke all on function public.borrar_mi_disponible(uuid) from public, anon;
revoke all on function public.actualizar_mi_falta_uno(uuid, int) from public, anon;
grant execute on function public.mis_disponibles() to authenticated;
grant execute on function public.borrar_mi_disponible(uuid) to authenticated;
grant execute on function public.actualizar_mi_falta_uno(uuid, int) to authenticated;
