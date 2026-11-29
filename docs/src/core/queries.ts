/*
 * Consultas de solo lectura sobre el estado. Úsenlas en vez de repetir los
 * mismos filtros en cada módulo.
 */

import { isInsideCircle } from './geometry.ts';
import type { GameState, InventorySlot, Player, PlayerId } from './types.ts';

/**
 * Indica si un jugador sigue en juego.
 * @param player Jugador a revisar.
 * @returns Verdadero si no ha sido eliminado.
 */
export function isAlive(player: Player): boolean {
  return player.status === 'alive';
}

/**
 * Jugadores que siguen en juego.
 * @param state Estado de la partida.
 * @returns Lista de jugadores vivos.
 */
export function getAlivePlayers(state: GameState): Player[] {
  return state.players.filter(isAlive);
}

/**
 * Busca un jugador por identificador.
 * @param state Estado de la partida.
 * @param playerId Identificador buscado.
 * @returns El jugador, o undefined si no existe.
 */
export function findPlayer(state: GameState, playerId: PlayerId): Player | undefined {
  return state.players.find((player) => player.id === playerId);
}

/**
 * Contenido de la ranura activa del jugador.
 * @param player Jugador a revisar.
 * @returns La ranura activa, o null si está vacía.
 */
export function getActiveSlot(player: Player): InventorySlot | null {
  return player.inventory[player.activeSlot];
}

/**
 * Indica si un jugador está dentro de alguna nube de humo. Quien está en el
 * humo no se dibuja para los rivales ni recibe asistencia de puntería.
 * @param state Estado de la partida.
 * @param player Jugador a revisar.
 * @returns Verdadero si lo cubre una nube.
 */
export function isInSmoke(state: GameState, player: Player): boolean {
  return state.smokeClouds.some((cloud) => isInsideCircle(player, cloud.position, cloud.radius));
}
