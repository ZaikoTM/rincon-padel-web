import test from "node:test";
import assert from "node:assert/strict";
import { comoTurno, debeFijo, idCobroFijo, precioFijo } from "../js/padel/cobrosFijos.js";
import { idCuentaFijo } from "../js/padel/consumos.js";
import { resumirCaja } from "../js/servicios/caja.js";
import { textoSaldo } from "../js/padel/pagos.js";
import * as R from "../js/offline/reglas.js";

const FIJO = "3f0c9a52-7b1e-4c55-9d20-ab12cd34ef56";
const cobro = (extra) => ({ id: "x", fijo_id: FIJO, fecha: "2026-12-29", nombre: "Joaquín", monto: 25000, pagos: { efectivo: 25000 }, destino: null, ...extra });

test("cada semana tiene su propio cobro, y no se confunde con la cuenta de la cantina", () => {
  const a = idCobroFijo(FIJO, "2026-12-29"), b = idCobroFijo(FIJO, "2027-01-05");
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.notEqual(a, b);
  assert.equal(a, idCobroFijo(FIJO, "2026-12-29"));
  assert.notEqual(a, idCuentaFijo(FIJO, "2026-12-29"));
});

test("lo que falta cobrar cuenta desde el 29/12", () => {
  assert.equal(debeFijo("2026-12-23", null), false);
  assert.equal(debeFijo("2026-12-29", null), true);
  assert.equal(debeFijo("2026-12-29", cobro()), false);
});

test("los turnos fijos suman en la Caja: total, forma de pago, a quién transfirieron, día y por cobrar", () => {
  const c = resumirCaja([], [], "2026-12-30", [], {
    cobros: [cobro(), cobro({ monto: 20000, pagos: { efectivo: 5000, transferencia: 15000 }, destino: "Augusto" })],
    deben: [{ fecha: "2026-12-29", cancha: 25000 }],
  });
  assert.deepEqual(c.fijos, { cantidad: 3, cobrado: 45000, pendiente: 25000 });
  assert.equal(c.cobrado, 45000);
  assert.equal(c.pendiente, 25000);
  assert.deepEqual(c.turnos.formas.map((f) => [f.id, f.monto]), [["efectivo", 30000], ["transferencia", 15000]]);
  assert.deepEqual(c.destinos, [{ nombre: "Augusto", monto: 15000, cantidad: 1 }]);
  assert.deepEqual(c.dias.map((d) => [d.dia, d.turnos]), [["2026-12-29", 45000]]);
  assert.equal(textoSaldo(comoTurno(cobro({ pagos: { efectivo: 5000, transferencia: 15000 } }))), "Efectivo + Transferencia");
});

test("se puede cobrar, corregir y deshacer sin internet", () => {
  for (const accion of ["insertar", "actualizar", "borrar"]) assert.equal(R.sePuedeAnotar(accion, "fijo_cobros", cobro()), true);
  assert.ok(R.TABLAS_COPIA.includes("fijo_cobros"));
});

test("cada turno fijo paga la tarifa normal o su precio propio", () => {
  const tarifas = [{ minutos: 90, precio: 20000 }, { minutos: 120, precio: 25000 }];
  assert.equal(precioFijo({ duracion_min: 120 }, tarifas), 25000);
  assert.equal(precioFijo({ duracion_min: 120, precio: 30000 }, tarifas), 30000);
  assert.equal(precioFijo({ duracion_min: 90, precio: null }, tarifas), 20000);
});
