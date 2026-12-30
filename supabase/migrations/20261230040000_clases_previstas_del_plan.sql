-- Próximas clases de un plan de trabajo: ordenadas y sin fecha, hasta que se dan.
-- Quedan dentro de alumno_planes, que ya es solo para administradores: no se abre nada nuevo.
-- Se puede correr más de una vez.

-- [{ "titulo": "Clase 3: revés y rulo", "trabajar": "Entrada en calor (10 min): ..." }]
alter table public.alumno_planes add column if not exists clases jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';

-- Tiene que decir: columna = 1, protegida = true, publico_puede_leer = false.
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'alumno_planes' and column_name = 'clases') as columna,
       (select relrowsecurity from pg_class where oid = 'public.alumno_planes'::regclass) as protegida,
       has_table_privilege('anon', 'public.alumno_planes', 'select') as publico_puede_leer;
