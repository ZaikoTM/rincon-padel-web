-- Precios de las clases (se muestran en la página Clases; el admin los edita en Panel → Clases).
create table if not exists public.precios_clases (
  id uuid primary key default gen_random_uuid(),
  grupo text not null default 'adultos' check (grupo in ('adultos','ninos')),
  nombre text not null check (char_length(nombre) between 1 and 60),
  precio integer not null check (precio >= 0),
  unidad text check (unidad is null or char_length(unidad) <= 40),
  detalle text check (detalle is null or char_length(detalle) <= 120),
  orden int not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
alter table public.precios_clases enable row level security;
drop policy if exists "precios_clases: lectura" on public.precios_clases;
create policy "precios_clases: lectura" on public.precios_clases for select using (activo or public.es_admin());
drop policy if exists "precios_clases: admin" on public.precios_clases;
create policy "precios_clases: admin" on public.precios_clases for all to authenticated using (public.es_admin()) with check (public.es_admin());
grant select on public.precios_clases to anon, authenticated;
grant insert, update, delete on public.precios_clases to authenticated;

insert into public.precios_clases (grupo, nombre, precio, unidad, detalle, orden)
select * from (values
  ('adultos','Individual',15000,'por clase',null,1),
  ('adultos','2 personas',12000,'c/u por clase',null,2),
  ('adultos','3 personas',8000,'c/u por clase',null,3),
  ('ninos','Clase',7500,'por clase',null,4),
  ('ninos','Pack mensual',50000,'por mes','8 clases en el mes garantizadas',5)
) v(grupo, nombre, precio, unidad, detalle, orden)
where not exists (select 1 from public.precios_clases);
