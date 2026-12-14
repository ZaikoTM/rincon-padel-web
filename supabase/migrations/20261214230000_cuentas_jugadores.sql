-- ============================================================
-- RINCÓN PÁDEL — Cuentas de jugadores
-- Foto de perfil, redes, categoría y posición de juego.
-- Se puede correr más de una vez.
-- ============================================================
alter table public.perfiles add column if not exists foto_url text;
alter table public.perfiles add column if not exists instagram text;
alter table public.perfiles add column if not exists facebook text;
alter table public.perfiles add column if not exists categoria text;
alter table public.perfiles add column if not exists posicion text;
alter table public.perfiles add column if not exists sobre_mi text;

alter table public.perfiles drop constraint if exists perfiles_posicion_check;
alter table public.perfiles add constraint perfiles_posicion_check
  check (posicion is null or posicion in ('drive', 'reves', 'ambos'));
alter table public.perfiles drop constraint if exists perfiles_largos_check;
alter table public.perfiles add constraint perfiles_largos_check
  check (coalesce(length(instagram), 0) <= 60 and coalesce(length(facebook), 0) <= 200
     and coalesce(length(sobre_mi), 0) <= 300 and coalesce(length(foto_url), 0) <= 500);

-- Fotos de perfil: cada jugador sube solo dentro de su carpeta publico/perfiles/<su id>/
drop policy if exists "publico: jugador sube su foto" on storage.objects;
create policy "publico: jugador sube su foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'publico' and (storage.foldername(name))[1] = 'perfiles'
              and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "publico: jugador borra su foto" on storage.objects;
create policy "publico: jugador borra su foto" on storage.objects for delete to authenticated
  using (bucket_id = 'publico' and (storage.foldername(name))[1] = 'perfiles'
         and (storage.foldername(name))[2] = auth.uid()::text);

-- Apodo / nombre visible (ej. "Aguswei7")
alter table public.perfiles add column if not exists apodo text;
alter table public.perfiles drop constraint if exists perfiles_apodo_check;
alter table public.perfiles add constraint perfiles_apodo_check check (apodo is null or length(apodo) between 2 and 30);

-- Registro con Google: toma nombre, apellido y foto de la cuenta de Google si no vienen del formulario.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  completo text := coalesce(m ->> 'full_name', m ->> 'name', '');
begin
  insert into public.perfiles (id, nombre, apellido, celular, email, foto_url)
  values (
    new.id,
    coalesce(nullif(m ->> 'nombre', ''), nullif(m ->> 'given_name', ''), split_part(completo, ' ', 1), ''),
    coalesce(nullif(m ->> 'apellido', ''), nullif(m ->> 'family_name', ''), nullif(trim(substr(completo, length(split_part(completo, ' ', 1)) + 1)), ''), ''),
    nullif(m ->> 'celular', ''),
    new.email,
    nullif(coalesce(m ->> 'avatar_url', m ->> 'picture'), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;
