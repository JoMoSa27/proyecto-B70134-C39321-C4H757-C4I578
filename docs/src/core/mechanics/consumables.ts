/*
 * Botiquín.
 * Responsable: Alejandro. Guía paso a paso en ARQUITECTURA.md.
 *
 * combat.ts ya llama a useMedkit cuando el jugador usa un botiquín de su
 * ranura activa y su useCooldown está en 0.
 *
 * Escribe: player.health (vía healPlayer), player.inventory, player.useCooldown.
 * Emite: 'heal' (desde healPlayer), 'item-not-usable'.
 */

import { PLAYER_MAX_HEALTH } from '../config.ts';
import { emitEvent } from '../events.ts';
import { getItem } from '../items.ts';
import { healPlayer } from '../match.ts';
import type { GameState, Player, SlotIndex } from '../types.ts';
import { consumeFromSlot } from './inventory.ts';

/** Segundos de espera tras intentar curarse con la vida llena, para no repetir el aviso. */
const FULL_HEALTH_RETRY_DELAY = 0.5;

/**
 * Usa el botiquín de una ranura: cura, lo gasta y deja al jugador ocupado.
 * Con la vida llena no lo gasta: avisa y espera un momento.
 * @param state Estado de la partida.
 * @param player Jugador que se cura.
 * @param slotIndex Ranura donde está el botiquín.
 */
export function useMedkit(state: GameState, player: Player, slotIndex: SlotIndex): void {
  const slot = player.inventory[slotIndex];
  if (slot === null) {
    return;
  }
  const item = getItem(slot.itemId);
  if (item.category !== 'medkit') {
    return;
  }

  if (player.health >= PLAYER_MAX_HEALTH) {
    emitEvent(state, { type: 'item-not-usable', playerId: player.id, itemId: 'medkit' });
    player.useCooldown = FULL_HEALTH_RETRY_DELAY;
    return;
  }

  healPlayer(state, player, item.healAmount);
  consumeFromSlot(player, slotIndex);
  player.useCooldown = item.useTime;
}
