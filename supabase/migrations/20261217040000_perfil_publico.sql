-- Perfil público del jugador (en Ranking → Jugadores). El jugador elige qué se muestra; el celular NUNCA es público.
alter table public.perfiles add column if not exists perfil_publico boolean not null default true;  -- foto, posición, apodo y "sobre mí"
alter table public.perfiles add column if not exists publico_redes boolean not null default false; -- Instagram y Facebook

-- La vista pública suma datos del perfil SOLO si la ficha está asociada a una cuenta y el jugador lo permite.
drop view if exists public.jugadores_publicos;
create view public.jugadores_publicos with (security_invoker = false) as
  select j.id, j.nombre, j.apellido, j.categorias, (j.perfil_id is not null) as tiene_cuenta, j.activo,
         case when p.perfil_publico then p.foto_url end as foto_url,
         case when p.perfil_publico then p.posicion end as posicion,
         case when p.perfil_publico then p.apodo end as apodo,
         case when p.perfil_publico then p.sobre_mi end as sobre_mi,
         case when p.perfil_publico and p.publico_redes then p.instagram end as instagram,
         case when p.perfil_publico and p.publico_redes then p.facebook end as facebook
  from public.jugadores j
  left join public.perfiles p on p.id = j.perfil_id;
grant select on public.jugadores_publicos to anon, authenticated;
