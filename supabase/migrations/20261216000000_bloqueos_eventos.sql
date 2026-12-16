-- =====================================================================
-- Horarios ocupados por torneos / eventos, visibles en la web pública.
-- * bloqueos.etiqueta: texto público ("Torneo Principiantes Libres"). Si es null, la web
--   solo muestra "ocupado". El motivo queda privado (solo admin): la RPC pública ya no lo devuelve.
-- * Carga los dos eventos del fin de semana 19 y 20 de diciembre de 2026.
-- Idempotente.
-- =====================================================================
alter table public.bloqueos add column if not exists etiqueta text;

create or replace function public.ocupacion_publica(p_desde timestamptz, p_hasta timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reservas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'estado', estado, 'vence_retencion', vence_retencion,
        'tipo', tipo, 'profesor_id', profesor_id))
      from reservas where fin > p_desde and inicio < p_hasta and estado in ('pendiente_pago', 'confirmada', 'jugada')), '[]'::jsonb),
    'bloqueos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'inicio', inicio, 'fin', fin, 'etiqueta', etiqueta, 'torneo_id', torneo_id))
      from bloqueos where fin > p_desde and inicio < p_hasta), '[]'::jsonb),
    'fijos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'dia_semana', dia_semana, 'hora', to_char(hora, 'HH24:MI'),
        'duracion_min', duracion_min, 'desde', desde, 'hasta', hasta, 'excepciones', excepciones, 'activo', activo,
        'tipo', tipo, 'profesor_id', profesor_id))
      from turnos_fijos where activo), '[]'::jsonb)
  );
$$;
grant execute on function public.ocupacion_publica(timestamptz, timestamptz) to anon, authenticated;

-- Sábado 19/12: CPV desde las 20:30 hasta el cierre (02:30).
insert into public.bloqueos (inicio, fin, motivo, etiqueta)
select '2026-12-19 20:30-03', '2026-12-20 02:30-03',
       'CPV: Tu Bazar en Línea vs Veremos que sale (Suma 12 y Suma 11)',
       'CPV · Tu Bazar en Línea vs Veremos que sale · Suma 12 y Suma 11'
where not exists (select 1 from public.bloqueos where inicio = '2026-12-19 20:30-03' and etiqueta like 'CPV%');

-- Domingo 20/12: todo el día, Torneo Principiantes Libres.
insert into public.bloqueos (inicio, fin, motivo, etiqueta, torneo_id)
select '2026-12-20 08:00-03', '2026-12-21 02:30-03', 'Torneo Principiantes Libres', 'Torneo Principiantes Libres',
       (select id from public.torneos where slug = 'torneo-principiantes-libres-diciembre-2026-12-20' limit 1)
where not exists (select 1 from public.bloqueos where inicio = '2026-12-20 08:00-03' and etiqueta = 'Torneo Principiantes Libres');
