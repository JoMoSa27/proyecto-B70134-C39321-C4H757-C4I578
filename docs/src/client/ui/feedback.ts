/*
 * Realimentación al jugador: mensajes, sonidos y animaciones, y el feed de
 * eliminaciones. Responsable: Jordan.
 *
 * Se alimenta solo de los GameEvent del tick (daño, eliminación, recogida,
 * inventario lleno, sin munición, zona anunciada, cambio de cazador…). No
 * cambia las reglas ni el estado.
 */

import type { GameEvent, GameState } from '../../core/types.ts';

/**
 * Muestra la realimentación de los eventos recientes.
 * @param _events Eventos ocurridos desde el último cuadro.
 * @param _state Estado de la partida (para nombres y posiciones).
 */
export function handleGameEvents(_events: readonly GameEvent[], _state: GameState): void {
  // TODO(Jordan): ver "Jordan, tarea 3" en ARQUITECTURA.md.
}
