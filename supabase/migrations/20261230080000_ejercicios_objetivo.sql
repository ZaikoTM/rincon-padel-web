-- Para cuántos alumnos es cada ejercicio, qué trabaja y qué se quiere lograr. Se puede correr más de una vez.
alter table public.ejercicios add column if not exists personas_min int;   -- sin contar al profe
alter table public.ejercicios add column if not exists personas_max int;   -- vacío: o más
alter table public.ejercicios add column if not exists objetivo text not null default '';
alter table public.ejercicios add column if not exists lograr text not null default '';
