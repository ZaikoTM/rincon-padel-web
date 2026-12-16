-- Flyer del CPV (sáb 19/12) con el logo del CPV arriba en lugar del de Rincón Pádel.
update public.bloqueos
   set imagen_url = '/assets/eventos/cpv-2026-12-19-v2.webp'
 where imagen_url = '/assets/eventos/cpv-2026-12-19.webp';
