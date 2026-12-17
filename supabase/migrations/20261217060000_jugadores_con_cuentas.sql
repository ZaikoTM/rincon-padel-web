-- Ranking → Jugadores muestra a TODOS los jugadores registrados (cuentas de la web), aunque no hayan jugado torneos.
-- Se suman las cuentas que todavía no tienen ficha de jugador (ni asociada ni con el mismo nombre y apellido).
-- Nunca se muestran celular ni email. Foto, posición, apodo y "sobre mí" solo si el jugador lo permite.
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
  left join public.perfiles p on p.id = j.perfil_id
  union all
  select p.id, btrim(p.nombre), btrim(p.apellido),
         case when p.categoria ~ '^[0-9]+[CD]$' then array[p.categoria] else '{}'::text[] end,
         true, true,
         case when p.perfil_publico then p.foto_url end,
         case when p.perfil_publico then p.posicion end,
         case when p.perfil_publico then p.apodo end,
         case when p.perfil_publico then p.sobre_mi end,
         case when p.perfil_publico and p.publico_redes then p.instagram end,
         case when p.perfil_publico and p.publico_redes then p.facebook end
  from public.perfiles p
  where coalesce(btrim(p.nombre), '') <> '' and coalesce(btrim(p.apellido), '') <> ''
    and not exists (select 1 from public.jugadores j where j.perfil_id = p.id or j.solicitud_perfil_id = p.id)
    and not exists (select 1 from public.jugadores j where public.clave_jugador(j.nombre || ' ' || j.apellido) = public.clave_jugador(p.nombre || ' ' || p.apellido));
grant select on public.jugadores_publicos to anon, authenticated;
