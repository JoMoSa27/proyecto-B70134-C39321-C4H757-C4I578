/*
 * Mapa de la partida: 4500×4500 píxeles, idéntico en cada partida. Es el
 * mapa original de 3000×3000 escalado ×1,5; los edificios se agregan encima.
 */

import { createBuildingWalls } from './buildings.ts';
import type { Building, GameMap, Obstacle } from './types.ts';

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

/**
 * Edificios con interior. Sus muros se agregan a los obstáculos del mapa.
 * El primero es de prueba, para que todo el equipo trabaje sobre los mismos
 * datos; Jean define el resto (ver ARQUITECTURA.md).
 */
const BUILDINGS: Building[] = [
  {
    id: 'edificio-prueba',
    bounds: { x: 600, y: 2700, width: 600, height: 450 },
    wallThickness: 24,
    doors: [
      { side: 'east', offset: 180, width: 90 },
      { side: 'north', offset: 250, width: 90 },
    ],
  },
];

/** Mapa único del juego. */
export const DEFAULT_MAP: GameMap = {
  width: 4500,
  height: 4500,
  obstacles: [
    // Edificio central con cuatro muros y entradas en los lados.
    wall('centro-norte', 1950, 1950, 600, 60),
    wall('centro-sur', 1950, 2490, 600, 60),
    wall('centro-oeste', 1950, 2010, 60, 180),
    wall('centro-este', 2490, 2310, 60, 180),
    // Coberturas repartidas por el mapa.
    wall('roca-1', 900, 900, 300, 120),
    wall('roca-2', 3300, 900, 120, 330),
    wall('roca-3', 900, 3375, 120, 300),
    wall('roca-4', 3375, 3450, 330, 120),
    wall('muro-oeste', 600, 2025, 90, 450),
    wall('muro-este', 3825, 2025, 90, 450),
    wall('muro-norte', 2025, 600, 450, 90),
    wall('muro-sur', 2025, 3825, 450, 90),
    wall('caja-1', 1500, 1500, 135, 135),
    wall('caja-2', 2925, 1500, 135, 135),
    wall('caja-3', 1500, 2925, 135, 135),
    wall('caja-4', 2925, 2925, 135, 135),
    ...BUILDINGS.flatMap(createBuildingWalls),
  ],
  spawnPoints: [
    { x: 300, y: 300 }, { x: 2250, y: 300 }, { x: 4200, y: 300 },
    { x: 300, y: 2250 }, { x: 4200, y: 2250 },
    { x: 300, y: 4200 }, { x: 2250, y: 4200 }, { x: 4200, y: 4200 },
    { x: 1200, y: 600 }, { x: 3300, y: 600 }, { x: 600, y: 1200 }, { x: 3900, y: 1200 },
    { x: 600, y: 3300 }, { x: 3900, y: 3300 }, { x: 1200, y: 3900 }, { x: 3300, y: 3900 },
  ],
  armorySpots: [
    { position: { x: 2250, y: 2250 }, itemId: 'rifle' },
    { position: { x: 1050, y: 2250 }, itemId: 'shotgun' },
    { position: { x: 3450, y: 2250 }, itemId: 'shotgun' },
    { position: { x: 2250, y: 1050 }, itemId: 'knife' },
    { position: { x: 2250, y: 3450 }, itemId: 'knife' },
    { position: { x: 3150, y: 3150 }, itemId: 'rifle' },
  ],
  buildings: BUILDINGS,
  supplySpots: [
    { position: { x: 1350, y: 1350 }, itemId: 'medkit' },
    { position: { x: 3150, y: 1350 }, itemId: 'medkit' },
    { position: { x: 1350, y: 3150 }, itemId: 'frag-grenade' },
    { position: { x: 3600, y: 1650 }, itemId: 'frag-grenade' },
    { position: { x: 1650, y: 2250 }, itemId: 'smoke-grenade' },
    { position: { x: 2850, y: 2250 }, itemId: 'smoke-grenade' },
  ],
};
