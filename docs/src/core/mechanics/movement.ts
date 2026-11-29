/*
 * Movimiento de los jugadores (Regla 1).
 *
 * Escribe: player.x, player.y, player.aimAngle.
 * La velocidad es constante, también en diagonal, y nadie atraviesa
 * obstáculos ni sale del mapa. Los eliminados no se mueven.
 */

import { PLAYER_RADIUS, PLAYER_SPEED } from '../config.ts';
import { isAlive } from '../queries.ts';
import type { GameState, Player, PlayerInput, PlayerInputs } from '../types.ts';
import { resolveMovement } from './collisions.ts';

/**
 * Mueve a cada jugador vivo según su entrada del tick.
 * @param state Estado de la partida.
 * @param inputs Entrada de cada jugador en este tick.
 * @param dt Duración del tick en segundos.
 */
export function updateMovement(state: GameState, inputs: PlayerInputs, dt: number): void {
  for (const player of state.players) {
    const input = inputs.get(player.id);
    if (input && isAlive(player)) {
      movePlayer(state, player, input, dt);
    }
  }
}

/**
 * Aplica la dirección y el apuntado de un jugador.
 * @param state Estado de la partida.
 * @param player Jugador a mover.
 * @param input Su entrada del tick.
 * @param dt Duración del tick en segundos.
 */
function movePlayer(state: GameState, player: Player, input: PlayerInput, dt: number): void {
  if (input.aimAngle !== null) {
    player.aimAngle = input.aimAngle;
  }
  const length = Math.hypot(input.moveX, input.moveY);
  if (length === 0) {
    return;
  }
  const distance = PLAYER_SPEED * dt;
  const target = {
    x: player.x + (input.moveX / length) * distance,
    y: player.y + (input.moveY / length) * distance,
  };
  const reached = resolveMovement(state.map, player, target, PLAYER_RADIUS);
  player.x = reached.x;
  player.y = reached.y;
}
