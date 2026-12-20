-- ============================================================
-- RINCÓN PÁDEL — Torneo Principiantes Libres - Diciembre (dom 20/12, 8C)
-- Carga los horarios de la llave de clasificación (turnos 1 a 13, 09:00 a 15:30),
-- corrige los cruces de la Zona B (P1: Fernández vs Alzugaray, P2: Flor vs Ferro)
-- y arma la llave final a mano (turnos 14 a 21, 15:30 a 19:30). Partidos de 30 min.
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

-- Pone horario (y el orden de las parejas) a un partido de zona entre a y b.
create or replace function pg_temp.rp_horario(p_t uuid, a uuid, b uuid, p_hora text) returns void language plpgsql as $f$
declare n int;
begin
  update public.partidos set pareja1 = a, pareja2 = b,
    inicio = ('2026-12-20 ' || p_hora || ':00-03')::timestamptz,
    fin = ('2026-12-20 ' || p_hora || ':00-03')::timestamptz + interval '30 minutes'
  where torneo_id = p_t and categoria = '8C' and fase = 'zona'
    and ((pareja1 = a and pareja2 = b) or (pareja1 = b and pareja2 = a));
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'No encontré el partido de zona (% filas) a las %', n, p_hora; end if;
end $f$;

do $$
declare
  v_t uuid := '4c42a2f3-7fd7-4cb0-b506-61db63c37464';
  poque uuid; quindt uuid; ullua uuid;
  fernandez uuid; alzugaray uuid; flor uuid; ferro uuid;
  gimenez uuid; kinen uuid; pinero uuid;
  cassaretto uuid; diaz uuid; segovia uuid;
  zb uuid; n int;
begin
  if not exists (select 1 from public.torneos where id = v_t) then raise exception 'No encontré el torneo'; end if;

  poque      := pg_temp.rp_pareja(v_t, array['%poque%', '%rothar%']);
  quindt     := pg_temp.rp_pareja(v_t, array['%quindt%']);
  ullua      := pg_temp.rp_pareja(v_t, array['%ullua%', '%parada%']);
  fernandez  := pg_temp.rp_pareja(v_t, array['%fernandez%fernandez%']);
  alzugaray  := pg_temp.rp_pareja(v_t, array['%alzugaray%']);
  flor       := pg_temp.rp_pareja(v_t, array['%declercq%']);
  ferro      := pg_temp.rp_pareja(v_t, array['%bargas%']);
  gimenez    := pg_temp.rp_pareja(v_t, array['%gimenez%gimenez%']);
  kinen      := pg_temp.rp_pareja(v_t, array['%kinen%']);
  pinero     := pg_temp.rp_pareja(v_t, array['%pinero%']);
  cassaretto := pg_temp.rp_pareja(v_t, array['%lescano%', '%cassaretto%']);
  diaz       := pg_temp.rp_pareja(v_t, array['%melchiori%']);
  segovia    := pg_temp.rp_pareja(v_t, array['%segovia%segovia%']);

  -- Partidos de 30 minutos
  update public.torneos set duracion_partido_min = 30 where id = v_t;

  -- Zona B (ganadores/perdedores): P1 = Fernández vs Alzugaray, P2 = Flor vs Ferro.
  select id into zb from public.zonas where torneo_id = v_t and categoria = '8C' and nombre = 'Zona B';
  if zb is null then raise exception 'No encontré la Zona B'; end if;
  if exists (select 1 from public.partidos where zona_id = zb and sets is not null and jsonb_array_length(sets) > 0) then
    raise exception 'La Zona B ya tiene resultados: no la toco';
  end if;
  -- Orden de la zona: 1º vs 4º = P1, 2º vs 3º = P2
  update public.zonas set parejas = array[fernandez, flor, ferro, alzugaray], formato = 'gp' where id = zb;
  delete from public.partidos where zona_id = zb;
  insert into public.partidos (torneo_id, categoria, fase, zona_id, zona_ronda, zona_cruce, pareja1, pareja2, etiqueta1, etiqueta2, estado, inicio, fin) values
    (v_t, '8C', 'zona', zb, 1, 'r1a', fernandez, alzugaray, null, null, 'programado', '2026-12-20 09:30:00-03', '2026-12-20 10:00:00-03'),
    (v_t, '8C', 'zona', zb, 1, 'r1b', flor, ferro, null, null, 'programado', '2026-12-20 13:30:00-03', '2026-12-20 14:00:00-03'),
    (v_t, '8C', 'zona', zb, 2, 'perdedores', null, null, 'Perdedor P1', 'Perdedor P2', 'programado', '2026-12-20 14:30:00-03', '2026-12-20 15:00:00-03'),
    (v_t, '8C', 'zona', zb, 2, 'ganadores', null, null, 'Ganador P1', 'Ganador P2', 'programado', '2026-12-20 15:00:00-03', '2026-12-20 15:30:00-03');

  -- Llave de clasificación (zonas de 3)
  perform pg_temp.rp_horario(v_t, poque, quindt, '09:00');       -- 1  Zona D
  perform pg_temp.rp_horario(v_t, poque, ullua, '10:00');        -- 3  Zona D
  perform pg_temp.rp_horario(v_t, gimenez, kinen, '10:30');      -- 4  Zona A
  perform pg_temp.rp_horario(v_t, cassaretto, diaz, '11:00');    -- 5  Zona C
  perform pg_temp.rp_horario(v_t, pinero, gimenez, '11:30');     -- 6  Zona A
  perform pg_temp.rp_horario(v_t, segovia, cassaretto, '12:00'); -- 7  Zona C
  perform pg_temp.rp_horario(v_t, pinero, kinen, '12:30');       -- 8  Zona A
  perform pg_temp.rp_horario(v_t, segovia, diaz, '13:00');       -- 9  Zona C
  perform pg_temp.rp_horario(v_t, quindt, ullua, '14:00');       -- 11 Zona D

  -- Llave final armada a mano (lugares "2º Zona A" que se completan solos al terminar cada zona)
  delete from public.partidos where torneo_id = v_t and categoria = '8C' and fase = 'llave';
  insert into public.partidos (torneo_id, categoria, fase, llave_id, ronda, ronda_nombre, pos, nombre_partido, siguiente, slot, bye, estado, origen1, origen2, etiqueta1, etiqueta2, inicio, fin) values
    (v_t, '8C', 'llave', 'R0-0', 0, 'Octavos', 0, null, 'R1-0', 1, true, 'finalizado', 'Zona A#1', null, '1º Zona A', null, null, null),
    (v_t, '8C', 'llave', 'R0-1', 0, 'Octavos', 1, 'Octavos 1', 'R1-0', 2, false, 'programado', 'Zona A#2', 'Zona C#2', '2º Zona A', '2º Zona C', '2026-12-20 15:30:00-03', '2026-12-20 16:00:00-03'),
    (v_t, '8C', 'llave', 'R0-2', 0, 'Octavos', 2, null, 'R1-1', 1, true, 'finalizado', 'Zona C#1', null, '1º Zona C', null, null, null),
    (v_t, '8C', 'llave', 'R0-3', 0, 'Octavos', 3, 'Octavos 2', 'R1-1', 2, false, 'programado', 'Zona D#2', 'Zona B#3', '2º Zona D', '3º Zona B', '2026-12-20 16:00:00-03', '2026-12-20 16:30:00-03'),
    (v_t, '8C', 'llave', 'R0-4', 0, 'Octavos', 4, null, 'R1-2', 1, true, 'finalizado', 'Zona B#1', null, '1º Zona B', null, null, null),
    (v_t, '8C', 'llave', 'R0-5', 0, 'Octavos', 5, null, 'R1-2', 2, true, 'finalizado', null, null, null, null, null, null),
    (v_t, '8C', 'llave', 'R0-6', 0, 'Octavos', 6, null, 'R1-3', 1, true, 'finalizado', 'Zona D#1', null, '1º Zona D', null, null, null),
    (v_t, '8C', 'llave', 'R0-7', 0, 'Octavos', 7, null, 'R1-3', 2, true, 'finalizado', 'Zona B#2', null, '2º Zona B', null, null, null),
    (v_t, '8C', 'llave', 'R1-0', 1, 'Cuartos', 0, 'Cuartos 1', 'R2-0', 1, false, 'programado', 'Zona A#1', null, '1º Zona A', 'Ganador Octavos 1', '2026-12-20 16:30:00-03', '2026-12-20 17:00:00-03'),
    (v_t, '8C', 'llave', 'R1-1', 1, 'Cuartos', 1, 'Cuartos 2', 'R2-0', 2, false, 'programado', 'Zona C#1', null, '1º Zona C', 'Ganador Octavos 2', '2026-12-20 17:00:00-03', '2026-12-20 17:30:00-03'),
    (v_t, '8C', 'llave', 'R1-2', 1, 'Cuartos', 2, null, 'R2-1', 1, true, 'finalizado', 'Zona B#1', null, '1º Zona B', null, null, null),
    (v_t, '8C', 'llave', 'R1-3', 1, 'Cuartos', 3, 'Cuartos 3', 'R2-1', 2, false, 'programado', 'Zona D#1', 'Zona B#2', '1º Zona D', '2º Zona B', '2026-12-20 17:30:00-03', '2026-12-20 18:00:00-03'),
    (v_t, '8C', 'llave', 'R2-0', 2, 'Semifinal', 0, 'Semifinal 1', 'R3-0', 1, false, 'programado', null, null, 'Ganador Cuartos 1', 'Ganador Cuartos 2', '2026-12-20 18:00:00-03', '2026-12-20 18:30:00-03'),
    (v_t, '8C', 'llave', 'R2-1', 2, 'Semifinal', 1, 'Semifinal 2', 'R3-0', 2, false, 'programado', 'Zona B#1', null, '1º Zona B', 'Ganador Cuartos 3', '2026-12-20 18:30:00-03', '2026-12-20 19:00:00-03'),
    (v_t, '8C', 'llave', 'R3-0', 3, 'Final', 0, 'Final', null, null, false, 'programado', null, null, 'Ganador Semifinal 1', 'Ganador Semifinal 2', '2026-12-20 19:00:00-03', '2026-12-20 19:30:00-03')
;

  select count(*) into n from public.partidos where torneo_id = v_t and categoria = '8C' and inicio is not null;
  if n <> 21 then raise exception 'Quedaron % partidos con horario (tienen que ser 21)', n; end if;
end $$;

commit;

-- Control: el cronograma completo del domingo
select to_char(p.inicio at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') as hora,
       coalesce(p.nombre_partido, z.nombre || coalesce(' · ' || p.zona_cruce, '')) as etapa,
       coalesce(i1.jugador1 || ' / ' || i1.jugador2, p.etiqueta1, 'A definir') as pareja_1,
       coalesce(i2.jugador1 || ' / ' || i2.jugador2, p.etiqueta2, 'A definir') as pareja_2
from public.partidos p
left join public.zonas z on z.id = p.zona_id
left join public.inscripciones i1 on i1.id = p.pareja1
left join public.inscripciones i2 on i2.id = p.pareja2
where p.torneo_id = '4c42a2f3-7fd7-4cb0-b506-61db63c37464' and p.inicio is not null
order by p.inicio;
