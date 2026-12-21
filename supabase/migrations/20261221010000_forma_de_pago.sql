-- Forma de pago de los turnos (rp-v48). Se puede correr más de una vez.
-- saldo_pagos: cómo se pagó el saldo, { "efectivo": 10000, "transferencia": 10000 }. Vacío = no se anotó.
-- sena_forma: cómo se pagó la seña de un turno agendado a mano (las de la web son siempre Mercado Pago).
alter table public.reservas add column if not exists saldo_pagos jsonb;
alter table public.reservas add column if not exists sena_forma text;

alter table public.reservas drop constraint if exists reservas_saldo_pagos_valido;
alter table public.reservas add constraint reservas_saldo_pagos_valido check (
  saldo_pagos is null or (
    jsonb_typeof(saldo_pagos) = 'object'
    and saldo_pagos - array['efectivo', 'transferencia', 'mercado_pago', 'otro'] = '{}'::jsonb
  )
);
alter table public.reservas drop constraint if exists reservas_sena_forma_valida;
alter table public.reservas add constraint reservas_sena_forma_valida check (
  sena_forma is null or sena_forma in ('efectivo', 'transferencia', 'mercado_pago', 'otro')
);

-- Que la web vea las columnas nuevas enseguida.
notify pgrst, 'reload schema';
