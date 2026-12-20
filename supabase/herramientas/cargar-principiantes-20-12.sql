-- ============================================================
-- RINCÓN PÁDEL — Torneo Principiantes Libres - Diciembre (dom 20/12, 8C) — VERSIÓN DEFINITIVA
-- (una pareja se dio de baja: 4 zonas de 3, 12 partidos de zona + cuartos, semis y final)
-- Partidos de 30 min, de 09:00 a 18:30. Rehace zonas, partidos y llave de 8C desde cero.
-- Requiere la migración 20261220000000_llave_a_mano.sql (la incluye abajo por las dudas).
-- Se puede correr más de una vez. Si algo no coincide, frena y no cambia nada.
-- ============================================================
begin;

alter table public.partidos
  add column if not exists origen1 text, add column if not exists origen2 text,
  add column if not exists etiqueta1 text, add column if not exists etiqueta2 text,
  add column if not exists nombre_partido text;

-- Busca UNA pareja de 8C del torneo por partes del nombre (sin tildes, sin mayúsculas).
create or replace function pg_temp.rp_pareja(p_t uuid, p_patrones text[]) returns uuid language plpgsql as $f$
declare v uuid; n int;
begin
  select count(distinct i.id), min(i.id::text)::uuid into n, v
  from public.inscripciones i
  where i.torneo_id = p_t and i.categoria = '8C'
    and exists (select 1 from unnest(p_patrones) pat
                where translate(lower(i.jugador1 || ' / ' || i.jugador2), 'áéíóúüñ', 'aeiouun') like pat);
  if n <> 1 then raise exception 'No encontré una sola pareja para % (encontré %)', p_patrones, n; end if;
  return v;
end $f$;

-- Deja una zona con sus 3 parejas (todos contra todos) y devuelve su id.
create or replace function pg_temp.rp_zona(p_t uuid, p_nombre text, p_parejas uuid[]) returns uuid language plpgsql as $f$
declare v uuid;
begin
  select id into v from public.zonas where torneo_id = p_t and categoria = '8C' and nombre = p_nombre;
  if v is null then
    insert into public.zonas (torneo_id, categoria, nombre, parejas, formato) values (p_t, '8C', p_nombre, p_parejas, 'todos') returning id into v;
  else
    update public.zonas set parejas = p_parejas, formato = 'todos', posiciones = null, clasifican = null where id = v;
  end if;
  return v;
end $f$;

-- Partido de zona a una hora (30 min).
create or replace function pg_temp.rp_partido(p_t uuid, p_zona uuid, a uuid, b uuid, p_hora text) returns void language plpgsql as $f$
begin
  insert into public.partidos (torneo_id, categoria, fase, zona_id, pareja1, pareja2, estado, inicio, fin)
  values (p_t, '8C', 'zona', p_zona, a, b, 'programado',
          ('2026-12-20 ' || p_hora || ':00-03')::timestamptz, ('2026-12-20 ' || p_hora || ':00-03')::timestamptz + interval '30 minutes');
end $f$;

do $$
declare
  v_t uuid := '4c42a2f3-7fd7-4cb0-b506-61db63c37464';
  pinero uuid; kinen uuid; flor uuid;
  fernandez uuid; alzugaray uuid; ferro uuid;
  cassaretto uuid; segovia uuid; diaz uuid;
  poque uuid; quindt uuid; ullua uuid;
  za uuid; zb uuid; zc uuid; zd uuid; n int;
begin
  if not exists (select 1 from public.torneos where id = v_t) then raise exception 'No encontré el torneo'; end if;
  if exists (select 1 from public.partidos where torneo_id = v_t and categoria = '8C' and sets is not null and jsonb_array_length(sets) > 0) then
    raise exception 'Ya hay resultados cargados en 8C: no toco nada';
  end if;

  pinero     := pg_temp.rp_pareja(v_t, array['%pinero%']);
  kinen      := pg_temp.rp_pareja(v_t, array['%kinen%']);
  flor       := pg_temp.rp_pareja(v_t, array['%declercq%']);
  fernandez  := pg_temp.rp_pareja(v_t, array['%fernandez%fernandez%']);
  alzugaray  := pg_temp.rp_pareja(v_t, array['%alzugaray%']);
  ferro      := pg_temp.rp_pareja(v_t, array['%bargas%']);
  cassaretto := pg_temp.rp_pareja(v_t, array['%lescano%', '%cassaretto%']);
  segovia    := pg_temp.rp_pareja(v_t, array['%segovia%segovia%']);
  diaz       := pg_temp.rp_pareja(v_t, array['%melchiori%']);
  poque      := pg_temp.rp_pareja(v_t, array['%poque%', '%rothar%']);
  quindt     := pg_temp.rp_pareja(v_t, array['%quindt%']);
  ullua      := pg_temp.rp_pareja(v_t, array['%ullua%', '%parada%']);

  update public.torneos set duracion_partido_min = 30 where id = v_t;

  -- Limpia todo lo de 8C y rearma
  delete from public.partidos where torneo_id = v_t and categoria = '8C';
  za := pg_temp.rp_zona(v_t, 'Zona A', array[pinero, kinen, flor]);
  zb := pg_temp.rp_zona(v_t, 'Zona B', array[fernandez, alzugaray, ferro]);
  zc := pg_temp.rp_zona(v_t, 'Zona C', array[cassaretto, segovia, diaz]);
  zd := pg_temp.rp_zona(v_t, 'Zona D', array[poque, quindt, ullua]);
  delete from public.zonas where torneo_id = v_t and categoria = '8C' and id not in (za, zb, zc, zd);

  -- Fase de grupos
  perform pg_temp.rp_partido(v_t, zd, poque, quindt, '09:00');
  perform pg_temp.rp_partido(v_t, zb, fernandez, ferro, '09:30');
  perform pg_temp.rp_partido(v_t, zd, poque, ullua, '10:00');
  perform pg_temp.rp_partido(v_t, zc, segovia, diaz, '10:30');
  perform pg_temp.rp_partido(v_t, zd, quindt, ullua, '11:00');
  perform pg_temp.rp_partido(v_t, zc, cassaretto, diaz, '11:30');
  perform pg_temp.rp_partido(v_t, za, pinero, kinen, '12:00');
  perform pg_temp.rp_partido(v_t, zc, cassaretto, segovia, '12:30');
  perform pg_temp.rp_partido(v_t, za, flor, kinen, '13:00');
  perform pg_temp.rp_partido(v_t, zb, alzugaray, ferro, '13:30');
  perform pg_temp.rp_partido(v_t, za, flor, pinero, '14:00');
  perform pg_temp.rp_partido(v_t, zb, fernandez, alzugaray, '14:30');

  -- Llaves finales (lugares "1º Zona A" que se completan solos al terminar cada zona)
  insert into public.partidos (torneo_id, categoria, fase, llave_id, ronda, ronda_nombre, pos, nombre_partido, siguiente, slot, bye, estado, origen1, origen2, etiqueta1, etiqueta2, inicio, fin) values
    (v_t, '8C', 'llave', 'R0-0', 0, 'Cuartos', 0, 'Cuartos 1', 'R1-0', 1, false, 'programado', 'Zona A#1', 'Zona C#2', '1º Zona A', '2º Zona C', '2026-12-20 15:00:00-03', '2026-12-20 15:30:00-03'),
    (v_t, '8C', 'llave', 'R0-1', 0, 'Cuartos', 1, 'Cuartos 2', 'R1-0', 2, false, 'programado', 'Zona D#1', 'Zona B#2', '1º Zona D', '2º Zona B', '2026-12-20 15:30:00-03', '2026-12-20 16:00:00-03'),
    (v_t, '8C', 'llave', 'R0-2', 0, 'Cuartos', 2, 'Cuartos 3', 'R1-1', 1, false, 'programado', 'Zona C#1', 'Zona A#2', '1º Zona C', '2º Zona A', '2026-12-20 16:00:00-03', '2026-12-20 16:30:00-03'),
    (v_t, '8C', 'llave', 'R0-3', 0, 'Cuartos', 3, 'Cuartos 4', 'R1-1', 2, false, 'programado', 'Zona B#1', 'Zona D#2', '1º Zona B', '2º Zona D', '2026-12-20 16:30:00-03', '2026-12-20 17:00:00-03'),
    (v_t, '8C', 'llave', 'R1-0', 1, 'Semifinal', 0, 'Semifinal 1', 'R2-0', 1, false, 'programado', null, null, 'Ganador Cuartos 1', 'Ganador Cuartos 2', '2026-12-20 17:00:00-03', '2026-12-20 17:30:00-03'),
    (v_t, '8C', 'llave', 'R1-1', 1, 'Semifinal', 1, 'Semifinal 2', 'R2-0', 2, false, 'programado', null, null, 'Ganador Cuartos 3', 'Ganador Cuartos 4', '2026-12-20 17:30:00-03', '2026-12-20 18:00:00-03'),
    (v_t, '8C', 'llave', 'R2-0', 2, 'Final', 0, 'Final', null, null, false, 'programado', null, null, 'Ganador Semifinal 1', 'Ganador Semifinal 2', '2026-12-20 18:00:00-03', '2026-12-20 18:30:00-03')
;

  select count(*) into n from public.partidos where torneo_id = v_t and categoria = '8C' and inicio is not null;
  if n <> 19 then raise exception 'Quedaron % partidos con horario (tienen que ser 19)', n; end if;
end $$;

commit;

-- Control: el cronograma completo del domingo
select to_char(p.inicio at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') as hora,
       coalesce(p.nombre_partido, z.nombre) as etapa,
       coalesce(i1.jugador1 || ' / ' || i1.jugador2, p.etiqueta1, 'A definir') as pareja_1,
       coalesce(i2.jugador1 || ' / ' || i2.jugador2, p.etiqueta2, 'A definir') as pareja_2
from public.partidos p
left join public.zonas z on z.id = p.zona_id
left join public.inscripciones i1 on i1.id = p.pareja1
left join public.inscripciones i2 on i2.id = p.pareja2
where p.torneo_id = '4c42a2f3-7fd7-4cb0-b506-61db63c37464' and p.inicio is not null
order by p.inicio;
