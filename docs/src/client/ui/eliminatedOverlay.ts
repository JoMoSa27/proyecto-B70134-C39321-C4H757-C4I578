/*
 * Overlay "Has sido eliminado" dentro de juego.html (reutiliza los estilos
 * de eliminado.css). Responsable: Jordan.
 *
 * Se muestra sobre la vista del jugador local eliminado, con su puesto y
 * sus eliminaciones, mientras la partida sigue y puede espectar.
 */

import type { GameState } from '../../core/types.ts';

/**
 * Muestra u oculta el overlay según el estado de los jugadores locales.
 * @param _state Estado de la partida (solo lectura).
 */
export function updateEliminatedOverlay(_state: GameState): void {
  // TODO(Jordan): ver "Jordan, tarea 3" en ARQUITECTURA.md.
}
