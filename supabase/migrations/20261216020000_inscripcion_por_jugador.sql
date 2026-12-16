-- La inscripción de torneos pasa a cobrarse POR JUGADOR (antes: por pareja).
-- precio_inscripcion ahora es el valor por jugador; una pareja paga el doble.
comment on column public.torneos.precio_inscripcion is 'Precio de inscripción POR JUGADOR (una pareja paga el doble).';

-- Torneo Principiantes Libres (20/12): estaba cargado $50.000 por pareja → $25.000 por jugador.
update public.torneos
   set precio_inscripcion = 25000
 where slug = 'torneo-principiantes-libres-diciembre-2026-12-20'
   and precio_inscripcion = 50000;
