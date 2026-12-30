-- Fotos PRIVADAS de alumnos y grupos (son menores de edad): solo las ven los administradores, dentro del panel.
-- Van en un depósito propio y privado, "alumnos". Nunca en "publico", que lo puede abrir cualquiera.
-- Se puede correr más de una vez.

alter table public.alumnos add column if not exists foto text;       -- ruta dentro del depósito, no una dirección web
alter table public.alumno_grupos add column if not exists foto text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('alumnos', 'alumnos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "alumnos: solo admin" on storage.objects;
create policy "alumnos: solo admin" on storage.objects for all to authenticated
  using (bucket_id = 'alumnos' and public.es_admin())
  with check (bucket_id = 'alumnos' and public.es_admin());

-- Candado: aunque algún día se agregue otra regla más abierta, este depósito sigue siendo solo de administradores.
drop policy if exists "alumnos: candado" on storage.objects;
create policy "alumnos: candado" on storage.objects as restrictive for all to public
  using (case when bucket_id = 'alumnos' then public.es_admin() else true end)
  with check (case when bucket_id = 'alumnos' then public.es_admin() else true end);

notify pgrst, 'reload schema';

-- Tiene que decir: privado = true, reglas = 2.
select not b.public as privado,
       (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'alumnos: %') as reglas
from storage.buckets b where b.id = 'alumnos';
