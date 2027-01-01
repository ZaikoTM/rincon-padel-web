/** Avisos de "Quiero jugar" / "Falta uno": se publican con cuenta y solo quien lo creó lo borra. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const guardado = new Map();
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) };
const { servidor, auth } = await import("../js/datos/demo.js");
const manana = new Date(Date.now() + 86400e3).toISOString().slice(0, 10);
const aviso = (x = {}) => ({ nombre: "Pérez Juan", celular: "5493455000001", fecha: manana, desde: 1080, hasta: 1170, categoria: "8C", posicion: "drive", busca: "falta", faltan: 2, ...x });
const entrar = (n) => auth.registrarse({ nombre: n, apellido: "Prueba", celular: `54934550000${n.length}0`, email: `${n}@prueba.test`, password: "12345678" });

test("sin cuenta no se publica; con cuenta lo borra solo quien lo creó", async () => {
  await auth.salir();
  await assert.rejects(servidor.publicarDisponible(aviso()), /Ingresá con tu cuenta/);
  await entrar("Ana");
  const { id } = await servidor.publicarDisponible(aviso());
  assert.deepEqual((await servidor.misDisponibles()).map((a) => a.id), [id]);
  const publico = (await servidor.listarDisponibles(manana)).find((a) => a.id === id);
  assert.ok(publico && !("perfil_id" in publico), "la lista pública no dice de qué cuenta es");

  await auth.salir();
  await entrar("Bruno");
  assert.equal((await servidor.misDisponibles()).length, 0);
  await assert.rejects(servidor.borrarMiDisponible(id), /no es de tu cuenta/);
  await assert.rejects(servidor.actualizarMiFaltaUno(id, 1), /no es de tu cuenta/);

  await auth.salir();
  await auth.ingresar("Ana@prueba.test", "12345678");
  await servidor.actualizarMiFaltaUno(id, 1);
  assert.equal((await servidor.misDisponibles())[0].faltan, 1);
  await servidor.actualizarMiFaltaUno(id, 0);
  assert.equal((await servidor.listarDisponibles(manana)).filter((a) => a.id === id).length, 0);
});

test("el SQL pide la cuenta y las funciones nuevas no son para anónimos", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20270101000000_avisos_con_cuenta.sql", import.meta.url), "utf8");
  for (const f of ["mis_disponibles()", "borrar_mi_disponible(uuid)", "actualizar_mi_falta_uno(uuid, int)"]) assert.ok(sql.includes(`revoke all on function public.${f} from public, anon;`), f);
  assert.match(sql, /where id = p_id and perfil_id = auth\.uid\(\)/);
});
