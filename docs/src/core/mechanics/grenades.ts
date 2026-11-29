/*
 * Granadas: lanzamiento, vuelo, explosión y nubes de humo.
 * Responsable: Adrián. Guía paso a paso en ARQUITECTURA.md.
 *
 * combat.ts ya llama a throwGrenade cuando el jugador usa una granada de su
 * ranura activa; simulation.ts ya llama a updateGrenades y
 * updateSmokeClouds en cada tick.
 */

import type { GameState, Player, SlotIndex } from '../types.ts';

/**
 * Lanza una granada de la ranura indicada hacia donde apunta el jugador.
 * @param _state Estado de la partida.
 * @param _player Jugador que lanza.
 * @param _slotIndex Ranura donde está la granada.
 */
export function throwGrenade(_state: GameState, _player: Player, _slotIndex: SlotIndex): void {
  // TODO(Adrián): ver "Adrián, tarea 1" en ARQUITECTURA.md.
}

/**
 * Mueve las granadas y hace estallar las que se les acabó la mecha.
 * @param _state Estado de la partida.
 * @param _dt Duración del tick en segundos.
 */
export function updateGrenades(_state: GameState, _dt: number): void {
  // TODO(Adrián): ver "Adrián, tarea 2" en ARQUITECTURA.md.
}

/**
 * Baja el tiempo de las nubes de humo y quita las que terminaron.
 * @param _state Estado de la partida.
 * @param _dt Duración del tick en segundos.
 */
export function updateSmokeClouds(_state: GameState, _dt: number): void {
  // TODO(Adrián): ver "Adrián, tarea 3" en ARQUITECTURA.md.
}
