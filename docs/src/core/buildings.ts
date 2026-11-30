/*
 * Edificios con interior.
 *
 * Un edificio es un rectángulo con muros de grosor fijo y huecos de puerta.
 * Sus muros se agregan a map.obstacles, así el movimiento, los proyectiles y
 * las granadas los respetan sin cambios. El techo es solo visual: el dibujo
 * lo muestra para quien está afuera y lo quita para quien está adentro.
 *
 * Responsable de muros y puertas (createBuildingWalls): Jean.
 * Guía paso a paso en ARQUITECTURA.md.
 */

import type { Building, GameMap, Obstacle, Point } from './types.ts';

/**
 * Convierte un edificio en los rectángulos de sus muros, dejando libres los
 * huecos de las puertas.
 * @param _building Edificio a convertir.
 * @returns Muros como obstáculos del mapa.
 */
export function createBuildingWalls(_building: Building): Obstacle[] {
  // TODO(Jean): ver "Jean: estructura y ubicación" (sección 6) en ARQUITECTURA.md.
  return [];
}

/**
 * Busca el edificio dentro del cual está un punto.
 * @param map Mapa de la partida.
 * @param point Punto a revisar (por ejemplo, un jugador).
 * @returns El edificio, o null si el punto está afuera.
 */
export function findBuildingAt(map: GameMap, point: Point): Building | null {
  return map.buildings.find(({ bounds }) => point.x >= bounds.x
    && point.x <= bounds.x + bounds.width
    && point.y >= bounds.y
    && point.y <= bounds.y + bounds.height) ?? null;
}
