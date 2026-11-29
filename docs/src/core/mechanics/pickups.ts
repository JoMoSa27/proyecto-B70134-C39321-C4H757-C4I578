/*
 * Armerías, suministros y objetos en el suelo (Regla 6 e inventario).
 * Responsables: Jean (updatePickups, a partir de su armories.js) y
 * Alejandro (updateDrops). Guía paso a paso en ARQUITECTURA.md.
 *
 * updateDrops: si input.drop y la ranura activa tiene algo, moverlo a un
 * GroundItem en la posición del jugador y vaciar la ranura.
 *
 * updatePickups:
 * - bajar respawnTimeLeft de armerías (ARMORY_RESPAWN_TIME) y suministros
 *   (SUPPLY_RESPAWN_TIME) y reactivarlos al llegar a 0;
 * - si un jugador vivo está a menos de PICKUP_RADIUS de un punto
 *   disponible o de un GroundItem, intentar meterlo al inventario:
 *     1. si ya tiene ese arma, recargar su munición;
 *     2. si es granada y hay una ranura de esa granada con menos de
 *        stackLimit, sumar ahí;
 *     3. si no, usar la primera ranura vacía;
 *     4. si no hay espacio, NO se recoge y se emite 'inventory-full'
 *        (la interfaz se encarga de no repetir el mensaje en cada tick).
 *
 * Puede escribir: player.inventory, state.armories, state.supplies,
 * state.groundItems.
 * Emite: 'pickup', 'inventory-full', 'item-dropped'.
 */

import type { GameState, PlayerInputs } from '../types.ts';

/**
 * Suelta al piso el objeto activo de quien lo pida.
 * @param _state Estado de la partida.
 * @param _inputs Entrada de cada jugador en este tick.
 */
export function updateDrops(_state: GameState, _inputs: PlayerInputs): void {
  // TODO(Alejandro): ver "Alejandro, tarea 2" en ARQUITECTURA.md.
}

/**
 * Reactiva puntos de recogida y entrega objetos a quien los pise.
 * @param _state Estado de la partida.
 * @param _dt Duración del tick en segundos.
 */
export function updatePickups(_state: GameState, _dt: number): void {
  // TODO(Jean): ver "Jean, tarea 1" en ARQUITECTURA.md.
}
