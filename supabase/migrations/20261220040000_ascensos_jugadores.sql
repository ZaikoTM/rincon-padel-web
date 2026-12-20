-- Ascensos de categoría de los jugadores (perfil público: "Subió de 8ª a 7ª Caballeros").
-- Se registran solos cuando el admin cambia las categorías de una ficha (botón "Ascender" o editar).
-- Incluye los ascensos que ya se hicieron, sacados del registro de cambios. Se puede correr más de una vez.

create table if not exists public.jugador_ascensos (
  id uuid primary key default gen_random_uuid(),
  jugador_id uuid not null references public.jugadores(id) on delete cascade,
  rama text not null check (rama in ('C', 'D')),
  de text not null,
  a text not null,
  tipo text not null default 'ascenso' check (tipo in ('ascenso', 'descenso')),
  fecha timestamptz not null default now()
);
create index if not exists jugador_ascensos_jugador_idx on public.jugador_ascensos (jugador_id, fecha);
create unique index if not exists jugador_ascensos_unico on public.jugador_ascensos (jugador_id, de, a, fecha);

alter table public.jugador_ascensos enable row level security;
drop policy if exists ascensos_ver on public.jugador_ascensos;
create policy ascensos_ver on public.jugador_ascensos for select using (true);
drop policy if exists ascensos_admin on public.jugador_ascensos;
create policy ascensos_admin on public.jugador_ascensos for all using (public.es_admin()) with check (public.es_admin());
grant select on public.jugador_ascensos to anon, authenticated;
grant insert, update, delete on public.jugador_ascensos to authenticated;

-- Categoría de una rama dentro de la lista ('8C', '7D'…).
create or replace function public.categoria_de_rama(cats text[], rama text) returns text
language sql immutable as $$
  select c from unnest(coalesce(cats, '{}'::text[])) c where c ~ '^[0-9]+[CD]$' and right(c, 1) = rama limit 1;
$$;

-- Compara categorías viejas y nuevas y guarda las subidas / bajadas.
create or replace function public.anotar_cambios_categoria(p_jugador uuid, p_antes text[], p_despues text[], p_fecha timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare
  r text; c_antes text; c_despues text; n_antes int; n_despues int;
begin
  foreach r in array array['C', 'D'] loop
    c_antes := public.categoria_de_rama(p_antes, r);
    c_despues := public.categoria_de_rama(p_despues, r);
    continue when c_antes is null or c_despues is null or c_antes = c_despues;
    n_antes := substring(c_antes from '^[0-9]+')::int;
    n_despues := substring(c_despues from '^[0-9]+')::int;
    -- Si deshace un cambio del último día (fue un error), se borra ese cambio en vez de anotar otro.
    delete from public.jugador_ascensos
    where jugador_id = p_jugador and rama = r and de = c_despues and a = c_antes
      and fecha between p_fecha - interval '1 day' and p_fecha;
    continue when found;
    insert into public.jugador_ascensos (jugador_id, rama, de, a, tipo, fecha)
    values (p_jugador, r, c_antes, c_despues, case when n_despues < n_antes then 'ascenso' else 'descenso' end, p_fecha)
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.anotar_cambios_categoria(uuid, text[], text[], timestamptz) from public, anon, authenticated;

create or replace function public.registrar_ascenso() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.categorias is distinct from old.categorias then
    perform public.anotar_cambios_categoria(new.id, old.categorias, new.categorias, now());
  end if;
  return new;
end $$;

drop trigger if exists registrar_ascenso on public.jugadores;
create trigger registrar_ascenso after update of categorias on public.jugadores
  for each row execute function public.registrar_ascenso();

-- Ascensos que ya se hicieron desde el Panel (quedaron en el registro de cambios).
do $$
declare x record;
begin
  if to_regclass('public.registro_cambios') is null then return; end if;
  for x in
    select rc.fila_id::uuid as jugador_id, rc.creado_en,
           array(select jsonb_array_elements_text(case when jsonb_typeof(rc.antes -> 'categorias') = 'array' then rc.antes -> 'categorias' else '[]'::jsonb end)) as antes,
           array(select jsonb_array_elements_text(case when jsonb_typeof(rc.despues -> 'categorias') = 'array' then rc.despues -> 'categorias' else '[]'::jsonb end)) as despues
    from public.registro_cambios rc
    where rc.tabla = 'jugadores' and rc.accion = 'update'
      and rc.antes -> 'categorias' is distinct from rc.despues -> 'categorias'
      and exists (select 1 from public.jugadores j where j.id::text = rc.fila_id)
    order by rc.creado_en
  loop
    perform public.anotar_cambios_categoria(x.jugador_id, x.antes, x.despues, x.creado_en);
  end loop;
end $$;
