/*
 * Contrato de las fuentes de entrada. El motor no sabe si una intención
 * viene del teclado, de la red (Entrega 06) o de un bot: solo pide un
 * PlayerInput por jugador en cada tick.
 */

import type { PlayerId, PlayerInput, PlayerInputs } from '../../core/types.ts';

/** Algo que produce la intención de un jugador en cada tick. */
export interface InputSource {
  readonly playerId: PlayerId;
  /**
   * Devuelve la intención actual. Las acciones de un solo toque (selectSlot,
   * drop) se entregan una vez y se reinician al leerlas.
   */
  read(): PlayerInput;
  /** Quita los listeners que haya registrado. */
  dispose(): void;
}

/**
 * Crea una intención vacía: quieto, sin disparar, sin cambiar de ranura.
 * @returns Intención nueva sin acciones.
 */
export function createIdleInput(): PlayerInput {
  return { moveX: 0, moveY: 0, aimAngle: null, use: false, selectSlot: null, drop: false, reload: false };
}

/**
 * Lee todas las fuentes y arma el mapa de entradas del tick.
 * @param sources Fuentes de entrada de los jugadores.
 * @returns Entrada de cada jugador indexada por su id.
 */
export function readInputs(sources: readonly InputSource[]): PlayerInputs {
  return new Map(sources.map((source) => [source.playerId, source.read()]));
}
