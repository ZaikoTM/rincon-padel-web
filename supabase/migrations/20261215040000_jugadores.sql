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
