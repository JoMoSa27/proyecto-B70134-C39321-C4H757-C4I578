/*
 * Cambio de ranura del inventario.
 *
 * Escribe: player.activeSlot y player.reloadTimeLeft (cambiar de ranura
 * cancela la recarga). Emite: 'slot-changed'.
 * 'next' salta a la siguiente ranura ocupada (después de la 3 vuelve a la
 * 0); un índice concreto selecciona esa ranura aunque esté vacía.
 */

import { INVENTORY_SIZE } from '../config.ts';
import { emitEvent } from '../events.ts';
import { isAlive } from '../queries.ts';
import type { GameState, Player, PlayerInputs, SlotIndex } from '../types.ts';

/**
 * Aplica los cambios de ranura pedidos en este tick.
 * @param state Estado de la partida.
 * @param inputs Entrada de cada jugador en este tick.
 */
export function updateSlotSelection(state: GameState, inputs: PlayerInputs): void {
  for (const player of state.players) {
    const request = inputs.get(player.id)?.selectSlot ?? null;
    if (request === null || !isAlive(player)) {
      continue;
    }
    const slot = request === 'next' ? findNextOccupiedSlot(player) : request;
    if (slot !== player.activeSlot) {
      player.activeSlot = slot;
      player.reloadTimeLeft = 0;
      emitEvent(state, { type: 'slot-changed', playerId: player.id, slot });
    }
  }
}

/**
 * Busca la siguiente ranura con un objeto, dando la vuelta al final.
 * @param player Jugador a revisar.
 * @returns La siguiente ranura ocupada, o la actual si no hay otra.
 */
function findNextOccupiedSlot(player: Player): SlotIndex {
  for (let offset = 1; offset < INVENTORY_SIZE; offset += 1) {
    const candidate = ((player.activeSlot + offset) % INVENTORY_SIZE) as SlotIndex;
    if (player.inventory[candidate] !== null) {
      return candidate;
    }
  }
  return player.activeSlot;
}

/**
 * Gasta una unidad del objeto de una ranura y la vacía si se acaba.
 * Lo usan el botiquín y las granadas.
 * @param player Dueño del inventario.
 * @param slotIndex Ranura de la que se gasta.
 */
export function consumeFromSlot(player: Player, slotIndex: SlotIndex): void {
  const slot = player.inventory[slotIndex];
  if (slot === null) {
    return;
  }
  slot.quantity -= 1;
  if (slot.quantity <= 0) {
    player.inventory[slotIndex] = null;
  }
}
