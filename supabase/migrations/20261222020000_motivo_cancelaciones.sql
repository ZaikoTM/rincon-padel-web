-- Por qué no se jugó un turno: lluvia, canceló el cliente, no avisó, club cerrado u otro motivo.
-- Es PRIVADO: solo lo ven y lo editan los administradores. Se puede correr más de una vez.
create table if not exists public.cancelaciones (
  id uuid primary key default gen_random_uuid(),   -- sale del turno y la fecha: el mismo turno no se anota dos veces
  tipo text not null check (tipo in ('fijo', 'reserva', 'dia')),   -- 'dia' = llovió, aunque no se haya suspendido ningún turno
  fecha date not null,                             -- día del turno, no el día en que avisaron
  fijo_id uuid references public.turnos_fijos(id) on delete set null,
  reserva_id uuid references public.reservas(id) on delete set null,
  nombre text not null default '',                 -- queda guardado aunque se borre el turno
  clase boolean not null default false,
  hora integer,                                    -- minutos desde las 00:00 del día del turno
  duracion_min integer not null default 0 check (duracion_min >= 0),
  motivo text not null check (motivo in ('lluvia', 'cliente', 'sin_aviso', 'club', 'otro')),
  detalle text not null default '' check (length(detalle) <= 300),
  creado_en timestamptz not null default now()
);
create index if not exists cancelaciones_fecha_idx on public.cancelaciones (fecha);

alter table public.cancelaciones enable row level security;
drop policy if exists cancelaciones_admin on public.cancelaciones;
create policy cancelaciones_admin on public.cancelaciones for all to authenticated using (public.es_admin()) with check (public.es_admin());
revoke all on public.cancelaciones from anon;
grant select, insert, update, delete on public.cancelaciones to authenticated;

do $$
begin
  if to_regprocedure('public.registrar_cambio()') is null then return; end if;
  drop trigger if exists registrar_cambio on public.cancelaciones;
  create trigger registrar_cambio after insert or update or delete on public.cancelaciones for each row execute function public.registrar_cambio();
end $$;

-- Que la web vea la tabla nueva enseguida.
notify pgrst, 'reload schema';
