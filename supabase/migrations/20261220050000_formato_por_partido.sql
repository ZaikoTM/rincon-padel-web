-- rp-v41: formato propio por partido al cargar el resultado.
-- Ej. una final a 6 games o un partido que se definió con tercer set en vez de tie-break.
-- Valor: 'g<games>-<desempate>' (g4-tb7, g4-stb10, g4-set, g6-tb7, g6-stb10, g6-set). NULL = el formato del torneo.
alter table public.partidos
  add column if not exists formato_resultado text
  check (formato_resultado is null or formato_resultado ~ '^g(4|6)-(tb7|stb10|set)$');

comment on column public.partidos.formato_resultado is 'Formato elegido para este partido al cargar el resultado (NULL = el del torneo).';
