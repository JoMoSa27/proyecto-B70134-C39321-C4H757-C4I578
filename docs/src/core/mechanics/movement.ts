/*
 * Movimiento de los jugadores (Regla 1).
 *
 * Escribe: player.x, player.y, player.velocityX, player.velocityY,
 * player.aimAngle.
 * Mientras se mantiene una dirección, el jugador va a PLAYER_SPEED constante
 * (también en diagonal). Para que se sienta fluido, llega a esa velocidad y
 * frena en PLAYER_ACCELERATION_TIME, y el apuntado gira a PLAYER_TURN_SPEED
 * en vez de saltar. Nadie atraviesa obstáculos ni sale del mapa; al chocar,
 * la velocidad en ese eje vuelve a 0. Los eliminados no se mueven.
 */

import { PLAYER_ACCELERATION_TIME, PLAYER_RADIUS, PLAYER_SPEED, PLAYER_TURN_SPEED } from '../config.ts';
import { rotateTowards } from '../geometry.ts';
import { isAlive } from '../queries.ts';
import type { GameState, Player, PlayerInput, PlayerInputs, Point } from '../types.ts';
import { resolveMovement } from './collisions.ts';

/** Cambio máximo de velocidad por segundo. */
const ACCELERATION = PLAYER_SPEED / PLAYER_ACCELERATION_TIME;

/**
 * Mueve a cada jugador vivo según su entrada del tick.
 * @param state Estado de la partida.
 * @param inputs Entrada de cada jugador en este tick.
 * @param dt Duración del tick en segundos.
 */
export function updateMovement(state: GameState, inputs: PlayerInputs, dt: number): void {
  for (const player of state.players) {
    if (!isAlive(player)) {
      continue;
    }
    const input = inputs.get(player.id) ?? null;
    if (input) {
      turnAim(player, input, dt);
    }
    movePlayer(state, player, input, dt);
  }
}

/**
 * Gira el apuntado hacia el ángulo pedido, sin saltos.
 * @param player Jugador que apunta.
 * @param input Su entrada del tick.
 * @param dt Duración del tick en segundos.
 */
function turnAim(player: Player, input: PlayerInput, dt: number): void {
  if (input.aimAngle !== null) {
    player.aimAngle = rotateTowards(player.aimAngle, input.aimAngle, PLAYER_TURN_SPEED * dt);
  }
}

/**
 * Acelera hacia la dirección pedida y mueve al jugador sin atravesar nada.
 * Sin entrada en este tick, el jugador frena.
 * @param state Estado de la partida.
 * @param player Jugador a mover.
 * @param input Su entrada del tick, o null si no llegó.
 * @param dt Duración del tick en segundos.
 */
function movePlayer(state: GameState, player: Player, input: PlayerInput | null, dt: number): void {
  const desired = getDesiredVelocity(input);
  const velocity = approach({ x: player.velocityX, y: player.velocityY }, desired, ACCELERATION * dt);
  const target = { x: player.x + velocity.x * dt, y: player.y + velocity.y * dt };
  const reached = resolveMovement(state.map, player, target, PLAYER_RADIUS);
  player.velocityX = isSame(reached.x, target.x) ? velocity.x : 0;
  player.velocityY = isSame(reached.y, target.y) ? velocity.y : 0;
  player.x = reached.x;
  player.y = reached.y;
}

/**
 * Compara dos coordenadas con margen para el error de punto flotante.
 * @param first Primera coordenada.
 * @param second Segunda coordenada.
 * @returns Verdadero si son prácticamente iguales.
 */
function isSame(first: number, second: number): boolean {
  return Math.abs(first - second) < 1e-6;
}

/**
 * Velocidad a la que quiere ir el jugador: PLAYER_SPEED en la dirección
 * pedida, con la diagonal normalizada para no ir más rápido.
 * @param input Entrada del jugador, o null si no llegó.
 * @returns Velocidad deseada en píxeles por segundo.
 */
function getDesiredVelocity(input: PlayerInput | null): Point {
  const length = input ? Math.hypot(input.moveX, input.moveY) : 0;
  if (!input || length === 0) {
    return { x: 0, y: 0 };
  }
  return { x: (input.moveX / length) * PLAYER_SPEED, y: (input.moveY / length) * PLAYER_SPEED };
}

/**
 * Acerca una velocidad a otra sin cambiar más de maxChange.
 * @param current Velocidad actual.
 * @param target Velocidad deseada.
 * @param maxChange Cambio máximo permitido en este tick.
 * @returns Velocidad nueva.
 */
function approach(current: Point, target: Point, maxChange: number): Point {
  const deltaX = target.x - current.x;
  const deltaY = target.y - current.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= maxChange) {
    return { ...target };
  }
  return { x: current.x + (deltaX / length) * maxChange, y: current.y + (deltaY / length) * maxChange };
}
