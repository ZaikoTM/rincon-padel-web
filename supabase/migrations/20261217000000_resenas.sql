-- =====================================================================
-- Reseñas de jugadores en la web (con cuenta, una por jugador).
-- Se publican recién cuando el admin las aprueba desde el Panel.
-- El nombre que se muestra sale del perfil (no se puede inventar otro).
-- =====================================================================
create table if not exists public.resenas (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null unique default auth.uid() references public.perfiles (id) on delete cascade,
  nombre text not null default '',
  estrellas smallint not null check (estrellas between 1 and 5),
  texto text not null check (char_length(texto) between 10 and 500),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  respuesta text check (respuesta is null or char_length(respuesta) <= 500),
  creado_en timestamptz not null default now(),
  editado_en timestamptz
);
create index if not exists resenas_estado_idx on public.resenas (estado, creado_en desc);

-- Nombre desde el perfil ("Juan P."), y si la edita el jugador vuelve a revisión.
create or replace function public.resena_antes() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not public.es_admin() then
    select nombre, apellido into p from public.perfiles where id = new.perfil_id;
    new.nombre := btrim(coalesce(p.nombre, '') || coalesce(' ' || nullif(left(btrim(p.apellido), 1), '') || '.', ''));
    if new.nombre = '' then new.nombre := 'Jugador'; end if;
    new.estado := 'pendiente';
    new.respuesta := case when tg_op = 'UPDATE' then old.respuesta else null end;
    if tg_op = 'UPDATE' then new.editado_en := now(); new.perfil_id := old.perfil_id; new.creado_en := old.creado_en; end if;
  end if;
  return new;
end $$;
drop trigger if exists resena_antes on public.resenas;
create trigger resena_antes before insert or update on public.resenas for each row execute function public.resena_antes();

alter table public.resenas enable row level security;
drop policy if exists "resenas: ver aprobadas" on public.resenas;
create policy "resenas: ver aprobadas" on public.resenas for select using (estado = 'aprobada' or perfil_id = auth.uid() or public.es_admin());
drop policy if exists "resenas: escribir la mia" on public.resenas;
create policy "resenas: escribir la mia" on public.resenas for insert to authenticated with check (perfil_id = auth.uid());
drop policy if exists "resenas: editar la mia" on public.resenas;
create policy "resenas: editar la mia" on public.resenas for update to authenticated using (perfil_id = auth.uid() or public.es_admin()) with check (perfil_id = auth.uid() or public.es_admin());
drop policy if exists "resenas: borrar" on public.resenas;
create policy "resenas: borrar" on public.resenas for delete to authenticated using (perfil_id = auth.uid() or public.es_admin());
grant select on public.resenas to anon, authenticated;
grant insert, update, delete on public.resenas to authenticated;
