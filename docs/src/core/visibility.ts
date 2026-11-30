/*
 * Quién ve a quién. Lo usan el dibujo (no mostrar a quien está escondido),
 * la asistencia de puntería (no apuntar a quien no se ve) y los efectos.
 *
 * Hoy un jugador se esconde dentro del humo. Con los edificios, quien está
 * adentro tampoco se ve desde afuera (y al revés), salvo que estén en el
 * mismo edificio.
 * Responsable de la parte de edificios: Adrián. Guía en ARQUITECTURA.md.
 */

import { isInSmoke } from './queries.ts';
import type { GameState, Player } from './types.ts';

/**
 * Indica si un jugador está oculto para otro.
 * @param state Estado de la partida.
 * @param viewer Jugador que mira.
 * @param target Jugador al que se quiere ver.
 * @returns Verdadero si viewer no debe ver a target.
 */
export function isHiddenFrom(state: GameState, viewer: Player, target: Player): boolean {
  if (viewer.id === target.id) {
    return false;
  }
  // TODO(Adrián): ver "Adrián: visibilidad y reglas de los edificios" (sección 6) en ARQUITECTURA.md.
  return isInSmoke(state, target);
}
