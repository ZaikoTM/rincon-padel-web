-- ============================================================
-- RINCÓN PÁDEL — Llave a mano con lugares "2º Zona A" y duración libre de partidos (rp-v32)
-- Se puede correr más de una vez.
-- ============================================================
alter table public.partidos
  add column if not exists origen1 text,         -- "Zona A#2" = el 2º de la Zona A ocupa este lugar cuando la zona termina
  add column if not exists origen2 text,
  add column if not exists etiqueta1 text,       -- texto del lugar mientras no se sabe la pareja ("2º Zona A", "Ganador Octavos 1")
  add column if not exists etiqueta2 text,
  add column if not exists nombre_partido text;  -- "Octavos 1", "Cuartos 3", "Final"

-- Duración de partido: la que quiera el admin (10 a 240 minutos).
alter table public.torneos drop constraint if exists torneos_duracion_partido_min_rango;
alter table public.torneos add constraint torneos_duracion_partido_min_rango check (duracion_partido_min between 10 and 240);
