-- Andes IPA, snacks, tubos de pelotas y colores del cubregrip (rp-v53). Va después de 20261221020000_consumos_cantina.sql.
-- Se puede correr más de una vez: no repite productos ni pisa precios cambiados desde el Panel.
alter table public.cantina_productos drop constraint if exists cantina_productos_categoria_check;
alter table public.cantina_productos add constraint cantina_productos_categoria_check check (categoria in ('comida', 'bebida', 'snack', 'deporte'));

insert into public.cantina_productos (nombre, icono, categoria, detalle, precio, orden)
select v.* from (values
  ('Andes IPA 1 L', 'andes_ipa', 'bebida', '', 6500, 135),
  ('Papas fritas clásicas', 'papas_clasicas', 'snack', '', 2500, 191),
  ('Papas fritas asado criollo', 'papas_asado', 'snack', '', 2700, 192),
  ('Papas fritas cheddar', 'papas_cheddar', 'snack', '', 2700, 193),
  ('Papas fritas cheddar, panceta y verdeo', 'papas_cheddar_panceta', 'snack', '', 2700, 194),
  ('Papas fritas provenzal', 'papas_provenzal', 'snack', '', 2700, 195),
  ('Maní sabor jamón', 'mani_jamon', 'snack', '', 2500, 196),
  ('Maní con manteca', 'mani_manteca', 'snack', '', 2500, 197),
  ('Palitos salados', 'palitos', 'snack', '', 2000, 198),
  ('Chizitos', 'chizitos', 'snack', 'palitos de maíz sabor queso', 2000, 199),
  ('Tubo de pelotas OD PRO Luxury', 'pelotas_od_pro', 'deporte', '2 unidades', 10000, 220),
  ('Tubo de pelotas WINar', 'pelotas_winar', 'deporte', '2 unidades', 12000, 230)
) as v(nombre, icono, categoria, detalle, precio, orden)
where not exists (select 1 from public.cantina_productos p where p.nombre = v.nombre);

-- Cubregrip: los tres colores.
update public.cantina_productos set sabores = array['Negro', 'Azul', 'Naranja']
where nombre = 'Cubregrip' and icono = 'grip' and sabores = '{}';

select nombre, precio from public.cantina_productos where orden = 135 or categoria in ('snack', 'deporte') order by orden;
