/* ============================================================
   DADOS MALDITOS — game.js
   Juego de dados roguelike: lanza, guarda dados, puntúa
   combinaciones, supera metas y mejora tu equipo en la tienda.

   El archivo está dividido en secciones:
     1. Configuración y dificultades
     2. Combinaciones (datos)
     3. Tipos de dado (datos)
     4. Mejoras de la tienda (datos)
     5. Jefes (datos)
     6. Iconos en pixel art
     7. Sonidos
     8. Opciones y datos guardados en el navegador
     9. Funciones que detectan combinaciones
    10. Estado del juego
    11. Menú, partida, rondas y turnos
    12. Dados y puntuación
    13. Tienda y objetos
    14. Guardar y cargar la partida
    15. Dibujar en pantalla
    16. Animaciones y números
    17. Eventos e inicio
   ============================================================ */


/* ------------------------------------------------------------
   1. CONFIGURACIÓN Y DIFICULTADES
   Números que puedes cambiar para ajustar el juego.
   ------------------------------------------------------------ */
const CONFIG = {
  cantidadDados: 5,
  lanzamientosPorTurno: 3,     // 1 lanzamiento + 2 relanzamientos
  turnosPorRonda: 4,

  // Meta de cada ronda (en dificultad Normal). Hay tantas rondas como números.
  metas: [300, 450, 550, 800, 1000, 1250, 1600, 2000],
  rondasConJefe: [3, 6],       // la última ronda siempre es el jefe final

  // Dinero que se gana al superar una ronda
  premioPorRonda: 3,
  premioPorTurnoSobrante: 1,
  premioPorJefe: 3,

  // Tienda
  ofertasEnTienda: 3,
  precioRenovar: 2,
  maximoObjetos: 3,            // objetos de un solo uso que puedes llevar

  // Tiempos en milisegundos (normal y rápido, según las opciones)
  duracionAnimacion: 650,      // lo que giran los dados
  duracionAnimacionRapida: 300,
  pausaFinDeRonda: 1200,       // espera antes de abrir la tienda o la pantalla final
  pausaFinDeRondaRapida: 600,

  jugadasEnHistorial: 3,
};

// Cada dificultad cambia las metas (multiplicándolas) y el dinero inicial.
const DIFICULTADES = {
  facil:   { nombre: "Fácil",   metas: 0.8,  monedasIniciales: 6 },
  normal:  { nombre: "Normal",  metas: 1,    monedasIniciales: 4 },
  dificil: { nombre: "Difícil", metas: 1.25, monedasIniciales: 3 },
};


/* ------------------------------------------------------------
   2. COMBINACIONES
   Para añadir una nueva, copia una línea y cambia sus datos.
     id          → nombre interno (sin espacios ni tildes)
     nombre      → lo que ve el jugador
     descripcion → explicación corta
     ejemplo     → dados pequeños que se dibujan en el pergamino
     base        → puntos base
     mult        → multiplicador
     grande      → (opcional) true para celebrarla con chispas y temblor
     detectar    → función que recibe los valores de los dados
                   (ej. [3, 3, 5, 1, 3]) y devuelve las POSICIONES
                   de los dados que forman la combinación
                   (ej. [0, 1, 4]), o null si no se cumple.
   Puntos = (base + suma de esos dados) × mult
   ------------------------------------------------------------ */
const COMBINACIONES = [
  { id: "pareja",      nombre: "Pareja",       descripcion: "2 dados iguales",           ejemplo: [6, 6],          base: 10,  mult: 2,  detectar: (v) => buscarIguales(v, 2) },
  { id: "doblePareja", nombre: "Doble pareja", descripcion: "2 parejas distintas",       ejemplo: [5, 5, 2, 2],    base: 20,  mult: 2,  detectar: buscarDoblePareja },
  { id: "trio",        nombre: "Trío",         descripcion: "3 dados iguales",           ejemplo: [4, 4, 4],       base: 30,  mult: 3,  detectar: (v) => buscarIguales(v, 3) },
  { id: "escalera",    nombre: "Escalera",     descripcion: "1-2-3-4-5 o 2-3-4-5-6",     ejemplo: [1, 2, 3, 4, 5], base: 40,  mult: 4,  detectar: buscarEscalera,               grande: true },
  { id: "full",        nombre: "Full house",   descripcion: "Un trío y una pareja",      ejemplo: [3, 3, 3, 2, 2], base: 35,  mult: 4,  detectar: buscarFullHouse,              grande: true },
  { id: "poker",       nombre: "Póker",        descripcion: "4 dados iguales",           ejemplo: [5, 5, 5, 5],    base: 60,  mult: 7,  detectar: (v) => buscarIguales(v, 4), grande: true },
  { id: "yahtzee",     nombre: "Yahtzee",      descripcion: "5 dados iguales",           ejemplo: [6, 6, 6, 6, 6], base: 100, mult: 10, detectar: (v) => buscarIguales(v, 5), grande: true },
  { id: "suma",        nombre: "Suma total",   descripcion: "Siempre vale: los 5 dados", ejemplo: [],              base: 0,   mult: 1,  detectar: todasLasPosiciones },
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


/* ------------------------------------------------------------
   3. TIPOS DE DADO
   Cada dado tiene un tipo. Los especiales se compran en la tienda.
     marca → símbolo pequeño que aparece en la esquina del dado
   Cómo funciona cada uno está en:
     - tirarDado()       → el dado trucado
     - valorQueSuma()    → el dado doble
     - posiblesTiradas() → el dado comodín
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
     icono       → nombre de un dibujo de la sección 6 (ICONOS)
     colores     → (opcional) cambia colores del icono
     maximo      → (opcional) cuántas veces se puede comprar
     descripcion → si contiene {combo}, se cambia por una
                   combinación elegida al azar en la tienda

   Según el tipo, cada mejora necesita un dato extra:
     "dado"        → tipoDado: en qué se convierte un dado normal
     "modificador" → aplicar(combo): se ejecuta al comprarla y dura
                     toda la partida
     "objeto"      → usar(): se ejecuta al usarlo durante una ronda.
                     Devuelve true si se pudo usar (y entonces se gasta).
   ------------------------------------------------------------ */
const MEJORAS = [
  // ---------- Dados especiales ----------
  {
    id: "dadoTrucado", tipo: "dado", nombre: "Dado trucado", precio: 4,
    icono: "dado", colores: { w: "var(--trucado-claro)", n: "var(--trucado-marca)" },
    descripcion: "Se lanza dos veces y se queda con el número más alto.",
    tipoDado: "trucado",
  },
  {
    id: "dadoDoble", tipo: "dado", nombre: "Dado doble", precio: 5,
    icono: "dado", colores: { w: "var(--doble-claro)", n: "var(--doble-marca)" },
    descripcion: "Su número cuenta el doble al sumar los dados.",
    tipoDado: "doble",
  },
  {
    id: "dadoComodin", tipo: "dado", nombre: "Dado comodín", precio: 8, maximo: 2,
    icono: "dado", colores: { w: "var(--comodin-claro)", n: "var(--laton-claro)" },
    descripcion: "Vale el número que más te convenga en cada combinación.",
    tipoDado: "comodin",
  },

  // ---------- Modificadores permanentes ----------
  {
    id: "manoRapida", tipo: "modificador", nombre: "Mano rápida", precio: 7, maximo: 2,
    icono: "rayo",
    descripcion: "+1 relanzamiento en cada turno.",
    aplicar: () => { estado.lanzamientosPorTurno += 1; },
  },
  {
    id: "practica", tipo: "modificador", nombre: "Práctica", precio: 2, paraCombinacion: true,
    icono: "ficha",
    descripcion: "+5 base a {combo}.",
    aplicar: (combo) => { estado.bonos[combo.id].base += 5; },
  },
  {
    id: "talento", tipo: "modificador", nombre: "Talento", precio: 4, paraCombinacion: true,
    icono: "ficha", colores: { b: "var(--rojo)", c: "var(--rosa)" },
    descripcion: "+1 mult a {combo}.",
    aplicar: (combo) => { estado.bonos[combo.id].mult += 1; },
  },
  {
    id: "escaleraDorada", tipo: "modificador", nombre: "Escalera dorada", precio: 4,
    icono: "escalera",
    descripcion: "+2 mult a la Escalera.",
    aplicar: () => { estado.bonos.escalera.mult += 2; },
  },
  {
    id: "alcancia", tipo: "modificador", nombre: "Alcancía", precio: 4, maximo: 2,
    icono: "monedas",
    descripcion: "Ganas $2 más cada vez que superas una ronda.",
    aplicar: () => { estado.monedasExtra += 2; },
  },
  {
    id: "relojDeArena", tipo: "modificador", nombre: "Reloj de arena", precio: 9, maximo: 1,
    icono: "relojArena",
    descripcion: "+1 turno en cada ronda.",
    aplicar: () => { estado.turnosPorRonda += 1; },
  },

  // ---------- Objetos de un solo uso ----------
  {
    id: "segundaOportunidad", tipo: "objeto", nombre: "Segunda oportunidad", precio: 2,
    icono: "corazon",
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
    icono: "reloj",
    descripcion: "+1 turno en esta ronda.",
    usar: () => {
      estado.turnosRestantes += 1;
      estado.mensaje = "Tiempo extra: tienes 1 turno más en esta ronda.";
      return true;
    },
  },
  {
    id: "lijaMagica", tipo: "objeto", nombre: "Lija mágica", precio: 2,
    icono: "varita",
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
    icono: "amuleto",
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
   6. ICONOS EN PIXEL ART
   Cada icono es una cuadrícula de 9×9 letras. Cada letra es un
   color (ver COLORES_ICONO) y el punto "." es transparente.
   Para dibujar uno nuevo, copia una cuadrícula y cambia letras.
   ------------------------------------------------------------ */
const COLORES_ICONO = {
  k: "var(--icono-contorno)",
  n: "var(--icono-contorno)",   // puntos de los dados (se pueden cambiar aparte)
  w: "var(--marfil)",
  o: "var(--laton-claro)",
  O: "var(--laton-oscuro)",
  r: "var(--rojo)",
  R: "var(--rojo-oscuro)",
  b: "var(--azul)",
  c: "var(--azul-claro)",
  p: "var(--rosa)",
  m: "var(--madera-clara)",
  s: "var(--acero)",
};

const ICONOS = {
  dado: [
    ".kkkkkkk.",
    "kwwwwwwwk",
    "kwnwwwnwk",
    "kwwwwwwwk",
    "kwwwnwwwk",
    "kwwwwwwwk",
    "kwnwwwnwk",
    "kwwwwwwwk",
    ".kkkkkkk.",
  ],
  rayo: [
    ".....ooO.",
    "....ooO..",
    "...ooO...",
    "..ooooooO",
    "....ooO..",
    "...ooO...",
    "..ooO....",
    ".ooO.....",
    ".oO......",
  ],
  ficha: [
    "..kkkkk..",
    ".kbwbwbk.",
    "kbbbbbbbk",
    "kwbcccbwk",
    "kbbcccbbk",
    "kwbcccbwk",
    "kbbbbbbbk",
    ".kbwbwbk.",
    "..kkkkk..",
  ],
  escalera: [
    "......kkk",
    "......kok",
    "....kkkok",
    "....kooOk",
    "..kkkooOk",
    "..koooOOk",
    "kkkooOOOk",
    "kooooOOOk",
    "kkkkkkkkk",
  ],
  monedas: [
    ".........",
    "..kkkkk..",
    ".kooooOk.",
    ".kOOOOOk.",
    ".kooooOk.",
    ".kOOOOOk.",
    ".kooooOk.",
    "..kkkkk..",
    ".........",
  ],
  relojArena: [
    "mmmmmmmmm",
    ".kwwwwwk.",
    "..kooOk..",
    "...kok...",
    "....k....",
    "...kwk...",
    "..kwowk..",
    ".kooooOk.",
    "mmmmmmmmm",
  ],
  reloj: [
    "..kkkkk..",
    ".kwwwwwk.",
    "kwwwnwwwk",
    "kwwwnwwwk",
    "kwwwnnnwk",
    "kwwwwwwwk",
    "kwwwwwwwk",
    ".kwwwwwk.",
    "..kkkkk..",
  ],
  corazon: [
    ".kk...kk.",
    "krrk.krrk",
    "krrrkrrrk",
    "krrrrrrRk",
    ".krrrrRk.",
    "..krrRk..",
    "...krk...",
    "....k....",
    ".........",
  ],
  varita: [
    "......o.o",
    ".......o.",
    "......o.o",
    ".....m...",
    "....m....",
    "...m.....",
    "..m......",
    ".m.......",
    "m........",
  ],
  amuleto: [
    ".k.....k.",
    "..k...k..",
    "...k.k...",
    "....O....",
    "...oOo...",
    "..orrRo..",
    "..orrRo..",
    "...oOo...",
    "....O....",
  ],
  calavera: [
    "..wwwww..",
    ".wwwwwww.",
    "wwwwwwwww",
    "wkkwwwkkw",
    "wkkwwwkkw",
    "wwwwkwwww",
    ".wwwwwww.",
    "..wkwkw..",
    "..wwwww..",
  ],
  engranaje: [
    "....s....",
    ".s.sss.s.",
    "..sssss..",
    ".sss.sss.",
    "sss...sss",
    ".sss.sss.",
    "..sssss..",
    ".s.sss.s.",
    "....s....",
  ],
};

// Convierte un icono en un dibujo SVG hecho de cuadraditos.
// "cambios" permite reemplazar colores, ej. { w: "var(--rosa)" }
function iconoSVG(nombre, cambios) {
  const filas = ICONOS[nombre];
  const colores = { ...COLORES_ICONO, ...(cambios || {}) };
  let cuadros = "";
  filas.forEach((fila, y) => {
    [...fila].forEach((letra, x) => {
      if (letra !== ".") {
        cuadros += `<rect x="${x}" y="${y}" width="1" height="1" fill="${colores[letra]}"></rect>`;
      }
    });
  });
  return `<svg class="icono" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">${cuadros}</svg>`;
}

const ICONO_CANDADO =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" aria-hidden="true">' +
  '<rect x="5" y="11" width="14" height="10" fill="currentColor" stroke="none"></rect>' +
  '<path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>';


/* ------------------------------------------------------------
   7. SONIDOS
   Se generan con el navegador (Web Audio), sin archivos de audio.
   Cada sonido es una lista de notas: [frecuencia en Hz, duración en segundos]
   ------------------------------------------------------------ */
const SONIDOS = {
  lanzar:  { forma: "square",   notas: [[190, 0.03], [140, 0.03], [220, 0.03], [120, 0.03], [170, 0.04]] },
  guardar: { forma: "square",   notas: [[660, 0.05], [880, 0.06]] },
  soltar:  { forma: "square",   notas: [[880, 0.05], [660, 0.06]] },
  puntuar: { forma: "triangle", notas: [[523, 0.07], [659, 0.07], [784, 0.12]] },
  comprar: { forma: "square",   notas: [[988, 0.06], [1319, 0.12]] },
  objeto:  { forma: "triangle", notas: [[784, 0.06], [1047, 0.06], [1319, 0.1]] },
  ganar:   { forma: "triangle", notas: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.3]] },
  perder:  { forma: "sawtooth", notas: [[392, 0.15], [330, 0.15], [262, 0.4]] },
  boton:   { forma: "square",   notas: [[520, 0.04]] },
  mult:    { forma: "sawtooth", notas: [[220, 0.06], [330, 0.1]] },
  grande:  { forma: "triangle", notas: [[523, 0.08], [784, 0.08], [1047, 0.08], [1568, 0.25]] },
  moneda:  { forma: "square",   notas: [[1319, 0.05], [1760, 0.09]] },
};

let audio = null; // se crea con el primer sonido (el navegador exige un clic antes)

// Prepara el audio del navegador. Devuelve false si no hay sonido.
function prepararAudio() {
  if (!opciones.sonido) return false;
  try {
    if (audio === null) audio = new (window.AudioContext || window.webkitAudioContext)();
    return true;
  } catch (error) {
    return false; // si el navegador no permite sonido, el juego sigue en silencio
  }
}

function sonar(nombre) {
  if (!prepararAudio()) return;
  const sonido = SONIDOS[nombre];
  let momento = audio.currentTime;
  for (const [frecuencia, duracion] of sonido.notas) {
    tocarNota(frecuencia, momento, duracion, sonido.forma);
    momento += duracion;
  }
}

// Una sola nota corta. Al contar los dados, cada nota sale más aguda.
function sonarTono(frecuencia) {
  if (!prepararAudio()) return;
  tocarNota(frecuencia, audio.currentTime, 0.07, "square");
}

function tocarNota(frecuencia, inicio, duracion, forma) {
  const oscilador = audio.createOscillator();
  const volumen = audio.createGain();
  oscilador.type = forma;
  oscilador.frequency.value = frecuencia;
  volumen.gain.setValueAtTime(0.06, inicio);
  volumen.gain.exponentialRampToValueAtTime(0.001, inicio + duracion);
  oscilador.connect(volumen);
  volumen.connect(audio.destination);
  oscilador.start(inicio);
  oscilador.stop(inicio + duracion);
}


/* ------------------------------------------------------------
   8. OPCIONES Y DATOS GUARDADOS EN EL NAVEGADOR
   Se usa localStorage: lo guardado queda en este navegador.
   Todo va dentro de try/catch porque algunos navegadores
   (por ejemplo en modo incógnito) no permiten guardar.
   ------------------------------------------------------------ */
const CLAVE_PARTIDA = "dadosMalditos.partida";
const CLAVE_OPCIONES = "dadosMalditos.opciones";
const CLAVE_RECORD = "dadosMalditos.record";

function leerGuardado(clave) {
  try {
    const texto = localStorage.getItem(clave);
    return texto ? JSON.parse(texto) : null;
  } catch (error) {
    return null;
  }
}

function escribirGuardado(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch (error) {
    // No se pudo guardar: el juego sigue funcionando igual
  }
}

function borrarGuardado(clave) {
  try {
    localStorage.removeItem(clave);
  } catch (error) {
    // Nada que hacer
  }
}

// Opciones que aparecen en la ventana «Opciones».
// Para añadir una: copia un bloque y úsala en el código con opciones.clave
const LISTA_OPCIONES = [
  {
    clave: "dificultad", nombre: "Dificultad",
    nota: "Cambia las metas y el dinero inicial. Se aplica en la próxima partida nueva.",
    valores: [["facil", "Fácil"], ["normal", "Normal"], ["dificil", "Difícil"]],
  },
  {
    clave: "velocidad", nombre: "Velocidad de los dados",
    nota: "«Rápida» acorta las animaciones.",
    valores: [["normal", "Normal"], ["rapida", "Rápida"]],
  },
  {
    clave: "sonido", nombre: "Efectos de sonido",
    nota: "Pitidos al lanzar, guardar, puntuar y comprar.",
    valores: [[true, "Sí"], [false, "No"]],
  },
  {
    clave: "pista", nombre: "Marcar la mejor combinación",
    nota: "Muestra la etiqueta «Mejor» en el pergamino.",
    valores: [[true, "Sí"], [false, "No"]],
  },
];

// Valores de las opciones (se reemplazan por los guardados al iniciar)
const opciones = {
  dificultad: "normal",
  velocidad: "normal",
  sonido: true,
  pista: true,
};

function cargarOpciones() {
  const guardadas = leerGuardado(CLAVE_OPCIONES);
  if (guardadas) Object.assign(opciones, guardadas);
  aplicarOpciones();
}

function cambiarOpcion(clave, valor) {
  opciones[clave] = valor;
  escribirGuardado(CLAVE_OPCIONES, opciones);
  aplicarOpciones();
  sonar("boton");
  dibujarTodo();
}

// Algunas opciones cambian el estilo de toda la página
function aplicarOpciones() {
  document.body.classList.toggle("rapido", opciones.velocidad === "rapida");
}

function tiempoAnimacion() {
  return opciones.velocidad === "rapida" ? CONFIG.duracionAnimacionRapida : CONFIG.duracionAnimacion;
}

function tiempoPausa() {
  return opciones.velocidad === "rapida" ? CONFIG.pausaFinDeRondaRapida : CONFIG.pausaFinDeRonda;
}


/* ------------------------------------------------------------
   9. FUNCIONES QUE DETECTAN COMBINACIONES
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
   10. ESTADO DEL JUEGO
   Todo lo que cambia mientras juegas está guardado aquí.
   ------------------------------------------------------------ */
const estado = {
  pantalla: "menu",          // "menu" o "juego"
  idPartida: 0,              // cambia con cada partida (sirve para cancelar esperas pendientes)
  fase: "jugando",           // "jugando", "pausa", "tienda" o "fin"
  verReglas: false,          // ventana de reglas abierta
  verOpciones: false,        // ventana de opciones abierta
  dificultad: "normal",      // dificultad de ESTA partida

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
  mejorasActivas: [],        // iconos del panel: { nombre, descripcion, icono, colores, cantidad }
  objetos: [],               // objetos de un solo uso guardados
  objetoElegido: null,       // posición del objeto elegido en la caja, o null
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
  contando: false,           // true mientras se cuentan los puntos (animación de puntuar)

  // Tienda
  ofertas: [],               // { mejora, combo, vendida }
  premio: [],                // líneas que explican el dinero ganado: { texto, monedas }
  monedasAntesDelPremio: 0,  // para que el dinero suba contando al abrir la tienda
  ofertasNuevas: false,      // true justo después de sortear ofertas (para animarlas)
  mensajeTienda: "",

  // Mensajes
  mensaje: "",
  mensajeOpciones: "",
  ultimaJugada: null,        // lo último que se puntuó (para el marcador)
  historial: [],

  // Estadísticas para la pantalla final
  resultadoFinal: null,      // "victoria" o "derrota"
  stats: {},
};


/* ------------------------------------------------------------
   11. MENÚ, PARTIDA, RONDAS Y TURNOS
   ------------------------------------------------------------ */

function irAlMenu() {
  estado.pantalla = "menu";
  dibujarTodo();
  window.scrollTo(0, 0);
}

// Algunos botones piden un segundo toque para confirmar
// (las ventanas confirm() del navegador no siempre funcionan).
let confirmacionPendiente = null; // qué acción espera el segundo toque

function pideConfirmacion(accion) {
  if (confirmacionPendiente === accion) {
    confirmacionPendiente = null;
    return true;
  }
  confirmacionPendiente = accion;
  setTimeout(() => {
    if (confirmacionPendiente === accion) {
      confirmacionPendiente = null;
      dibujarTodo();
    }
  }, 4000);
  return false;
}

// Botón «Partida nueva» del menú: si hay una guardada, pide confirmar.
function botonPartidaNueva() {
  sonar("boton");
  if (hayPartidaGuardada() && !pideConfirmacion("nueva")) {
    dibujarTodo();
    return;
  }
  nuevaPartida();
}

function nuevaPartida() {
  const dificultad = DIFICULTADES[opciones.dificultad];
  estado.pantalla = "juego";
  estado.idPartida++;
  estado.dificultad = opciones.dificultad;
  estado.ronda = 1;
  estado.monedas = dificultad.monedasIniciales;
  estado.lanzamientosPorTurno = CONFIG.lanzamientosPorTurno;
  estado.turnosPorRonda = CONFIG.turnosPorRonda;
  estado.monedasExtra = 0;
  estado.mejorasActivas = [];
  estado.objetos = [];
  estado.objetoElegido = null;
  estado.compras = {};
  estado.dobleMult = false;
  estado.animando = false;
  estado.verReglas = false;
  estado.verOpciones = false;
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
  window.scrollTo(0, 0);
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

// Meta de una ronda según la dificultad (redondeada a decenas).
function metaDeRonda(ronda) {
  const factor = DIFICULTADES[estado.dificultad].metas;
  return Math.round((CONFIG.metas[ronda - 1] * factor) / 10) * 10;
}

function metaActual() {
  return metaDeRonda(estado.ronda);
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

  // Cartel grande sobre la mesa
  if (jefe) {
    mostrarCartel(`¡Jefe! ${jefe.nombre}`, "jefe");
  } else {
    mostrarCartel(`Ronda ${estado.ronda}`, "");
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
  return estado.pantalla === "juego" && estado.fase === "jugando" && !estado.animando && !estado.contando;
}

// Espera un momento (para que se vean los puntos) y luego hace "accion".
function esperarYLuego(accion) {
  estado.fase = "pausa";
  const partida = estado.idPartida;
  setTimeout(() => {
    if (estado.idPartida !== partida) return; // empezó otra partida mientras tanto
    accion();
    dibujarTodo();
  }, tiempoPausa());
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
  estado.monedasAntesDelPremio = estado.monedas;
  estado.monedas += total;
  estado.stats.monedasGanadas += total;
  estado.stats.rondasSuperadas++;

  estado.mensaje += ` <strong>¡Meta superada!</strong>`;
  sonar("ganar");
  mostrarCartel("¡Meta superada!", "grande");
  chispas(document.getElementById("dato-puntos"), 45);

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
  mostrarCartel("Sin turnos", "jefe");
  esperarYLuego(() => {
    sonar("perder");
    terminarPartida("derrota");
  });
}

function terminarPartida(resultado) {
  estado.fase = "fin";
  estado.resultadoFinal = resultado;
  borrarGuardado(CLAVE_PARTIDA); // la partida terminó: ya no se puede cargar
  actualizarRecord(resultado === "victoria");
}

// Guarda el mejor resultado de todas las partidas.
function actualizarRecord(victoria) {
  const record = leerGuardado(CLAVE_RECORD) || { partidas: 0, victorias: 0, mejorRonda: 0, mejorPuntos: 0 };
  record.partidas++;
  if (victoria) record.victorias++;
  record.mejorRonda = Math.max(record.mejorRonda, estado.stats.rondasSuperadas);
  record.mejorPuntos = Math.max(record.mejorPuntos, estado.stats.puntosTotales);
  escribirGuardado(CLAVE_RECORD, record);
}


/* ------------------------------------------------------------
   12. DADOS Y PUNTUACIÓN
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
  sonar("lanzar");

  // Posiciones de los dados que se lanzaron (para el efecto al caer)
  const lanzados = [];
  estado.dados.forEach((dado, posicion) => {
    if (!dado.bloqueado) lanzados.push(posicion);
  });

  // Animación: mientras "animando" es true, los dados libres muestran
  // caras al azar. Al terminar se ve el valor real.
  estado.animando = true;
  dibujarTodo();
  // La moneda del lanzamiento gastado gira
  animarElemento(document.querySelectorAll(".ficha-lanzamiento")[estado.lanzamientosRestantes], "gastada", 500);

  const intervalo = setInterval(dibujarDados, 80);
  setTimeout(() => {
    clearInterval(intervalo);
    estado.animando = false;
    dibujarTodo();
    // Al caer, los dados se aplastan un poquito
    const elementos = document.querySelectorAll("#fila-dados .dado");
    for (const posicion of lanzados) {
      animarElemento(elementos[posicion], "aterriza", 260);
    }
  }, tiempoAnimacion());
}

// Guarda o suelta un dado al tocarlo.
function alternarBloqueo(posicion) {
  if (!sePuedenGuardarDados()) return;
  const dado = estado.dados[posicion];
  dado.bloqueado = !dado.bloqueado;
  sonar(dado.bloqueado ? "guardar" : "soltar");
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
  sonar("boton");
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

// Anota la combinación elegida: primero la animación que cuenta los puntos,
// después se suman y se decide qué pasa (seguir, ganar o perder).
// "async" permite usar "await" para esperar a que termine la animación.
async function puntuar() {
  if (!puedeJugar()) return;
  const resultado = resultadoElegido();
  if (resultado === null) return;

  // 1. La animación (mientras tanto no se puede tocar nada)
  const partida = estado.idPartida;
  estado.contando = true;
  dibujarTodo();
  await animarPuntuacion(resultado);
  estado.contando = false;
  if (estado.idPartida !== partida) return; // empezó otra partida mientras tanto

  // 2. Sumar los puntos
  const puntosAntes = estado.puntos;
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

  // 3. ¿Ganó, perdió o sigue?
  if (estado.puntos >= metaActual()) {
    ganarRonda();
  } else if (estado.turnosRestantes === 0) {
    perderRonda();
  } else {
    empezarTurno();
  }

  // 4. Los puntos vuelan al panel y el número sube contando
  const panelPuntos = document.getElementById("dato-puntos");
  contarHasta(panelPuntos, puntosAntes, estado.puntos, duracionDe(500));
  dibujarTodo();
  numeroFlotante(panelPuntos, "+" + resultado.total, "azul");
  animarClase("dato-turnos", "salto", 400);
}

// La máquina cuenta los puntos paso a paso:
// base → cada dado suma su número → mult → el total sube en el tubo.
async function animarPuntuacion(resultado) {
  const combo = buscarCombo(estado.comboSeleccionada);
  const elementos = document.querySelectorAll("#fila-dados .dado");
  const base = document.getElementById("marcador-base");
  const detalle = document.getElementById("marcador-base-detalle");
  const mult = document.getElementById("marcador-mult");
  const total = document.getElementById("marcador-total");
  const pausa = duracionDe(220);

  // En pantallas pequeñas la mesa puede quedar fuera de la vista: la mostramos
  const mesa = document.querySelector(".mesa");
  const caja = mesa.getBoundingClientRect();
  if (caja.top < 0 || caja.bottom > window.innerHeight) {
    mesa.scrollIntoView({ behavior: movimientoReducido ? "auto" : "smooth", block: "start" });
    await esperar(duracionDe(350)); // esperamos a que termine de desplazarse
  }

  // Cartel con el nombre de la jugada
  mostrarCartel(`¡${resultado.nombre}!`, combo.grande ? "grande" : "");
  if (combo.grande) sonar("grande");

  // La máquina empieza con los puntos base
  let fichas = resultado.base;
  document.getElementById("marcador").classList.add("activo");
  document.getElementById("marcador-nombre").textContent = resultado.nombre;
  base.textContent = fichas;
  detalle.textContent = "base";
  mult.textContent = resultado.mult;
  total.textContent = 0;
  await esperar(pausa);

  // Cada dado que cuenta salta y suma su número
  let nota = 440;
  for (const posicion of resultado.posiciones) {
    const valor = valorQueSuma(resultado.valores[posicion], estado.dados[posicion]);
    fichas += valor;
    base.textContent = fichas;
    animarElemento(elementos[posicion], "contando", 300);
    animarElemento(base, "salto", 300);
    numeroFlotante(elementos[posicion], "+" + valor, "azul");
    sonarTono(nota);
    nota *= 1.12; // cada nota un poco más aguda
    await esperar(pausa);
  }
  detalle.textContent = `${resultado.base} + ${resultado.sumaDados}`;

  // Entra el multiplicador
  numeroFlotante(mult, "×" + resultado.mult, "rojo");
  animarElemento(mult.parentElement, "salto", 300);
  sonar("mult");
  await esperar(pausa);

  // Los engranajes giran y el total sube dentro del tubo
  animarClase("marcador", "trabajando", 900);
  await contarHasta(total, 0, resultado.total, duracionDe(650));
  animarElemento(total, "salto", 400);
  sonar("puntuar");

  // Las jugadas grandes hacen temblar la mesa y sueltan chispas
  if (combo.grande) {
    animarClase("pantalla-juego", "temblor", 400);
    chispas(total, 30);
  }
  await esperar(pausa);
}


/* ------------------------------------------------------------
   13. TIENDA Y OBJETOS
   ------------------------------------------------------------ */

function abrirTienda() {
  estado.fase = "tienda";
  estado.mensajeTienda = "";
  generarOfertas();
  document.getElementById("capa").scrollTop = 0;
  // El dinero ganado sube contando
  contarHasta(document.getElementById("tienda-monedas"), estado.monedasAntesDelPremio, estado.monedas, duracionDe(900), "$");
  setTimeout(() => sonar("moneda"), duracionDe(300));
}

function buscarMejora(id) {
  return MEJORAS.find((mejora) => mejora.id === id);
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
  estado.ofertasNuevas = true; // las tarjetas entrarán con animación
}

function crearOferta(mejora) {
  const oferta = { mejora: mejora, combo: null, vendida: false };
  // Algunas mejoras afectan a una combinación elegida al azar (menos Suma total)
  if (mejora.paraCombinacion) {
    const opcionesCombo = COMBINACIONES.filter((combo) => combo.id !== "suma");
    oferta.combo = opcionesCombo[numeroAlAzar(opcionesCombo.length)];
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

function comprar(indice, boton) {
  const oferta = estado.ofertas[indice];
  if (motivoParaNoComprar(oferta) !== null) return;

  const mejora = oferta.mejora;
  const monedasAntes = estado.monedas;
  estado.monedas -= mejora.precio;
  estado.stats.monedasGastadas += mejora.precio;
  estado.compras[mejora.id] = (estado.compras[mejora.id] || 0) + 1;
  oferta.vendida = true;

  if (mejora.tipo === "dado") {
    // Reemplaza al primer dado normal
    const posicion = estado.tiposDados.indexOf("normal");
    estado.tiposDados[posicion] = mejora.tipoDado;
    agregarMejoraActiva(mejora, mejora.nombre, mejora.descripcion);
    estado.mensajeTienda = `Compraste ${mejora.nombre}. Reemplaza a tu dado ${posicion + 1}.`;
  } else if (mejora.tipo === "modificador") {
    mejora.aplicar(oferta.combo);
    agregarMejoraActiva(mejora, nombreDeOferta(oferta), descripcionDeOferta(oferta));
    estado.mensajeTienda = `Compraste ${nombreDeOferta(oferta)}: ${descripcionDeOferta(oferta)}`;
  } else if (mejora.tipo === "objeto") {
    estado.objetos.push(mejora);
    estado.mensajeTienda = `Compraste ${mejora.nombre}. Úsalo durante la ronda desde la caja de objetos.`;
  }

  // Efectos: el precio sale flotando y el dinero baja contando
  sonar("comprar");
  numeroFlotante(boton, `-$${mejora.precio}`, "oro");
  chispas(boton, 14);
  contarHasta(document.getElementById("tienda-monedas"), monedasAntes, estado.monedas, duracionDe(400), "$");
  dibujarTodo();
  animarElemento(document.querySelectorAll(".oferta")[indice], "comprada", 400);
}

// Añade una mejora a los iconos del panel (si ya estaba, suma 1 a la cantidad).
function agregarMejoraActiva(mejora, nombre, descripcion) {
  const existente = estado.mejorasActivas.find((m) => m.nombre === nombre);
  if (existente) {
    existente.cantidad++;
  } else {
    estado.mejorasActivas.push({
      nombre: nombre,
      descripcion: descripcion,
      icono: mejora.icono,
      colores: mejora.colores || null,
      cantidad: 1,
    });
  }
}

function renovarTienda() {
  if (estado.monedas < CONFIG.precioRenovar) return;
  const monedasAntes = estado.monedas;
  estado.monedas -= CONFIG.precioRenovar;
  contarHasta(document.getElementById("tienda-monedas"), monedasAntes, estado.monedas, duracionDe(400), "$");
  estado.stats.monedasGastadas += CONFIG.precioRenovar;
  generarOfertas();
  estado.mensajeTienda = "Tienda renovada.";
  sonar("comprar");
  dibujarTodo();
}

function siguienteRonda() {
  estado.ronda++;
  sonar("boton");
  empezarRonda();
  dibujarTodo();
  window.scrollTo(0, 0);
}

// Tocar un objeto de la caja lo elige (y explica qué hace).
function elegirObjeto(indice) {
  if (!puedeJugar()) return;
  if (estado.objetoElegido === indice) {
    estado.objetoElegido = null;
  } else {
    estado.objetoElegido = indice;
    const objeto = estado.objetos[indice];
    estado.mensaje = `<strong>${objeto.nombre}</strong>: ${objeto.descripcion} Pulsa «Usar».`;
  }
  sonar("boton");
  dibujarTodo();
}

function usarObjetoElegido() {
  if (!puedeJugar() || estado.objetoElegido === null) return;
  const indice = estado.objetoElegido;
  const objeto = estado.objetos[indice];
  const seUso = objeto.usar();
  if (seUso) {
    // Efecto sobre la casilla antes de vaciarla
    const casilla = document.querySelectorAll(".ranura")[indice];
    numeroFlotante(casilla, "¡Usado!", "violeta");
    chispas(casilla, 12);
    estado.objetos.splice(indice, 1); // se gasta
    estado.objetoElegido = null;
    sonar("objeto");
  }
  // Si el objeto cambió los dados, la combinación elegida puede haber dejado de valer
  if (resultadoElegido() === null) {
    estado.comboSeleccionada = null;
  }
  dibujarTodo();
}


/* ------------------------------------------------------------
   14. GUARDAR Y CARGAR LA PARTIDA
   La partida se guarda sola cada vez que se dibuja la pantalla.
   Las mejoras, combinaciones y jefes tienen funciones, que no se
   pueden guardar como texto, así que guardamos solo su "id".
   ------------------------------------------------------------ */

function guardarPartida() {
  if (estado.pantalla !== "juego" || estado.animando || estado.contando) return;
  if (estado.fase !== "jugando" && estado.fase !== "tienda") return;

  const copia = { ...estado };
  copia.objetos = estado.objetos.map((objeto) => objeto.id);
  copia.ofertas = estado.ofertas.map((oferta) => ({
    mejora: oferta.mejora.id,
    combo: oferta.combo ? oferta.combo.id : null,
    vendida: oferta.vendida,
  }));
  copia.jefes = {};
  for (const ronda in estado.jefes) {
    copia.jefes[ronda] = estado.jefes[ronda].id;
  }
  escribirGuardado(CLAVE_PARTIDA, copia);
}

function hayPartidaGuardada() {
  return leerGuardado(CLAVE_PARTIDA) !== null;
}

function cargarPartida() {
  const datos = leerGuardado(CLAVE_PARTIDA);
  if (datos === null) return;

  Object.assign(estado, datos);

  // Convertimos los "id" guardados otra vez en mejoras, combinaciones y jefes
  estado.objetos = datos.objetos.map(buscarMejora).filter(Boolean);
  estado.ofertas = datos.ofertas
    .map((oferta) => ({
      mejora: buscarMejora(oferta.mejora),
      combo: oferta.combo ? buscarCombo(oferta.combo) : null,
      vendida: oferta.vendida,
    }))
    .filter((oferta) => oferta.mejora);
  estado.jefes = {};
  for (const ronda in datos.jefes) {
    estado.jefes[ronda] = [...JEFES, JEFE_FINAL].find((jefe) => jefe.id === datos.jefes[ronda]);
  }
  // Por si añadiste combinaciones nuevas después de guardar
  for (const combo of COMBINACIONES) {
    if (!estado.bonos[combo.id]) estado.bonos[combo.id] = { base: 0, mult: 0 };
  }

  estado.pantalla = "juego";
  estado.idPartida++;
  estado.animando = false;
  estado.verReglas = false;
  estado.verOpciones = false;
  estado.mensaje = `Partida cargada: ronda ${estado.ronda} de ${totalRondas()}.`;
  sonar("boton");
  dibujarTodo();
  window.scrollTo(0, 0);
}

function botonBorrarDatos() {
  if (!pideConfirmacion("borrar")) {
    estado.mensajeOpciones = "Se borrarán la partida guardada y los récords. Toca otra vez para confirmar.";
    dibujarTodo();
    return;
  }
  borrarGuardado(CLAVE_PARTIDA);
  borrarGuardado(CLAVE_RECORD);
  estado.mensajeOpciones = "Datos borrados.";
  sonar("boton");
  dibujarTodo();
}


/* ------------------------------------------------------------
   15. DIBUJAR EN PANTALLA
   Estas funciones leen "estado" y actualizan la página.
   ------------------------------------------------------------ */

function dibujarTodo() {
  document.getElementById("pantalla-menu").hidden = estado.pantalla !== "menu";
  document.getElementById("pantalla-juego").hidden = estado.pantalla !== "juego";

  if (estado.pantalla === "menu") {
    dibujarMenu();
  } else {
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
  }
  dibujarVentanas();
  guardarPartida();
}

// Devuelve el HTML de los 9 huecos de una cara (sirve para los dados de adorno).
function caraHTML(valor) {
  let html = "";
  for (let hueco = 0; hueco < 9; hueco++) {
    const visible = PUNTOS_POR_CARA[valor].includes(hueco) ? " visible" : "";
    html += `<span class="punto${visible}"></span>`;
  }
  return html;
}

function dibujarMenu() {
  const guardada = leerGuardado(CLAVE_PARTIDA);

  // «Cargar partida» solo aparece si hay algo guardado
  document.getElementById("menu-cargar").hidden = guardada === null;
  if (guardada) {
    document.getElementById("menu-cargar-detalle").textContent = `Ronda ${guardada.ronda} · $${guardada.monedas}`;
  }

  // El botón naranja es «Cargar partida» si existe; si no, «Partida nueva»
  const botonNueva = document.getElementById("menu-nueva");
  botonNueva.classList.toggle("boton-menu-principal", guardada === null);
  document.getElementById("menu-nueva-texto").textContent =
    confirmacionPendiente === "nueva" ? "¿Empezar de cero? Toca otra vez" : "Partida nueva";

  // Récord (solo si ya terminaste alguna partida)
  const record = leerGuardado(CLAVE_RECORD);
  document.getElementById("menu-record").textContent = record
    ? `Récord: ${record.mejorRonda} rondas · ${record.mejorPuntos} puntos`
    : "";
}

function dibujarPanel() {
  const meta = metaActual();
  // Si un número está subiendo con animación (contarHasta), no lo tocamos
  const puntos = document.getElementById("dato-puntos");
  if (!puntos.conteo) puntos.textContent = estado.puntos;
  document.getElementById("dato-meta").textContent = meta;
  document.getElementById("dato-ronda").textContent = estado.ronda;
  document.getElementById("dato-rondas-total").textContent = "/" + totalRondas();
  document.getElementById("dato-turnos").textContent = estado.turnosRestantes;
  const monedas = document.getElementById("dato-monedas");
  if (!monedas.conteo) monedas.textContent = "$" + estado.monedas;

  // Barra de progreso hacia la meta (máximo 100 %)
  const porcentaje = Math.min(100, (estado.puntos / meta) * 100);
  document.getElementById("barra-relleno").style.width = porcentaje + "%";

  // Mejoras activas: un icono por cada una (la fila se oculta si no hay ninguna)
  document.getElementById("fila-mejoras").hidden = estado.mejorasActivas.length === 0;
  const bandeja = document.getElementById("lista-mejoras");
  bandeja.innerHTML = "";
  for (const mejora of estado.mejorasActivas) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "casilla-mejora";
    boton.title = `${mejora.nombre}: ${mejora.descripcion}`;
    boton.setAttribute("aria-label", `${mejora.nombre}: ${mejora.descripcion}`);
    boton.innerHTML = iconoSVG(mejora.icono, mejora.colores);
    if (mejora.cantidad > 1) boton.innerHTML += `<span class="cantidad">${mejora.cantidad}</span>`;
    // Al tocarla, explica qué hace
    boton.addEventListener("click", () => {
      estado.mensaje = `<strong>${mejora.nombre}</strong>: ${mejora.descripcion}`;
      sonar("boton");
      dibujarMensajes();
    });
    bandeja.appendChild(boton);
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
    boton.innerHTML = caraHTML(1) +
      '<span class="marca"></span>' +
      `<span class="candado">${ICONO_CANDADO}</span>`;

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
  const elementos = document.querySelectorAll("#fila-dados .dado");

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

// Monedas doradas: una por cada lanzamiento que queda.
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
  botonPuntuar.textContent = resultado !== null ? `Puntuar ${resultado.total}` : "Puntuar";

  // «Menú» no se puede usar mientras los dados giran o se cierra la ronda
  document.getElementById("btn-menu").disabled = estado.animando || estado.contando || estado.fase === "pausa";
}

// Caja de objetos: 3 ranuras. Toca una para elegirla y luego «Usar».
function dibujarObjetos() {
  document.getElementById("objetos-titulo").textContent =
    `Objetos ${estado.objetos.length}/${CONFIG.maximoObjetos}`;

  // Si el objeto elegido ya no existe, lo olvidamos
  if (estado.objetoElegido !== null && estado.objetoElegido >= estado.objetos.length) {
    estado.objetoElegido = null;
  }

  const ranuras = document.getElementById("ranuras-objetos");
  ranuras.innerHTML = "";
  for (let i = 0; i < CONFIG.maximoObjetos; i++) {
    const objeto = estado.objetos[i];
    const ranura = document.createElement("button");
    ranura.type = "button";
    ranura.className = "ranura";
    if (objeto) {
      ranura.innerHTML = iconoSVG(objeto.icono, objeto.colores);
      ranura.title = `${objeto.nombre}: ${objeto.descripcion}`;
      ranura.setAttribute("aria-label", `${objeto.nombre}: ${objeto.descripcion}`);
      ranura.classList.toggle("elegida", estado.objetoElegido === i);
      ranura.disabled = !puedeJugar();
      ranura.addEventListener("click", () => elegirObjeto(i));
    } else {
      ranura.classList.add("vacia");
      ranura.setAttribute("aria-label", "Ranura vacía");
      ranura.disabled = true;
    }
    ranuras.appendChild(ranura);
  }

  const botonUsar = document.getElementById("btn-usar");
  botonUsar.disabled = !puedeJugar() || estado.objetoElegido === null;
  botonUsar.textContent = estado.objetoElegido !== null
    ? `Usar ${estado.objetos[estado.objetoElegido].nombre}`
    : "Usar";
}

// El marcador muestra la combinación elegida, o la última que anotaste.
function dibujarMarcador() {
  if (estado.contando) return; // durante la animación lo maneja animarPuntuacion()
  let resultado = puedeJugar() ? resultadoElegido() : null;
  let titulo = "Elige una combinación";

  if (resultado !== null) {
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
    document.getElementById("marcador-base-detalle").textContent = `${resultado.base} + ${resultado.sumaDados}`;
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

// Dibuja el pergamino de combinaciones con los puntos que daría cada una.
function dibujarCombos() {
  const lista = document.getElementById("lista-combos");

  // Recordamos qué combinación tenía el foco del teclado para no perderlo
  const enfocada = document.activeElement ? document.activeElement.dataset.combo : undefined;

  const mejorId = opciones.pista ? mejorCombinacion() : null;
  lista.innerHTML = "";

  for (const combo of COMBINACIONES) {
    // Solo calculamos si hay dados quietos sobre la mesa
    let resultado = null;
    if (estado.yaLanzo && !estado.animando && estado.fase === "jugando") {
      resultado = calcularPuntos(combo);
    }

    const prohibida = estaProhibida(combo);
    const bono = estado.bonos[combo.id];

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "combo";
    boton.dataset.combo = combo.id;
    boton.disabled = resultado === null || !puedeJugar();
    if (estado.comboSeleccionada === combo.id) boton.classList.add("seleccionada");
    if (prohibida) boton.classList.add("prohibida");

    const etiquetaMejor = combo.id === mejorId ? '<span class="etiqueta-mejor">Mejor</span>' : "";
    const descripcion = prohibida ? "Bloqueada por el jefe" : combo.descripcion;
    // Los números mejorados en la tienda se marcan con otra clase
    const claseBase = bono.base > 0 ? "azul mejorado" : "azul";
    const claseMult = bono.mult > 0 ? "rojo mejorado" : "rojo";
    // Dados pequeños de ejemplo
    let ejemplo = "";
    for (const valor of combo.ejemplo) {
      ejemplo += `<span class="mini-dado">${caraHTML(valor)}</span>`;
    }

    boton.innerHTML = `
      <span class="combo-texto">
        <span class="combo-nombre">${combo.nombre} ${etiquetaMejor}</span>
        <span class="combo-descripcion">${descripcion}</span>
      </span>
      <span class="combo-ejemplo" aria-hidden="true">${ejemplo}</span>
      <span class="combo-formula"><span class="${claseBase}">${baseDe(combo)}</span>×<span class="${claseMult}">${multDe(combo)}</span></span>
      <span class="combo-puntos">${resultado !== null ? resultado.total : "—"}</span>`;

    boton.addEventListener("click", () => seleccionarCombo(combo.id));

    const item = document.createElement("li");
    item.appendChild(boton);
    lista.appendChild(item);

    if (combo.id === enfocada && !boton.disabled) boton.focus();
  }
}

// Muestra u oculta las ventanas (opciones, reglas, tienda y final).
function dibujarVentanas() {
  const enJuego = estado.pantalla === "juego";
  const verOpciones = estado.verOpciones;
  const verReglas = !verOpciones && estado.verReglas;
  const verTienda = !verOpciones && !verReglas && enJuego && estado.fase === "tienda";
  const verFinal = !verOpciones && !verReglas && enJuego && estado.fase === "fin";

  const capa = document.getElementById("capa");
  capa.hidden = !(verOpciones || verReglas || verTienda || verFinal);
  document.body.classList.toggle("con-capa", !capa.hidden);

  document.getElementById("vista-opciones").hidden = !verOpciones;
  document.getElementById("vista-reglas").hidden = !verReglas;
  document.getElementById("vista-tienda").hidden = !verTienda;
  document.getElementById("vista-final").hidden = !verFinal;

  if (verOpciones) dibujarOpciones();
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
  const monedas = document.getElementById("tienda-monedas");
  if (!monedas.conteo) monedas.textContent = "$" + estado.monedas;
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
    if (estado.ofertasNuevas) tarjeta.classList.add("nueva"); // entran con animación

    tarjeta.innerHTML = `
      <div class="oferta-icono">${iconoSVG(oferta.mejora.icono, oferta.mejora.colores)}</div>
      <span class="oferta-tipo">${NOMBRES_DE_TIPO[oferta.mejora.tipo]}</span>
      <h3 class="oferta-nombre">${nombreDeOferta(oferta)}</h3>
      <p class="oferta-descripcion">${descripcionDeOferta(oferta)}</p>
      <p class="oferta-motivo">${motivo !== null && !oferta.vendida ? motivo : ""}</p>`;

    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton-comprar";
    boton.textContent = oferta.vendida ? "Comprado" : `Comprar $${oferta.mejora.precio}`;
    boton.disabled = motivo !== null;
    boton.addEventListener("click", () => comprar(indice, boton));
    tarjeta.appendChild(boton);

    contenedor.appendChild(tarjeta);
  });

  estado.ofertasNuevas = false; // solo se animan la primera vez que se dibujan

  if (estado.ofertas.length === 0) {
    contenedor.innerHTML = '<p class="vacio">No quedan mejoras disponibles.</p>';
  }

  const botonRenovar = document.getElementById("btn-renovar");
  botonRenovar.textContent = `Renovar ofertas $${CONFIG.precioRenovar}`;
  botonRenovar.disabled = estado.monedas < CONFIG.precioRenovar;

  // Lo que viene en la siguiente ronda
  const proxima = estado.ronda + 1;
  const jefe = estado.jefes[proxima];
  let texto = `<strong>Ronda ${proxima}</strong> · Meta ${metaDeRonda(proxima)}`;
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
    ? `Superaste las ${totalRondas()} rondas en dificultad ${DIFICULTADES[estado.dificultad].nombre}, incluido ${JEFE_FINAL.nombre}.`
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

  const bandeja = document.getElementById("final-mejoras");
  bandeja.innerHTML = "";
  if (estado.mejorasActivas.length === 0) {
    bandeja.innerHTML = '<span class="vacio">No compraste mejoras permanentes.</span>';
  }
  for (const mejora of estado.mejorasActivas) {
    const item = document.createElement("span");
    item.className = "mejora-final";
    const cantidad = mejora.cantidad > 1 ? ` ×${mejora.cantidad}` : "";
    item.innerHTML = `${iconoSVG(mejora.icono, mejora.colores)}<span>${mejora.nombre}${cantidad}</span>`;
    bandeja.appendChild(item);
  }
}

function dibujarOpciones() {
  const lista = document.getElementById("lista-opciones");
  // Recordamos qué botón tenía el foco para devolvérselo
  const enfocado = document.activeElement ? document.activeElement.dataset.opcion : undefined;
  lista.innerHTML = "";

  for (const opcion of LISTA_OPCIONES) {
    const fila = document.createElement("div");
    fila.className = "opcion";
    fila.innerHTML = `
      <div class="opcion-texto">
        <span class="opcion-nombre">${opcion.nombre}</span>
        <span class="opcion-nota">${opcion.nota}</span>
      </div>`;

    const grupo = document.createElement("div");
    grupo.className = "selector";
    grupo.setAttribute("role", "group");
    grupo.setAttribute("aria-label", opcion.nombre);

    for (const [valor, texto] of opcion.valores) {
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = "selector-boton";
      boton.textContent = texto;
      boton.dataset.opcion = `${opcion.clave}-${valor}`;
      const activo = opciones[opcion.clave] === valor;
      boton.classList.toggle("activo", activo);
      boton.setAttribute("aria-pressed", String(activo));
      boton.addEventListener("click", () => cambiarOpcion(opcion.clave, valor));
      grupo.appendChild(boton);
      if (boton.dataset.opcion === enfocado) setTimeout(() => boton.focus(), 0);
    }

    fila.appendChild(grupo);
    lista.appendChild(fila);
  }

  document.getElementById("btn-borrar-datos").textContent =
    confirmacionPendiente === "borrar" ? "¿Seguro? Toca otra vez" : "Borrar datos guardados";
  document.getElementById("mensaje-opciones").textContent = estado.mensajeOpciones;
}

// Las reglas se escriben desde aquí para que usen los números de CONFIG.
function dibujarReglas() {
  const reglas = [
    `Hay ${totalRondas()} rondas. En cada una debes llegar a la meta de puntos en ${CONFIG.turnosPorRonda} turnos.`,
    `En cada turno lanzas ${CONFIG.cantidadDados} dados hasta ${CONFIG.lanzamientosPorTurno} veces. Toca un dado para guardarlo y que no se relance.`,
    "Al terminar, elige una combinación en el pergamino y pulsa «Puntuar». Puntos = (base + suma de los dados de la combinación) × mult.",
    `Si llegas a la meta ganas $${CONFIG.premioPorRonda}, más $${CONFIG.premioPorTurnoSobrante} por cada turno sin usar y $${CONFIG.premioPorJefe} extra si era un jefe.`,
    `Entre rondas visitas la tienda: dados especiales, mejoras permanentes y objetos de un solo uso (puedes llevar ${CONFIG.maximoObjetos}).`,
    `Las rondas ${CONFIG.rondasConJefe.join(" y ")} tienen un jefe con una regla molesta. La ronda ${totalRondas()} es el jefe final.`,
    "La partida se guarda sola. Puedes volver al menú y seguir después con «Cargar partida».",
  ];
  const lista = document.getElementById("lista-reglas");
  lista.innerHTML = "";
  for (const regla of reglas) {
    const item = document.createElement("li");
    item.textContent = regla;
    lista.appendChild(item);
  }
}

// Dados que flotan sobre el título del menú.
function dibujarDadosDelMenu() {
  const contenedor = document.getElementById("menu-dados");
  let html = "";
  for (const valor of [6, 6, 6, 1, 3]) {
    html += `<span class="dado dado-menu">${caraHTML(valor)}</span>`;
  }
  contenedor.innerHTML = html;
}



/* ------------------------------------------------------------
   16. ANIMACIONES Y NÚMEROS
   Pequeños efectos que hacen el juego más vistoso:
   números que flotan, chispas, carteles y contadores.
   ------------------------------------------------------------ */

// ¿La persona pidió «menos movimiento» en su sistema? Entonces no animamos.
const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Ajusta una duración: con «Rápida» dura menos de la mitad; sin movimiento, 0.
function duracionDe(milisegundos) {
  if (movimientoReducido) return 0;
  if (opciones.velocidad === "rapida") return Math.round(milisegundos * 0.45);
  return milisegundos;
}

// Espera unos milisegundos. Se usa con "await" para encadenar pasos.
function esperar(milisegundos) {
  return new Promise((resolver) => setTimeout(resolver, milisegundos));
}

// Añade una clase un momento para que se vea una animación de style.css.
function animarElemento(elemento, clase, milisegundos) {
  if (!elemento) return;
  elemento.classList.remove(clase);
  void elemento.offsetWidth; // truco: reinicia la animación para que se repita
  elemento.classList.add(clase);
  setTimeout(() => elemento.classList.remove(clase), milisegundos);
}

// Lo mismo, pero buscando el elemento por su id.
function animarClase(id, clase, milisegundos) {
  animarElemento(document.getElementById(id), clase, milisegundos);
}

// Hace que un número suba (o baje) poco a poco hasta su valor final.
// Mientras cuenta, el elemento tiene "conteo" y las funciones de dibujo no lo pisan.
function contarHasta(elemento, desde, hasta, duracion, prefijo = "") {
  const esteConteo = {}; // marca única de esta animación
  elemento.conteo = esteConteo;
  return new Promise((resolver) => {
    const inicio = performance.now();
    function paso(ahora) {
      if (elemento.conteo !== esteConteo) return resolver(); // otra animación la reemplazó
      const avance = duracion > 0 ? Math.min(1, (ahora - inicio) / duracion) : 1;
      elemento.textContent = prefijo + Math.round(desde + (hasta - desde) * avance);
      if (avance < 1) {
        requestAnimationFrame(paso);
      } else {
        elemento.conteo = null;
        resolver();
      }
    }
    requestAnimationFrame(paso);
  });
}

// Muestra un texto que sube y se desvanece encima de un elemento (ej. "+6").
// color: "azul", "rojo", "oro" o "violeta" (ver .numero-flotante en style.css)
function numeroFlotante(elemento, texto, color) {
  if (!elemento || movimientoReducido) return;
  const caja = elemento.getBoundingClientRect();
  const numero = document.createElement("span");
  numero.className = "numero-flotante " + color;
  numero.textContent = texto;
  numero.style.left = caja.left + caja.width / 2 + (Math.random() * 16 - 8) + "px";
  numero.style.top = caja.top + "px";
  document.body.appendChild(numero);
  setTimeout(() => numero.remove(), 1000);
}

const COLORES_CHISPAS = ["var(--laton-claro)", "var(--naranja)", "var(--azul)", "var(--rojo)", "var(--blanco)"];

// Lanza cuadraditos de colores desde el centro de un elemento.
function chispas(elemento, cantidad) {
  if (!elemento || movimientoReducido) return;
  const caja = elemento.getBoundingClientRect();
  for (let i = 0; i < cantidad; i++) {
    const chispa = document.createElement("span");
    chispa.className = "chispa";
    const angulo = Math.random() * Math.PI * 2;
    const distancia = 40 + Math.random() * 90;
    chispa.style.left = caja.left + caja.width / 2 + "px";
    chispa.style.top = caja.top + caja.height / 2 + "px";
    chispa.style.background = COLORES_CHISPAS[i % COLORES_CHISPAS.length];
    // La dirección del vuelo se pasa al CSS con dos variables
    chispa.style.setProperty("--dx", Math.cos(angulo) * distancia + "px");
    chispa.style.setProperty("--dy", Math.sin(angulo) * distancia - 30 + "px");
    document.body.appendChild(chispa);
    setTimeout(() => chispa.remove(), 900);
  }
}

// Cartel grande sobre la mesa. tipo: "" (normal), "grande" (dorado) o "jefe" (rojo).
function mostrarCartel(texto, tipo) {
  const cartel = document.getElementById("cartel");
  document.getElementById("cartel-texto").textContent = texto;
  cartel.className = "cartel " + tipo;
  animarElemento(cartel, "visible", duracionDe(1300) || 1300);
}


/* ------------------------------------------------------------
   17. EVENTOS E INICIO
   ------------------------------------------------------------ */

function abrirReglas() {
  estado.verReglas = true;
  sonar("boton");
  dibujarTodo();
}

function cerrarReglas() {
  estado.verReglas = false;
  dibujarTodo();
}

function abrirOpciones() {
  estado.verOpciones = true;
  estado.mensajeOpciones = "";
  sonar("boton");
  dibujarTodo();
}

function cerrarOpciones() {
  estado.verOpciones = false;
  dibujarTodo();
}

// Un atajo para conectar un botón con su función
function alHacerClic(id, funcion) {
  document.getElementById(id).addEventListener("click", funcion);
}

// Menú principal
alHacerClic("menu-cargar", cargarPartida);
alHacerClic("menu-nueva", botonPartidaNueva);
alHacerClic("menu-opciones", abrirOpciones);
alHacerClic("menu-reglas", abrirReglas);

// Cabecera del juego
alHacerClic("btn-opciones", abrirOpciones);
alHacerClic("btn-reglas", abrirReglas);
alHacerClic("btn-menu", () => { sonar("boton"); irAlMenu(); });

// Tablero
alHacerClic("btn-lanzar", lanzarDados);
alHacerClic("btn-puntuar", puntuar);
alHacerClic("btn-usar", usarObjetoElegido);

// Ventanas
alHacerClic("btn-renovar", renovarTienda);
alHacerClic("btn-siguiente", siguienteRonda);
alHacerClic("btn-otra-vez", nuevaPartida);
alHacerClic("btn-final-menu", irAlMenu);
alHacerClic("btn-cerrar-reglas", cerrarReglas);
alHacerClic("btn-cerrar-opciones", cerrarOpciones);
alHacerClic("btn-borrar-datos", botonBorrarDatos);

// La tecla Escape cierra las reglas y las opciones
document.addEventListener("keydown", (evento) => {
  if (evento.key !== "Escape") return;
  if (estado.verOpciones) cerrarOpciones();
  else if (estado.verReglas) cerrarReglas();
});

// Inicio: cargar opciones, preparar la página y mostrar el menú
cargarOpciones();
document.getElementById("btn-opciones").innerHTML = iconoSVG("engranaje");
document.getElementById("icono-ronda").innerHTML = iconoSVG("dado");
document.getElementById("aviso-jefe-icono").innerHTML = iconoSVG("calavera");
crearElementosDados();
dibujarDadosDelMenu();
dibujarReglas();
dibujarTodo();
