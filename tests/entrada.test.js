import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const codigo = readFileSync(new URL("../js/cabecera.js", import.meta.url), "utf8");
const bloque = codigo.slice(codigo.indexOf("(function entrada()"), codigo.indexOf("  })();", codigo.indexOf("(function entrada()")) + 7);
/** Abre una página con ese guardado y dice si apareció la animación. */
function abrir({ app = false, guardado = null, pagina = "/index.html" }) {
  const mem = { "rp-entrada": guardado };
  let salio = false;
  vm.runInNewContext(bloque, {
    matchMedia: () => ({ matches: app }), navigator: {}, location: { pathname: pagina }, setTimeout() {}, addEventListener() {}, Promise,
    sessionStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } },
    document: { readyState: "loading", createElement: () => ({ setAttribute() {}, addEventListener() {}, classList: { contains: () => false, add() {} } }), body: { prepend: () => { salio = true; } } },
  });
  return [salio, mem["rp-entrada"]];
}
test("la entrada sale al abrir la app y no se repite al cambiar de sección", () => {
  assert.deepEqual(abrir({ app: true }), [true, "vista"]);
  assert.equal(abrir({ app: true, guardado: "vista", pagina: "/turnos.html" })[0], false);
});
test("en el navegador no demora a nadie, salvo al iniciar sesión", () => {
  assert.equal(abrir({})[0], false);
  assert.deepEqual(abrir({ guardado: "ingreso", pagina: "/admin.html" }), [true, "vista"]);
  assert.equal(abrir({ guardado: "ingreso", pagina: "/login.html" })[0], false);
});
