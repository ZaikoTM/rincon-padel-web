-- Cobro de las clases: qué paga cada alumno por cada clase (o por su pack mensual) y si ya lo pagó.
-- Es PRIVADO: solo lo ven y lo editan los administradores. Se puede correr más de una vez.

create table if not exists public.clase_cobros (
  id uuid primary key default gen_random_uuid(),
  concepto text not null default 'clase' check (concepto in ('clase', 'pack')),
  -- La clase: una reserva puntual, o un día de una clase fija (fijo_id + fecha). El pack no tiene clase.
  reserva_id uuid references public.reservas(id) on delete set null,
  fijo_id uuid references public.turnos_fijos(id) on delete set null,
  fecha date not null,                       -- día de la clase; en el pack, el 1º del mes
  grupo_id uuid references public.alumno_grupos(id) on delete set null,
  alumno_id uuid references public.alumnos(id) on delete set null,
  nombre text not null default '',           -- queda guardado aunque se borre la ficha
  -- Copia de la lista de precios al momento de la clase: si después cambia el precio, lo viejo no se toca.
  precio_clase_id uuid references public.precios_clases(id) on delete set null,
  categoria text not null default 'adultos' check (categoria in ('adultos', 'ninos')),
  tipo text not null default '',             -- Individual, 2 personas, 3 personas, Clase, Pack mensual
  monto integer not null default 0 check (monto >= 0),
  con_pack boolean not null default false,   -- clase incluida en el pack del mes (monto 0)
  cobrado boolean not null default false,
  cobrado_en timestamptz,
  creado_en timestamptz not null default now()
);
create index if not exists clase_cobros_fecha_idx on public.clase_cobros (fecha);
create index if not exists clase_cobros_alumno_idx on public.clase_cobros (alumno_id, fecha desc);
create index if not exists clase_cobros_pendientes_idx on public.clase_cobros (fecha) where not cobrado;
-- Un alumno no puede figurar dos veces en la misma clase ni tener dos packs el mismo mes.
create unique index if not exists clase_cobros_reserva_uq on public.clase_cobros (reserva_id, alumno_id) where reserva_id is not null and alumno_id is not null;
create unique index if not exists clase_cobros_fijo_uq on public.clase_cobros (fijo_id, fecha, alumno_id) where fijo_id is not null and alumno_id is not null;
create unique index if not exists clase_cobros_pack_uq on public.clase_cobros (alumno_id, fecha) where concepto = 'pack' and alumno_id is not null;

alter table public.clase_cobros enable row level security;
drop policy if exists clase_cobros_admin on public.clase_cobros;
create policy clase_cobros_admin on public.clase_cobros for all to authenticated using (public.es_admin()) with check (public.es_admin());
revoke all on public.clase_cobros from anon;
grant select, insert, update, delete on public.clase_cobros to authenticated;

-- Si la clase cambia de día, el cobro la sigue. Si se elimina, se borra lo que no se cobró (lo cobrado queda en el registro).
create or replace function public.clase_cobros_seguir_reserva() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'cancelada' then
    delete from clase_cobros where reserva_id = new.id and (not cobrado or con_pack);
  end if;
  update clase_cobros set fecha = ((new.inicio at time zone 'America/Argentina/Buenos_Aires') - interval '3 hours')::date where reserva_id = new.id;
  return null;
end $$;
revoke execute on function public.clase_cobros_seguir_reserva() from public, anon, authenticated;
drop trigger if exists clase_cobros_seguir on public.reservas;
create trigger clase_cobros_seguir after update of inicio, estado on public.reservas
  for each row when (new.tipo = 'clase' and (new.inicio is distinct from old.inicio or new.estado is distinct from old.estado))
  execute function public.clase_cobros_seguir_reserva();

-- Registro de cambios (si existe la función).
do $$
begin
  if to_regprocedure('public.registrar_cambio()') is null then return; end if;
  drop trigger if exists registrar_cambio on public.clase_cobros;
  create trigger registrar_cambio after insert or update or delete on public.clase_cobros for each row execute function public.registrar_cambio();
end $$;
