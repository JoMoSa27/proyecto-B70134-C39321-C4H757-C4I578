# Entrega 05: arquitectura y tareas

Guía para trabajar en paralelo sobre el mismo estado sin pisarnos. Si algo no cuadra,
avisen a Josué antes de cambiar el contrato (`docs/src/core/types.ts`).

## 1. Arrancar

```bash
git fetch
git switch entrega-js-logica-local
npm install
npm run dev     # abrir http://localhost:5173/ (recarga al guardar)
npm test        # pruebas del núcleo, sin navegador
npm run check   # typecheck + ESLint + pruebas + build; correr antes de cada PR
```

El código está en TypeScript dentro de `docs/src/`. Las importaciones llevan la extensión
`.ts`, así Node ejecuta el núcleo directamente y las pruebas de `tests/core.test.mjs`
corren sin navegador.

## 2. Qué ya funciona

En Inicio se escribe el nickname y se elige el modo:

| Modo | Qué hace |
|---|---|
| **Práctica** | Un solo jugador en el mapa, para probar armas, objetos y la zona. La partida solo termina si muere (por la zona) o si sale con "Salir de la partida". |
| **Local** | 2 jugadores en el mismo teclado, con pantalla dividida. |
| **Online** | Botón deshabilitado; llega en la Entrega 06. |

Lo que ya está implementado:

| Parte | Archivo |
|---|---|
| Teclado de los dos jugadores | `client/input/keyboard.ts` |
| Movimiento con aceleración corta, velocidad constante, giro suave y colisiones | `core/mechanics/movement.ts`, `collisions.ts` |
| Cambio de ranura | `core/mechanics/inventory.ts` |
| Disparo con munición, cadencia, escopeta en abanico, cuchillo y asistencia de puntería | `core/mechanics/combat.ts` |
| Proyectiles, impactos, daño y eliminación | `core/mechanics/projectiles.ts`, `core/match.ts` |
| Zona: fases, anuncio 20 s antes, cierre gradual y daño (basada en el código de Jean) | `core/mechanics/safeZone.ts` |
| Ganador, empate, fin de la práctica, puestos y tabla | `core/match.ts` |
| Bucle a 30 ticks/s, HUD, cámara y dibujo básico | `client/` |
| Inicio → lobby → juego → resultados | `pages/`, `client/session.ts` |

Controles: J1 con `W A S D` para moverse, `Espacio` para usar, `Q` para cambiar de ranura
y `E` para soltar. J2 con las flechas, `Enter`, `Shift` derecho y `-`. Cada jugador apunta
hacia donde se mueve. Al soltar una diagonal se conserva su ángulo durante 150 ms. Si un
rival visible está a menos de unos 14° de donde se apunta, el disparo va hacia él
(`AIM_ASSIST_ANGLE` en `core/config.ts`).

Munición realista y sin recarga: pistola 9, rifle 30, escopeta 6, cuchillo sin límite.
Recoger un arma que ya se tiene la recarga.

## 3. Reglas para todos

1. **Un solo estado.** Todo lo de la partida vive en `GameState`. Nadie guarda vida,
   posiciones, munición ni temporizadores en variables propias.
2. **`core/` es puro.** Nada de `document`, `window`, `Date.now()` ni `Math.random()`
   ahí. El servidor de la Entrega 06 va a ejecutar ese mismo código.
3. **Las mecánicas no leen el teclado.** Reciben `PlayerInput`.
4. **El dibujo solo lee.** `client/rendering` y `client/ui` no modifican el estado.
5. **Todo daño pasa por `applyDamage()`** y toda curación por `healPlayer()`
   (`core/match.ts`). Ahí se registran eliminaciones, puestos y el fin de la partida.
6. **Las mecánicas avisan con eventos** (`emitEvent`), sin texto. La interfaz decide el
   mensaje o el sonido.
7. **Tiempos en segundos de simulación**, como cuentas regresivas que bajan con `dt`.
8. **Cada quien trabaja en sus archivos.** Si necesitan un campo nuevo en el estado, se
   pide y se agrega en `types.ts`.
9. **Funciones cortas y documentadas.** ESLint exige comentario en las funciones
   exportadas. Copien el estilo de los archivos que ya están hechos.
10. **Cada mecánica nueva lleva pruebas** en `tests/core.test.mjs`.

## 4. Orden de un tick (`core/simulation.ts`)

1. `updateSlotSelection`: cambio de ranura
2. `updateDrops`: soltar objetos (Alejandro)
3. `updateMovement`: movimiento
4. `updateItemUse`: disparar; llama a `useMedkit` (Alejandro) y a `throwGrenade` (Adrián)
5. `updateProjectiles`: proyectiles
6. `updateGrenades` y `updateSmokeClouds` (Adrián)
7. `updatePickups`: recoger objetos (Jean)
8. `updateSafeZone`: zona
9. `updateHunterMark` (Jean)
10. `updateMatchEnd`: puestos y fin

Después de cada cuadro, `pages/juego.ts` llama a `renderFrame`, `renderMinimap`, el HUD,
`handleGameEvents` y `updateEliminatedOverlay`.

## 5. Tareas por persona

| Persona | Tareas |
|---|---|
| Jean | Recoger objetos (a partir de su `armories.js`), marca del cazador (su `hunterMark.js`), documentación |
| Alejandro | Botiquín, soltar objetos, minimapa, balance |
| Adrián | Granadas y humo, prueba del teclado compartido |
| Jordan | Retroalimentación, resultados, overlay de eliminado, dibujo final |
| Josué | Integración, revisión de PR, PR final |

Cada función ya existe con su firma y un `TODO` que apunta a esta sección. El esqueleto
ya está conectado en el orden correcto, así que solo hay que rellenar el cuerpo.

Para probar en el navegador un objeto que todavía no se puede recoger, cambien
**temporalmente** `createStartingInventory()` en `core/state.ts`, por ejemplo
`[createSlot('pistol'), createSlot('frag-grenade'), null, null]`. **No suban ese cambio.**
El modo Práctica sirve para probar cualquier mecánica sin otra persona.

### Jean: recoger objetos, marca del cazador y documentación

Tu código de `jean/special-mechanics` se aprovecha. Solo hay que pasarlo al formato del
tronco; los nombres que cambian están en la sección 6.

**Tarea 1. `updatePickups(state, dt)`** en `core/mechanics/pickups.ts` (Regla 6), a partir
de tu `armories.js`
1. A los puntos inactivos de `state.armories` y `state.supplies`, bájales
   `respawnTimeLeft`. Al llegar a 0 vuelven a estar disponibles (tu `updateArmoryTimer`).
2. Por cada jugador vivo a menos de `PICKUP_RADIUS` de un punto disponible, o de un
   `GroundItem` cuyo `droppedBy` no sea ese jugador, intenta guardar el objeto:
   1. Si ya tiene esa arma, recarga su munición a `ammoOnPickup`.
   2. Si es una granada y tiene una ranura de esa granada con menos de `stackLimit`,
      súmala ahí.
   3. Si no, ponlo en la primera ranura vacía (`createSlot(itemId)`, de `items.ts`).
   4. Si no hay espacio, emite `'inventory-full'` y no se recoge.
3. Si lo recogió: un punto queda `available = false` con `ARMORY_RESPAWN_TIME` o
   `SUPPLY_RESPAWN_TIME` (tu `markArmoryUsed`); un `GroundItem` se quita de la lista. En
   los dos casos emite `'pickup'`.
4. A los `GroundItem` cuyo `droppedBy` ya está a más de `PICKUP_RADIUS` de distancia,
   ponles `droppedBy = null`.

En lugar de `giveWeapon`, que reemplazaba el arma, conviene una función
`addToInventory(player, slot): boolean` que se pueda probar sola. Las posiciones ya están
en `core/map.ts`.

**Tarea 2. `updateHunterMark(state)`** en `core/mechanics/hunterMark.ts` (Regla 7), a
partir de tu `hunterMark.js`. Tu lógica sirve tal cual; solo cambia cuándo se llama. Antes
la llamabas después de cada eliminación; ahora se llama en cada tick:
1. Si el portador está eliminado o no hay portador, la marca pasa al vivo con más
   eliminaciones (tu `findTopKiller`). Si nadie tiene eliminaciones, queda en null.
2. Si otro vivo **iguala o supera** las eliminaciones del portador, pasa a ese jugador.
3. Solo cuando `hunterId` cambia, emite `{ type: 'hunter-changed', hunterId }`.

**Tarea 3. Documentación** (README y `docs/faqs.html`):
- Modos de juego: Práctica, Local (2 jugadores) y Online (próximamente).
- Controles: solo teclado, apuntando hacia donde se mueve (teclas del punto 2).
- Regla 2 (apuntado con la dirección de movimiento y asistencia leve) y Regla 6
  (armerías y puntos de suministro).
- Regla nueva de inventario y consumibles: 4 ranuras libres, armas y botiquín 1 por
  ranura, granadas hasta 2, soltar objetos, inventario lleno, munición sin recarga.

**Tarea 4. Zona:** revisa que `safeZone.ts` haga lo mismo que tu versión y ajusten
`ZONE_PHASES` en `core/config.ts` si la zona se siente muy lenta o muy rápida.

**Pruebas:** recoger un arma, recargar una repetida, acumular granadas hasta 2, que no se
recoja nada con el inventario lleno, que el punto reaparezca a los 45 o 30 s, y que la
marca aparezca, cambie al empatar y no quede en un eliminado.

### Alejandro: botiquín, soltar objetos, minimapa y balance

**Tarea 1. `useMedkit(state, player, slotIndex)`** en `core/mechanics/consumables.ts`
1. Si `player.health >= PLAYER_MAX_HEALTH`, no gastes el botiquín, emite
   `{ type: 'item-not-usable', playerId, itemId: 'medkit' }` y deja
   `player.useCooldown = 0.5` para no repetir el aviso en cada tick.
2. Si no, llama a `healPlayer(state, player, healAmount)` (`match.ts`) y a
   `consumeFromSlot(player, slotIndex)` (`inventory.ts`), y deja
   `player.useCooldown = useTime`.

**Tarea 2. `updateDrops(state, inputs)`** en `core/mechanics/pickups.ts`: si `input.drop`
y la ranura activa tiene algo, crea un `GroundItem` (id con
`createEntityId(state, 'objeto')`) en la posición del jugador con `droppedBy = player.id`,
vacía la ranura y emite `'item-dropped'`. Jean se encarga de que se pueda volver a
recoger.

**Tarea 3. Minimapa** (`client/rendering/minimap.ts`): mapa escalado al canvas de
200×200, las 6 armerías siempre visibles, la zona actual, la siguiente cuando
`zone.nextCenter` no es null (Regla 8), los jugadores locales y el portador de
`hunterId` (Regla 7). Solo lee el estado.

**Tarea 4. Balance:** jueguen varias partidas y ajusten daño, cadencia y alcance en
`core/items.ts`, y `AIM_ASSIST_ANGLE` en `core/config.ts`. La munición se mantiene
realista. Revisen que con la pistola sola se pueda eliminar a alguien (hoy son 5
impactos de 20).

**Pruebas:** el botiquín cura sin pasar de 100 y no se gasta con la vida llena; al soltar,
la ranura queda vacía y aparece el objeto en el suelo.

### Adrián: granadas y teclado compartido

**Tarea 1. `throwGrenade(state, player, slotIndex)`** en `core/mechanics/grenades.ts`
1. Lee la definición con `getItem(slot.itemId)` y confírmala con `isGrenade()`.
2. Objetivo: `player.x + Math.cos(player.aimAngle) * throwDistance` (lo mismo en y con
   `sin`).
3. Agrega a `state.grenades` un `ThrownGrenade`. Su id sale de
   `createEntityId(state, 'granada')`, sale desde la posición del jugador y su
   `fuseTimeLeft` es `fuseTime`.
4. Gasta una unidad con `consumeFromSlot(player, slotIndex)`.
5. Pon `player.useCooldown = GRENADE_THROW_COOLDOWN` y emite `'grenade-thrown'`.

**Tarea 2. `updateGrenades(state, dt)`**
1. Baja `fuseTimeLeft` en `dt`.
2. Mueve la granada hacia su objetivo a `flightSpeed * dt`, sin pasarse. Si la siguiente
   posición está bloqueada (`isBlocked(state.map, punto, 4)`), se queda donde está.
3. Cuando `fuseTimeLeft <= 0`:
   - **Explosiva:** a cada jugador vivo a menos de `effectRadius`, aplica
     `applyDamage(state, jugador, damage * (1 - distancia / effectRadius), grenade.ownerId, 'grenade')`.
     Esto incluye a quien la lanzó.
   - **Humo:** agrega un `SmokeCloud` con `radius = effectRadius` y
     `timeLeft = smokeDuration`. La asistencia de puntería ya ignora a quien está dentro.
   - En los dos casos, emite `'grenade-exploded'` y quita la granada (con un `filter`,
     como en `projectiles.ts`).

**Tarea 3. `updateSmokeClouds(state, dt)`:** baja `timeLeft` y quita las nubes que llegan
a 0.

**Tarea 4. Teclado:** prueben con el teclado real, con los dos jugadores presionando
varias teclas a la vez. Si alguna combinación no se registra (ghosting), cambien las
teclas de `PLAYER_TWO_KEYS` en `client/input/keyboard.ts` (también `KEY_HINTS` y el texto
de `juego.html`) y avísenle a Jean para las FAQs.

**Pruebas:** la granada sale hacia donde se apunta, la cantidad baja de 2 a 1 y luego la
ranura queda vacía, la explosiva daña según la distancia, y el humo crea una nube que
después desaparece.

### Jordan: interfaz

Todo lo de Jordan solo lee el estado. Las clases CSS nuevas van en `docs/css/juego.css`
o `docs/css/resultados.css`.

**Tarea 1. Retroalimentación** (`client/ui/feedback.ts`). La rúbrica la pide, así que va
primero.
- Feed de eliminaciones en `.feed-eliminaciones`: últimas 5, del tipo
  `'Jugador_01 eliminó a Jugador_02'`, o `'… cayó en la zona'` si `killerId` es null.
- Mensajes breves para `pickup`, `inventory-full`, `out-of-ammo`, `item-not-usable`,
  `zone-announced` y `hunter-changed`. Para cada jugador, que el mismo mensaje no se
  repita durante 1 o 2 segundos.
- Agrega en `juego.html` un contenedor con `aria-live="polite"` para los mensajes.
- Sonidos cortos con Web Audio (sin archivos) para disparo, impacto y eliminación, y un
  destello al recibir `damage`, respetando `prefers-reduced-motion`.

**Tarea 2. Resultados** (`client/ui/results.ts`): título "¡Victoria!" con el ganador,
"Empate" si `isDraw`, o "Partida terminada" si no hay ganador ni empate (modo práctica).
Una fila del `<tbody>` por cada `ResultRow` ya ordenado: puesto, nombre, eliminaciones y
tiempo (`formatTime` de `client/format.ts`). Si `results` es null, un mensaje con enlace
al inicio.

**Tarea 3. Overlay de eliminado** (`client/ui/eliminatedOverlay.ts`): cuando un jugador
local queda eliminado, mostrar sobre su mitad de la pantalla la tarjeta de
`eliminado.html` (mismo marcado y estilos de `eliminado.css`) con su puesto
(`placement`) y sus eliminaciones. La partida sigue detrás.

**Tarea 4. Dibujo final** (`client/rendering/renderer.ts`)
- Íconos o colores distintos por tipo de objeto en armerías, suministros y
  `state.groundItems`.
- Granadas en vuelo (`state.grenades`) y nubes de humo (`state.smokeClouds`).
- **Humo:** en la vista de cada jugador, no dibujar a los **otros** jugadores que estén
  dentro de una nube (`isInSmoke` de `core/queries.ts`).
- Nombre y barra de vida sobre cada jugador, y una marca visible sobre `state.hunterId`.

### Josué: integración

- Revisar y fusionar los PR hacia `entrega-js-logica-local`.
- Abrir el PR final hacia `main` y dejarlo abierto para revisión.

## 6. Pasar el código de la rama de Jean

| En `jean/special-mechanics` | En el tronco |
|---|---|
| `player.alive` | `player.status === 'alive'` (`isAlive(player)` de `queries.ts`) |
| `player.kills` | `player.eliminations` |
| `player.weapon`, `player.ammo` | `player.inventory` (4 ranuras) y `player.activeSlot` |
| `armory.weapon` | `armory.itemId` |
| `ARMORY_LIST` (mapa 1280×720) | `DEFAULT_MAP.armorySpots` en `core/map.ts` (3000×3000) |
| `RESPAWN_TIME`, `ARMORY_RADIUS` | `ARMORY_RESPAWN_TIME`, `PICKUP_RADIUS` en `core/config.ts` |
| `damagePlayer()` de la zona | `applyDamage()` de `core/match.ts` (ya integrado) |
| `state.messages` con texto | `emitEvent()` sin texto; Jordan arma el mensaje |

## 7. Git

- Rama del equipo: `entrega-js-logica-local`.
- Cada quien trabaja en su rama (`jean/recogida-cazador`, `alejandro/botiquin-minimapa`,
  `adrian/granadas`, `jordan/interfaz`) y abre un PR hacia `entrega-js-logica-local`
  después de pasar `npm run check`.
- Al final, un PR de `entrega-js-logica-local` hacia `main`, que queda abierto.
