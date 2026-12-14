-- ============================================================
-- RINCÓN PÁDEL — Vaciar el proyecto viejo de Supabase (app Streamlit)
-- ⚠️ BORRA TODAS LAS TABLAS, VISTAS Y FUNCIONES DEL ESQUEMA "public".
--    No se puede deshacer. Antes exportá lo que quieras guardar (Table Editor → Export to CSV).
-- No toca: usuarios (Authentication), archivos (Storage) ni extensiones.
-- Después de correrlo, ejecutar las 4 migraciones de supabase/migrations en orden.
-- ============================================================
do $$
declare r record;
begin
  -- Vistas y vistas materializadas
  for r in select schemaname, viewname as n from pg_views where schemaname = 'public' loop
    execute format('drop view if exists public.%I cascade', r.n);
  end loop;
  for r in select matviewname as n from pg_matviews where schemaname = 'public' loop
    execute format('drop materialized view if exists public.%I cascade', r.n);
  end loop;
  -- Tablas (con sus políticas, índices y triggers)
  for r in select tablename as n from pg_tables where schemaname = 'public' loop
    execute format('drop table if exists public.%I cascade', r.n);
  end loop;
  -- Funciones propias (no las de extensiones)
  for r in
    select p.oid::regprocedure as f
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
    where ns.nspname = 'public' and p.prokind in ('f', 'p')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('drop function if exists %s cascade', r.f);
  end loop;
  -- Tipos propios (enums, etc.)
  for r in
    select t.typname as n
    from pg_type t join pg_namespace ns on ns.oid = t.typnamespace
    where ns.nspname = 'public' and t.typtype in ('e', 'd', 'c')
      and (t.typtype <> 'c' or exists (select 1 from pg_class c where c.oid = t.typrelid and c.relkind = 'c'))
      and not exists (select 1 from pg_depend d where d.objid = t.oid and d.deptype = 'e')
  loop
    execute format('drop type if exists public.%I cascade', r.n);
  end loop;
  -- Secuencias sueltas
  for r in select sequence_name as n from information_schema.sequences where sequence_schema = 'public' loop
    execute format('drop sequence if exists public.%I cascade', r.n);
  end loop;
end $$;

-- Control: tiene que devolver 0
select count(*) as tablas_que_quedan from pg_tables where schemaname = 'public';
