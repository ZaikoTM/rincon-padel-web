import test from "node:test";
import assert from "node:assert/strict";
import { claveClase, esGrupoNinos, etiquetaTipo, formasDeCobros, porAlumno, precioPack, precioPara, repartoCobro, textoPago, totales, transferidoEnClases } from "../js/padel/cobrosClases.js";

const precios = [
  { id: "1", grupo: "adultos", nombre: "Individual", precio: 15000 },
  { id: "2", grupo: "adultos", nombre: "2 personas", precio: 12000 },
  { id: "3", grupo: "adultos", nombre: "3 personas", precio: 8000 },
  { id: "4", grupo: "ninos", nombre: "Clase", precio: 7500 },
  { id: "5", grupo: "ninos", nombre: "Pack mensual", precio: 50000 },
];

test("el precio por alumno sale de la cantidad de personas", () => {
  assert.deepEqual([1, 2, 3, 5].map((cantidad) => precioPara(precios, { cantidad }).precio), [15000, 12000, 8000, 8000]);
  assert.equal(precioPara(precios, { ninos: true, cantidad: 6 }).precio, 7500);
  assert.equal(precioPack(precios).precio, 50000);
  assert.equal(precioPara([], { cantidad: 2 }), null);
});

test("el precio de 3 personas vale para 3 o más, salvo que haya uno de 4", () => {
  assert.equal(etiquetaTipo(precios[2], precios), "3 o más personas");
  assert.equal(etiquetaTipo(precios[1], precios), "2 personas");
  assert.equal(etiquetaTipo(precios[2], [...precios, { grupo: "adultos", nombre: "4 personas", precio: 7000 }]), "3 personas");
  assert.equal(etiquetaTipo(precios[3], precios), "Niños");
});

test("reconoce los grupos de niños", () => {
  assert.ok(esGrupoNinos({ nombre: "Niños principiantes" }));
  assert.ok(!esGrupoNinos({ nombre: "Damas 7ma", descripcion: "Miércoles 18 h" }));
});

test("resumen por alumno: cobrado, deuda y clases (el pack no es una clase, lo futuro no es deuda)", () => {
  const cobros = [
    { id: "a", concepto: "clase", reserva_id: "r1", alumno_id: "x", nombre: "Viejo", fecha: "2026-12-01", monto: 12000, cobrado: true },
    { id: "b", concepto: "clase", reserva_id: "r1", alumno_id: null, nombre: "Pérez Ana", fecha: "2026-12-01", monto: 12000, cobrado: false },
    { id: "c", concepto: "clase", reserva_id: "r2", alumno_id: null, nombre: "perez ana", fecha: "2026-12-30", monto: 15000, cobrado: false },
    { id: "d", concepto: "pack", alumno_id: "x", nombre: "Viejo", fecha: "2026-12-01", monto: 50000, cobrado: true },
  ];
  assert.deepEqual(totales(cobros, "2026-12-21"), { cobrado: 62000, pendiente: 12000 });
  const [ana, x] = porAlumno(cobros, "2026-12-21", () => "Gómez Leo");
  assert.deepEqual([ana.nombre, ana.pendiente, ana.clases], ["Pérez Ana", 12000, 2]);
  assert.deepEqual([x.nombre, x.cobrado, x.clases], ["Gómez Leo", 62000, 1]);
  assert.deepEqual(cobros.map(claveClase), ["r:r1", "r:r1", "r:r2", null]);
});

test("forma de pago: totales, combinado y texto con la cuenta", () => {
  const cobros = [
    { concepto: "clase", monto: 12000, cobrado: true, pagos: { efectivo: 5000, transferencia: 7000 }, destino: "Augusto" },
    { concepto: "clase", monto: 7500, cobrado: true, pagos: null },
    { concepto: "clase", monto: 8000, cobrado: false, pagos: null },
    { concepto: "clase", monto: 0, cobrado: true, con_pack: true },
    { concepto: "pack", monto: 50000, cobrado: true, pagos: { transferencia: 40000 }, destino: "Horacio" }, // cambió el precio después de cobrar
  ];
  assert.deepEqual(formasDeCobros(cobros).map((f) => [f.id, f.monto]), [["efectivo", 5000], ["transferencia", 57000], ["sin_detallar", 7500]]);
  assert.equal(textoPago(cobros[0]), "Efectivo + Transferencia a Augusto");
  assert.equal(textoPago(cobros[1]), "");
  assert.deepEqual(repartoCobro(cobros[2]), {});
  assert.deepEqual(transferidoEnClases(cobros), [{ destino: "Augusto", monto: 7000 }, { destino: "Horacio", monto: 50000 }]);
});

test("estado del cobro de una clase: sin cobrar, falta una parte, cobrada, con pack y las de antes", async () => {
  const { estadoCobro } = await import("../js/padel/cobrosClases.js");
  const c = (monto, cobrado, x = {}) => ({ monto, cobrado, fecha: "2026-12-28", ...x });
  const ver = (cobros, fecha = "2026-12-28") => { const e = estadoCobro(cobros, fecha); return [e.id, e.texto]; };
  assert.deepEqual(ver([]), ["sin", "Sin cobrar"]);
  assert.deepEqual(ver([c(15000, false)]), ["sin", "Sin cobrar"]);
  assert.deepEqual(ver([c(12000, true), c(12000, false)]), ["falta", "Falta $12.000"]);
  assert.deepEqual(ver([c(15000, true)]), ["cobrada", "Cobrada"]);
  assert.deepEqual(ver([c(0, true, { con_pack: true })]), ["cobrada", "Con pack"]);
  assert.deepEqual(ver([], "2026-12-19"), ["vieja", "Sin anotar"]);
});

test("el que faltó no paga ni cuenta, y el invitado viene solo esa vez", async () => {
  const { estadoCobro, siguenEnLaClase, tipoConMarca, tipoSinMarca, porAlumno, falto } = await import("../js/padel/cobrosClases.js");
  const c = (alumno_id, tipo, extra = {}) => ({ alumno_id, nombre: alumno_id, tipo, monto: 0, cobrado: true, fecha: "2027-01-04", concepto: "clase", ...extra });
  const invitado = tipoConMarca("2 personas", { invitado: true });
  assert.equal(tipoSinMarca(invitado), "2 personas");
  const clase = [c("ana", tipoConMarca("2 personas", { falto: true })), c("leo", "2 personas", { monto: 9000, cobrado: false }), c("tom", invitado, { monto: 9000 })];
  assert.ok(falto(clase[0]));
  assert.equal(estadoCobro(clase, "2027-01-04").id, "falta");
  assert.equal(estadoCobro([clase[0]], "2027-01-04").texto, "Faltó");
  assert.equal(porAlumno(clase, "2027-01-05").find((a) => a.alumno_id === "ana").clases, 0);
  assert.deepEqual(siguenEnLaClase(clase).map((x) => x.alumno_id), ["ana", "leo"]);
  assert.deepEqual(siguenEnLaClase([clase[2]], { alumno_id: "ana", nombre: "ana" }).map((x) => x.alumno_id), ["ana"]);
});
