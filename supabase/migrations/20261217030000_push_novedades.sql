-- Avisos push de novedades para jugadores (con permiso): torneos nuevos, horarios liberados, eventos.
-- La misma tabla de los administradores, con dos marcas: admin (avisos de reservas) y novedades (avisos del club).
alter table public.push_suscripciones add column if not exists admin boolean not null default true;
alter table public.push_suscripciones add column if not exists novedades boolean not null default false;
alter table public.push_suscripciones alter column perfil_id drop not null;
create index if not exists push_novedades_idx on public.push_suscripciones (novedades) where novedades;
-- El alta/baja la sigue haciendo la función "push" (service role). Nadie lee la tabla desde la web salvo el admin.
