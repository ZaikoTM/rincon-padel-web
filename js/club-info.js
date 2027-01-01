/**
 * RINCÓN PÁDEL — club-info.js
 * Contenido de la página "El club", las Preguntas frecuentes y la base del asistente.
 * Para cambiar un texto, editalo acá: se actualiza la página y el asistente a la vez.
 */
import { CLUB, TURNOS } from "./config.js";

const pesos = (n) => "$" + Number(n).toLocaleString("es-AR");
const precios = TURNOS.duraciones.map((d) => `${d.etiqueta} ${pesos(d.precio)}`).join(" y ");

/** Encargados que atienden consultas por WhatsApp (públicos por pedido del club). */
export const CONTACTOS = [
  { nombre: "Horacio", whatsapp: "5493455402187" },
  { nombre: "Augusto", whatsapp: "5493455454907" },
];

export const SERVICIOS = [
  { icono: "🎾", titulo: "Cancha panorámica", texto: "Vidrio, césped sintético azul e iluminación para jugar hasta las 2 de la mañana." },
  { icono: "🥤", titulo: "Cantina", texto: "Bebidas frías y algo para picar antes o después del partido.", enlace: "cantina.html", accion: "Ver precios" },
  { icono: "🏸", titulo: "Artículos deportivos", texto: "Lo que te haga falta para jugar, en el club.", enlace: "cantina.html#deporte", accion: "Ver precios" },
  { icono: "🍳", titulo: "Cocina", texto: "Comidas para el tercer tiempo con amigos o después de un torneo." },
  { icono: "🔥", titulo: "Parrilla", texto: "Asados y juntadas con el grupo. Consultanos para reservarla." },
  { icono: "🚿", titulo: "Duchas", texto: "Para salir del club listo, después de jugar." },
  { icono: "🚻", titulo: "Baños privados", texto: "Baños separados para hombres y para mujeres." },
  { icono: "🌳", titulo: "Espacio al aire libre", texto: "Mesas y sombra para quedarse después del partido." },
  { icono: "🎉", titulo: "Eventos", texto: "Alquilá la cancha para cumpleaños, empresas o torneos privados." },
];

export const REGLAS = [
  "Llegá unos minutos antes: el turno empieza y termina a la hora reservada.",
  "Usá zapatillas de pádel o de suela lisa para cuidar el césped.",
  "Respeto siempre: con tu pareja, los rivales, los profes y el personal del club.",
  "Cuidá la cancha, los vidrios y la red. Los daños por mal uso se cobran.",
  "Dejá el lugar limpio: botellas y residuos van al tacho.",
  "Prohibido fumar dentro de la cancha.",
  "Los chicos menores juegan acompañados por un adulto responsable.",
  "Si no podés venir, avisá: así otro jugador aprovecha el horario.",
];

/** Preguntas frecuentes. "claves" ayuda al asistente a encontrar la respuesta. */
export const FAQ = [
  { p: "¿Cómo reservo un turno?", r: `Entrás a Turnos, elegís el día, la hora y si jugás 1:30 h o 2 h. Pagás la seña del ${TURNOS.porcentajeSena} % por Mercado Pago y el turno queda confirmado.`, enlace: "turnos.html", claves: "reservar reserva turno cancha alquilar jugar sacar turno como reservo" },
  { p: "¿Cuánto sale la cancha?", r: `Hoy el turno cuesta ${precios} (precio por la cancha, no por persona). La seña es el ${TURNOS.porcentajeSena} % y el resto se paga en el club.`, enlace: "turnos.html", claves: "precio cuanto sale cuesta valor tarifa plata pagar costo" },
  { p: "¿Qué horarios tienen?", r: "Abrimos todos los días. Los turnos empiezan cada media hora, desde las 08:00 hasta las 00:30 (el último termina a las 02:30).", claves: "horario hora abren cierran abierto dias domingo feriado noche tarde mañana" },
  { p: "¿Me devuelven la seña si cancelo?", r: "La seña solo se devuelve si no se puede jugar por lluvia o mal clima. Si no venís o cancelás por otro motivo, la seña no se devuelve.", enlace: "terminos.html#cancelaciones", claves: "seña devolucion devuelven cancelar cancelo lluvia llueve clima reintegro" },
  { p: "¿Qué pasa si llueve?", r: "Si no se puede jugar por lluvia o mal clima, te devolvemos la seña o reprogramamos el turno, como prefieras.", claves: "lluvia llueve clima tormenta viento mojada" },
  { p: "¿Puedo cambiar o cancelar mi turno?", r: `Si reservaste con tu cuenta, entrá a Mi cuenta → Mis reservas. Hasta 24 h antes podés tocar "Cambiar horario" (la seña pasa al nuevo turno) o "Cancelar". Con menos tiempo, escribile al club por WhatsApp.`, enlace: "mi-cuenta.html", claves: "cambiar mover pasar cancelar anular modificar reprogramar turno reserva otro dia otro horario" },
  { p: "¿Cómo funcionan los turnos fijos?", r: "Es un horario semanal que queda a tu nombre. Si una semana no podés venir, avisá con 24 h de anticipación para liberarlo.", claves: "fijo fijos semanal todas las semanas mismo horario abono" },
  { p: "¿Cómo me anoto a un torneo?", r: "En Torneos elegís el torneo, tocás Inscribirme y completás los datos de los dos jugadores. La inscripción es por jugador y se confirma cuando el club recibe el pago.", enlace: "torneos.html", claves: "torneo inscripcion anotar anoto inscribir categoria pareja americano suma" },
  { p: "¿Dan clases?", r: "Sí. El Profe Augusto da clases para chicos, jóvenes y adultos, de todos los niveles: individuales, de a 2 o de a 3, y pack mensual para chicos. Los precios están en la página Clases y se pagan directo al profe. Consultas al WhatsApp 3455454907.", enlace: "clases.html", claves: "clase clases profe profesor aprender entrenar escuelita chicos niños principiante precio clase cuanto sale la clase pack mensual" },
  { p: "¿Necesito tener paleta para jugar?", r: "No. Si no tenés paleta, el club te presta una: podés venir a jugar igual. Para pelotas, consultanos por WhatsApp.", claves: "paleta paletas raqueta prestan presta prestamo no tengo paleta pelota pelotas alquiler venden comprar" },
  { p: "¿Qué hay en la cantina y cuánto sale?", r: "Cervezas, gaseosas, fernet, pizzas, empanadas, tostados, sándwiches y más. En la página de la cantina están todos los precios al día, también los de artículos deportivos como el cubregrip.", claves: "precio precios cuanto sale cuesta menu carta buffet cantina cerveza gaseosa coca fernet pizza empanadas tostado sandwich cubregrip grip articulos", enlace: "cantina.html" },
  { p: "¿Tienen cantina, cocina o parrilla?", r: "Sí: tenemos cantina, cocina y parrilla para el tercer tiempo. También duchas y baños privados para hombres y para mujeres.", claves: "cantina cocina parrilla comida comer bebida asado tomar cerveza gaseosa duchas baño vestuario" },
  { p: "¿Se puede alquilar para eventos?", r: "Sí: cumpleaños, empresas, torneos privados o juntadas. Completá el formulario de eventos en la página del club y te contactamos.", enlace: "club.html#eventos", claves: "evento eventos cumpleaños cumple empresa festejo privado alquilar todo el club despedida" },
  { p: "¿Dónde queda el club?", r: `Estamos en ${CLUB.direccion}, ${CLUB.ciudad}.`, enlace: CLUB.mapa?.link, claves: "donde queda direccion ubicacion llegar mapa calle como llego" },
  { p: "¿Hay estacionamiento?", r: "Se puede estacionar en la calle, alrededor del club.", claves: "estacionar estacionamiento auto moto bici" },
  { p: "¿No tengo con quién jugar, qué hago?", r: "Entrá a \"Quiero jugar\" con tu cuenta y publicá qué día y horario podés, tu categoría y posición. Otros jugadores te escriben por WhatsApp para armar el partido. El aviso vence solo y lo podés borrar antes, cuando quieras, desde Inicio o Mi cuenta.", enlace: "disponibles.html", claves: "compañero pareja no tengo con quien jugar falta uno jugadores libres armar partido quiero jugar" },
  { p: "¿Cómo me avisan si se libera un horario?", r: "En Turnos, elegí el día y tocá \"Lista de espera\". Si alguien cancela en tu franja, te llega una notificación al celular y el club te escribe por WhatsApp. En los torneos con cupo lleno también hay lista de espera: si se baja una pareja, entra la primera de la lista.", enlace: "turnos.html", claves: "avisar avisame liberar libre lleno completo alerta lista de espera cupo" },
  { p: "¿Qué es \"Falta uno\"?", r: "Si tenés partido y te falta un jugador (o dos), publicalo en Quiero jugar → \"Nos falta uno\". Los que quieran sumarse te escriben por WhatsApp. Cuando completen, cerrás el aviso desde tu cuenta.", enlace: "disponibles.html?falta", claves: "falta uno falta 1 cuarto jugador completar partido sumarse" },
  { p: "¿Necesito cuenta para reservar?", r: "No es obligatorio, pero con tu cuenta ves tus reservas, tu historial de torneos y tu nivel en el ranking. Podés entrar con Google.", enlace: "login.html", claves: "cuenta registrarme registro usuario login ingresar google contraseña" },
];

/** Link para dejar una reseña en Google Maps. */
export const RESENAS = {
  link: CLUB.mapa?.link || "https://maps.google.com",
};
