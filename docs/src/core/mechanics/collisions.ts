/*
 * Colisiones con el escenario (Regla 1).
 *
 * Las usan el movimiento, los proyectiles y las granadas. Un círculo está
 * bloqueado si toca un obstáculo o se sale del mapa.
 */

import { circleIntersectsRect } from '../geometry.ts';
import type { GameMap, Point } from '../types.ts';

/** Pasos de búsqueda binaria para encontrar el punto de contacto. */
const CONTACT_SEARCH_STEPS = 8;

/**
 * Indica si un círculo en esa posición choca con un obstáculo o se sale
 * del mapa.
 * @param map Mapa de la partida.
 * @param center Centro del círculo.
 * @param radius Radio del círculo (0 para un punto).
 * @returns Verdadero si la posición no es válida.
 */
export function isBlocked(map: GameMap, center: Point, radius: number): boolean {
  return isOutsideMap(map, center, radius)
    || map.obstacles.some((obstacle) => circleIntersectsRect(center, radius, obstacle));
}

/**
 * Indica si un círculo se sale, aunque sea en parte, de los límites del mapa.
 * @param map Mapa de la partida.
 * @param center Centro del círculo.
 * @param radius Radio del círculo.
 * @returns Verdadero si alguna parte queda fuera.
 */
function isOutsideMap(map: GameMap, center: Point, radius: number): boolean {
  return center.x - radius < 0 || center.y - radius < 0
    || center.x + radius > map.width || center.y + radius > map.height;
}

/**
 * Calcula hasta dónde puede llegar un círculo que intenta ir de from a to.
 * Se mueve primero en x y luego en y, así se desliza por las paredes en
 * lugar de quedarse pegado; en cada eje se detiene en el punto de contacto.
 * @param map Mapa de la partida.
 * @param from Posición actual (válida).
 * @param to Posición deseada.
 * @param radius Radio del círculo.
 * @returns Posición final válida.
 */
export function resolveMovement(map: GameMap, from: Point, to: Point, radius: number): Point {
  const afterX = moveUntilContact(map, from, { x: to.x - from.x, y: 0 }, radius);
  return moveUntilContact(map, afterX, { x: 0, y: to.y - from.y }, radius);
}

/**
 * Avanza un círculo en línea recta lo más lejos posible sin chocar.
 * @param map Mapa de la partida.
 * @param start Posición inicial (válida).
 * @param delta Desplazamiento deseado.
 * @param radius Radio del círculo.
 * @returns Posición alcanzada.
 */
function moveUntilContact(map: GameMap, start: Point, delta: Point, radius: number): Point {
  const pointAt = (fraction: number): Point => ({ x: start.x + delta.x * fraction, y: start.y + delta.y * fraction });
  if (!isBlocked(map, pointAt(1), radius)) {
    return pointAt(1);
  }
  let free = 0;
  let blocked = 1;
  for (let attempt = 0; attempt < CONTACT_SEARCH_STEPS; attempt += 1) {
    const middle = (free + blocked) / 2;
    if (isBlocked(map, pointAt(middle), radius)) {
      blocked = middle;
    } else {
      free = middle;
    }
  }
  return pointAt(free);
}
