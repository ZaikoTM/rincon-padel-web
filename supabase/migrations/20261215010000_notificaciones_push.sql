-- Notificaciones push al celular de los administradores (web instalada). Se puede correr más de una vez.
create table if not exists public.push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  dispositivo text,
  creada_en timestamptz not null default now()
);
alter table public.push_suscripciones enable row level security;
drop policy if exists "push: admin ve todo" on public.push_suscripciones;
create policy "push: admin ve todo" on public.push_suscripciones for select to authenticated using (public.es_admin());
drop policy if exists "push: cada uno borra las suyas" on public.push_suscripciones;
create policy "push: cada uno borra las suyas" on public.push_suscripciones for delete to authenticated using (perfil_id = auth.uid());
-- El alta la hace la función "push" (service role), solo para administradores.
