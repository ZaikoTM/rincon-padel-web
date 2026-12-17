-- Próximos eventos (Inicio, debajo de "Libres hoy"): torneos, partidos especiales y juntadas con flyer.
-- Los carga el admin en Panel → Eventos. Los pasados se ocultan solos en la web.
create table if not exists public.eventos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(titulo) between 1 and 80),
  subtitulo text check (subtitulo is null or char_length(subtitulo) <= 140),
  fecha date not null,
  fecha_fin date,
  desde smallint check (desde is null or desde between 0 and 1590),   -- minutos del día (null = todo el día)
  hasta smallint check (hasta is null or hasta between 0 and 1590),   -- 1590 = 02:30 (cierre)
  detalle text check (detalle is null or char_length(detalle) <= 1200),
  imagen_url text,
  enlace text check (enlace is null or enlace ~ '^(https://|[a-z0-9-]+\.html)'),
  torneo_id uuid references public.torneos (id) on delete set null,
  orden int not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.eventos enable row level security;
drop policy if exists "eventos: lectura" on public.eventos;
create policy "eventos: lectura" on public.eventos for select using (activo or public.es_admin());
drop policy if exists "eventos: admin" on public.eventos;
create policy "eventos: admin" on public.eventos for all to authenticated using (public.es_admin()) with check (public.es_admin());
grant select on public.eventos to anon, authenticated;
grant insert, update, delete on public.eventos to authenticated;

-- Carga inicial: CPV (sáb 19/12) y Torneo Principiantes Libres (dom 20/12), con los flyers que ya están en la web.
insert into public.eventos (titulo, subtitulo, fecha, desde, hasta, detalle, imagen_url, orden)
select 'CPV en Rincón Pádel', 'Tu Bazar en Línea vs Veremos que sale · Suma 12 y Suma 11', '2026-12-19', 1230, 1590,
       (select detalle from public.bloqueos where inicio = '2026-12-19 20:30-03' and etiqueta like 'CPV%' limit 1),
       '/assets/eventos/cpv-2026-12-19-v2.webp', 1
where not exists (select 1 from public.eventos where fecha = '2026-12-19' and titulo like 'CPV%');

insert into public.eventos (titulo, subtitulo, fecha, desde, hasta, imagen_url, enlace, torneo_id, orden)
select 'Torneo Principiantes Libres', '8ª Caballeros · Inscripción $25.000 por jugador', '2026-12-20', null, null,
       coalesce((select imagen_url from public.bloqueos where inicio = '2026-12-20 08:00-03' and etiqueta = 'Torneo Principiantes Libres' limit 1), t.afiche_url),
       case when t.slug is not null then 'torneo.html?t=' || t.slug end, t.id, 2
from (select null::int as x) uno
left join public.torneos t on t.slug = 'torneo-principiantes-libres-diciembre-2026-12-20'
where not exists (select 1 from public.eventos where fecha = '2026-12-20' and titulo = 'Torneo Principiantes Libres');
