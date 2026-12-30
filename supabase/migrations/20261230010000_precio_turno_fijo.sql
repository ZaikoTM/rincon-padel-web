-- Precio propio de un turno fijo (por ejemplo, si juegan más jugadores). Vacío = la tarifa normal según la duración.
-- Se puede correr más de una vez.
alter table public.turnos_fijos add column if not exists precio integer;
alter table public.turnos_fijos drop constraint if exists turnos_fijos_precio_check;
alter table public.turnos_fijos add constraint turnos_fijos_precio_check check (precio is null or precio > 0);

-- Que la web vea la columna nueva enseguida.
notify pgrst, 'reload schema';
