-- ============================================================
-- RINCÓN PÁDEL — Planilla de inscripción por torneo (rp-v33)
-- Una casilla por JUGADOR de cada pareja inscripta: monto, forma de pago
-- (transferencia / efectivo / combinado), cuánto entró por cada método y si pagó.
-- Solo el admin la ve y la edita. Se puede correr más de una vez.
-- ============================================================
create table if not exists public.inscripcion_pagos (
  id uuid primary key default gen_random_uuid(),
  torneo_id uuid not null references public.torneos (id) on delete cascade,
  inscripcion_id uuid not null references public.inscripciones (id) on delete cascade,
  jugador smallint not null check (jugador in (1, 2)),           -- 1 = jugador1 de la pareja, 2 = jugador2
  monto numeric(12, 2) not null default 0 check (monto >= 0),    -- lo que tiene que pagar (editable)
  forma text check (forma in ('transferencia', 'efectivo', 'combinado')),
  monto_transferencia numeric(12, 2) not null default 0 check (monto_transferencia >= 0),
  monto_efectivo numeric(12, 2) not null default 0 check (monto_efectivo >= 0),
  pagado boolean not null default false,
  nota text not null default '',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (inscripcion_id, jugador)
);
create index if not exists inscripcion_pagos_torneo_idx on public.inscripcion_pagos (torneo_id);

-- El torneo de la fila siempre es el de la inscripción (evita mezclar recaudaciones).
create or replace function public.inscripcion_pagos_ajustar() returns trigger
language plpgsql set search_path = public as $$
begin
  select torneo_id into new.torneo_id from public.inscripciones where id = new.inscripcion_id;
  new.actualizado_en := now();
  return new;
end $$;
drop trigger if exists inscripcion_pagos_ajustar on public.inscripcion_pagos;
create trigger inscripcion_pagos_ajustar before insert or update on public.inscripcion_pagos
  for each row execute function public.inscripcion_pagos_ajustar();

-- Solo admin (lectura y escritura). Nadie más ve montos ni pagos.
alter table public.inscripcion_pagos enable row level security;
drop policy if exists inscripcion_pagos_admin on public.inscripcion_pagos;
create policy inscripcion_pagos_admin on public.inscripcion_pagos
  for all using (public.es_admin()) with check (public.es_admin());
revoke all on public.inscripcion_pagos from anon;
grant select, insert, update, delete on public.inscripcion_pagos to authenticated;

-- Registro de cambios (quién marcó cada pago), si la función existe.
do $$
begin
  if exists (select 1 from pg_proc where proname = 'registrar_cambio' and pronamespace = 'public'::regnamespace) then
    execute 'drop trigger if exists registrar_cambio on public.inscripcion_pagos';
    execute 'create trigger registrar_cambio after insert or update or delete on public.inscripcion_pagos for each row execute function public.registrar_cambio()';
  end if;
end $$;
