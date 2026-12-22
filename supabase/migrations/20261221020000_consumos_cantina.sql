-- Cantina y artículos deportivos (rp-v53). El menú con los precios lo ve todo el mundo; lo que consume y paga
-- cada uno es PRIVADO: solo lo ven y lo editan los administradores.
-- Se puede correr más de una vez: no pisa los precios que ya se hayan cambiado desde el Panel.

-- ---------- Menú ----------
create table if not exists public.cantina_productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 0),
  categoria text not null default 'comida' check (categoria in ('comida', 'bebida', 'deporte')),
  detalle text not null default '',          -- "4 unidades", "vidrio"…
  sabores text[] not null default '{}',      -- variantes con el mismo precio (empanadas)
  icono text not null default '',            -- dibujo propio de la web (js/componentes/iconosCatalogo.js)
  imagen_url text,                           -- imagen subida desde el Panel; si hay, reemplaza al dibujo
  precio integer not null default 0 check (precio >= 0),
  promo_cantidad integer check (promo_cantidad > 1),   -- "6 por $7.500": se aplica sola, mezclando sabores
  promo_precio integer check (promo_precio >= 0),
  orden integer not null default 0,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  check ((promo_cantidad is null) = (promo_precio is null))
);

insert into public.cantina_productos (nombre, icono, categoria, detalle, sabores, precio, promo_cantidad, promo_precio, orden)
select v.* from (values
  ('Pizza común', 'pizza', 'comida', '', '{}'::text[], 10000, null::integer, null::integer, 10),
  ('Pizza especial', 'pizza_especial', 'comida', '', '{}', 13000, null, null, 20),
  ('Empanadas', 'empanada', 'comida', '', array['Jamón y queso', 'Carne', 'Pollo'], 1500, 6, 7500, 30),
  ('Cono de papas fritas', 'papas', 'comida', '', '{}', 2000, null, null, 40),
  ('Tostados', 'tostado', 'comida', '4 unidades', '{}', 4000, null, null, 50),
  ('Pizzetas', 'pizzeta', 'comida', '6 unidades', '{}', 7500, null, null, 60),
  ('Pebete', 'pebete', 'comida', '', '{}', 2000, null, null, 70),
  ('Sándwich de miga simple', 'miga_simple', 'comida', '2 unidades', '{}', 1500, null, null, 80),
  ('Sándwich de miga doble', 'miga_doble', 'comida', '4 unidades', '{}', 3000, null, null, 90),
  ('Budweiser 1 L', 'cerveza_roja', 'bebida', '', '{}', 5500, null, null, 110),
  ('Corona 1 L', 'cerveza_clara', 'bebida', '', '{}', 6500, null, null, 120),
  ('Stella Artois 1 L', 'cerveza_verde', 'bebida', '', '{}', 6500, null, null, 130),
  ('Fernet', 'fernet', 'bebida', 'vaso grande', '{}', 6500, null, null, 140),
  ('Coca 1,25 L', 'cola_botella', 'bebida', 'vidrio', '{}', 4000, null, null, 150),
  ('Coca vaso grande', 'cola_vaso', 'bebida', '', '{}', 3000, null, null, 160),
  ('Coca vaso chico', 'cola_vaso_chico', 'bebida', '', '{}', 2000, null, null, 170),
  ('Agua', 'agua', 'bebida', '', '{}', 0, null, null, 180),
  ('Cubregrip', 'grip', 'deporte', '', '{}', 4000, null, null, 210)
) as v(nombre, icono, categoria, detalle, sabores, precio, promo_cantidad, promo_precio, orden)
where not exists (select 1 from public.cantina_productos);

-- ---------- Cuentas ----------
-- Una cuenta es de un turno, de alguien en un torneo o de una persona suelta. La de un turno tiene siempre el mismo id
-- (sale del turno), así dos celulares que la abren a la vez no la duplican.
create table if not exists public.consumos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'persona' check (tipo in ('turno', 'torneo', 'persona')),
  fecha date not null,                       -- día en que cuenta en la Caja
  reserva_id uuid references public.reservas(id) on delete set null,
  fijo_id uuid references public.turnos_fijos(id) on delete set null,
  torneo_id uuid references public.torneos(id) on delete set null,
  torneo_nombre text,
  nombre text not null default '',           -- queda guardado aunque se borre el turno
  celular text,
  hora integer,                              -- minutos desde las 00:00 del día del turno
  personas jsonb not null default '[]' check (jsonb_typeof(personas) = 'array'),  -- entre quiénes se divide: [{ id, nombre, celular }]
  creado_en timestamptz not null default now()
);
create index if not exists consumos_fecha_idx on public.consumos (fecha);
create index if not exists consumos_reserva_idx on public.consumos (reserva_id) where reserva_id is not null;

create table if not exists public.consumo_items (
  id uuid primary key default gen_random_uuid(),
  consumo_id uuid not null references public.consumos(id) on delete cascade,
  fecha date not null,
  producto_id uuid references public.cantina_productos(id) on delete set null,
  -- Copia del menú al momento de anotar: si después cambia el precio, lo viejo no se toca.
  nombre text not null,
  categoria text not null default 'comida',
  sabor text,
  precio integer not null default 0 check (precio >= 0),
  promo_cantidad integer,
  promo_precio integer,
  cantidad integer not null default 1 check (cantidad > 0),
  para text[] not null default '{}',         -- ids de personas de la cuenta; vacío = entre todos
  creado_en timestamptz not null default now()
);
create index if not exists consumo_items_consumo_idx on public.consumo_items (consumo_id);
create index if not exists consumo_items_fecha_idx on public.consumo_items (fecha);

create table if not exists public.consumo_pagos (
  id uuid primary key default gen_random_uuid(),
  consumo_id uuid not null references public.consumos(id) on delete cascade,
  fecha date not null,                       -- la de la cuenta; el día del pago es creado_en
  persona text,                              -- id de la persona de la cuenta; vacío = pago de la cuenta entera
  nombre text not null default '',
  monto integer not null check (monto > 0),
  forma text not null check (forma in ('efectivo', 'transferencia', 'mercado_pago', 'otro')),
  creado_en timestamptz not null default now()
);
create index if not exists consumo_pagos_consumo_idx on public.consumo_pagos (consumo_id);
create index if not exists consumo_pagos_fecha_idx on public.consumo_pagos (fecha);

-- ---------- Permisos y registro de cambios ----------
do $$
declare t text;
begin
  foreach t in array array['cantina_productos', 'consumos', 'consumo_items', 'consumo_pagos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.es_admin()) with check (public.es_admin())', t || '_admin', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    if to_regprocedure('public.registrar_cambio()') is not null then
      execute format('drop trigger if exists registrar_cambio on public.%I', t);
      execute format('create trigger registrar_cambio after insert or update or delete on public.%I for each row execute function public.registrar_cambio()', t);
    end if;
  end loop;
end $$;

-- El menú activo es público: es la lista de precios de la web.
drop policy if exists cantina_productos_ver on public.cantina_productos;
create policy cantina_productos_ver on public.cantina_productos for select to anon, authenticated using (activo);
grant select on public.cantina_productos to anon;

-- ---------- Si el turno cambia de día u hora, la cuenta lo sigue ----------
create or replace function public.consumos_seguir_reserva() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ar timestamp := new.inicio at time zone 'America/Argentina/Buenos_Aires';
  dia date := (ar - interval '3 hours')::date;
begin
  update consumos set fecha = dia, hora = round(extract(epoch from ar - dia::timestamp) / 60)::int where reserva_id = new.id;
  update consumo_items i set fecha = dia from consumos c where c.id = i.consumo_id and c.reserva_id = new.id and i.fecha <> dia;
  update consumo_pagos p set fecha = dia from consumos c where c.id = p.consumo_id and c.reserva_id = new.id and p.fecha <> dia;
  return null;
end $$;
revoke execute on function public.consumos_seguir_reserva() from public, anon, authenticated;
drop trigger if exists consumos_seguir on public.reservas;
create trigger consumos_seguir after update of inicio on public.reservas
  for each row when (new.inicio is distinct from old.inicio) execute function public.consumos_seguir_reserva();

-- Que la web vea las tablas nuevas enseguida.
notify pgrst, 'reload schema';
