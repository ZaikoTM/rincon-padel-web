import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../js/padel/consumos.js";
import { resumirCaja } from "../js/servicios/caja.js";
import { dependientes, frenadaPor } from "../js/offline/reglas.js";

const P = (...ids) => ids.map((id) => ({ id, nombre: id }));
const item = (id, precio, cantidad = 1, extra = {}) => ({ id, consumo_id: "c", producto_id: extra.producto_id || id, nombre: id, precio, cantidad, para: [], ...extra });
const pago = (monto, persona = null, forma = "efectivo") => ({ id: "p" + monto + persona, consumo_id: "c", monto, persona, forma });
const suma = (l, k) => l.reduce((s, x) => s + x[k], 0);

test("3 cervezas entre 4: cuánto paga cada uno", () => {
  const r = C.resumirCuenta({ personas: P("a", "b", "c", "d") }, [item("bud", 5500, 3)], []);
  assert.equal(r.total, 16500);
  assert.deepEqual(r.personas.map((p) => p.debe), [4125, 4125, 4125, 4125]);
});

test("media docena de empanadas: la promo mezcla gustos y se repite", () => {
  const emp = (sabor, n) => item(sabor, 1500, n, { producto_id: "e", promo_cantidad: 6, promo_precio: 7500 });
  const total = (...is) => suma(C.conImportes(is), "importe");
  assert.equal(total(emp("carne", 5)), 7500);
  assert.equal(total(emp("carne", 4), emp("pollo", 2)), 7500);
  assert.equal(total(emp("carne", 7), emp("pollo", 6)), 16500);
});

test("la división siempre suma justo, aunque no dé redondo", () => {
  const r = C.resumirCuenta({ personas: P("a", "b", "c") }, [item("x", 10000), item("y", 2000, 1, { para: ["a", "b"] })], []);
  assert.equal(suma(r.personas, "toca"), 12000);
  assert.deepEqual(r.personas.map((p) => p.toca).sort(), [3333, 4333, 4334]);
});

test("cada uno paga lo suyo; si alguien puso de más, los otros deben menos", () => {
  const items = [item("x", 8000), item("fernet", 6500, 1, { para: ["b"] })];
  const r = C.resumirCuenta({ personas: P("a", "b") }, items, [pago(4000, "a")]);
  assert.deepEqual(r.personas.map((p) => p.debe), [0, 10500]);
  const mesa = C.resumirCuenta({ personas: P("a", "b") }, items, [pago(14500)]);
  assert.deepEqual([mesa.falta, ...mesa.personas.map((p) => p.debe)], [0, 0, 0]);
  const mas = C.resumirCuenta({ personas: P("a", "b", "c") }, [item("x", 9000)], [pago(4500, "a")]);
  assert.deepEqual(mas.personas.map((p) => p.debe), [0, 2250, 2250]);
  assert.equal(C.resumirCuenta({ personas: [] }, [item("x", 1000)], [pago(1500)]).deMas, 500);
});

test("cambiar entre cuántos se divide no saca a quien ya pagó ni a los que tienen nombre", () => {
  let n = 0;
  const id = () => "n" + ++n;
  const c = { nombre: "Pérez Juan", celular: "549", personas: [] };
  c.personas = C.ajustarPersonas(c, 4, [], id);
  assert.deepEqual(c.personas.map((p) => p.nombre), ["Pérez Juan", "Jugador 2", "Jugador 3", "Jugador 4"]);
  c.personas[3].nombre = "Gómez Ana";
  const quedan = C.ajustarPersonas(c, 2, [{ persona: c.personas[1].id }], id);
  assert.deepEqual(quedan.map((p) => p.nombre), ["Pérez Juan", "Jugador 2"]);
  assert.deepEqual(C.ajustarPersonas(c, 3, [], id).map((p) => p.nombre), ["Pérez Juan", "Jugador 2", "Gómez Ana"]);
});

test("deudas: junta a la misma persona de varias cuentas", () => {
  const cuentas = C.armarCuentas({
    consumos: [{ id: "1", tipo: "turno", nombre: "Pérez Juan", celular: "549", fecha: "2026-12-22", personas: [{ id: "a", nombre: "Pérez Juan" }, { id: "b", nombre: "Jugador 2" }] },
      { id: "2", tipo: "persona", nombre: "juan perez", fecha: "2026-12-23", personas: [] }],
    items: [{ ...item("x", 1000), consumo_id: "1" }, { ...item("y", 700), consumo_id: "2" }], pagos: [],
  });
  const d = C.deudasPorPersona(cuentas);
  assert.deepEqual(d.map((x) => [x.nombre, x.debe, x.celular, x.partes.length]), [["Pérez Juan", 1200, "549", 2], ["Mesa de Pérez Juan", 500, "549", 1]]);
});

test("gasto por turno y por cliente: cancha más cantina", () => {
  const cuentas = C.armarCuentas({
    consumos: [{ id: "r1", tipo: "turno", nombre: "Pérez Juan", fecha: "2026-12-22", hora: 1140, personas: [] }, { id: "s", tipo: "persona", nombre: "Perez Juan", fecha: "2026-12-22", personas: [] }],
    items: [{ ...item("x", 5500, 2), consumo_id: "r1" }, { ...item("y", 2000), consumo_id: "s" }], pagos: [{ ...pago(6000), consumo_id: "r1" }],
  });
  const turnos = [{ clave: "r1", fecha: "2026-12-22", hora: 1140, nombre: "Pérez Juan", cancha: 20000 }, { clave: "r2", fecha: "2026-12-21", hora: 600, nombre: "Sosa", cancha: 25000 }];
  const porTurno = C.gastoPorTurno(turnos, cuentas);
  assert.deepEqual(porTurno.map((t) => [t.clave, t.cancha, t.cantina, t.total]), [["r1", 20000, 11000, 31000], ["r2", 25000, 0, 25000]]);
  assert.deepEqual(C.gastoPorCliente(porTurno, cuentas).map((c) => [c.turnos, c.cantina, c.total]), [[1, 13000, 33000], [1, 0, 25000]]);
  const caja = resumirCaja([], [], "2026-12-22", cuentas);
  assert.deepEqual([caja.cobrado, caja.pendiente, caja.dias[0].cantina], [6000, 7000, 6000]);
});

test("el id de la cuenta de un turno fijo es siempre el mismo y cambia con la fecha", () => {
  const f = "0a1b2c3d-1111-4222-8333-ffffffffffff";
  assert.equal(C.idCuentaFijo(f, "2026-12-22"), C.idCuentaFijo(f, "2026-12-22"));
  assert.notEqual(C.idCuentaFijo(f, "2026-12-22"), C.idCuentaFijo(f, "2026-12-29"));
  assert.match(C.idCuentaFijo(f, "2026-12-22"), /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
});

test("sin conexión: si el turno chocó, esperan la cuenta y también sus consumos", () => {
  const cola = [
    { n: 1, accion: "insertar", tabla: "reservas", id: "r", valores: {}, estado: "conflicto" },
    { n: 2, accion: "insertar", tabla: "consumos", id: "c", valores: { reserva_id: "r" }, estado: "pendiente" },
    { n: 3, accion: "insertar", tabla: "consumo_items", id: "i", valores: { consumo_id: "c" }, estado: "pendiente" },
    { n: 4, accion: "insertar", tabla: "consumo_items", id: "z", valores: { consumo_id: "otra" }, estado: "pendiente" },
  ];
  assert.equal(frenadaPor(cola[2], cola)?.id, "r");
  assert.equal(frenadaPor(cola[3], cola), null);
  assert.deepEqual(dependientes(cola[0], cola).map((x) => x.id), ["c", "i"]);
});

test("historial: quién, qué, cómo y cuándo, de lo más nuevo a lo más viejo", () => {
  const cuentas = C.armarCuentas({
    consumos: [{ id: "c", tipo: "turno", nombre: "Pérez Juan", fecha: "2026-12-22", hora: 1140, personas: P("a", "b") }],
    items: [{ ...item("x", 1000, 2), creado_en: "2026-12-22T22:00:00Z" }, { ...item("y", 500, 1, { para: ["b"] }), creado_en: "2026-12-22T22:30:00+00:00" }],
    pagos: [{ ...pago(1500, "b", "transferencia"), creado_en: "2026-12-22T23:00:00Z" }],
  });
  assert.deepEqual(C.movimientos(cuentas).map((m) => [m.tipo, m.quien, m.que, m.forma, m.monto]), [["pago", "b", "Pago", "transferencia", 1500], ["consumo", "b", "1 y", null, 500], ["consumo", "Pérez Juan", "2 x", null, 2000]]);
});

test("quien pide se suma a la cuenta sin quedarse con lo de todos", () => {
  let n = 0; const nuevoId = () => `p${++n}`;
  const turno = { nombre: "Horacio", personas: [], items: [], pagos: [] };
  const uno = C.sumarPersona(turno, { nombre: "Fede" }, { lugares: 4, nuevoId });
  assert.deepEqual(uno.personas.map((p) => p.nombre), ["Horacio", "Fede", "Jugador 3", "Jugador 4"]);
  assert.equal(uno.id, uno.personas[1].id);
  // El que ya está no se repite; quien reservó tampoco.
  assert.equal(C.sumarPersona({ ...turno, personas: uno.personas }, { nombre: "fede" }, { nuevoId }).id, uno.id);
  assert.equal(C.sumarPersona(turno, { nombre: "Horacio" }, { lugares: 4, nuevoId }).personas.length, 4);
  // Un lugar que ya pagó o tiene algo anotado no cambia de dueño: se agrega uno más.
  const [, , a, b] = uno.personas;
  const lleno = { ...turno, personas: uno.personas, items: [{ para: [a.id] }], pagos: [{ persona: b.id }] };
  assert.deepEqual(C.sumarPersona(lleno, { nombre: "Ana" }, { nuevoId }).personas.map((p) => p.nombre), ["Horacio", "Fede", "Jugador 3", "Jugador 4", "Ana"]);
});

test("estado del pedido y filtros de la lista", () => {
  const c = (id, extra) => ({ id, tipo: "persona", nombre: id, fecha: "2026-12-22", personas: [], items: [item("Pizza", 10000)], pagos: [], pagado: 0, falta: 10000, ...extra });
  const pagado = c("Ana", { falta: 0, pagado: 10000, pagos: [{ forma: "transferencia", destino: "Augusto", nombre: "Ana", monto: 10000 }] });
  const parcial = c("Beto", { falta: 4000, pagado: 6000, paga_despues: true, tipo: "torneo", pagos: [{ forma: "efectivo", nombre: "Beto", monto: 6000 }] });
  const despues = c("Ceci", { paga_despues: true }), debe = c("José", { fecha: "2026-12-23" }), vacia = c("Nadie", { items: [], falta: 0 });
  const todas = [pagado, parcial, despues, debe, vacia];
  assert.deepEqual([pagado, parcial, despues, debe].map(C.estadoCuenta), ["pagada", "parcial", "despues", "sin_pagar"]);
  const ids = (f) => C.filtrarPedidos(todas, f).map((x) => x.id);
  assert.equal(ids({}).length, 4);
  assert.equal(ids({})[0], "José");
  assert.deepEqual(ids({ estado: "despues" }), ["Ceci"]);
  assert.deepEqual(ids({ forma: "transferencia", destino: "Augusto" }), ["Ana"]);
  assert.deepEqual(ids({ forma: "efectivo", destino: "Augusto" }), []);
  assert.deepEqual(ids({ tipo: "torneo" }), ["Beto"]);
  assert.deepEqual(ids({ buscar: "jose pizza" }), ["José"]);
});

test("lo más pedido va primero y se completa con el orden del menú", () => {
  const menu = ["a", "b", "c", "d"].map((id) => ({ id }));
  assert.deepEqual(C.masPedidos(menu, [item("c", 1, 3), item("b", 1, 1)], 3).map((p) => p.id), ["c", "b", "a"]);
});

test("pago combinado: la cuenta queda pagada y la Caja suma cada forma y a quién", () => {
  const c = { id: "c", tipo: "persona", fecha: "2026-12-28", nombre: "Burne", personas: [] };
  const pagos = [pago(10000), { ...pago(23000, null, "transferencia"), destino: "Augusto" }];
  const cuentas = C.armarCuentas({ consumos: [c], items: [item("pizza", 33000)], pagos });
  assert.equal(C.estadoCuenta(cuentas[0]), "pagada");
  const caja = resumirCaja([], [], "2026-12-29", cuentas);
  assert.deepEqual(caja.cantina.formas.map((f) => [f.id, f.monto]), [["efectivo", 10000], ["transferencia", 23000]]);
  assert.deepEqual(caja.destinos.map((d) => [d.nombre, d.monto]), [["Augusto", 23000]]);
  assert.equal(caja.cobrado, 33000);
});
