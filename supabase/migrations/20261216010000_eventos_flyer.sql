-- Eventos con flyer y detalle público (ej. equipos del CPV). Idempotente.
alter table public.bloqueos add column if not exists imagen_url text;
alter table public.bloqueos add column if not exists detalle text;

create or replace function public.ocupacion_publica(p_desde timestamptz, p_hasta timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reservas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'estado', estado, 'vence_retencion', vence_retencion,
        'tipo', tipo, 'profesor_id', profesor_id))
      from reservas where fin > p_desde and inicio < p_hasta and estado in ('pendiente_pago', 'confirmada', 'jugada')), '[]'::jsonb),
    'bloqueos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'etiqueta', etiqueta, 'torneo_id', torneo_id,
        'imagen_url', case when etiqueta is not null then imagen_url end, 'detalle', case when etiqueta is not null then detalle end))
      from bloqueos where fin > p_desde and inicio < p_hasta), '[]'::jsonb),
    'fijos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dia_semana', dia_semana, 'hora', to_char(hora, 'HH24:MI'),
        'duracion_min', duracion_min, 'desde', desde, 'hasta', hasta, 'excepciones', excepciones, 'activo', activo,
        'tipo', tipo, 'profesor_id', profesor_id))
      from turnos_fijos where activo), '[]'::jsonb)
  );
$$;
grant execute on function public.ocupacion_publica(timestamptz, timestamptz) to anon, authenticated;

-- Flyer y equipos del CPV del sábado 19/12.
update public.bloqueos set
  imagen_url = '/assets/eventos/cpv-2026-12-19.webp',
  detalle = E'VEREMOS QUE SALE\n5ª (Capitán) López Bocucha\n6ª Benítez Maxi\n7ª Ponce Alfredo\n7ª (Joker) Sauan Mica\n\nTU BAZAR EN LÍNEA\n5ª (Capitán) Cuberli Mauro\n6ª González Brian\n7ª Zapata Gaby\n7ª (Joker) Martínez Santiago'
where inicio = '2026-12-19 20:30-03' and etiqueta like 'CPV%';
