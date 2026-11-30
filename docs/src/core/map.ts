/*
 * Mapa de la partida: 3000×3000 píxeles, idéntico en cada partida.
 * Las posiciones son iniciales; se pueden mover al probar.
 */

import type { GameMap, Obstacle } from './types.ts';

/**
 * Crea un obstáculo rectangular.
 * @param id Identificador del obstáculo.
 * @param x Esquina superior izquierda, eje x.
 * @param y Esquina superior izquierda, eje y.
 * @param width Ancho en píxeles.
 * @param height Alto en píxeles.
 * @returns El obstáculo.
 */
function wall(id: string, x: number, y: number, width: number, height: number): Obstacle {
  return { id, x, y, width, height };
}

/** Mapa único del juego. */
export const DEFAULT_MAP: GameMap = {
  width: 3000,
  height: 3000,
  obstacles: [
    // Edificio central con cuatro muros y entradas en los lados.
    wall('centro-norte', 1300, 1300, 400, 40),
    wall('centro-sur', 1300, 1660, 400, 40),
    wall('centro-oeste', 1300, 1340, 40, 120),
    wall('centro-este', 1660, 1540, 40, 120),
    // Coberturas repartidas por el mapa.
    wall('roca-1', 600, 600, 200, 80),
    wall('roca-2', 2200, 600, 80, 220),
    wall('roca-3', 600, 2250, 80, 200),
    wall('roca-4', 2250, 2300, 220, 80),
    wall('muro-oeste', 400, 1350, 60, 300),
    wall('muro-este', 2550, 1350, 60, 300),
    wall('muro-norte', 1350, 400, 300, 60),
    wall('muro-sur', 1350, 2550, 300, 60),
    wall('caja-1', 1000, 1000, 90, 90),
    wall('caja-2', 1950, 1000, 90, 90),
    wall('caja-3', 1000, 1950, 90, 90),
    wall('caja-4', 1950, 1950, 90, 90),
  ],
  spawnPoints: [
    { x: 200, y: 200 }, { x: 1500, y: 200 }, { x: 2800, y: 200 },
    { x: 200, y: 1500 }, { x: 2800, y: 1500 },
    { x: 200, y: 2800 }, { x: 1500, y: 2800 }, { x: 2800, y: 2800 },
    { x: 800, y: 400 }, { x: 2200, y: 400 }, { x: 400, y: 800 }, { x: 2600, y: 800 },
    { x: 400, y: 2200 }, { x: 2600, y: 2200 }, { x: 800, y: 2600 }, { x: 2200, y: 2600 },
  ],
  armorySpots: [
    { position: { x: 1500, y: 1500 }, itemId: 'rifle' },
    { position: { x: 700, y: 1500 }, itemId: 'shotgun' },
    { position: { x: 2300, y: 1500 }, itemId: 'shotgun' },
    { position: { x: 1500, y: 700 }, itemId: 'knife' },
    { position: { x: 1500, y: 2300 }, itemId: 'knife' },
    { position: { x: 2100, y: 2100 }, itemId: 'rifle' },
  ],
  supplySpots: [
    { position: { x: 900, y: 900 }, itemId: 'medkit' },
    { position: { x: 2100, y: 900 }, itemId: 'medkit' },
    { position: { x: 900, y: 2100 }, itemId: 'frag-grenade' },
    { position: { x: 2400, y: 1100 }, itemId: 'frag-grenade' },
    { position: { x: 1100, y: 1500 }, itemId: 'smoke-grenade' },
    { position: { x: 1900, y: 1500 }, itemId: 'smoke-grenade' },
  ],
};
