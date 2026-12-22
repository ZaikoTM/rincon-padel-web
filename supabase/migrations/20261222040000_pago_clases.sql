-- Forma de pago del cobro de clases y a quién se transfirió. Se puede correr más de una vez.
-- pagos: { "efectivo": 6000, "transferencia": 6000 }, igual que reservas.saldo_pagos. Vacío = no se anotó.
-- destino: a quién le transfirieron la parte que no fue en efectivo.
alter table public.clase_cobros add column if not exists pagos jsonb;
alter table public.clase_cobros add column if not exists destino text;

alter table public.clase_cobros drop constraint if exists clase_cobros_pagos_valido;
alter table public.clase_cobros add constraint clase_cobros_pagos_valido check (
  pagos is null or (
    jsonb_typeof(pagos) = 'object'
    and pagos - array['efectivo', 'transferencia', 'mercado_pago', 'otro'] = '{}'::jsonb
  )
);

-- Que la web vea las columnas nuevas enseguida.
notify pgrst, 'reload schema';
