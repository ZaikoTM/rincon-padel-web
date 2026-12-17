-- El jugador cambia el día u horario de su turno (misma duración; la seña pagada pasa al nuevo horario).
-- Se puede con la misma anticipación que para cancelar (config_club.horas_cancelacion, hoy 24 h).
create or replace function public.mover_mi_reserva(p_id uuid, p_inicio timestamptz) returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r reservas; c config_club; v_fin timestamptz; hora_local time; antes text;
begin
  select * into r from reservas where id = p_id for update;
  select * into c from config_club where id = 1;
  if r is null or r.perfil_id is distinct from auth.uid() then raise exception 'Reserva no encontrada'; end if;
  if r.tipo <> 'turno' then raise exception 'Las clases se cambian hablando con el profe.'; end if;
  if r.estado <> 'confirmada' then raise exception 'La reserva no está confirmada'; end if;
  if r.inicio - now() < make_interval(hours => c.horas_cancelacion) then
    raise exception 'Solo se puede cambiar con % h de anticipación. Escribile al club.', c.horas_cancelacion;
  end if;
  if p_inicio < now() + interval '1 hour' then raise exception 'Elegí un horario que no haya pasado.'; end if;
  if p_inicio > now() + interval '30 days' then raise exception 'Podés pasarlo hasta 30 días para adelante.'; end if;
  hora_local := (p_inicio at time zone 'America/Argentina/Buenos_Aires')::time;
  if extract(minute from hora_local)::int % c.paso_min <> 0
     or (hora_local < c.primer_inicio and hora_local > c.ultimo_inicio) then
    raise exception 'Horario fuera del rango del club';
  end if;
  v_fin := p_inicio + make_interval(mins => r.duracion_min);
  if exists (select 1 from bloqueos where tstzrange(inicio, fin) && tstzrange(p_inicio, v_fin)) or public.choca_con_fijo(p_inicio, v_fin) then
    raise exception 'Ese horario está ocupado. Elegí otro.';
  end if;
  antes := to_char(r.inicio at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI');
  begin
    update reservas set inicio = p_inicio, fin = v_fin where id = p_id returning * into r;
  exception when exclusion_violation then
    raise exception 'Ese horario se acaba de ocupar. Elegí otro.';
  end;
  insert into public.notificaciones (tipo, titulo, detalle, enlace)
  values ('reserva', 'Turno cambiado', r.nombre || ' · ' || antes || ' → ' || to_char(p_inicio at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI'), 'admin.html#agenda');
  return r;
end $$;
revoke execute on function public.mover_mi_reserva(uuid, timestamptz) from public, anon;
grant execute on function public.mover_mi_reserva(uuid, timestamptz) to authenticated;
