-- ============================================================
-- RINCÓN PÁDEL — Seguridad: el comprobante de una reserva ya no entrega datos personales.
-- Antes, con el identificador del turno (que es público en la grilla de horarios)
-- cualquiera podía leer nombre, celular y datos del pago.
-- Ahora el comprobante devuelve solo horario, estado y montos.
-- El nombre lo ve únicamente el dueño de la reserva (con su cuenta) o el administrador.
-- No borra ni cambia ningún dato. Se puede correr más de una vez.
-- ============================================================
create or replace function public.reserva_publica(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', r.id, 'tipo', r.tipo, 'inicio', r.inicio, 'fin', r.fin, 'duracion_min', r.duracion_min,
    'estado', r.estado, 'precio_total', r.precio_total, 'sena', r.sena, 'sena_pagada', r.sena_pagada,
    'vence_retencion', r.vence_retencion,
    'nombre', case when r.perfil_id = auth.uid() or public.es_admin() then r.nombre end)
  from reservas r where r.id = p_id;
$$;
