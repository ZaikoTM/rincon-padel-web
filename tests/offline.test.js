import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../js/offline/reglas.js";

const op = (x) => ({ n: 1, estado: "pendiente", accion: "actualizar", tabla: "reservas", id: "r1", valores: {}, base: {}, ...x });

test("filtrar responde como la base: fechas con distinta zona, null y orden", () => {
  const filas = [{ id: "a", inicio: "2026-12-26T23:00:00+00:00", n: 2 }, { id: "b", inicio: "2026-12-26T10:00:00+00:00", n: null }, { id: "c", inicio: "2026-12-27T10:00:00+00:00", n: 1 }];
  assert.deepEqual(R.filtrar(filas, { gte: { inicio: "2026-12-26T20:00:00-03:00" } }).map((x) => x.id), ["a", "c"]);
  assert.deepEqual(R.filtrar(filas, { gt: { n: 0 }, orden: "n" }).map((x) => x.id), ["c", "a"]);
  assert.deepEqual(R.filtrar(filas, { in: { id: ["a", "b"] }, orden: "inicio", desc: true, limite: 1 }).map((x) => x.id), ["a"]);
});

test("las reservas más viejas que la copia no se dan por completas", () => {
  const copia = { desde: "2026-09-01T03:00:00Z", filas: [] };
  assert.equal(R.alcanza(copia, { gte: { inicio: "2026-12-01T03:00:00Z" } }), true);
  assert.equal(R.alcanza(copia, { gte: { inicio: "2026-08-01T03:00:00Z" } }), false);
  assert.equal(R.alcanza(copia, {}), false);
  assert.equal(R.alcanza(null, {}), false);
});

test("los pendientes se ven sobre la copia, en orden", () => {
  const cola = [
    op({ n: 1, accion: "insertar", id: "r2", valores: { nombre: "Nuevo", estado: "confirmada" } }),
    op({ n: 2, id: "r2", valores: { saldo_cobrado: true } }),
    op({ n: 3, accion: "borrar", id: "r3" }),
  ];
  const r = R.conPendientes("reservas", [{ id: "r1" }, { id: "r3" }], cola);
  assert.deepEqual(r.map((x) => x.id), ["r1", "r2"]);
  assert.equal(r[1].saldo_cobrado, true);
  assert.equal(r[1].tipo, "turno");
  assert.equal(r[1]._pendiente, true);
  assert.equal(r[0]._pendiente, undefined);
});

test("cobrar un saldo: entra, ya estaba o alguien lo cobró distinto", () => {
  const o = op({ valores: { saldo_cobrado: true, saldo_pagos: { efectivo: 10000 } }, base: { saldo_cobrado: false, saldo_pagos: null, estado: "confirmada" } });
  assert.deepEqual(R.decidirActualizar(o, { estado: "confirmada", saldo_cobrado: false, saldo_pagos: null }), { subir: o.valores });
  assert.deepEqual(R.decidirActualizar(o, { estado: "confirmada", ...o.valores }), { listo: true });
  const otro = { estado: "confirmada", saldo_cobrado: true, saldo_pagos: { transferencia: 10000 } };
  assert.equal(R.decidirActualizar(o, otro).conflicto, "cambiado");
  assert.deepEqual(R.decidirActualizar({ ...o, forzar: true }, otro), { subir: o.valores });
  assert.equal(R.decidirActualizar(o, { estado: "cancelada", saldo_cobrado: false, saldo_pagos: null }).conflicto, "cancelado");
  assert.equal(R.decidirActualizar(o, null).conflicto, "borrado");
});

test("una seña vencida que al final se pagó no se marca vencida", () => {
  const o = op({ valores: { estado: "expirada" }, base: { estado: "pendiente_pago" } });
  assert.deepEqual(R.decidirActualizar(o, { estado: "confirmada" }), { listo: true });
  assert.deepEqual(R.decidirActualizar(o, { estado: "pendiente_pago" }), { subir: o.valores });
});

test("“no viene esta semana” se suma a lo que otro haya liberado", () => {
  const o = op({ tabla: "turnos_fijos", valores: { excepciones: ["2026-12-20", "2026-12-27"] }, base: { excepciones: ["2026-12-20"] } });
  assert.deepEqual(R.decidirActualizar(o, { excepciones: ["2026-12-20", "2027-01-03"] }), { subir: { excepciones: ["2026-12-20", "2027-01-03", "2026-12-27"] } });
});

test("borrar un cobro que mientras tanto se cobró pide confirmación", () => {
  const o = op({ tabla: "clase_cobros", accion: "borrar", base: { cobrado: false } });
  assert.equal(R.decidirBorrar(o, { cobrado: true }).conflicto, "cambiado");
  assert.deepEqual(R.decidirBorrar(o, null), { listo: true });
});

test("lo que depende de un turno para revisar espera, y lo demás sigue", () => {
  const cola = [
    op({ n: 1, accion: "insertar", id: "r9", estado: "conflicto" }),
    op({ n: 2, id: "r9", valores: { saldo_cobrado: true } }),
    op({ n: 3, accion: "insertar", tabla: "clase_cobros", id: "c1", valores: { reserva_id: "r9" } }),
    op({ n: 4, id: "r1" }),
  ];
  assert.deepEqual(cola.slice(1).map((o) => R.frenadaPor(o, cola)?.n ?? null), [1, 1, null]);
  assert.deepEqual(R.dependientes(cola[0], cola).map((o) => o.n), [2, 3]);
});

test("se distingue un corte de un rechazo", () => {
  assert.equal(R.esErrorDeRed(new TypeError("Failed to fetch")), true);
  assert.equal(R.esErrorDeRed({ message: "upstream", status: 503 }), true);
  assert.equal(R.esErrorDeRed({ message: "conflicting key value violates exclusion constraint", status: 409 }), false);
});
