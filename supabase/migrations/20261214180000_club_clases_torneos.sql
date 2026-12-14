-- ============================================================
-- RINCÓN PÁDEL — v3: clases fijas, torneos configurables, zonas ganadores/perdedores,
-- resultados en vivo, fotos de partidos y flyers (Storage).
-- ============================================================

-- Turnos fijos: también pueden ser clases fijas de un profe (ocupan la cancha igual que un turno fijo).
alter table public.turnos_fijos
  add column if not exists tipo text not null default 'turno' check (tipo in ('turno', 'clase')),
  add column if not exists profesor_id uuid references public.profesores (id) on delete set null;

-- Torneos: formato de partido, formato de zonas, ventaja del 1º, cupo y cierre de inscripción.
alter table public.torneos
  add column if not exists formato_partido text not null default 'tradicional' check (formato_partido in ('tradicional', 'americano4')),
  add column if not exists formato_zonas text not null default 'gp' check (formato_zonas in ('gp', 'todos')),
  add column if not exists ventaja_primero boolean not null default true,
  add column if not exists limite_parejas int check (limite_parejas is null or limite_parejas > 0),
  add column if not exists cierre_inscripcion timestamptz;

-- Zonas: formato (gp = ganadores/perdedores, todos = todos contra todos) y posiciones definidas a mano por el admin.
alter table public.zonas
  add column if not exists formato text not null default 'todos' check (formato in ('gp', 'todos')),
  add column if not exists posiciones uuid[],
  add column if not exists clasifican int;

-- Partidos: ronda dentro de la zona, cruce (r1a, r1b, ganadores, perdedores), en vivo y fotos.
alter table public.partidos
  add column if not exists zona_ronda int,
  add column if not exists zona_cruce text check (zona_cruce is null or zona_cruce in ('r1a', 'r1b', 'ganadores', 'perdedores')),
  add column if not exists en_vivo boolean not null default false,
  add column if not exists marcador_vivo text,
  add column if not exists fotos text[] not null default '{}';

-- Inscripción: respeta cierre y cupo por categoría (el admin puede saltearlos).
create or replace function public.inscribir_pareja(
  p_torneo uuid, p_categoria text, p_jugador1 text, p_celular1 text, p_jugador2 text, p_celular2 text, p_disponibilidad text
) returns uuid language plpgsql security definer set search_path = public as $$
declare t torneos; v_id uuid; v_cant int;
begin
  select * into t from torneos where id = p_torneo;
  if t is null then raise exception 'Torneo inexistente'; end if;
  if not public.es_admin() then
    if t.estado <> 'inscripcion' then raise exception 'La inscripción está cerrada'; end if;
    if t.cierre_inscripcion is not null and t.cierre_inscripcion < now() then raise exception 'La inscripción cerró'; end if;
    if t.limite_parejas is not null then
      select count(*) into v_cant from inscripciones where torneo_id = p_torneo and categoria = p_categoria;
      if v_cant >= t.limite_parejas then raise exception 'Cupo completo en %', p_categoria; end if;
    end if;
  end if;
  if not (p_categoria = any (t.categorias)) then raise exception 'Categoría inválida'; end if;
  insert into inscripciones (torneo_id, categoria, jugador1, celular1, jugador2, celular2, disponibilidad, perfil_id)
  values (p_torneo, p_categoria, trim(p_jugador1), p_celular1, trim(p_jugador2), p_celular2, coalesce(p_disponibilidad, ''), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- Storage: bucket público "publico" para flyers, fotos de partidos y fotos de profes.
-- Cualquiera puede ver; solo los admins suben, cambian o borran.
insert into storage.buckets (id, name, public)
values ('publico', 'publico', true)
on conflict (id) do update set public = true;

drop policy if exists "publico: lectura" on storage.objects;
create policy "publico: lectura" on storage.objects for select using (bucket_id = 'publico');
drop policy if exists "publico: admin sube" on storage.objects;
create policy "publico: admin sube" on storage.objects for insert to authenticated with check (bucket_id = 'publico' and public.es_admin());
drop policy if exists "publico: admin cambia" on storage.objects;
create policy "publico: admin cambia" on storage.objects for update to authenticated using (bucket_id = 'publico' and public.es_admin());
drop policy if exists "publico: admin borra" on storage.objects;
create policy "publico: admin borra" on storage.objects for delete to authenticated using (bucket_id = 'publico' and public.es_admin());

-- Resultados en vivo para quien tenga la página abierta (la web igual se actualiza sola cada 20 s).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.partidos;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
