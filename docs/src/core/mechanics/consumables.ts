/*
 * Botiquín.
 * Responsable: Alejandro. Guía paso a paso en ARQUITECTURA.md.
 *
 * combat.ts ya llama a useMedkit cuando el jugador usa un botiquín de su
 * ranura activa y su useCooldown está en 0.
 */

import type { GameState, Player, SlotIndex } from '../types.ts';

/**
 * Usa el botiquín de una ranura: cura, lo gasta y deja al jugador ocupado.
 * @param _state Estado de la partida.
 * @param _player Jugador que se cura.
 * @param _slotIndex Ranura donde está el botiquín.
 */
export function useMedkit(_state: GameState, _player: Player, _slotIndex: SlotIndex): void {
  // TODO(Alejandro): ver "Alejandro, tarea 1" en ARQUITECTURA.md.
}
