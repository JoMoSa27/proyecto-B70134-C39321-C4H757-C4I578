/*
 * Reglas de la partida que comparten todas las mecánicas: daño, curación,
 * eliminación (Regla 3) y condición de fin con tabla de posiciones
 * (Regla 5). Todo daño del juego pasa por applyDamage, venga de un
 * proyectil, una granada o la zona; así la eliminación se registra en un
 * solo lugar.
 */

import { PLAYER_MAX_HEALTH } from './config.ts';
import { emitEvent } from './events.ts';
import { findPlayer, getAlivePlayers, isAlive } from './queries.ts';
import type { DamageCause, GameState, MatchResults, Player, PlayerId, ResultRow } from './types.ts';

/**
 * Resta vida a un jugador y lo elimina si llega a 0.
 * @param state Estado de la partida.
 * @param target Jugador que recibe el daño.
 * @param amount Daño a aplicar (positivo).
 * @param sourceId Jugador que causó el daño; null si fue la zona.
 * @param cause Qué causó el daño.
 */
export function applyDamage(
  state: GameState,
  target: Player,
  amount: number,
  sourceId: PlayerId | null,
  cause: DamageCause,
): void {
  if (!isAlive(target) || amount <= 0) {
    return;
  }
  target.health = Math.max(0, target.health - amount);
  emitEvent(state, { type: 'damage', targetId: target.id, sourceId, amount, cause });
  if (target.health === 0) {
    eliminatePlayer(state, target, sourceId, cause);
  }
}

/**
 * Suma vida a un jugador sin pasar del máximo.
 * @param state Estado de la partida.
 * @param player Jugador que se cura.
 * @param amount Vida a recuperar.
 */
export function healPlayer(state: GameState, player: Player, amount: number): void {
  if (!isAlive(player)) {
    return;
  }
  const healed = Math.min(PLAYER_MAX_HEALTH, player.health + amount) - player.health;
  player.health += healed;
  emitEvent(state, { type: 'heal', playerId: player.id, amount: healed });
}

/**
 * Marca a un jugador como eliminado y suma la eliminación al atacante.
 * El puesto se asigna al final del tick en updateMatchEnd, para que dos
 * jugadores eliminados en el mismo tick compartan puesto.
 * @param state Estado de la partida.
 * @param target Jugador eliminado.
 * @param killerId Quién lo eliminó; null si fue la zona.
 * @param cause Qué lo eliminó.
 */
export function eliminatePlayer(
  state: GameState,
  target: Player,
  killerId: PlayerId | null,
  cause: DamageCause,
): void {
  if (!isAlive(target)) {
    return;
  }
  target.status = 'eliminated';
  target.health = 0;
  target.eliminatedAt = state.elapsed;
  target.eliminatedBy = killerId;
  creditElimination(state, target, killerId);
  emitEvent(state, { type: 'elimination', targetId: target.id, killerId, cause });
}

/**
 * Suma una eliminación al atacante, salvo que se haya eliminado a sí mismo.
 * @param state Estado de la partida.
 * @param target Jugador eliminado.
 * @param killerId Atacante, o null.
 */
function creditElimination(state: GameState, target: Player, killerId: PlayerId | null): void {
  if (killerId === null || killerId === target.id) {
    return;
  }
  const killer = findPlayer(state, killerId);
  if (killer) {
    killer.eliminations += 1;
  }
}

/**
 * Último paso de cada tick: asigna puestos a los eliminados de este tick y
 * termina la partida si queda uno o ninguno con vida (Regla 5). En la
 * práctica hay un solo jugador: termina únicamente cuando muere.
 * @param state Estado de la partida.
 */
export function updateMatchEnd(state: GameState): void {
  const survivors = getAlivePlayers(state);
  assignPlacements(state, survivors.length);
  if (state.mode === 'practice') {
    if (survivors.length === 0) {
      finishPractice(state);
    }
    return;
  }
  if (survivors.length <= 1) {
    finishMatch(state, survivors[0] ?? null);
  }
}

/**
 * Cierra una práctica: no hay ganador ni empate.
 * @param state Estado de la partida.
 */
function finishPractice(state: GameState): void {
  state.status = 'finished';
  state.winnerId = null;
  state.isDraw = false;
  state.results = buildResults(state);
  emitEvent(state, { type: 'match-ended', winnerId: null, isDraw: false });
}

/**
 * Da puesto a quienes fueron eliminados en este tick. Si nadie sobrevive,
 * los últimos eliminados empatan en el primer puesto.
 * @param state Estado de la partida.
 * @param survivorCount Jugadores que siguen vivos.
 */
function assignPlacements(state: GameState, survivorCount: number): void {
  const placement = Math.max(1, survivorCount + 1);
  for (const player of state.players) {
    if (!isAlive(player) && player.placement === null) {
      player.placement = placement;
    }
  }
}

/**
 * Cierra la partida, declara ganador o empate y arma la tabla.
 * @param state Estado de la partida.
 * @param winner Último jugador vivo, o null si fue empate.
 */
function finishMatch(state: GameState, winner: Player | null): void {
  state.status = 'finished';
  state.winnerId = winner?.id ?? null;
  state.isDraw = winner === null;
  if (winner) {
    winner.placement = 1;
  }
  state.results = buildResults(state);
  emitEvent(state, { type: 'match-ended', winnerId: state.winnerId, isDraw: state.isDraw });
}

/**
 * Arma la tabla de posiciones: orden inverso al de eliminación, con
 * eliminaciones y tiempo de supervivencia de cada jugador.
 * @param state Estado de la partida terminada.
 * @returns Resumen de la partida.
 */
export function buildResults(state: GameState): MatchResults {
  const rows: ResultRow[] = state.players.map((player) => ({
    playerId: player.id,
    name: player.name,
    placement: player.placement ?? 1,
    eliminations: player.eliminations,
    survivalTime: player.eliminatedAt ?? state.elapsed,
  }));
  rows.sort(compareRows);
  return { winnerId: state.winnerId, isDraw: state.isDraw, duration: state.elapsed, rows };
}

/**
 * Criterio de orden de la tabla: puesto, luego más eliminaciones.
 * @param first Primera fila.
 * @param second Segunda fila.
 * @returns Negativo si first va antes.
 */
function compareRows(first: ResultRow, second: ResultRow): number {
  return first.placement - second.placement || second.eliminations - first.eliminations;
}
