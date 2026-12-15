-- La página Clases muestra las clases ya cargadas por el admin (sin nombres ni teléfonos):
-- la ocupación pública ahora dice si cada reserva o turno fijo es una clase y de qué profe.
create or replace function public.ocupacion_publica(p_desde timestamptz, p_hasta timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reservas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'estado', estado, 'vence_retencion', vence_retencion,
        'tipo', tipo, 'profesor_id', profesor_id))
      from reservas where fin > p_desde and inicio < p_hasta and estado in ('pendiente_pago', 'confirmada', 'jugada')), '[]'::jsonb),
    'bloqueos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'motivo', motivo, 'torneo_id', torneo_id))
      from bloqueos where fin > p_desde and inicio < p_hasta), '[]'::jsonb),
    'fijos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dia_semana', dia_semana, 'hora', to_char(hora, 'HH24:MI'),
        'duracion_min', duracion_min, 'desde', desde, 'hasta', hasta, 'excepciones', excepciones, 'activo', activo,
        'tipo', tipo, 'profesor_id', profesor_id))
      from turnos_fijos where activo), '[]'::jsonb)
  );
$$;
grant execute on function public.ocupacion_publica(timestamptz, timestamptz) to anon, authenticated;
