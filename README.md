# Dados Malditos

Juego de dados *roguelike* en español, inspirado en Balatro y Yahtzee. Funciona en el navegador con HTML, CSS y JavaScript puro: sin librerías ni instalaciones.

## Cómo jugar

1. Descarga o clona este repositorio.
2. Abre `index.html` en el navegador (doble clic).

### Reglas

- Hay **8 rondas**. En cada una debes llegar a la meta de puntos en **4 turnos**.
- En cada turno lanzas **5 dados** hasta **3 veces**. Toca un dado para guardarlo y que no se relance.
- Al terminar, elige una combinación y pulsa «Puntuar»:
  **Puntos = (base + suma de los dados de la combinación) × mult**
- Si llegas a la meta ganas monedas y pasas a la **tienda**, donde compras dados especiales, mejoras permanentes y objetos de un solo uso.
- Las rondas 3 y 6 tienen un **jefe** con una regla molesta. La ronda 8 es el **jefe final**.

| Combinación  | Base | Mult |
|--------------|-----:|-----:|
| Pareja       |   10 |   ×2 |
| Doble pareja |   20 |   ×2 |
| Trío         |   30 |   ×3 |
| Escalera     |   40 |   ×4 |
| Full house   |   35 |   ×4 |
| Póker        |   60 |   ×7 |
| Yahtzee      |  100 |  ×10 |
| Suma total   |    0 |   ×1 |

### Menú, opciones y guardado

- El menú inicial tiene **Cargar partida**, **Partida nueva**, **Opciones** y **Cómo jugar**.
- La partida se **guarda sola** en el navegador (con `localStorage`). Puedes cerrar la página y seguir después con «Cargar partida».
- En **Opciones** eliges la dificultad (Fácil, Normal o Difícil), la velocidad de los dados, los efectos de sonido y si se marca la mejor combinación.
- El menú muestra tu **récord**: rondas superadas, puntos y victorias.

## Archivos

| Archivo      | Qué contiene |
|--------------|--------------|
| `index.html` | La estructura de la página: panel, dados, botones, tienda y ventanas. |
| `style.css`  | El diseño: tema oscuro, versión para celular y animaciones. |
| `game.js`    | Toda la lógica del juego, dividida en secciones comentadas. |

## Cómo modificar el juego

Al principio de `game.js` están las listas de datos:

- `CONFIG`: metas de cada ronda, turnos, lanzamientos, precios y premios.
- `COMBINACIONES`: puntos base y multiplicador de cada combinación.
- `MEJORAS`: todo lo que se vende en la tienda.
- `JEFES` y `JEFE_FINAL`: las reglas de los jefes.
- `DIFICULTADES` y `LISTA_OPCIONES`: lo que aparece en la ventana de opciones.
- `ICONOS`: los dibujos en pixel art. Cada icono es una cuadrícula de 9×9 letras, y cada letra es un color.
- `SONIDOS`: los pitidos del juego, hechos con notas (frecuencia y duración).

Para añadir una mejora o un jefe nuevo, copia un bloque de la lista y cambia sus datos. El comentario encima de cada lista explica qué significa cada campo.
