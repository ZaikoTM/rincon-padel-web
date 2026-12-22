-- A quién le transfirieron y "paga después" (rp-v59). Solo lo ve y lo carga el administrador.
-- Se puede correr más de una vez.

-- A quién transfirieron: texto libre; el panel sugiere los que ya se usaron.
alter table public.consumo_pagos add column if not exists destino text;
alter table public.reservas add column if not exists saldo_destino text;
alter table public.reservas add column if not exists sena_destino text;

-- La cuenta quedó anotada para pagar otro día.
alter table public.consumos add column if not exists paga_despues boolean not null default false;

-- Cubregrip: un solo producto, sin elegir color.
update public.cantina_productos set sabores = '{}' where nombre = 'Cubregrip' and sabores <> '{}';

notify pgrst, 'reload schema';
select nombre, precio, sabores from public.cantina_productos where nombre = 'Cubregrip';
