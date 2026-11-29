/*
 * Marca del cazador (Regla 7).
 * Responsable: Jean. Se porta su hunterMark.js de la rama
 * jean/special-mechanics. Guía paso a paso en ARQUITECTURA.md.
 *
 * El jugador vivo con más eliminaciones lleva la marca. Pasa a otro en
 * cuanto alguien iguale o supere su cantidad. Nadie la lleva mientras no
 * haya eliminaciones.
 *
 * Puede escribir: state.hunterId.
 * Emite: 'hunter-changed' solo cuando cambia.
 */

import type { GameState } from '../types.ts';

/**
 * Reasigna la marca del cazador si corresponde.
 * @param _state Estado de la partida.
 */
export function updateHunterMark(_state: GameState): void {
  // TODO(Jean): ver "Jean, tarea 2" en ARQUITECTURA.md.
}
