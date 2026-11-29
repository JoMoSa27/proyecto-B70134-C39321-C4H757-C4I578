/*
 * Tabla de resultados de resultados.html (Regla 5).
 * Responsable: Jordan.
 *
 * Recibe el resumen ya ordenado (el orden lo calcula match.ts) y llena el
 * título (ganador o empate) y el <tbody> con puesto, jugador, eliminaciones
 * y tiempo en formato mm:ss.
 */

import type { MatchResults } from '../../core/types.ts';

/**
 * Llena la página de resultados.
 * @param _results Resumen de la partida, o null si no hay partida terminada.
 */
export function renderResults(_results: MatchResults | null): void {
  // TODO(Jordan): ver "Jordan, tarea 5" en ARQUITECTURA.md.
}
