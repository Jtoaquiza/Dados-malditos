/* ============================================================
   DADOS MALDITOS — game.js
   Juego de dados roguelike: lanza, guarda dados, puntúa
   combinaciones, supera metas y mejora tu equipo en la tienda.

   El archivo está dividido en secciones:
     1. Configuración
     2. Combinaciones (datos)
     3. Tipos de dado (datos)
     4. Mejoras de la tienda (datos)
     5. Jefes (datos)
     6. Funciones que detectan combinaciones
     7. Estado del juego
     8. Partida, rondas y turnos
     9. Dados y puntuación
    10. Tienda y objetos
    11. Dibujar en pantalla
    12. Eventos e inicio
   ============================================================ */


/* ------------------------------------------------------------
   1. CONFIGURACIÓN
   Números que puedes cambiar para ajustar el juego.
   ------------------------------------------------------------ */
const CONFIG = {
  cantidadDados: 5,
  lanzamientosPorTurno: 3,     // 1 lanzamiento + 2 relanzamientos
  turnosPorRonda: 4,

  // Meta de cada ronda. Hay tantas rondas como números en la lista.
  metas: [300, 450, 550, 800, 1000, 1250, 1600, 2000],
  rondasConJefe: [3, 6],       // la última ronda siempre es el jefe final

  // Dinero
  monedasIniciales: 4,
  premioPorRonda: 3,
  premioPorTurnoSobrante: 1,
  premioPorJefe: 3,

  // Tienda
  ofertasEnTienda: 3,
  precioRenovar: 2,
  maximoObjetos: 3,            // objetos de un solo uso que puedes llevar

  // Tiempos (en milisegundos)
  duracionAnimacion: 650,      // lo que giran los dados
  pausaFinDeRonda: 1200,       // espera antes de abrir la tienda o la pantalla final

  jugadasEnHistorial: 5,
};


/* ------------------------------------------------------------
   2. COMBINACIONES
   Para añadir una nueva, copia una línea y cambia sus datos.
     id          → nombre interno (sin espacios ni tildes)
     nombre      → lo que ve el jugador
     descripcion → explicación corta
     base        → puntos base
     mult        → multiplicador
     detectar    → función que recibe los valores de los dados
                   (ej. [3, 3, 5, 1, 3]) y devuelve las POSICIONES
                   de los dados que forman la combinación
                   (ej. [0, 1, 4]), o null si no se cumple.
   Puntos = (base + suma de esos dados) × mult
   ------------------------------------------------------------ */
const COMBINACIONES = [
  { id: "pareja",      nombre: "Pareja",       descripcion: "2 dados iguales",           base: 10,  mult: 2,  detectar: (v) => buscarIguales(v, 2) },
  { id: "doblePareja", nombre: "Doble pareja", descripcion: "2 parejas distintas",       base: 20,  mult: 2,  detectar: buscarDoblePareja },
  { id: "trio",        nombre: "Trío",         descripcion: "3 dados iguales",           base: 30,  mult: 3,  detectar: (v) => buscarIguales(v, 3) },
  { id: "escalera",    nombre: "Escalera",     descripcion: "1-2-3-4-5 o 2-3-4-5-6",     base: 40,  mult: 4,  detectar: buscarEscalera },
  { id: "full",        nombre: "Full house",   descripcion: "Un trío y una pareja",      base: 35,  mult: 4,  detectar: buscarFullHouse },
  { id: "poker",       nombre: "Póker",        descripcion: "4 dados iguales",           base: 60,  mult: 7,  detectar: (v) => buscarIguales(v, 4) },
  { id: "yahtzee",     nombre: "Yahtzee",      descripcion: "5 dados iguales",           base: 100, mult: 10, detectar: (v) => buscarIguales(v, 5) },
  { id: "suma",        nombre: "Suma total",   descripcion: "Siempre vale: los 5 dados", base: 0,   mult: 1,  detectar: todasLasPosiciones },
];

// Qué huecos se pintan en cada cara del dado.
// El dado es una cuadrícula de 3×3 con los huecos numerados así:
//   0 1 2
//   3 4 5
//   6 7 8
const PUNTOS_POR_CARA = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const ICONO_CANDADO =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">' +
  '<rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" stroke="none"></rect>' +
  '<path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>';


/* ------------------------------------------------------------
   3. TIPOS DE DADO
   Cada dado tiene un tipo. Los especiales se compran en la tienda.
     marca → símbolo pequeño que aparece en la esquina del dado
   Cómo funciona cada uno está en:
     - tirarDado()      → el dado trucado
     - valorQueSuma()   → el dado doble
     - posiblesTiradas()→ el dado comodín
   ------------------------------------------------------------ */
const TIPOS_DE_DADO = {
  normal:  { nombre: "Dado normal",  marca: "" },
  trucado: { nombre: "Dado trucado", marca: "T" },
  doble:   { nombre: "Dado doble",   marca: "x2" },
  comodin: { nombre: "Dado comodín", marca: "★" },
};


/* ------------------------------------------------------------
   4. MEJORAS DE LA TIENDA
   Para añadir una mejora, copia un bloque y cambia sus datos.
     tipo        → "dado", "modificador" u "objeto"
     precio      → cuántas monedas cuesta
     maximo      → (opcional) cuántas veces se puede comprar
     descripcion → si contiene {combo}, se cambia por una
                   combinación elegida al azar en la tienda

   Según el tipo, cada mejora necesita un dato extra:
     "dado"        → tipoDado: qué dado normal reemplaza
     "modificador" → aplicar(combo): se ejecuta al comprarla y dura
                     toda la partida
     "objeto"      → usar(): se ejecuta al usarlo durante una ronda.
                     Devuelve true si se pudo usar (y entonces se gasta).
   ------------------------------------------------------------ */
const MEJORAS = [
  // ---------- Dados especiales ----------
  {
    id: "dadoTrucado", tipo: "dado", nombre: "Dado trucado", precio: 4,
    descripcion: "Se lanza dos veces y se queda con el número más alto.",
    tipoDado: "trucado",
  },
  {
    id: "dadoDoble", tipo: "dado", nombre: "Dado doble", precio: 5,
    descripcion: "Su número cuenta el doble al sumar los dados.",
    tipoDado: "doble",
  },
  {
    id: "dadoComodin", tipo: "dado", nombre: "Dado comodín", precio: 8, maximo: 2,
    descripcion: "Vale el número que más te convenga en cada combinación.",
    tipoDado: "comodin",
  },

  // ---------- Modificadores permanentes ----------
  {
    id: "manoRapida", tipo: "modificador", nombre: "Mano rápida", precio: 7, maximo: 2,
    descripcion: "+1 relanzamiento en cada turno.",
    aplicar: () => { estado.lanzamientosPorTurno += 1; },
  },
  {
    id: "practica", tipo: "modificador", nombre: "Práctica", precio: 2, paraCombinacion: true,
    descripcion: "+5 base a {combo}.",
    aplicar: (combo) => { estado.bonos[combo.id].base += 5; },
  },
  {
    id: "talento", tipo: "modificador", nombre: "Talento", precio: 4, paraCombinacion: true,
    descripcion: "+1 mult a {combo}.",
    aplicar: (combo) => { estado.bonos[combo.id].mult += 1; },
  },
  {
    id: "escaleraDorada", tipo: "modificador", nombre: "Escalera dorada", precio: 4,
    descripcion: "+2 mult a la Escalera.",
    aplicar: () => { estado.bonos.escalera.mult += 2; },
  },
  {
    id: "alcancia", tipo: "modificador", nombre: "Alcancía", precio: 4, maximo: 2,
    descripcion: "Ganas $2 más cada vez que superas una ronda.",
    aplicar: () => { estado.monedasExtra += 2; },
  },
  {
    id: "relojDeArena", tipo: "modificador", nombre: "Reloj de arena", precio: 9, maximo: 1,
    descripcion: "+1 turno en cada ronda.",
    aplicar: () => { estado.turnosPorRonda += 1; },
  },

  // ---------- Objetos de un solo uso ----------
  {
    id: "segundaOportunidad", tipo: "objeto", nombre: "Segunda oportunidad", precio: 2,
    descripcion: "+1 lanzamiento en este turno.",
    usar: () => {
      estado.lanzamientosRestantes += 1;
      estado.lanzamientosDelTurno += 1;
      estado.mensaje = "Segunda oportunidad: tienes 1 lanzamiento más en este turno.";
      return true;
    },
  },
  {
    id: "tiempoExtra", tipo: "objeto", nombre: "Tiempo extra", precio: 3,
    descripcion: "+1 turno en esta ronda.",
    usar: () => {
      estado.turnosRestantes += 1;
      estado.mensaje = "Tiempo extra: tienes 1 turno más en esta ronda.";
      return true;
    },
  },
  {
    id: "lijaMagica", tipo: "objeto", nombre: "Lija mágica", precio: 2,
    descripcion: "Tu dado más bajo se convierte en un 6.",
    usar: () => {
      if (!estado.yaLanzo) {
        estado.mensaje = "Primero lanza los dados para usar la Lija mágica.";
        return false;
      }
      // Buscamos el dado más bajo (los comodines no cuentan)
      let posicionMasBaja = -1;
      estado.dados.forEach((dado, posicion) => {
        if (dado.tipo === "comodin" || dado.valor === 6) return;
        if (posicionMasBaja === -1 || dado.valor < estado.dados[posicionMasBaja].valor) {
          posicionMasBaja = posicion;
        }
      });
      if (posicionMasBaja === -1) {
        estado.mensaje = "Todos tus dados ya son 6. Guarda la Lija mágica para otro turno.";
        return false;
      }
      const anterior = estado.dados[posicionMasBaja].valor;
      estado.dados[posicionMasBaja].valor = 6;
      estado.mensaje = `Lija mágica: el dado ${posicionMasBaja + 1} pasó de ${anterior} a 6.`;
      return true;
    },
  },
  {
    id: "amuletoDoble", tipo: "objeto", nombre: "Amuleto doble", precio: 4,
    descripcion: "Duplica el mult de tu próxima jugada.",
    usar: () => {
      if (estado.dobleMult) {
        estado.mensaje = "El Amuleto doble ya está activo en esta jugada.";
        return false;
      }
      estado.dobleMult = true;
      estado.mensaje = "Amuleto doble activo: tu próxima jugada tendrá el mult ×2.";
      return true;
    },
  },
];


/* ------------------------------------------------------------
   5. JEFES
   Aparecen en las rondas de CONFIG.rondasConJefe (se eligen al azar)
   y en la última ronda (siempre JEFE_FINAL).
   Cada jefe usa una o varias de estas reglas:
     lanzamientos            → lanzamientos máximos por turno
     turnosMenos             → turnos que se pierden en la ronda
     numeroSinValor          → ese número vale 0 al sumar los dados
     combinacionesProhibidas → combinaciones que no puntúan
     restaMult               → se resta al mult de todas las combinaciones
   ------------------------------------------------------------ */
const JEFES = [
  { id: "avaro",  nombre: "El Avaro",            regla: "Solo tienes 1 relanzamiento por turno.",   lanzamientos: 2 },
  { id: "ladron", nombre: "El Ladrón de Seises", regla: "Los 6 valen 0 al sumar los dados.",         numeroSinValor: 6 },
  { id: "prisa",  nombre: "La Prisa",            regla: "Tienes 1 turno menos en esta ronda.",       turnosMenos: 1 },
  { id: "tirano", nombre: "El Tirano",           regla: "Pareja y Doble pareja no puntúan.",         combinacionesProhibidas: ["pareja", "doblePareja"] },
];

const JEFE_FINAL = {
  id: "rey", nombre: "El Rey Maldito",
  regla: "Todas las combinaciones tienen 1 de mult menos (mínimo ×1).",
  restaMult: 1,
};


/* ------------------------------------------------------------
   6. FUNCIONES QUE DETECTAN COMBINACIONES
   Todas reciben "valores", una lista como [3, 3, 5, 1, 3].
   ------------------------------------------------------------ */

// Cuenta cuántas veces sale cada número.
// Ejemplo: [3, 3, 5, 1, 3] → { 1: 1, 3: 3, 5: 1 }
function contarValores(valores) {
  const conteo = {};
  for (const valor of valores) {
    conteo[valor] = (conteo[valor] || 0) + 1;
  }
  return conteo;
}

// Devuelve los números que salen al menos "veces" veces, del más alto al más bajo.
// Ejemplo: numerosRepetidos([2, 2, 6, 6, 1], 2) → [6, 2]
function numerosRepetidos(valores, veces) {
  const conteo = contarValores(valores);
  const resultado = [];
  for (let numero = 6; numero >= 1; numero--) {
    if (conteo[numero] >= veces) {
      resultado.push(numero);
    }
  }
  return resultado;
}

// Devuelve las posiciones de los primeros "cantidad" dados que muestran "numero".
// Ejemplo: posicionesDe([3, 1, 3, 3], 3, 2) → [0, 2]
function posicionesDe(valores, numero, cantidad) {
  const posiciones = [];
  for (let i = 0; i < valores.length; i++) {
    if (valores[i] === numero && posiciones.length < cantidad) {
      posiciones.push(i);
    }
  }
  return posiciones;
}

// Devuelve todas las posiciones: [0, 1, 2, 3, 4]
function todasLasPosiciones(valores) {
  return valores.map((valor, posicion) => posicion);
}

// Busca "cantidad" dados iguales (pareja = 2, trío = 3, póker = 4, yahtzee = 5).
// Si hay varias opciones, elige el número más alto porque da más puntos.
function buscarIguales(valores, cantidad) {
  const repetidos = numerosRepetidos(valores, cantidad);
  if (repetidos.length === 0) return null;
  return posicionesDe(valores, repetidos[0], cantidad);
}

// Dos parejas de números distintos (por ejemplo 4-4 y 2-2).
function buscarDoblePareja(valores) {
  const repetidos = numerosRepetidos(valores, 2);
  if (repetidos.length < 2) return null;
  const primera = posicionesDe(valores, repetidos[0], 2);
  const segunda = posicionesDe(valores, repetidos[1], 2);
  return primera.concat(segunda);
}

// Un trío y una pareja: al contar, salen exactamente un 3 y un 2.
function buscarFullHouse(valores) {
  const cantidades = Object.values(contarValores(valores)).sort(); // ej. [2, 3]
  if (cantidades.length === 2 && cantidades[0] === 2 && cantidades[1] === 3) {
    return todasLasPosiciones(valores);
  }
  return null;
}

// Cinco números seguidos.
function buscarEscalera(valores) {
  const ordenados = [...valores].sort((a, b) => a - b).join(""); // ej. "23456"
  if (ordenados === "12345" || ordenados === "23456") {
    return todasLasPosiciones(valores);
  }
  return null;
}


/* ------------------------------------------------------------
   7. ESTADO DEL JUEGO
   Todo lo que cambia mientras juegas está guardado aquí.
   ------------------------------------------------------------ */
const estado = {
  idPartida: 0,              // cambia al reiniciar (sirve para cancelar esperas pendientes)
  fase: "jugando",           // "jugando", "pausa", "tienda" o "fin"
  verReglas: false,          // true si la ventana de reglas está abierta

  // Ronda actual
  ronda: 1,
  puntos: 0,                 // puntos conseguidos en esta ronda
  turnosRestantes: 0,
  monedas: 0,

  // Mejoras permanentes (duran toda la partida)
  tiposDados: [],            // tipo de cada dado: "normal", "trucado", "doble" o "comodin"
  lanzamientosPorTurno: 0,
  turnosPorRonda: 0,
  monedasExtra: 0,           // monedas extra al superar cada ronda (Alcancía)
  bonos: {},                 // extras por combinación: { pareja: { base: 0, mult: 0 }, ... }
  mejorasActivas: [],        // lo que se muestra en el panel: { nombre, descripcion, cantidad }
  objetos: [],               // objetos de un solo uso guardados
  compras: {},               // cuántas veces se compró cada mejora: { manoRapida: 1, ... }
  jefes: {},                 // qué jefe hay en cada ronda: { 3: {...}, 6: {...}, 8: {...} }

  // Turno actual
  dados: [],                 // 5 dados: { valor: 1-6, bloqueado: true/false, tipo: "normal"... }
  yaLanzo: false,            // ¿se lanzó al menos una vez en este turno?
  lanzamientosDelTurno: 0,   // lanzamientos totales de este turno
  lanzamientosRestantes: 0,
  comboSeleccionada: null,   // id de la combinación elegida, o null si no hay
  dobleMult: false,          // true si el Amuleto doble está activo
  animando: false,           // true mientras los dados están girando

  // Tienda
  ofertas: [],               // { mejora, combo, vendida }
  premio: [],                // líneas que explican el dinero ganado: { texto, monedas }
  mensajeTienda: "",

  // Mensajes
  mensaje: "",
  ultimaJugada: null,        // lo último que se puntuó (para el marcador)
  historial: [],

  // Estadísticas para la pantalla final
  resultadoFinal: null,      // "victoria" o "derrota"
  stats: {},
};


/* ------------------------------------------------------------
   8. PARTIDA, RONDAS Y TURNOS
   ------------------------------------------------------------ */

function nuevaPartida() {
  estado.idPartida++;
  estado.ronda = 1;
  estado.monedas = CONFIG.monedasIniciales;
  estado.lanzamientosPorTurno = CONFIG.lanzamientosPorTurno;
  estado.turnosPorRonda = CONFIG.turnosPorRonda;
  estado.monedasExtra = 0;
  estado.mejorasActivas = [];
  estado.objetos = [];
  estado.compras = {};
  estado.dobleMult = false;
  estado.animando = false;
  estado.verReglas = false;
  estado.resultadoFinal = null;
  estado.stats = {
    puntosTotales: 0,
    mejorJugada: null,       // { nombre, total }
    monedasGanadas: 0,
    monedasGastadas: 0,
    rondasSuperadas: 0,
    jefesVencidos: 0,
  };

  // Todos los dados empiezan siendo normales
  estado.tiposDados = [];
  for (let i = 0; i < CONFIG.cantidadDados; i++) {
    estado.tiposDados.push("normal");
  }

  // Ninguna combinación tiene extras al empezar
  estado.bonos = {};
  for (const combo of COMBINACIONES) {
    estado.bonos[combo.id] = { base: 0, mult: 0 };
  }

  elegirJefes();
  empezarRonda();
  dibujarTodo();
}

// Sortea qué jefe aparece en cada ronda con jefe (sin repetir).
function elegirJefes() {
  estado.jefes = {};
  const disponibles = [...JEFES];
  for (const ronda of CONFIG.rondasConJefe) {
    const indice = numeroAlAzar(disponibles.length);
    estado.jefes[ronda] = disponibles.splice(indice, 1)[0];
  }
  estado.jefes[totalRondas()] = JEFE_FINAL;
}

function totalRondas() {
  return CONFIG.metas.length;
}

function metaActual() {
  return CONFIG.metas[estado.ronda - 1];
}

// El jefe de la ronda actual, o null si no hay.
function jefeActual() {
  return estado.jefes[estado.ronda] || null;
}

function empezarRonda() {
  const jefe = jefeActual();
  estado.fase = "jugando";
  estado.puntos = 0;
  estado.turnosRestantes = estado.turnosPorRonda;
  if (jefe && jefe.turnosMenos) {
    estado.turnosRestantes -= jefe.turnosMenos;
  }
  estado.historial = [];
  estado.ultimaJugada = null;

  if (jefe) {
    estado.mensaje = `<strong>¡Jefe!</strong> ${jefe.nombre}: ${jefe.regla}`;
  } else {
    estado.mensaje = `Ronda ${estado.ronda}: consigue ${metaActual()} puntos en ${estado.turnosRestantes} turnos.`;
  }
  empezarTurno();
}

// Prepara un turno nuevo: dados libres y lanzamientos completos.
function empezarTurno() {
  estado.dados = [];
  for (let i = 0; i < CONFIG.cantidadDados; i++) {
    estado.dados.push({ valor: 1, bloqueado: false, tipo: estado.tiposDados[i] });
  }

  // El Avaro limita los lanzamientos
  const jefe = jefeActual();
  estado.lanzamientosDelTurno = estado.lanzamientosPorTurno;
  if (jefe && jefe.lanzamientos) {
    estado.lanzamientosDelTurno = Math.min(jefe.lanzamientos, estado.lanzamientosPorTurno);
  }

  estado.lanzamientosRestantes = estado.lanzamientosDelTurno;
  estado.yaLanzo = false;
  estado.comboSeleccionada = null;
}

// Se puede tocar algo del tablero solo si estamos jugando y nada se mueve.
function puedeJugar() {
  return estado.fase === "jugando" && !estado.animando;
}

// Espera un momento (para que se vean los puntos) y luego hace "accion".
function esperarYLuego(accion) {
  estado.fase = "pausa";
  const partida = estado.idPartida;
  setTimeout(() => {
    if (estado.idPartida !== partida) return; // se reinició la partida mientras tanto
    accion();
    dibujarTodo();
  }, CONFIG.pausaFinDeRonda);
}

function ganarRonda() {
  const jefe = jefeActual();

  // Calculamos el premio línea por línea para poder explicarlo
  estado.premio = [{ texto: "Ronda superada", monedas: CONFIG.premioPorRonda }];
  if (estado.turnosRestantes > 0) {
    const plural = estado.turnosRestantes === 1 ? "turno sin usar" : "turnos sin usar";
    estado.premio.push({ texto: `${estado.turnosRestantes} ${plural}`, monedas: estado.turnosRestantes * CONFIG.premioPorTurnoSobrante });
  }
  if (jefe) {
    estado.premio.push({ texto: `Venciste a ${jefe.nombre}`, monedas: CONFIG.premioPorJefe });
    estado.stats.jefesVencidos++;
  }
  if (estado.monedasExtra > 0) {
    estado.premio.push({ texto: "Alcancía", monedas: estado.monedasExtra });
  }

  let total = 0;
  for (const linea of estado.premio) total += linea.monedas;
  estado.monedas += total;
  estado.stats.monedasGanadas += total;
  estado.stats.rondasSuperadas++;

  estado.mensaje += ` <strong>¡Meta superada!</strong>`;

  esperarYLuego(() => {
    if (estado.ronda === totalRondas()) {
      terminarPartida("victoria");
    } else {
      abrirTienda();
    }
  });
}

function perderRonda() {
  estado.mensaje += ` Se acabaron los turnos.`;
  esperarYLuego(() => terminarPartida("derrota"));
}

function terminarPartida(resultado) {
  estado.fase = "fin";
  estado.resultadoFinal = resultado;
}


/* ------------------------------------------------------------
   9. DADOS Y PUNTUACIÓN
   ------------------------------------------------------------ */

// Número al azar entre 0 y (maximo - 1).
function numeroAlAzar(maximo) {
  return Math.floor(Math.random() * maximo);
}

// Un número al azar del 1 al 6.
function tirarUnNumero() {
  return numeroAlAzar(6) + 1;
}

// Lanza un dado teniendo en cuenta su tipo.
function tirarDado(dado) {
  if (dado.tipo === "trucado") {
    // Se lanza dos veces y se queda con el mayor
    return Math.max(tirarUnNumero(), tirarUnNumero());
  }
  return tirarUnNumero();
}

// Lista con los valores actuales de los dados, ej. [3, 3, 5, 1, 3]
function valoresActuales() {
  return estado.dados.map((dado) => dado.valor);
}

function buscarCombo(id) {
  return COMBINACIONES.find((combo) => combo.id === id);
}

function lanzarDados() {
  if (!puedeJugar() || estado.lanzamientosRestantes === 0) return;

  const libres = estado.dados.filter((dado) => !dado.bloqueado);
  if (libres.length === 0) {
    estado.mensaje = "Todos los dados están guardados. Toca alguno para soltarlo y poder relanzar.";
    dibujarTodo();
    return;
  }

  // Los dados libres reciben un número nuevo
  for (const dado of libres) {
    dado.valor = tirarDado(dado);
  }
  estado.lanzamientosRestantes--;
  estado.yaLanzo = true;
  estado.comboSeleccionada = null;
  estado.ultimaJugada = null;

  // Animación: mientras "animando" es true, los dados libres muestran
  // caras al azar. Al terminar se ve el valor real.
  estado.animando = true;
  dibujarTodo();
  const intervalo = setInterval(dibujarDados, 80);
  setTimeout(() => {
    clearInterval(intervalo);
    estado.animando = false;
    dibujarTodo();
  }, CONFIG.duracionAnimacion);
}

// Guarda o suelta un dado al tocarlo.
function alternarBloqueo(posicion) {
  if (!sePuedenGuardarDados()) return;
  const dado = estado.dados[posicion];
  dado.bloqueado = !dado.bloqueado;
  dibujarTodo();
}

// Solo tiene sentido guardar dados si ya lanzaste y aún puedes relanzar.
function sePuedenGuardarDados() {
  return puedeJugar() && estado.yaLanzo && estado.lanzamientosRestantes > 0;
}

// Elige una combinación (o la quita si tocas la misma otra vez).
function seleccionarCombo(id) {
  if (!puedeJugar()) return;
  if (estado.comboSeleccionada === id) {
    estado.comboSeleccionada = null;
  } else {
    estado.comboSeleccionada = id;
  }
  dibujarTodo();
}

// Puntos base de una combinación, contando las mejoras compradas.
function baseDe(combo) {
  return combo.base + estado.bonos[combo.id].base;
}

// Multiplicador de una combinación, contando mejoras y jefe.
function multDe(combo) {
  let mult = combo.mult + estado.bonos[combo.id].mult;
  const jefe = jefeActual();
  if (jefe && jefe.restaMult) {
    mult = Math.max(1, mult - jefe.restaMult);
  }
  return mult;
}

// ¿El jefe de esta ronda prohíbe esta combinación?
function estaProhibida(combo) {
  const jefe = jefeActual();
  return Boolean(jefe && jefe.combinacionesProhibidas && jefe.combinacionesProhibidas.includes(combo.id));
}

// Cuánto suma un dado: el doble vale x2 y el Ladrón de Seises anula los 6.
function valorQueSuma(numero, dado) {
  const jefe = jefeActual();
  if (jefe && jefe.numeroSinValor === numero) return 0;
  if (dado.tipo === "doble") return numero * 2;
  return numero;
}

// Devuelve todas las tiradas posibles si cambiamos los comodines por cada número.
// Sin comodines: solo la tirada actual. Con 1 comodín: 6 tiradas. Con 2: 36.
function posiblesTiradas() {
  let tiradas = [valoresActuales()];
  estado.dados.forEach((dado, posicion) => {
    if (dado.tipo !== "comodin") return;
    const nuevas = [];
    for (const tirada of tiradas) {
      for (let cara = 1; cara <= 6; cara++) {
        const copia = [...tirada];
        copia[posicion] = cara;
        nuevas.push(copia);
      }
    }
    tiradas = nuevas;
  });
  return tiradas;
}

// Calcula los puntos de una combinación con los dados actuales.
// Devuelve null si la combinación no se cumple.
function calcularPuntos(combo) {
  if (estaProhibida(combo)) return null;

  let mejor = null;
  // Si hay comodines probamos todas las caras y nos quedamos con la mejor
  for (const valores of posiblesTiradas()) {
    const posiciones = combo.detectar(valores);
    if (posiciones === null) continue;

    let sumaDados = 0;
    for (const posicion of posiciones) {
      sumaDados += valorQueSuma(valores[posicion], estado.dados[posicion]);
    }

    let mult = multDe(combo);
    if (estado.dobleMult) mult *= 2;

    const total = (baseDe(combo) + sumaDados) * mult;
    if (mejor === null || total > mejor.total) {
      mejor = {
        nombre: combo.nombre,
        posiciones: posiciones,   // qué dados forman la combinación
        valores: valores,         // incluye el número que tomó cada comodín
        base: baseDe(combo),
        sumaDados: sumaDados,
        mult: mult,
        total: total,
      };
    }
  }
  return mejor;
}

// Resultado de la combinación elegida, o null si no hay ninguna (o ya no se cumple).
function resultadoElegido() {
  if (estado.comboSeleccionada === null) return null;
  return calcularPuntos(buscarCombo(estado.comboSeleccionada));
}

// La combinación válida que más puntos da ahora mismo (su id), o null.
function mejorCombinacion() {
  if (!estado.yaLanzo || !puedeJugar()) return null;
  let mejorId = null;
  let mejorTotal = -1;
  for (const combo of COMBINACIONES) {
    const resultado = calcularPuntos(combo);
    if (resultado !== null && resultado.total > mejorTotal) {
      mejorTotal = resultado.total;
      mejorId = combo.id;
    }
  }
  return mejorId;
}

// Anota la combinación elegida y decide qué pasa después.
function puntuar() {
  if (!puedeJugar()) return;
  const resultado = resultadoElegido();
  if (resultado === null) return;

  estado.puntos += resultado.total;
  estado.turnosRestantes--;
  estado.ultimaJugada = resultado;
  estado.dobleMult = false; // el amuleto se gasta en esta jugada

  // Estadísticas
  estado.stats.puntosTotales += resultado.total;
  if (estado.stats.mejorJugada === null || resultado.total > estado.stats.mejorJugada.total) {
    estado.stats.mejorJugada = { nombre: resultado.nombre, total: resultado.total };
  }

  // Mensaje que explica el cálculo
  const calculo = `(${resultado.base} + ${resultado.sumaDados}) × ${resultado.mult} = ${resultado.total}`;
  estado.mensaje = `<strong>+${resultado.total} puntos</strong> con ${resultado.nombre}: ${calculo}.`;
  const numeroDeTurno = estado.historial.length + 1;
  estado.historial.unshift(`Turno ${numeroDeTurno} · ${resultado.nombre} · ${calculo}`);
  estado.historial = estado.historial.slice(0, CONFIG.jugadasEnHistorial);

  // ¿Ganó, perdió o sigue?
  if (estado.puntos >= metaActual()) {
    ganarRonda();
  } else if (estado.turnosRestantes === 0) {
    perderRonda();
  } else {
    empezarTurno();
  }

  dibujarTodo();
  animarSalto("dato-puntos");
  animarSalto("marcador-total");
}


/* ------------------------------------------------------------
   10. TIENDA Y OBJETOS
   ------------------------------------------------------------ */

function abrirTienda() {
  estado.fase = "tienda";
  estado.mensajeTienda = "";
  generarOfertas();
  document.getElementById("capa").scrollTop = 0;
}

// ¿Ya no se puede comprar esta mejora en ninguna tienda?
function estaAgotada(mejora) {
  const veces = estado.compras[mejora.id] || 0;
  if (mejora.maximo && veces >= mejora.maximo) return true;
  if (mejora.tipo === "dado" && !estado.tiposDados.includes("normal")) return true;
  return false;
}

// Elige al azar mejoras distintas para la tienda.
function generarOfertas() {
  const disponibles = MEJORAS.filter((mejora) => !estaAgotada(mejora));
  estado.ofertas = [];
  while (estado.ofertas.length < CONFIG.ofertasEnTienda && disponibles.length > 0) {
    const indice = numeroAlAzar(disponibles.length);
    const mejora = disponibles.splice(indice, 1)[0];
    estado.ofertas.push(crearOferta(mejora));
  }
}

function crearOferta(mejora) {
  const oferta = { mejora: mejora, combo: null, vendida: false };
  // Algunas mejoras afectan a una combinación elegida al azar (menos Suma total)
  if (mejora.paraCombinacion) {
    const opciones = COMBINACIONES.filter((combo) => combo.id !== "suma");
    oferta.combo = opciones[numeroAlAzar(opciones.length)];
  }
  return oferta;
}

// Nombre y descripción de una oferta, con la combinación ya puesta.
function nombreDeOferta(oferta) {
  if (oferta.combo) return `${oferta.mejora.nombre}: ${oferta.combo.nombre}`;
  return oferta.mejora.nombre;
}

function descripcionDeOferta(oferta) {
  if (oferta.combo) return oferta.mejora.descripcion.replace("{combo}", oferta.combo.nombre);
  return oferta.mejora.descripcion;
}

// Devuelve el motivo por el que no se puede comprar, o null si se puede.
function motivoParaNoComprar(oferta) {
  const mejora = oferta.mejora;
  if (oferta.vendida) return "Ya lo compraste.";
  if (estaAgotada(mejora)) return "Ya no puedes comprar más de esta mejora.";
  if (mejora.tipo === "objeto" && estado.objetos.length >= CONFIG.maximoObjetos) {
    return `Solo puedes llevar ${CONFIG.maximoObjetos} objetos.`;
  }
  if (estado.monedas < mejora.precio) return `Te faltan $${mejora.precio - estado.monedas}.`;
  return null;
}

function comprar(indice) {
  const oferta = estado.ofertas[indice];
  if (motivoParaNoComprar(oferta) !== null) return;

  const mejora = oferta.mejora;
  estado.monedas -= mejora.precio;
  estado.stats.monedasGastadas += mejora.precio;
  estado.compras[mejora.id] = (estado.compras[mejora.id] || 0) + 1;
  oferta.vendida = true;

  if (mejora.tipo === "dado") {
    // Reemplaza al primer dado normal
    const posicion = estado.tiposDados.indexOf("normal");
    estado.tiposDados[posicion] = mejora.tipoDado;
    agregarMejoraActiva(mejora.nombre, mejora.descripcion);
    estado.mensajeTienda = `Compraste ${mejora.nombre}. Reemplaza a tu dado ${posicion + 1}.`;
  } else if (mejora.tipo === "modificador") {
    mejora.aplicar(oferta.combo);
    agregarMejoraActiva(nombreDeOferta(oferta), descripcionDeOferta(oferta));
    estado.mensajeTienda = `Compraste ${nombreDeOferta(oferta)}: ${descripcionDeOferta(oferta)}`;
  } else if (mejora.tipo === "objeto") {
    estado.objetos.push(mejora);
    estado.mensajeTienda = `Compraste ${mejora.nombre}. Úsalo durante la ronda desde «Objetos».`;
  }

  dibujarTodo();
}

// Añade una mejora a la lista del panel (si ya estaba, suma 1 a la cantidad).
function agregarMejoraActiva(nombre, descripcion) {
  const existente = estado.mejorasActivas.find((m) => m.nombre === nombre);
  if (existente) {
    existente.cantidad++;
  } else {
    estado.mejorasActivas.push({ nombre: nombre, descripcion: descripcion, cantidad: 1 });
  }
}

function renovarTienda() {
  if (estado.monedas < CONFIG.precioRenovar) return;
  estado.monedas -= CONFIG.precioRenovar;
  estado.stats.monedasGastadas += CONFIG.precioRenovar;
  generarOfertas();
  estado.mensajeTienda = "Tienda renovada.";
  dibujarTodo();
}

function siguienteRonda() {
  estado.ronda++;
  empezarRonda();
  dibujarTodo();
  window.scrollTo(0, 0);
}

function usarObjeto(indice) {
  if (!puedeJugar()) return;
  const objeto = estado.objetos[indice];
  const seUso = objeto.usar();
  if (seUso) {
    estado.objetos.splice(indice, 1); // se gasta
  }
  // Si el objeto cambió los dados, la combinación elegida puede haber dejado de valer
  if (resultadoElegido() === null) {
    estado.comboSeleccionada = null;
  }
  dibujarTodo();
}


/* ------------------------------------------------------------
   11. DIBUJAR EN PANTALLA
   Estas funciones leen "estado" y actualizan la página.
   ------------------------------------------------------------ */

function dibujarTodo() {
  dibujarPanel();
  dibujarAvisoJefe();
  dibujarDados();
  dibujarAyuda();
  dibujarLanzamientos();
  dibujarBotones();
  dibujarObjetos();
  dibujarMarcador();
  dibujarMensajes();
  dibujarCombos();
  dibujarVentanas();
}

function dibujarPanel() {
  const meta = metaActual();
  document.getElementById("dato-puntos").textContent = estado.puntos;
  document.getElementById("dato-meta").textContent = meta;
  document.getElementById("dato-ronda").textContent = estado.ronda;
  document.getElementById("dato-rondas-total").textContent = "/" + totalRondas();
  document.getElementById("dato-turnos").textContent = estado.turnosRestantes;
  document.getElementById("dato-monedas").textContent = "$" + estado.monedas;

  // Barra de progreso hacia la meta (máximo 100 %)
  const porcentaje = Math.min(100, (estado.puntos / meta) * 100);
  document.getElementById("barra-relleno").style.width = porcentaje + "%";

  // Mejoras activas
  const lista = document.getElementById("lista-mejoras");
  lista.innerHTML = "";
  if (estado.mejorasActivas.length === 0) {
    lista.innerHTML = '<span class="vacio">Ninguna todavía. Se compran en la tienda al superar una ronda.</span>';
  }
  for (const mejora of estado.mejorasActivas) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.title = mejora.descripcion;
    chip.textContent = mejora.cantidad > 1 ? `${mejora.nombre} ×${mejora.cantidad}` : mejora.nombre;
    // Al tocarla, explica qué hace
    chip.addEventListener("click", () => {
      estado.mensaje = `<strong>${mejora.nombre}</strong>: ${mejora.descripcion}`;
      dibujarMensajes();
    });
    lista.appendChild(chip);
  }
}

function dibujarAvisoJefe() {
  const jefe = jefeActual();
  const aviso = document.getElementById("aviso-jefe");
  aviso.hidden = jefe === null;
  if (jefe) {
    const esFinal = estado.ronda === totalRondas();
    document.getElementById("aviso-jefe-etiqueta").textContent = esFinal ? "Jefe final" : "Jefe";
    document.getElementById("jefe-nombre").textContent = jefe.nombre + ":";
    document.getElementById("jefe-regla").textContent = jefe.regla;
  }
}

// Crea los 5 botones de los dados una sola vez, al cargar la página.
function crearElementosDados() {
  const fila = document.getElementById("fila-dados");
  for (let i = 0; i < CONFIG.cantidadDados; i++) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "dado";

    // 9 huecos para los puntos, la marca del tipo de dado y el candado
    let html = "";
    for (let hueco = 0; hueco < 9; hueco++) {
      html += '<span class="punto"></span>';
    }
    html += '<span class="marca"></span>';
    html += `<span class="candado">${ICONO_CANDADO}</span>`;
    boton.innerHTML = html;

    boton.addEventListener("click", () => alternarBloqueo(i));
    fila.appendChild(boton);
  }
}

// Enciende los puntos que corresponden a la cara "valor".
function pintarCara(elemento, valor) {
  const puntos = elemento.querySelectorAll(".punto");
  puntos.forEach((punto, hueco) => {
    punto.classList.toggle("visible", PUNTOS_POR_CARA[valor].includes(hueco));
  });
}

function dibujarDados() {
  const elementos = document.querySelectorAll(".dado");

  // Si hay una combinación elegida, vemos qué dados la forman
  const elegida = estado.animando ? null : resultadoElegido();

  estado.dados.forEach((dado, i) => {
    const elemento = elementos[i];
    const girando = estado.animando && !dado.bloqueado;
    const esComodin = dado.tipo === "comodin";

    // ¿Qué cara mostramos?
    let cara = dado.valor;
    if (girando) cara = tirarUnNumero();                 // mientras gira, una al azar
    if (esComodin && elegida) cara = elegida.valores[i]; // el número que eligió el comodín
    pintarCara(elemento, cara);

    // Clases que cambian el aspecto (ver style.css)
    elemento.dataset.tipo = dado.tipo;
    elemento.querySelector(".marca").textContent = TIPOS_DE_DADO[dado.tipo].marca;
    elemento.classList.toggle("sin-lanzar", !estado.yaLanzo);
    elemento.classList.toggle("estrella", esComodin && !elegida && !girando);
    elemento.classList.toggle("bloqueado", dado.bloqueado);
    elemento.classList.toggle("rodando", girando);
    elemento.classList.toggle("apagado", elegida !== null && !elegida.posiciones.includes(i));
    elemento.disabled = !sePuedenGuardarDados();

    // Texto para lectores de pantalla
    let descripcion = `Dado ${i + 1}`;
    if (dado.tipo !== "normal") descripcion += ` (${TIPOS_DE_DADO[dado.tipo].nombre})`;
    descripcion += ": " + (estado.yaLanzo ? (esComodin ? "comodín" : dado.valor) : "sin lanzar");
    if (dado.bloqueado) descripcion += ", guardado";
    elemento.setAttribute("aria-label", descripcion);
  });
}

// Texto de ayuda debajo de los dados, según el momento del turno.
function dibujarAyuda() {
  let texto;
  if (estado.fase === "pausa") {
    texto = estado.puntos >= metaActual() ? "¡Meta superada!" : "Se acabaron los turnos…";
  } else if (estado.animando) {
    texto = "Rodando…";
  } else if (!estado.yaLanzo) {
    texto = "Pulsa «Lanzar dados» para empezar el turno.";
  } else if (estado.comboSeleccionada !== null) {
    texto = "Solo cuentan los dados iluminados. Pulsa «Puntuar» para anotar.";
  } else if (estado.lanzamientosRestantes > 0) {
    texto = "Toca los dados que quieras guardar y relanza el resto, o elige una combinación.";
  } else {
    texto = "No quedan lanzamientos. Elige una combinación para puntuar.";
  }
  document.getElementById("ayuda").textContent = texto;
}

// Fichas doradas: una por cada lanzamiento que queda.
function dibujarLanzamientos() {
  const contenedor = document.getElementById("fichas-lanzamiento");
  let html = "";
  for (let i = 0; i < estado.lanzamientosDelTurno; i++) {
    const llena = i < estado.lanzamientosRestantes ? " llena" : "";
    html += `<span class="ficha-lanzamiento${llena}"></span>`;
  }
  contenedor.innerHTML = html;
  contenedor.setAttribute("aria-label", `Quedan ${estado.lanzamientosRestantes} de ${estado.lanzamientosDelTurno}`);
}

function dibujarBotones() {
  const botonLanzar = document.getElementById("btn-lanzar");
  botonLanzar.disabled = !puedeJugar() || estado.lanzamientosRestantes === 0;
  if (!estado.yaLanzo) {
    botonLanzar.textContent = "Lanzar dados";
  } else if (estado.lanzamientosRestantes > 0) {
    botonLanzar.textContent = `Relanzar (${estado.lanzamientosRestantes})`;
  } else {
    botonLanzar.textContent = "Sin lanzamientos";
  }

  const botonPuntuar = document.getElementById("btn-puntuar");
  const resultado = puedeJugar() ? resultadoElegido() : null;
  botonPuntuar.disabled = resultado === null;
  if (resultado !== null) {
    botonPuntuar.textContent = `Puntuar ${resultado.total}`;
  } else {
    botonPuntuar.textContent = "Puntuar";
  }
}

function dibujarObjetos() {
  document.getElementById("objetos-titulo").textContent =
    `Objetos ${estado.objetos.length}/${CONFIG.maximoObjetos}`;

  const lista = document.getElementById("lista-objetos");
  lista.innerHTML = "";
  if (estado.objetos.length === 0) {
    lista.innerHTML = '<span class="vacio">Ninguno. Se usan una vez y se compran en la tienda.</span>';
    return;
  }
  estado.objetos.forEach((objeto, indice) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "objeto";
    boton.disabled = !puedeJugar();
    boton.innerHTML = `
      <span class="objeto-nombre">${objeto.nombre}</span>
      <span class="objeto-descripcion">${objeto.descripcion}</span>
      <span class="objeto-usar">Usar</span>`;
    boton.addEventListener("click", () => usarObjeto(indice));
    lista.appendChild(boton);
  });
}

// El marcador muestra la combinación elegida, o la última que anotaste.
function dibujarMarcador() {
  let resultado = null;
  let titulo = "Elige una combinación";

  if (puedeJugar() && resultadoElegido() !== null) {
    resultado = resultadoElegido();
    titulo = resultado.nombre;
  } else if (estado.ultimaJugada !== null) {
    resultado = estado.ultimaJugada;
    titulo = `Anotado: ${resultado.nombre}`;
  }

  document.getElementById("marcador").classList.toggle("activo", resultado !== null);
  document.getElementById("marcador-nombre").textContent = titulo;
  document.getElementById("marcador-mult-detalle").textContent = estado.dobleMult ? "mult ×2 amuleto" : "mult";

  if (resultado === null) {
    document.getElementById("marcador-base").textContent = 0;
    document.getElementById("marcador-base-detalle").textContent = "base + dados";
    document.getElementById("marcador-mult").textContent = 0;
    document.getElementById("marcador-total").textContent = 0;
  } else {
    document.getElementById("marcador-base").textContent = resultado.base + resultado.sumaDados;
    document.getElementById("marcador-base-detalle").textContent = `${resultado.base} + ${resultado.sumaDados} dados`;
    document.getElementById("marcador-mult").textContent = resultado.mult;
    document.getElementById("marcador-total").textContent = resultado.total;
  }
}

function dibujarMensajes() {
  document.getElementById("mensaje").innerHTML = estado.mensaje;

  const lista = document.getElementById("historial");
  lista.innerHTML = "";
  for (const texto of estado.historial) {
    const item = document.createElement("li");
    item.textContent = texto;
    lista.appendChild(item);
  }
}

// Dibuja la tabla de combinaciones con los puntos que daría cada una.
function dibujarCombos() {
  const lista = document.getElementById("lista-combos");

  // Recordamos qué combinación tenía el foco del teclado para no perderlo
  const enfocada = document.activeElement ? document.activeElement.dataset.combo : undefined;

  const mejorId = mejorCombinacion();
  lista.innerHTML = "";

  for (const combo of COMBINACIONES) {
    // Solo calculamos si hay dados quietos sobre la mesa
    let resultado = null;
    if (estado.yaLanzo && puedeJugar()) {
      resultado = calcularPuntos(combo);
    }

    const prohibida = estaProhibida(combo);
    const bono = estado.bonos[combo.id];

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "combo";
    boton.dataset.combo = combo.id;
    boton.disabled = resultado === null;
    if (estado.comboSeleccionada === combo.id) boton.classList.add("seleccionada");
    if (prohibida) boton.classList.add("prohibida");

    const etiquetaMejor = combo.id === mejorId ? '<span class="etiqueta-mejor">Mejor</span>' : "";
    const descripcion = prohibida ? "Bloqueada por el jefe" : combo.descripcion;
    // Los números mejorados en la tienda se marcan con otra clase
    const claseBase = bono.base > 0 ? "azul mejorado" : "azul";
    const claseMult = bono.mult > 0 ? "rojo mejorado" : "rojo";

    boton.innerHTML = `
      <span>
        <span class="combo-nombre">${combo.nombre} ${etiquetaMejor}</span>
        <span class="combo-descripcion">${descripcion}</span>
      </span>
      <span class="combo-formula"><span class="${claseBase}">${baseDe(combo)}</span> × <span class="${claseMult}">${multDe(combo)}</span></span>
      <span class="combo-puntos">${resultado !== null ? resultado.total : "—"}</span>`;

    boton.addEventListener("click", () => seleccionarCombo(combo.id));

    const item = document.createElement("li");
    item.appendChild(boton);
    lista.appendChild(item);

    if (combo.id === enfocada && !boton.disabled) boton.focus();
  }
}

// Muestra u oculta las ventanas (tienda, final, reglas).
function dibujarVentanas() {
  const verReglas = estado.verReglas;
  const verTienda = !verReglas && estado.fase === "tienda";
  const verFinal = !verReglas && estado.fase === "fin";

  const capa = document.getElementById("capa");
  capa.hidden = !(verReglas || verTienda || verFinal);
  document.body.classList.toggle("con-capa", !capa.hidden);

  document.getElementById("vista-reglas").hidden = !verReglas;
  document.getElementById("vista-tienda").hidden = !verTienda;
  document.getElementById("vista-final").hidden = !verFinal;

  if (verTienda) dibujarTienda();
  if (verFinal) dibujarFinal();
}

const NOMBRES_DE_TIPO = {
  dado: "Dado especial",
  modificador: "Mejora permanente",
  objeto: "Objeto de un uso",
};

function dibujarTienda() {
  document.getElementById("tienda-antetitulo").textContent = `Ronda ${estado.ronda} superada`;
  document.getElementById("tienda-monedas").textContent = "$" + estado.monedas;
  document.getElementById("mensaje-tienda").textContent = estado.mensajeTienda;

  // Explicación del premio
  const premio = document.getElementById("tienda-premio");
  premio.innerHTML = "";
  for (const linea of estado.premio) {
    const item = document.createElement("li");
    item.innerHTML = `<span>${linea.texto}</span><strong>+$${linea.monedas}</strong>`;
    premio.appendChild(item);
  }

  // Tarjetas de las ofertas
  const contenedor = document.getElementById("ofertas");
  contenedor.innerHTML = "";
  estado.ofertas.forEach((oferta, indice) => {
    const motivo = motivoParaNoComprar(oferta);
    const tarjeta = document.createElement("article");
    tarjeta.className = "oferta";
    tarjeta.dataset.tipo = oferta.mejora.tipo;
    if (oferta.vendida) tarjeta.classList.add("vendida");

    tarjeta.innerHTML = `
      <span class="oferta-tipo">${NOMBRES_DE_TIPO[oferta.mejora.tipo]}</span>
      <h3 class="oferta-nombre">${nombreDeOferta(oferta)}</h3>
      <p class="oferta-descripcion">${descripcionDeOferta(oferta)}</p>
      <p class="oferta-motivo">${motivo !== null && !oferta.vendida ? motivo : ""}</p>`;

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton-comprar";
    boton.textContent = oferta.vendida ? "Comprado" : `Comprar $${oferta.mejora.precio}`;
    boton.disabled = motivo !== null;
    boton.addEventListener("click", () => comprar(indice));
    tarjeta.appendChild(boton);

    contenedor.appendChild(tarjeta);
  });

  if (estado.ofertas.length === 0) {
    contenedor.innerHTML = '<p class="vacio">No quedan mejoras disponibles.</p>';
  }

  const botonRenovar = document.getElementById("btn-renovar");
  botonRenovar.textContent = `Renovar ofertas $${CONFIG.precioRenovar}`;
  botonRenovar.disabled = estado.monedas < CONFIG.precioRenovar;

  // Lo que viene en la siguiente ronda
  const proxima = estado.ronda + 1;
  const jefe = estado.jefes[proxima];
  let texto = `<strong>Ronda ${proxima}</strong> · Meta ${CONFIG.metas[proxima - 1]}`;
  if (jefe) texto += `<br><span class="texto-jefe">Jefe: ${jefe.nombre}. ${jefe.regla}</span>`;
  document.getElementById("siguiente-ronda").innerHTML = texto;
  document.getElementById("btn-siguiente").textContent = `Empezar ronda ${proxima}`;
}

function dibujarFinal() {
  const victoria = estado.resultadoFinal === "victoria";
  const stats = estado.stats;

  const antetitulo = document.getElementById("final-antetitulo");
  antetitulo.textContent = victoria ? "Victoria" : `Derrota en la ronda ${estado.ronda}`;
  antetitulo.classList.toggle("texto-victoria", victoria);
  antetitulo.classList.toggle("texto-jefe", !victoria);

  document.getElementById("final-titulo").textContent =
    victoria ? "¡Venciste a los dados malditos!" : "Los dados ganaron esta vez";

  document.getElementById("final-texto").textContent = victoria
    ? `Superaste las ${totalRondas()} rondas, incluido ${JEFE_FINAL.nombre}.`
    : `Te faltaron ${metaActual() - estado.puntos} puntos para llegar a la meta de ${metaActual()}.`;

  const mejor = stats.mejorJugada ? `${stats.mejorJugada.nombre} · ${stats.mejorJugada.total}` : "—";
  const filas = [
    ["Rondas superadas", `${stats.rondasSuperadas} de ${totalRondas()}`],
    ["Jefes vencidos", `${stats.jefesVencidos} de ${CONFIG.rondasConJefe.length + 1}`],
    ["Puntos totales", stats.puntosTotales],
    ["Mejor jugada", mejor],
    ["Monedas ganadas", "$" + stats.monedasGanadas],
    ["Monedas gastadas", "$" + stats.monedasGastadas],
  ];
  let html = "";
  for (const [etiqueta, valor] of filas) {
    html += `<div><dt>${etiqueta}</dt><dd>${valor}</dd></div>`;
  }
  document.getElementById("final-estadisticas").innerHTML = html;

  const chips = document.getElementById("final-mejoras");
  chips.innerHTML = "";
  if (estado.mejorasActivas.length === 0) {
    chips.innerHTML = '<span class="vacio">No compraste mejoras permanentes.</span>';
  }
  for (const mejora of estado.mejorasActivas) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = mejora.cantidad > 1 ? `${mejora.nombre} ×${mejora.cantidad}` : mejora.nombre;
    chips.appendChild(chip);
  }
}

// Las reglas se escriben desde aquí para que usen los números de CONFIG.
function dibujarReglas() {
  const reglas = [
    `Hay ${totalRondas()} rondas. En cada una debes llegar a la meta de puntos en ${CONFIG.turnosPorRonda} turnos.`,
    `En cada turno lanzas ${CONFIG.cantidadDados} dados hasta ${CONFIG.lanzamientosPorTurno} veces. Toca un dado para guardarlo y que no se relance.`,
    "Al terminar, elige una combinación y pulsa «Puntuar». Puntos = (base + suma de los dados de la combinación) × mult.",
    `Si llegas a la meta ganas $${CONFIG.premioPorRonda}, más $${CONFIG.premioPorTurnoSobrante} por cada turno sin usar y $${CONFIG.premioPorJefe} extra si era un jefe.`,
    `Entre rondas visitas la tienda: dados especiales, mejoras permanentes y objetos de un solo uso (puedes llevar ${CONFIG.maximoObjetos}).`,
    `Las rondas ${CONFIG.rondasConJefe.join(" y ")} tienen un jefe con una regla molesta. La ronda ${totalRondas()} es el jefe final.`,
    "Si se acaban los turnos sin llegar a la meta, pierdes la partida.",
  ];
  const lista = document.getElementById("lista-reglas");
  lista.innerHTML = "";
  for (const regla of reglas) {
    const item = document.createElement("li");
    item.textContent = regla;
    lista.appendChild(item);
  }
}

// Hace "saltar" un número para llamar la atención.
function animarSalto(id) {
  const elemento = document.getElementById(id);
  elemento.classList.remove("salto");
  void elemento.offsetWidth; // truco: reinicia la animación para que se repita
  elemento.classList.add("salto");
}


/* ------------------------------------------------------------
   12. EVENTOS E INICIO
   ------------------------------------------------------------ */

// "Reiniciar" pide un segundo toque para no perder la partida sin querer.
let esperandoConfirmacion = false;
function pedirReinicio() {
  const boton = document.getElementById("btn-reiniciar");
  if (esperandoConfirmacion) {
    esperandoConfirmacion = false;
    boton.textContent = "Reiniciar";
    nuevaPartida();
    return;
  }
  esperandoConfirmacion = true;
  boton.textContent = "¿Seguro? Toca otra vez";
  setTimeout(() => {
    esperandoConfirmacion = false;
    boton.textContent = "Reiniciar";
  }, 3000);
}

function abrirReglas() {
  estado.verReglas = true;
  dibujarVentanas();
}

function cerrarReglas() {
  estado.verReglas = false;
  dibujarVentanas();
}

document.getElementById("btn-lanzar").addEventListener("click", lanzarDados);
document.getElementById("btn-puntuar").addEventListener("click", puntuar);
document.getElementById("btn-reiniciar").addEventListener("click", pedirReinicio);
document.getElementById("btn-reglas").addEventListener("click", abrirReglas);
document.getElementById("btn-cerrar-reglas").addEventListener("click", cerrarReglas);
document.getElementById("btn-renovar").addEventListener("click", renovarTienda);
document.getElementById("btn-siguiente").addEventListener("click", siguienteRonda);
document.getElementById("btn-otra-vez").addEventListener("click", nuevaPartida);

crearElementosDados();
dibujarReglas();
nuevaPartida();
