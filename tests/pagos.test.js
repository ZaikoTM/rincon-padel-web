import test from "node:test";
import assert from "node:assert/strict";
import { repartirEnPartes, repartoSaldo, textoSaldo, totalesPorForma, totalesPorDestino, montoSaldo } from "../js/padel/pagos.js";

const turno = (extra = {}) => ({ canal: "admin", precio_total: 20000, sena: 10000, sena_pagada: false, saldo_cobrado: true, ...extra });

test("saldo con una sola forma de pago", () => {
  const r = turno({ saldo_pagos: { efectivo: 20000 } });
  assert.equal(textoSaldo(r), "Efectivo");
  assert.deepEqual(repartoSaldo(r), { efectivo: 20000 });
});

test("pago mixto: muestra las dos formas y reparte los montos", () => {
  const r = turno({ saldo_pagos: { transferencia: 12000, efectivo: 8000 } });
  assert.equal(textoSaldo(r), "Efectivo + Transferencia");
  assert.deepEqual(repartoSaldo(r), { efectivo: 8000, transferencia: 12000 });
});

test("si cambia el precio después de cobrar, el reparto sigue sumando el saldo", () => {
  const r = turno({ precio_total: 25000, saldo_pagos: { efectivo: 6667, transferencia: 13333 } });
  assert.equal(Object.values(repartoSaldo(r)).reduce((a, b) => a + b, 0), 25000);
});

test("los cobros viejos quedan sin detallar y lo no cobrado no suma", () => {
  assert.equal(textoSaldo(turno()), "");
  assert.deepEqual(repartoSaldo(turno()), { sin_detallar: 20000 });
  assert.deepEqual(repartoSaldo(turno({ saldo_cobrado: false })), {});
});

test("totales por forma: suma señas y saldos, y la seña de la web es Mercado Pago", () => {
  const lista = [
    turno({ canal: "web", sena_pagada: true, saldo_pagos: { efectivo: 10000 } }),
    turno({ sena_pagada: true, sena_forma: "transferencia", saldo_cobrado: false }),
    turno({ saldo_pagos: { efectivo: 5000, otro: 15000 } }),
    turno(),
  ];
  assert.equal(montoSaldo(lista[0]), 10000);
  assert.deepEqual(totalesPorForma(lista).map((x) => [x.id, x.monto]), [
    ["efectivo", 15000], ["transferencia", 10000], ["mercado_pago", 10000], ["otro", 15000], ["sin_detallar", 20000],
  ]);
});

test("a quién le transfirieron: turnos y cantina, sin contar el efectivo", () => {
  const r = turno({ saldo_pagos: { efectivo: 5000, transferencia: 15000 }, saldo_destino: "Augusto" });
  const t = totalesPorDestino([r, turno({ saldo_pagos: { efectivo: 20000 } })], [{ destino: "Augusto", monto: 3000 }, { destino: "Lucía", monto: 1000 }, { destino: null, monto: 9000 }]);
  assert.deepEqual(t.map((x) => [x.nombre, x.monto, x.cantidad]), [["Augusto", 18000, 2], ["Lucía", 1000, 1]]);
});

test("pago combinado de varias deudas juntas: cada una queda saldada y cada forma suma lo suyo", () => {
  const filas = repartirEnPartes([5000, 13000, 2000], [{ forma: "efectivo", monto: 8000 }, { forma: "transferencia", monto: 12000, destino: "Augusto" }]);
  assert.deepEqual(filas, [
    { forma: "efectivo", monto: 5000, i: 0 }, { forma: "efectivo", monto: 3000, i: 1 },
    { forma: "transferencia", monto: 10000, destino: "Augusto", i: 1 }, { forma: "transferencia", monto: 2000, destino: "Augusto", i: 2 },
  ]);
  assert.deepEqual(repartirEnPartes([33000], [{ forma: "otro", monto: 33000 }]), [{ forma: "otro", monto: 33000, i: 0 }]);
});
