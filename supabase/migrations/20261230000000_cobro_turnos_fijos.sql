-- Cobro de los turnos fijos: cuánto y cómo pagó cada uno, fecha por fecha (cada semana se cobra aparte).
-- Es PRIVADO: solo lo ven y lo editan los administradores. Se puede correr más de una vez.
create table if not exists public.fijo_cobros (
  id uuid primary key,                       -- sale del turno fijo y la fecha: la misma semana no se cobra dos veces
  fijo_id uuid references public.turnos_fijos(id) on delete set null,
  fecha date not null,                       -- día del turno, no el día del pago
  nombre text not null default '',           -- queda guardado aunque se borre el turno fijo
  hora integer,                              -- minutos desde las 00:00 del día del turno
  duracion_min integer not null default 0 check (duracion_min >= 0),
  monto integer not null check (monto > 0),
  pagos jsonb not null default '{}' check (jsonb_typeof(pagos) = 'object'),  -- { forma: monto }
  destino text,                              -- a quién le transfirieron
  cobrado_en timestamptz not null default now()
);
create index if not exists fijo_cobros_fecha_idx on public.fijo_cobros (fecha);

alter table public.fijo_cobros enable row level security;
drop policy if exists fijo_cobros_admin on public.fijo_cobros;
create policy fijo_cobros_admin on public.fijo_cobros for all to authenticated using (public.es_admin()) with check (public.es_admin());
revoke all on public.fijo_cobros from anon;
grant select, insert, update, delete on public.fijo_cobros to authenticated;

do $$
begin
  if to_regprocedure('public.registrar_cambio()') is null then return; end if;
  drop trigger if exists registrar_cambio on public.fijo_cobros;
  create trigger registrar_cambio after insert or update or delete on public.fijo_cobros for each row execute function public.registrar_cambio();
end $$;

-- Que la web vea la tabla nueva enseguida.
notify pgrst, 'reload schema';
