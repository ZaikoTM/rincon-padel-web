-- ============================================================
-- RINCÓN PÁDEL — Crear el perfil de los usuarios que ya existían en el proyecto viejo
-- Correr UNA vez, después de las 4 migraciones. Se puede repetir sin problema.
-- (El celular queda vacío: cada uno lo completa en "Mi cuenta".)
-- ============================================================
insert into public.perfiles (id, nombre, apellido, email)
select u.id,
       coalesce(u.raw_user_meta_data ->> 'nombre', u.raw_user_meta_data ->> 'name', ''),
       coalesce(u.raw_user_meta_data ->> 'apellido', ''),
       u.email
from auth.users u
on conflict (id) do nothing;

select count(*) as perfiles from public.perfiles;
