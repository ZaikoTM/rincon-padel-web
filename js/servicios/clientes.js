/**
 * RINCÓN PÁDEL — servicios/clientes.js
 * Registro de clientes del panel: todas las personas que pidieron turno (solo admin, lo garantiza la base con RLS).
 */
import { repo } from "../datos/index.js";
import { hoyAR } from "../padel/tiempo.js";
import { armarClientes } from "../padel/clientes.js";

const TANDA = 1000; // la base devuelve como mucho 1000 filas por pedido

async function todasLasReservas() {
  const filas = [];
  for (;;) {
    const tanda = await repo.listar("reservas", { ...(filas.length ? { gt: { id: filas.at(-1).id } } : {}), orden: "id", limite: TANDA });
    filas.push(...tanda);
    if (tanda.length < TANDA) return filas;
  }
}

export async function listarClientes() {
  const [reservas, fijos, perfiles] = await Promise.all([todasLasReservas(), repo.listar("turnos_fijos"), repo.listar("perfiles")]);
  return armarClientes({ reservas, fijos, perfiles, hoy: hoyAR() });
}

/** Guarda el celular en el último pedido de la persona; los demás pedidos con su nombre se unen solos. */
export const guardarCelular = (cliente, celular) => repo.actualizar(cliente.origen.tabla, cliente.origen.id, { celular });
