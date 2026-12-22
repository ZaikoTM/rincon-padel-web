-- Cancelar un evento o torneo (lluvia u otro motivo) y poder deshacerlo.
-- Usa la tabla privada "cancelaciones". No borra ni cambia nada de lo ya cargado. Se puede correr más de una vez.
alter table public.cancelaciones drop constraint if exists cancelaciones_tipo_check;
alter table public.cancelaciones add constraint cancelaciones_tipo_check check (tipo in ('fijo', 'reserva', 'dia', 'evento', 'torneo'));
alter table public.cancelaciones add column if not exists torneo_id uuid references public.torneos(id) on delete set null;
alter table public.cancelaciones add column if not exists guardado jsonb;   -- cómo estaba el evento (horario, flyer, equipos), para "Deshacer"
create index if not exists cancelaciones_torneo_idx on public.cancelaciones (torneo_id) where torneo_id is not null;

-- Un torneo cancelado conserva inscriptos, pagos y resultados, pero sale de Próximos torneos y no acepta inscripciones.
alter table public.torneos drop constraint if exists torneos_estado_check;
alter table public.torneos add constraint torneos_estado_check check (estado in ('borrador', 'inscripcion', 'en_curso', 'finalizado', 'cancelado'));

-- Que la web vea las columnas nuevas enseguida.
notify pgrst, 'reload schema';
