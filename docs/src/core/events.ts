/*
 * Registro de eventos del tick. Las mecánicas no tocan el DOM: avisan lo
 * que pasó y la interfaz decide cómo mostrarlo.
 */

import type { GameEvent, GameState } from './types.ts';

/**
 * Registra un evento ocurrido en el tick actual.
 * @param state Estado de la partida.
 * @param event Evento a registrar.
 */
export function emitEvent(state: GameState, event: GameEvent): void {
  state.events.push(event);
}

/**
 * Vacía los eventos; el motor lo llama al inicio de cada tick.
 * @param state Estado de la partida.
 */
export function clearEvents(state: GameState): void {
  state.events = [];
}
