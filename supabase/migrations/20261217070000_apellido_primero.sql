-- En toda la web los nombres van "Apellido Nombre".
-- 1) Fichas cargadas al revés (el apellido quedó como nombre): se dan vuelta.
update public.jugadores set nombre = apellido, apellido = nombre
 where (public.clave_jugador(nombre), public.clave_jugador(apellido)) in
       (('rothar', 'ivan'), ('poque', 'martin'), ('declercq', 'mauro'), ('flor', 'fabian'));

-- 2) Inscripciones: el texto de cada jugador pasa a ser el de su ficha ("Apellido Nombre").
--    La ficha se reconoce igual (la clave no depende del orden de las palabras).
create or replace function public.vincular_inscripcion() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if new.jugador1_id is null or (tg_op = 'UPDATE' and new.jugador1 is distinct from old.jugador1) then
    new.jugador1_id := public.ficha_jugador(new.jugador1, new.categoria, new.celular1);
  end if;
  if new.jugador2_id is null or (tg_op = 'UPDATE' and new.jugador2 is distinct from old.jugador2) then
    new.jugador2_id := public.ficha_jugador(new.jugador2, new.categoria, new.celular2);
  end if;
  select nullif(btrim(apellido || ' ' || nombre), '') into v from jugadores where id = new.jugador1_id;
  if v is not null then new.jugador1 := v; end if;
  select nullif(btrim(apellido || ' ' || nombre), '') into v from jugadores where id = new.jugador2_id;
  if v is not null then new.jugador2 := v; end if;
  return new;
end $$;

update public.inscripciones i set jugador1 = btrim(j.apellido || ' ' || j.nombre)
  from public.jugadores j where j.id = i.jugador1_id and btrim(j.apellido || ' ' || j.nombre) <> '' and i.jugador1 is distinct from btrim(j.apellido || ' ' || j.nombre);
update public.inscripciones i set jugador2 = btrim(j.apellido || ' ' || j.nombre)
  from public.jugadores j where j.id = i.jugador2_id and btrim(j.apellido || ' ' || j.nombre) <> '' and i.jugador2 is distinct from btrim(j.apellido || ' ' || j.nombre);

-- 3) Reservas hechas con cuenta: el nombre pasa a "Apellido Nombre" según el perfil.
update public.reservas r set nombre = btrim(p.apellido || ' ' || p.nombre)
  from public.perfiles p
 where p.id = r.perfil_id and coalesce(btrim(p.apellido), '') <> '' and coalesce(btrim(p.nombre), '') <> ''
   and public.clave_jugador(r.nombre) = public.clave_jugador(p.nombre || ' ' || p.apellido)
   and r.nombre is distinct from btrim(p.apellido || ' ' || p.nombre);
