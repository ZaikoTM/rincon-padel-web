-- Cambios de productos y precios (rp-v54). Va después de 20261221030000_snacks_y_pelotas.sql.
-- Se puede correr más de una vez. Lo ya anotado no cambia: cada consumo guarda su nombre y su precio.

-- Los reemplazados no se borran: quedan ocultos, y se pueden volver a mostrar desde el Panel.
update public.cantina_productos p set activo = false
from (values ('Budweiser 1 L', 'Santa Fe 1 L'), ('Stella Artois 1 L', 'Heineken 1 L'), ('Andes IPA 1 L', 'Imperial IPA 1 L')) as c(viejo, nuevo)
where p.nombre = c.viejo and not exists (select 1 from public.cantina_productos n where n.nombre = c.nuevo);

insert into public.cantina_productos (nombre, icono, categoria, detalle, precio, orden)
select v.* from (values
  ('Porción de papas fritas', 'papas_porcion', 'comida', '', 5000, 45),
  ('Santa Fe 1 L', 'santa_fe', 'bebida', '', 5500, 110),
  ('Heineken 1 L', 'heineken', 'bebida', '', 7500, 130),
  ('Imperial IPA 1 L', 'imperial_ipa', 'bebida', '', 6500, 135),
  ('Sprite 1,25 L', 'sprite_botella', 'bebida', 'vidrio', 4500, 152),
  ('Fanta 1,25 L', 'fanta_botella', 'bebida', 'vidrio', 4500, 154)
) as v(nombre, icono, categoria, detalle, precio, orden)
where not exists (select 1 from public.cantina_productos p where p.nombre = v.nombre);

-- Solo si siguen con el precio anterior, para no pisar un cambio hecho desde el Panel.
update public.cantina_productos set precio = 3000 where nombre = 'Cono de papas fritas' and precio = 2000;
update public.cantina_productos set precio = 4500 where nombre = 'Coca 1,25 L' and precio = 4000;

select nombre, precio, activo from public.cantina_productos where categoria = 'bebida' or nombre ilike '%papas fritas' order by orden, activo desc;
