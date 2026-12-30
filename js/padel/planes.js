/**
 * RINCÓN PÁDEL — padel/planes.js
 * Planes modelo de 4 y 8 clases (reglas puras): qué se trabaja, objetivo y qué lograr en cada clase, según edad y nivel.
 * Los ejercicios salen de la biblioteca: `ideales` son los que mejor le quedan a esa clase; si uno no está o faltan alumnos, se elige otro.
 */
import { DIFICULTAD } from "./ejercicios.js";
import { armarClase } from "./armarClase.js";

export const CANTIDADES = [4, 8];
export const ETAPAS = [
  { nombre: "Punto de partida", ayuda: "Ver cómo llega y anotar la primera marca" },
  { nombre: "Construir la base", ayuda: "Un golpe por clase, sin apuro" },
  { nombre: "Combinar y jugar", ayuda: "Unir golpes y decidir en el punto" },
  { nombre: "Medir y cerrar", ayuda: "Repetir la primera marca y comparar" },
];
const ETAPA_8 = [0, 1, 1, 1, 2, 2, 2, 3];

/** Cada edad cambia el reparto de los minutos y cómo conviene dar la clase. */
export const EDADES = {
  chicos: { nombre: "5 a 7 años", publico: "ninos", consejos: ["Cambiá de actividad cada 10 minutos.", "Una sola consigna por vez, y mostrala jugando.", "Festejá el intento. A esta edad vale más que se divierta que la técnica."],
    armado: { 45: [["calor", 10], ["golpes", 10], ["jugadas", 10], ["juegos", 15]], 60: [["calor", 10], ["golpes", 10], ["jugadas", 10], ["golpes", 10], ["juegos", 10], ["juegos", 10]], 90: [["calor", 15], ["golpes", 15], ["jugadas", 15], ["golpes", 15], ["juegos", 15], ["juegos", 15]] } },
  medianos: { nombre: "8 a 10 años", publico: "ninos", consejos: ["Todo ejercicio con puntaje o récord: les encanta superarse.", "Explicá en menos de un minuto y que arranquen a pegar.", "Que siempre jueguen puntos al final."] },
  grandes: { nombre: "11 a 14 años", publico: "ninos", consejos: ["Ya entienden el porqué: contales para qué sirve cada jugada.", "Dales a elegir una parte de la clase.", "Cuidá el hombro: pocas repeticiones de golpes de arriba."] },
  adultos: { nombre: "Adultos", publico: "adultos", consejos: ["Contale al empezar qué van a trabajar y para qué.", "Corregí una cosa por vez.", "Terminá siempre con puntos que usen lo del día."] },
  mayores: { nombre: "Más de 55", publico: "adultos", consejos: ["Entrada en calor más larga, con hombros, cadera y tobillos.", "Más colocación y globo, menos carrera y remate.", "Pausas de agua más seguido y series más cortas."],
    armado: { 45: [["calor", 15], ["golpes", 10], ["jugadas", 10], ["juegos", 10]], 60: [["calor", 15], ["golpes", 15], ["golpes", 10], ["jugadas", 10], ["juegos", 10]], 90: [["calor", 20], ["golpes", 20], ["golpes", 15], ["jugadas", 15], ["juegos", 20]] } },
};

// [título, golpes, qué trabajamos, objetivo, qué queremos lograr, ideales]
const c = (titulo, golpes, trabajar, objetivo, lograr, ideales) => ({ titulo, golpes, trabajar, objetivo, lograr, ideales });
/** `corto`: qué clases quedan en el plan de 4. En `objetivos`, el número es la clase (desde 1) en la que se trabaja. */
export const MODELOS = {
  adultos: {
    Principiante: {
      titulo: "Primeros pasos en la cancha", objetivo: "Que pueda jugar un partido con amigos: mantener la pelota en juego, usar la pared y saber dónde pararse.", corto: [0, 2, 3, 7],
      objetivos: [[1, "Pelotear 10 golpes seguidos desde el fondo"], [3, "Devolver 6 de 10 pelotas después de la pared"], [4, "Pasar 7 de 10 voleas sin armar el golpe atrás"], [5, "Tirar un globo que pase por arriba del que está en la red, 6 de 10"], [6, "Meter 7 de 10 saques"], [8, "Jugar un partido corto completo, con saque y cambios de lado"]],
      clases: [
        c("Conocer su punto de partida", ["derecha", "reves"], "Control de la pelota, el agarre y los primeros drives y reveses, y una primera volea.", "Ver cómo llega y que se sienta cómodo con la paleta.", "Un primer récord de peloteo anotado para comparar al final.", ["Dominar la pelota", "Primeros golpes: drive y revés parado", "Volea fácil a media fuerza", "Mi primera subida a la red", "El récord de peloteo"]),
        c("Drive y revés con tiempo", ["reves", "derecha"], "Preparar temprano, girar el cuerpo y pegarle adelante, de los dos lados.", "Que prepare la paleta antes de que la pelota pique.", "8 de 10 pelotas adentro de cada lado.", ["Peloteo corto en los cuadros", "Primeros golpes: drive y revés parado", "Circuito de drive y revés", "Moverse juntos, como un limpiaparabrisas", "Pegar y volver a mi lugar", "Partido en los cuadros"]),
        c("La pared, una amiga", ["pared"], "Dejar pasar la pelota, girar y esperar que vuelva del vidrio.", "Perderle el miedo a la pared.", "Que decida bien 7 de 10 veces si le pega o la deja pasar.", ["Peloteo corto en los cuadros", "Dejar pasar y salir de pared", "¿Le pego o la dejo pasar?", "Partido en los cuadros"]),
        c("Las primeras voleas", ["volea"], "Pararse en la red, paleta arriba y golpe corto, sin armar atrás.", "Que se anime a jugar en la red.", "7 de 10 voleas adentro, volviendo a la posición.", ["Dominar la pelota", "Volea fácil a media fuerza", "Voleas cortas en la red", "Mi primera subida a la red", "Partido en los cuadros"]),
        c("El globo para ganar tiempo", ["globo", "pared"], "Tirar alto y profundo para salir del apuro y recuperar la red.", "Que use el globo cuando está incómodo.", "6 de 10 globos que caigan atrás de la línea de saque.", ["Peloteo corto en los cuadros", "Primer globo", "Dejar pasar y salir de pared", "Mi primera subida a la red", "Partido sin pegar fuerte", "El récord de peloteo"]),
        c("Saque y primera pelota", ["saque", "volea"], "El saque por abajo, subir detrás y resolver la primera volea.", "Empezar el punto con seguridad y con un plan.", "7 de 10 saques adentro y llegar a la red después.", ["Dominar la pelota", "Saque y a jugar", "Volea fácil a media fuerza", "Saque y tercera pelota", "Partido en los cuadros"]),
        c("Dónde me paro", ["tactica", "pared", "volea"], "Moverse según la pelota, elegir entre pegarle o esperar la pared, y cuándo subir.", "Que juegue pensando dónde está parado.", "Que vuelva a su lugar en 7 de 10 pelotas.", ["Peloteo corto en los cuadros", "Dejar pasar y salir de pared", "Volea fácil a media fuerza", "Moverse juntos, como un limpiaparabrisas", "¿Le pego o la dejo pasar?", "Partido sin pegar fuerte", "Partido en los cuadros"]),
        c("Medir y jugar el partido", ["derecha", "reves", "volea"], "Repetimos las marcas de la primera clase y jugamos un partido con saque.", "Comparar con la primera clase y elegir cómo seguir.", "Superar el récord del primer día y terminar un partido corto.", ["Dominar la pelota", "Primeros golpes: drive y revés parado", "Volea fácil a media fuerza", "Mi primera subida a la red", "El récord de peloteo", "Partido sin pegar fuerte"]),
      ],
    },
    Intermedio: {
      titulo: "Ganar la red y saber usarla", objetivo: "Que deje de pelotear sin plan: construir desde el fondo, ganar la red con una buena pelota y mantenerla.", corto: [0, 2, 4, 7],
      objetivos: [[1, "Colocar 7 de 10 pelotas en la zona elegida"], [2, "Defender del rincón sin quedar encerrado, 6 de 10"], [3, "Subir a la red solo detrás de una pelota larga"], [4, "Volear profundo y al medio, 7 de 10"], [5, "Mantener la red con la bandeja en 6 de 10 globos"], [7, "Elegir bien entre globo y pelota por abajo, 7 de 10"], [8, "Ganar la mitad de sus puntos desde la red"]],
      clases: [
        c("De dónde partimos", ["reves", "derecha"], "Pivoteo, profundidad y precisión con drive y revés, y puntos para observar.", "Medir la precisión y encontrar qué le cuesta en el punto.", "Un puntaje de precisión anotado para comparar al final.", ["Sombra de revés y drive con pivoteo", "Circuito de drive y revés", "Defender el rincón sin adivinar", "Pegar y volver a mi lugar", "Desafío de precisión"]),
        c("Defender para volver a empezar", ["pared", "globo"], "Leer el rebote, salir de los rincones y devolver alto y profundo.", "Que la defensa le dé tiempo en lugar de apurarlo.", "6 de 10 pelotas del rincón devueltas con altura.", ["Peloteo cruzado pivoteando siempre", "Defender el rincón sin adivinar", "Primer globo", "Por abajo o globo con la misma preparación", "Partido sin pegar fuerte", "Desafío de precisión"]),
        c("Ganar la red", ["globo", "volea"], "Reconocer la pelota que permite subir: el globo profundo o la larga al medio.", "Subir con una razón y frenar a tiempo.", "Que en 7 de 10 subidas llegue frenado antes de que el otro pegue.", ["Globo contra globo a 15", "Primer globo", "Tres voleas: bloqueo, intermedia y ataque", "Globo y subida a la red", "El que gana la red, gana doble"]),
        c("Voleas que mantienen la red", ["volea"], "Bloqueo, volea profunda y dónde pararse según la pelota.", "Volear para quedarse, no para terminar rápido.", "7 de 10 voleas al fondo o al medio.", ["Voleas cortas en la red", "Tres voleas: bloqueo, intermedia y ataque", "Bandeja para mantener la red", "4-3-2: dónde pararme en la red", "El que gana la red, gana doble"]),
        c("La bandeja: no perder lo ganado", ["bandeja", "volea"], "Perfil, paso atrás y bandeja profunda para seguir en la red.", "Que un globo ya no le saque la red.", "6 de 10 bandejas al fondo y vuelta a la red.", ["Activar hombros y peloteo cruzado", "Bandeja para mantener la red", "Tres voleas: bloqueo, intermedia y ataque", "Dos de fondo y una alta para definir", "El que gana la red, gana doble"]),
        c("Golpes de arriba: elegir bien", ["remate", "vibora"], "Base del remate y la víbora, según la altura y la distancia.", "Que elija el golpe según la pelota y no por ganas de pegarle.", "Que diga en voz alta qué va a hacer y acierte 7 de 10.", ["Activar hombros y peloteo cruzado", "Base del remate", "Primera víbora", "Dos de fondo y una alta para definir", "Desafío de precisión"]),
        c("Decidir en el momento justo", ["globo", "saque"], "Globo o por abajo según la altura, y qué hacer con la tercera pelota.", "Bajar los errores por apuro.", "7 de 10 buenas decisiones, aunque la pelota no entre.", ["Globo contra globo a 15", "Saque y a jugar", "Bajada de pared para atacar", "¿Globo o por abajo? La regla de la rodilla", "Saque y tercera pelota", "Empezar 30 iguales", "El que gana la red, gana doble"]),
        c("Medir y competir", ["reves", "bandeja", "volea"], "Repetimos la prueba de precisión y jugamos con todo lo trabajado.", "Comprobar el avance y definir el próximo bloque.", "Mejorar el puntaje de la primera clase y ganar puntos desde la red.", ["Sombra de revés y drive con pivoteo", "Circuito de drive y revés", "Tres voleas: bloqueo, intermedia y ataque", "Globo y subida a la red", "Desafío de precisión", "Empezar 30 iguales"]),
      ],
    },
    Avanzado: {
      titulo: "Jugar con un plan", objetivo: "Que elija antes de pegar: presionar sin regalar, dar vuelta los puntos y sostener el plan cuando el resultado aprieta.", corto: [0, 2, 4, 7],
      objetivos: [[1, "Cumplir la consigna del punto en 6 de 10"], [2, "Bajar de pared al medio con control, 7 de 10"], [3, "Usar la bandeja para preparar y para presionar, a pedido"], [4, "Elegir bien entre víbora, bandeja y remate, 8 de 10"], [5, "Recuperar la red en 6 de 10 contraataques"], [6, "Ganar la red con la chiquita, 6 de 10"], [8, "Ganar un súper tie-break cumpliendo el plan"]],
      clases: [
        c("Diagnóstico con puntos", ["bandeja", "pared"], "Ritmo alto, golpes de arriba y puntos con condición para ver qué decide.", "Encontrar los dos detalles que más puntos le cuestan.", "Dos prioridades anotadas y un primer resultado con consigna.", ["Reflejos en la red", "Bandeja de preparación y bandeja de presión", "Defender el rincón sin adivinar", "Circuito completo: del fondo a definir", "Súper tie-break con objetivo"]),
        c("Bajar de pared para atacar", ["pared"], "Bajada con control, al medio y a los pies, y subir detrás.", "Convertir una defensa en una oportunidad.", "7 de 10 bajadas al medio, sin buscar el punto ganador.", ["Peloteo cruzado pivoteando siempre", "Bajada de pared para atacar", "Defender el rincón sin adivinar", "Contraataque: de la pared a la red", "Puntos con condición, 1 contra 1", "El que gana la red, gana doble"]),
        c("Bandeja con intención", ["bandeja", "volea"], "Diferenciar la bandeja que prepara de la que presiona.", "Que cada bandeja tenga un para qué.", "7 de 10 a la zona pedida, volviendo a la red.", ["Activar hombros y peloteo cruzado", "Bandeja de preparación y bandeja de presión", "Tres voleas: bloqueo, intermedia y ataque", "Circuito de arriba", "Voleas largas: si pica atrás, no hay globo", "El que gana la red, gana doble"]),
        c("Definir arriba", ["vibora", "remate"], "Víbora, remate y rulo a la reja según la altura y el lugar.", "Elegir el golpe que más duele con el menor riesgo.", "8 de 10 decisiones correctas y 5 de 10 a la zona.", ["Activar hombros y peloteo cruzado", "Víbora o remate: elegir según la altura", "Rulo a la reja", "Circuito de arriba", "Puntos con condición, 1 contra 1", "Súper tie-break con objetivo"]),
        c("Dar vuelta el punto", ["pared", "globo"], "Aguantar, reconocer la pelota corta y contraatacar.", "Paciencia para defender y decisión para salir.", "Recuperar la red en 6 de 10 jugadas.", ["Globo contra globo a 15", "Bajada de pared para atacar", "Defender el rincón sin adivinar", "Contraataque: de la pared a la red", "El que gana la red, gana doble"]),
        c("La chiquita y la volea", ["volea", "reves"], "Bajar la pelota a los pies y cerrar con la volea siguiente.", "Ganar la red sin depender del globo.", "6 de 10 chiquitas que obliguen a volear desde abajo.", ["Reflejos en la red", "Tres voleas: bloqueo, intermedia y ataque", "Circuito de drive y revés", "Chiquita y volea", "Voleas largas: si pica atrás, no hay globo", "Puntos con condición, 1 contra 1"]),
        c("El punto completo", ["vibora", "bandeja"], "Unir fondo, transición y red con ritmo de partido.", "Sostener la calidad con cansancio.", "3 jugadas completas seguidas sin error propio.", ["Reflejos en la red", "Víbora o remate: elegir según la altura", "Bandeja de preparación y bandeja de presión", "Circuito completo: del fondo a definir", "Empezar 30 iguales", "Puntos con condición, 1 contra 1"]),
        c("Competir y evaluar", ["bandeja", "pared"], "Mismas consignas que en la primera clase, con presión de partido.", "Medir cuánto cambió en lo que era prioridad.", "Cumplir la consigna en más puntos que el primer día.", ["Reflejos en la red", "Bandeja de preparación y bandeja de presión", "Bajada de pared para atacar", "Circuito completo: del fondo a definir", "Súper tie-break con objetivo"]),
      ],
    },
  },
  ninos: {
    Principiante: {
      titulo: "Jugando aprendo pádel", objetivo: "Que se enamore del juego mientras aprende a dominar la pelota, los primeros golpes y las reglas básicas.", corto: [0, 2, 3, 7],
      objetivos: [[1, "Hacer 10 piques seguidos con la paleta"], [2, "Pasar 6 de 10 pelotas con el drive"], [3, "Pasar 5 de 10 pelotas con el revés"], [4, "Atajar 6 de 10 pelotas en la red"], [5, "Hacer el saque por abajo, 5 de 10"], [6, "Devolver una pelota después de la pared"], [8, "Jugar un mini partido sabiendo cuándo pierde y cuándo gana el punto"]],
      clases: [
        c("¡Hola, pelota!", ["derecha"], "Juegos de equilibrio, piques y los primeros golpes de drive.", "Conocer la cancha y animarse a pegarle.", "10 piques seguidos y una sonrisa al terminar.", ["El mozo: equilibrar la pelota", "Pica y pego", "Ida y vuelta a la red", "El tesoro del pirata", "Vaciar la cancha"]),
        c("El drive, mi golpe amigo", ["derecha", "saque"], "Ponerse de costado, esperar el pique y empujar la pelota.", "Que la pelota pase la red con un solo pique.", "6 de 10 drives del otro lado.", ["Las estatuas del campeón", "¿Drive o revés?", "Derribá los conos", "Semáforo", "Pica y pego", "Dejala picar y sacá", "Cada uno en su casa", "Ida y vuelta a la red", "Vaciar la cancha", "El tesoro del pirata"]),
        c("El abrazo: llega el revés", ["reves", "derecha"], "El giro del revés y elegir de qué lado pegarle.", "Que no esquive la pelota que viene al otro lado.", "5 de 10 reveses del otro lado.", ["¿Drive o revés?", "El mozo: equilibrar la pelota", "El abrazo: primer revés", "Pica y pego", "Cruzar el río de a dos", "Ida y vuelta a la red", "El tesoro del pirata"]),
        c("Arqueros en la red", ["volea"], "Paleta adelante y atajar sin que pique.", "Perderle el miedo a estar en la red.", "Atajar 6 de 10 y volver a la posición de arquero.", ["Las estatuas del campeón", "Derribá los conos", "Atrapá la pelota", "Semáforo", "El arquero: primera volea", "Pica y pego", "Ida y vuelta a la red", "Vaciar la cancha", "Contra el profe"]),
        c("¡A sacar!", ["saque", "globo"], "Dejar picar, pegarle por abajo y mandarla cruzada.", "Que pueda empezar un punto solo.", "5 de 10 saques al cuadro.", ["Derribá los conos", "Todo al revés", "Semáforo", "Dejala picar y sacá", "Lluvia de estrellas", "Cada uno en su casa", "Ida y vuelta a la red", "El tesoro del pirata"]),
        c("La pared también juega", ["pared"], "Seguir la pelota hasta el vidrio y esperar que vuelva.", "Descubrir que la pelota sigue viva después de la pared.", "Agarrarla o devolverla después del vidrio 4 de 10 veces.", ["¿Drive o revés?", "Atrapá la pelota", "El mozo: equilibrar la pelota", "Pared con la mano", "El abrazo: primer revés", "Cruzar el río de a dos", "Ida y vuelta a la red", "Vaciar la cancha", "El tesoro del pirata"]),
        c("Un compañero al lado", ["volea", "derecha"], "Cuidar su lugar, avisar “mía” y volver a casa después de pegar.", "Entender que en el pádel se juega en equipo.", "Que avise en voz alta en la mayoría de las pelotas.", ["Las estatuas del campeón", "¿Drive o revés?", "Todo al revés", "Semáforo", "El arquero: primera volea", "Pica y pego", "Cada uno en su casa", "Ida y vuelta a la red", "Contra el profe"]),
        c("¡Gran día de juegos!", ["derecha", "reves"], "Repetimos los desafíos de la primera clase y jugamos un mini partido.", "Mostrarle cuánto aprendió y festejarlo.", "Superar sus piques del primer día y jugar puntos con saque.", ["El mozo: equilibrar la pelota", "Pica y pego", "El abrazo: primer revés", "Ida y vuelta a la red", "Contra el profe", "El tesoro del pirata"]),
      ],
    },
    Intermedio: {
      titulo: "Del peloteo al punto", objetivo: "Que use sus golpes para jugar: pelotear con dirección, subir a la red y entender cómo se gana un punto.", corto: [0, 2, 4, 7],
      objetivos: [[1, "Pelotear 8 golpes seguidos con el profe o un compañero"], [2, "Dirigir el drive y el revés al lado pedido, 6 de 10"], [3, "Subir a la red después de una pelota larga"], [4, "Sacar y ganar un paso adelante, 6 de 10"], [5, "Devolver 5 de 10 después de la pared"], [6, "Hacer 5 de 10 bandejas que pasen y piquen adentro"], [8, "Jugar un partido corto llevando el resultado"]],
      clases: [
        c("El desafío inicial", ["derecha", "reves"], "Peloteo, dirección y puntos con el profe para ver cómo juega.", "Tener una primera marca de cada chico.", "El récord de peloteo anotado para la última clase.", ["Circuito de piques", "El reloj", "Un, dos, revés", "Tres derechas y a la red", "Contra el profe"]),
        c("Apunten… ¡y pelota!", ["reves", "derecha"], "Mover los pies y elegir a qué lado va cada golpe.", "Que elija antes de pegar.", "6 de 10 al lado pedido.", ["Cazapelotas", "La escalera", "Comecocos por las líneas", "Circuito de piques", "Un, dos, revés", "El reloj", "Tres derechas y a la red", "Tres en raya", "Contra el profe"]),
        c("Conquistar la red", ["volea"], "Subir detrás de una buena pelota y volear corto.", "Que la red sea un lugar para ganar puntos.", "Llegar, frenar y volear bien 6 de 10.", ["Fondo, medio y red", "Circuito de piques", "Paredón contra río", "El arquero: primera volea", "Tres derechas y a la red", "El rey de la cancha", "Contra el profe"]),
        c("Saco y me adelanto", ["saque", "derecha"], "Saque con dirección y primer paso hacia la red.", "Empezar los puntos con ventaja.", "6 de 10 saques adentro, terminando adelante.", ["Cazapelotas", "Fondo, medio y red", "Comecocos por las líneas", "Circuito de piques", "Sacá y ganá un paso", "Dejala picar y sacá", "Tres derechas y a la red", "El rey de la cancha", "Contra el profe"]),
        c("Magia con la pared", ["pared", "globo"], "Esperar el rebote y devolver alto para tener tiempo.", "Defender sin apurarse.", "5 de 10 devueltas después del vidrio.", ["Cazapelotas", "Fondo, medio y red", "La escalera", "Circuito de piques", "Dos toques y a la pared", "Pared amiga", "Globo al techo", "Globo y arriba los dos", "Contra el profe", "El abecedario"]),
        c("Los golpes de arriba", ["bandeja", "volea"], "Ponerse de costado, señalar la pelota y hacer la bandeja.", "Que no deje caer las pelotas altas.", "5 de 10 bandejas adentro.", ["Pies de fuego", "Circuito ninja", "La bandeja de panqueques", "Paredón contra río", "El arquero: primera volea", "Globo y arriba los dos", "Subo, voleo y cubro", "Tres en raya", "Contra el profe"]),
        c("Pienso y juego", ["globo", "reves"], "Dónde está el otro, dónde está el hueco y cuándo tirar un globo.", "Ganar puntos por lugar y no por fuerza.", "Que explique por qué ganó al menos 3 puntos.", ["Cazapelotas", "Fondo, medio y red", "Comecocos por las líneas", "Circuito de piques", "Globo al techo", "Un, dos, revés", "Globo y arriba los dos", "Tres derechas y a la red", "El rey de la cancha", "Contra el profe"]),
        c("La gran final", ["derecha", "volea"], "Repetimos los récords y cerramos con un mini torneo.", "Que vea su propio avance.", "Superar su récord y jugar un partido llevando el resultado.", ["Circuito de piques", "El reloj", "El arquero: primera volea", "Tres derechas y a la red", "Contra el profe", "El rey de la cancha"]),
      ],
    },
    Avanzado: {
      titulo: "Pequeños competidores", objetivo: "Que juegue partidos con idea: todos los golpes, buenas decisiones, trabajo en equipo y respeto por el rival.", corto: [0, 2, 4, 7],
      objetivos: [[1, "Sumar 14 puntos en el desafío de los 10 golpes"], [2, "Cambiar de dirección con el drive, 7 de 10"], [3, "Volver a la red después de la bandeja, 7 de 10"], [4, "Rematar solo las pelotas cómodas"], [5, "Salir de los rincones con altura, 6 de 10"], [6, "Ganar la red y cubrirla, 6 de 10"], [8, "Jugar un set corto con saque, cambios de lado y buen trato"]],
      clases: [
        c("Mi marca inicial", ["derecha", "volea"], "Una prueba con todos los golpes y puntos para observar.", "Saber en qué es fuerte y qué le falta.", "El puntaje de los 10 golpes anotado.", ["Circuito ninja", "Drive a las dos esquinas", "Volea ping-pong", "Subo, voleo y cubro", "El desafío de los 10 golpes"]),
        c("Mover al rival", ["derecha", "reves"], "Cambiar de esquina y jugar al lugar libre.", "Que haga correr al otro.", "7 de 10 cambios de dirección adentro.", ["Pies de fuego", "Fondo, medio y red", "El partido de las misiones", "El espejo", "Circuito ninja", "Drive a las dos esquinas", "Un, dos, revés", "Tres derechas y a la red", "El rey de la cancha", "Contra el profe"]),
        c("Bandeja y vuelvo", ["bandeja", "volea"], "Bandeja profunda y recuperar el lugar en la red.", "No regalar la red con un globo.", "7 de 10 vuelve a su lugar después de pegar.", ["Pies de fuego", "Circuito ninja", "Bandeja y vuelvo a mi casa", "Volea ping-pong", "Subo, voleo y cubro", "Vale todo con tres toques", "Contra el profe"]),
        c("El remate, con cabeza", ["remate", "bandeja"], "Base del remate y elegir cuándo conviene la bandeja.", "Definir solo cuando la pelota lo permite.", "7 de 10 buenas elecciones. Series cortas para cuidar el hombro.", ["Pies de fuego", "El espejo", "Circuito ninja", "Mi primer remate", "Bandeja y vuelvo a mi casa", "Globo y arriba los dos", "Subo, voleo y cubro", "Dos pelotas locas", "El desafío de los 10 golpes"]),
        c("Defender como un grande", ["pared", "globo"], "Rincones, salida de pared y globo para recuperar el lugar.", "Que ninguna pelota esté perdida antes de tiempo.", "6 de 10 devueltas con altura.", ["Globo, corro y vuelvo", "La escalera", "Circuito ninja", "Pared amiga", "Globo al techo", "Dos toques y a la pared", "Globo y arriba los dos", "Tres derechas y a la red", "Contra el profe"]),
        c("Red en equipo", ["volea", "saque"], "Saque, subida, volea y cubrir el hueco.", "Moverse pensando también en el compañero.", "6 de 10 jugadas terminan con la red ganada.", ["Pies de fuego", "El espejo", "Circuito ninja", "Volea ping-pong", "Sacá y ganá un paso", "Subo, voleo y cubro", "Vale todo con tres toques", "El rey de la cancha", "Contra el profe"]),
        c("Jugar bajo presión", ["bandeja", "pared"], "Puntos que empiezan igualados y consignas para no apurarse.", "Mantener la calma cuando el punto importa.", "Que respire y elija antes de cada saque.", ["Pies de fuego", "Globo, corro y vuelvo", "El partido de las misiones", "Circuito ninja", "Bandeja y vuelvo a mi casa", "Pared amiga", "Subo, voleo y cubro", "El rey de la cancha", "Dos pelotas locas", "Contra el profe"]),
        c("El día del partido", ["derecha", "remate"], "Repetimos la prueba de los 10 golpes y jugamos un set corto.", "Comparar su marca y competir disfrutando.", "Mejorar el puntaje inicial y terminar saludando al rival.", ["Circuito ninja", "Drive a las dos esquinas", "Mi primer remate", "Subo, voleo y cubro", "El desafío de los 10 golpes", "Vale todo con tres toques"]),
      ],
    },
  },
};

export const minutosDe = (edad) => Object.keys(EDADES[edad]?.armado || { 45: 1, 60: 1, 90: 1, 120: 1 }).map(Number);

/** Los ejercicios de una clase del plan. `usos`: cuántas veces ya salió cada uno en el plan, para no repetir de más. */
function ejerciciosDe(clase, biblioteca, op, usos) {
  const n = DIFICULTAD.indexOf(op.nivel);
  const extra = (e) => {
    const i = clase.ideales.indexOf(e.nombre), dificil = e.nivel && DIFICULTAD.indexOf(e.nivel) > n, pide = clase.golpes.includes(e.golpe) && op.reforzar?.includes(e.golpe);
    return (i < 0 ? (dificil ? -30 : 0) : 90 - i * 3) - (usos.get(e.id) || 0) * (pide ? 8 : i < 0 ? 35 : 22) + (pide ? 10 : 0);
  };
  const lista = armarClase(biblioteca, op.minutos, { publico: EDADES[op.edad].publico, nivel: op.nivel, cuantos: op.cuantos, repaso: op.repaso, golpes: clase.golpes, armado: EDADES[op.edad].armado, extra });
  for (const x of lista) usos.set(x.id, (usos.get(x.id) || 0) + 1);
  return lista;
}

/**
 * Un plan completo. op: { edad, nivel, cantidad: 4|8, cuantos, minutos, repaso, reforzar: [golpes] }.
 * Lo que se pide reforzar se suma a las clases del medio, sin tocar la primera ni la última, para que se pueda comparar.
 */
export function armarPlan(biblioteca, op) {
  const m = MODELOS[EDADES[op.edad].publico][op.nivel], corto = op.cantidad === 4, cuales = corto ? m.corto : m.clases.map((_, i) => i), usos = new Map(), reforzar = op.reforzar || [];
  return {
    titulo: m.titulo, objetivo: m.objetivo,
    objetivos: m.objetivos.filter(([n]) => cuales.includes(n - 1)).map(([, t]) => t),
    clases: cuales.map((i, orden) => {
      const base = m.clases[i], medio = orden && orden < cuales.length - 1;
      const golpes = medio && reforzar.length ? [...new Set([base.golpes[0], reforzar[(orden - 1) % reforzar.length], ...base.golpes])].slice(0, 2) : base.golpes;
      const clase = { ...base, golpes, ideales: medio && reforzar.length ? base.ideales.filter((x) => { const g = biblioteca.find((e) => e.nombre === x); return !g || g.tipo !== "golpes" || golpes.includes(g.golpe); }) : base.ideales };
      return { titulo: base.titulo, etapa: corto ? orden : ETAPA_8[i], golpes, trabajar: base.trabajar, objetivo: base.objetivo, lograr: base.lograr, ejercicios: ejerciciosDe(clase, biblioteca, op, usos) };
    }),
  };
}

/** Las clases como quedan en la ficha: numeradas y con lo que hace falta para darlas. */
export const clasesParaFicha = (plan, desde = 1) => plan.clases.map((x, i) => ({ titulo: `Clase ${desde + i}: ${x.titulo}`, trabajar: x.trabajar, objetivo: x.objetivo, lograr: x.lograr, ejercicios: x.ejercicios }));
/** El número que sigue, mirando los títulos que ya tiene ("Clase 6: …"). */
export const siguienteNumero = (clases) => Math.max(0, ...clases.map((x) => Number(/^\s*clase\s+(\d+)/i.exec(x.titulo || "")?.[1]) || 0)) + 1;
