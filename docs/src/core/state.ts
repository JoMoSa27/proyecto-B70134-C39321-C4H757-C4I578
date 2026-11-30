/*
 * Creación del estado inicial y arranque de la partida.
 */

import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_MAX_HEALTH } from './config.ts';
import { emitEvent } from './events.ts';
import { createSlot } from './items.ts';
import { DEFAULT_MAP } from './map.ts';
import { createZone } from './mechanics/safeZone.ts';
import type {
  EntityId,
  GameMap,
  GameState,
  Inventory,
  ItemId,
  MatchSetup,
  ParticipantSetup,
  PickupPoint,
  Player,
  Point,
} from './types.ts';

/** Generador de números entre 0 y 1; se inyecta para poder probar con valores fijos. */
export type RandomSource = () => number;

/**
 * Crea el estado de una partida nueva, en espera de comenzar.
 * @param setup Participantes configurados en el lobby.
 * @param random Generador para elegir los puntos de aparición.
 * @param map Mapa de la partida.
 * @returns Estado inicial con status 'waiting'.
 */
export function createInitialState(
  setup: MatchSetup,
  random: RandomSource = Math.random,
  map: GameMap = DEFAULT_MAP,
): GameState {
  validateSetup(setup, map);
  const spawns = shuffle(map.spawnPoints, random);
  const players = setup.participants.map((participant, index) =>
    createPlayer(`jugador-${index + 1}`, participant, spawns[index]),
  );

  return {
    mode: setup.mode,
    status: 'waiting',
    tick: 0,
    elapsed: 0,
    map,
    players,
    projectiles: [],
    grenades: [],
    smokeClouds: [],
    armories: createPickupPoints('armeria', map.armorySpots),
    supplies: createPickupPoints('suministro', map.supplySpots),
    groundItems: [],
    zone: createZone(players.length),
    hunterId: null,
    events: [],
    winnerId: null,
    isDraw: false,
    results: null,
    nextEntityId: 1,
  };
}

/**
 * Pasa la partida de 'waiting' a 'running'.
 * @param state Estado de la partida.
 */
export function startMatch(state: GameState): void {
  if (state.status !== 'waiting') {
    return;
  }
  state.status = 'running';
  emitEvent(state, { type: 'match-started' });
}

/**
 * Genera un identificador único para una entidad nueva.
 * @param state Estado de la partida (guarda el contador).
 * @param prefix Prefijo legible, por ejemplo 'proyectil'.
 * @returns Identificador como 'proyectil-12'.
 */
export function createEntityId(state: GameState, prefix: string): EntityId {
  const id = `${prefix}-${state.nextEntityId}`;
  state.nextEntityId += 1;
  return id;
}

/**
 * Revisa que la configuración permita jugar. La práctica es de un jugador;
 * los demás modos necesitan al menos MIN_PLAYERS.
 * @param setup Configuración del lobby.
 * @param map Mapa con sus puntos de aparición.
 */
function validateSetup(setup: MatchSetup, map: GameMap): void {
  const count = setup.participants.length;
  const minimum = setup.mode === 'practice' ? 1 : MIN_PLAYERS;
  if (count < minimum || count > MAX_PLAYERS || count > map.spawnPoints.length) {
    throw new Error(`Esta partida necesita entre ${minimum} y ${MAX_PLAYERS} jugadores; llegaron ${count}.`);
  }
}

/**
 * Crea un jugador en su punto de aparición con el equipo inicial.
 * @param id Identificador del jugador.
 * @param participant Nombre y controlador elegidos en el lobby.
 * @param spawn Punto de aparición.
 * @returns Jugador vivo con vida completa.
 */
function createPlayer(id: string, participant: ParticipantSetup, spawn: Point): Player {
  return {
    id,
    name: participant.name,
    controller: participant.controller,
    x: spawn.x,
    y: spawn.y,
    velocityX: 0,
    velocityY: 0,
    aimAngle: 0,
    health: PLAYER_MAX_HEALTH,
    inventory: createStartingInventory(),
    activeSlot: 0,
    useCooldown: 0,
    reloadTimeLeft: 0,
    status: 'alive',
    eliminations: 0,
    eliminatedAt: null,
    eliminatedBy: null,
    placement: null,
  };
}

/**
 * Equipo inicial, idéntico para todos (Regla 6): solo la pistola.
 * @returns Inventario con la pistola en la primera ranura.
 */
function createStartingInventory(): Inventory {
  return [createSlot('pistol'), null, null, null];
}

/**
 * Crea los puntos de recogida disponibles al inicio.
 * @param prefix Prefijo del identificador ('armeria' o 'suministro').
 * @param spots Posición y objeto de cada punto.
 * @returns Puntos de recogida disponibles.
 */
function createPickupPoints(prefix: string, spots: { position: Point; itemId: ItemId }[]): PickupPoint[] {
  return spots.map((spot, index) => ({
    id: `${prefix}-${index + 1}`,
    position: { ...spot.position },
    itemId: spot.itemId,
    available: true,
    respawnTimeLeft: 0,
  }));
}

/**
 * Devuelve una copia mezclada de una lista (Fisher-Yates).
 * @param items Lista original; no se modifica.
 * @param random Generador de números entre 0 y 1.
 * @returns Lista nueva en orden aleatorio.
 */
function shuffle<T>(items: readonly T[], random: RandomSource): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
