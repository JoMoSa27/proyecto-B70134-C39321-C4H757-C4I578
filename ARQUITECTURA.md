# Arquitectura y tareas

Guía para trabajar en paralelo sobre el mismo estado sin pisarnos. Si algo no cuadra,
avisen a Josué antes de cambiar el contrato (`docs/src/core/types.ts`).

La Entrega 05 está cerrada (20/20). Ahora estamos en la **etapa 2: mejoras de
jugabilidad**, en la rama `mejoras-jugabilidad`.

## 1. Arrancar

```bash
git fetch
git switch mejoras-jugabilidad
npm install
npm run dev     # abrir http://localhost:5173/ (recarga al guardar)
npm test        # pruebas del núcleo y del dibujo, sin navegador
npm run check   # typecheck + ESLint + pruebas + build; correr antes de cada PR
```

El código está en TypeScript dentro de `docs/src/`. Las importaciones llevan la extensión
`.ts`, así Node ejecuta el núcleo directamente y las pruebas de `tests/core.test.mjs`
corren sin navegador.

## 2. Quién hizo qué

### Josué: estructura y bloque principal

**Entrega 05**

- **Infraestructura:** Vite multipágina, TypeScript estricto, ESLint con documentación
  obligatoria, pruebas con `node:test` y la GitHub Action que verifica y publica en Pages.
- **Contrato y datos:** `core/types.ts` (el estado único y todos sus tipos),
  `core/config.ts`, el catálogo de objetos (`core/items.ts`) y el mapa (`core/map.ts`).
- **Motor:** estado inicial (`state.ts`), eventos, consultas, reglas de daño, curación,
  eliminación, ganador, empate y tabla de posiciones (`match.ts`), simulación por tick
  (`simulation.ts`) y bucle a paso fijo de 30 ticks/s (`client/gameLoop.ts`).
- **Mecánicas:** movimiento fluido (aceleración, giro suave, diagonales estables),
  colisiones, cambio de ranura, disparo (cadencia, abanico de la escopeta, cuchillo y
  asistencia de puntería), proyectiles e impactos, y zona segura con anuncio, cierre y
  daño (a partir de la versión de Jean).
- **Cliente:** teclado compartido de dos jugadores, cámara y pantalla dividida, HUD de
  `juego.html`, paso de datos entre páginas, lobby y modos de juego (práctica, local y
  online deshabilitado), y el primer dibujo del tablero.
- **Organización:** reparto de tareas, esqueleto de cada módulo con su `TODO` y esta guía.

**Etapa 2**

- **Recarga:** cargador y reserva, automática al vaciarse y con tecla (`reload.ts`).
- **Reaparición según la zona:** armerías en 1 fase, suministros en media fase.
- **Mapa de 4500×4500** con las fases de zona escaladas.
- **Minimapa propio en cada vista:** solo muestra al dueño de la vista y al cazador
  (sobre el minimapa de Alejandro).
- **Balas distintas por arma** (`client/rendering/projectiles.ts`).
- **Efectos de armas** (`client/rendering/effects.ts`): fogonazos, corte del cuchillo,
  explosión de granadas, humo, impactos y anillo de recarga.
- **Capas del renderer** para que cada módulo dibuje en su propio archivo.
- **Base de los edificios:** tipos `Building` y `BuildingDoor`, `findBuildingAt`,
  edificio de prueba y `isHiddenFrom` inicial.
- Arreglo de las imágenes en Pages y Action que publica solo desde `main`.

### Resto del equipo (Entrega 05)

| Persona | Qué hizo |
|---|---|
| Jean | Zona segura original, armerías, suministros y objetos en el suelo, soltar objetos, marca del cazador, README y FAQs |
| Alejandro | Botiquín, minimapa y balance de armas |
| Adrián | Granadas: lanzamiento, vuelo, explosión y humo |
| Jordan | Retroalimentación (mensajes, sonidos y feed), resultados, overlay de eliminado y dibujo final con sprites |

## 3. Qué ya funciona

| Parte | Archivo |
|---|---|
| Modos Práctica (1 jugador), Local (2) y Online (deshabilitado) | `pages/lobby.ts`, `index.html` |
| Movimiento, colisiones y apuntado por teclado con asistencia | `core/mechanics/movement.ts`, `collisions.ts`, `combat.ts` |
| Inventario de 4 ranuras, recoger y soltar objetos | `core/mechanics/inventory.ts`, `pickups.ts` |
| Recarga con cargador y reserva | `core/mechanics/reload.ts` |
| Reaparición según la duración de la fase | `core/config.ts`, `pickups.ts` |
| Mapa de 4500×4500 | `core/map.ts` |
| Proyectiles, daño, botiquín, granadas y humo | `core/mechanics/` |
| Zona segura con anuncio y marca del cazador | `safeZone.ts`, `hunterMark.ts` |
| Minimapa propio en cada vista | `client/rendering/minimap.ts` |
| Balas por arma y efectos | `client/rendering/projectiles.ts`, `effects.ts` |
| HUD, retroalimentación, resultados y overlay de eliminado | `client/` |

Controles:

| | Moverse | Usar | Ranura | Soltar | Recargar |
|---|---|---|---|---|---|
| J1 | W A S D | Espacio | Q | E | R |
| J2 | Flechas | Enter | Shift derecho | - | . |

Munición (cargador / reserva inicial / reserva máxima / recarga): pistola 9/18/27 en
1,2 s; rifle 30/60/90 en 2 s; escopeta 6/12/18 en 2,5 s; cuchillo sin munición. Recoger un
arma que ya se tiene suma sus balas a la reserva.

## 4. Reglas para todos

1. **Un solo estado.** Todo lo de la partida vive en `GameState`. Nadie guarda vida,
   posiciones, munición ni temporizadores en variables propias. Los efectos visuales no
   son estado de la partida.
2. **`core/` es puro.** Nada de `document`, `window`, `Date.now()` ni `Math.random()`.
   El servidor de la Entrega 06 va a ejecutar ese mismo código.
3. **Las mecánicas no leen el teclado.** Reciben `PlayerInput`.
4. **El dibujo solo lee.** `client/rendering` y `client/ui` no modifican el estado.
5. **Todo daño pasa por `applyDamage()`** y toda curación por `healPlayer()`.
6. **Las mecánicas avisan con eventos** (`emitEvent`), sin texto.
7. **Tiempos en segundos de simulación**, como cuentas regresivas que bajan con `dt`.
8. **Cada quien trabaja en sus archivos.** Si necesitan un campo nuevo en el estado, se
   pide y se agrega en `types.ts`.
9. **Funciones cortas y documentadas.** ESLint exige comentario en las funciones
   exportadas.
10. **Cada mecánica nueva lleva pruebas** en `tests/core.test.mjs`.

## 5. Orden de un tick (`core/simulation.ts`)

1. cambio de ranura, 2. soltar objetos, 3. movimiento, 4. recarga, 5. uso de objetos,
6. proyectiles, 7. granadas y humo, 8. recogida, 9. zona, 10. marca del cazador,
11. puestos y fin.

Cada cuadro, `pages/juego.ts` dibuja con `renderFrame` y le pasa dos tipos de capas:
**de mundo** (en coordenadas del mapa, como `effects.draw`) y **de pantalla** (dentro de
cada vista, como `drawViewMinimap`). Así cada módulo dibuja en su propio archivo.

## 6. Etapa 2: edificios

Lo demás de la etapa ya está hecho; los edificios se reparten entre cuatro. La base ya
existe:

- `Building` y `BuildingDoor` en `core/types.ts`; `map.buildings` en `core/map.ts`.
- Un **edificio de prueba** en `core/map.ts` (x 600, y 2700, 600×450, puertas al este y
  al norte) para que todos trabajen sobre los mismos datos desde el inicio.
- `findBuildingAt(map, punto)` en `core/buildings.ts` dice en qué edificio está un punto.
- Los muros que devuelve `createBuildingWalls` se agregan solos a `map.obstacles`; el
  movimiento, las balas y las granadas ya los respetan.

### Jean: estructura y ubicación

1. **`createBuildingWalls(building)`** en `core/buildings.ts`: devuelve los rectángulos de
   los cuatro muros (grosor `wallThickness`), partidos donde haya puertas. Una puerta en el
   lado norte con `offset` 250 y `width` 90 deja un hueco de 90 px a 250 px de la esquina
   superior izquierda.
2. **Edificios del mapa:** reemplazar el de prueba por 6 a 8 edificios repartidos en
   `core/map.ts`, con al menos 2 puertas cada uno y espacio para pasar entre ellos.
3. **Validación:** ningún punto de aparición, armería ni suministro dentro de un muro (la
   prueba "mapa de 4500 × 4500" ya lo revisa).
4. **Documentación:** README y FAQs con la recarga, la reaparición según la zona, el
   minimapa propio y los edificios.

Pruebas: un jugador entra por la puerta pero no atraviesa el muro; una bala choca con el
muro; los huecos miden lo que dice `width`.

### Alejandro: botín y mobiliario interior

1. **Botín adentro:** mover o agregar armerías y suministros dentro de los edificios en
   `core/map.ts`, coordinando con Jean. Lo mejor (rifle, escopeta) adentro, como premio al
   riesgo de entrar.
2. **Mobiliario:** coberturas pequeñas dentro de cada edificio (mesas, cajas) como
   obstáculos, dejando siempre un camino libre entre puertas.
3. **Minimapa:** dibujar el contorno de los edificios y sus puertas en
   `client/rendering/minimap.ts`.

Pruebas: cada edificio tiene al menos un punto de botín adentro, ningún mueble tapa una
puerta y hay un camino libre entre las puertas (se puede revisar con `isBlocked`).

### Adrián: visibilidad y reglas de los edificios

1. **`isHiddenFrom(state, viewer, target)`** en `core/visibility.ts`: además del humo, un
   jugador dentro de un edificio no se ve desde afuera, ni uno de afuera desde adentro,
   salvo que estén en el mismo edificio (`findBuildingAt`).
2. **Usarla donde hoy se usa `isInSmoke`** para ocultar: la asistencia de puntería en
   `core/mechanics/combat.ts` y los efectos en `client/rendering/effects.ts`. Jordan la
   usa en el renderer.
3. **Granadas y muros:** la explosión no daña a través de los muros; revisar que la línea
   entre la granada y el jugador no cruce un muro.

Pruebas: cada caso de `isHiddenFrom` (los dos afuera, uno adentro, los dos en el mismo
edificio, humo), y que la explosión no dañe del otro lado de un muro.

### Jordan: techos y aspecto

1. **Techos** en `client/rendering/renderer.ts`: si el jugador de esa vista está afuera,
   el techo tapa el interior del edificio; si está adentro, se ve el interior de su
   edificio y los demás siguen tapados. El techo se desvanece al entrar, no desaparece
   de golpe.
2. **Ocultar con `isHiddenFrom`** en lugar de `isInSmoke`, para que quien está adentro
   no se vea desde afuera.
3. **Aspecto:** piso interior distinto al pasto, muros con textura y marco en las
   puertas, siguiendo la paleta de `tokens.css`.

Pruebas con el contexto falso (`recordingContext`): con el jugador afuera se dibuja el
techo; con el jugador adentro, no.

## 7. Git

- Rama de la etapa: `mejoras-jugabilidad`.
- Cada quien trabaja en su rama (`jean/edificios`, `alejandro/botin`,
  `adrian/visibilidad`, `jordan/techos`) y abre un PR hacia `mejoras-jugabilidad`
  después de pasar `npm run check`. Cada PR lo revisa otra persona del equipo antes de
  fusionarlo.
- Al final, un PR de `mejoras-jugabilidad` hacia `main`. Pages publica solo lo que está
  en `main`.
