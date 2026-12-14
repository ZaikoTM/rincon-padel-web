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
