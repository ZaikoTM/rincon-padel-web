-- rp-v43: suma el súper tie-break a 11 como desempate posible en partidos.formato_resultado.
alter table public.partidos drop constraint if exists partidos_formato_resultado_check;
alter table public.partidos
  add constraint partidos_formato_resultado_check
  check (formato_resultado is null or formato_resultado ~ '^g(4|6)-(tb7|stb10|stb11|set)$');
