/*
 * Marca del cazador (Regla 7).
 * Responsable: Jean. Se porta su hunterMark.js de la rama
 * jean/special-mechanics. Guía paso a paso en ARQUITECTURA.md.
 *
 * El jugador vivo con más eliminaciones lleva la marca. Pasa a otro en
 * cuanto alguien iguale o supere su cantidad. Nadie la lleva mientras no
 * haya eliminaciones.
 *
 * Puede escribir: state.hunterId.
 * Emite: 'hunter-changed' solo cuando cambia.
 */

import { emitEvent } from '../events.ts';
import { findPlayer, isAlive } from '../queries.ts';
import type { GameState, Player } from '../types.ts';

/**
 * Reasigna la marca del cazador si corresponde.
 * @param state Estado de la partida.
 */
export function updateHunterMark(state: GameState): void {
  const hunter = getHunter(state);
  const next = hunter && isAlive(hunter)
    ? findChallenger(state, hunter) ?? hunter
    : findTopKiller(state.players);

  const nextId = next ? next.id : null;
  if (nextId !== state.hunterId) {
    state.hunterId = nextId;
    emitEvent(state, { type: 'hunter-changed', hunterId: nextId });
  }
}

/**
 * Busca al jugador que lleva la marca.
 * @param state Estado de la partida.
 * @returns El cazador, o null si nadie la tiene.
 */
export function getHunter(state: GameState): Player | null {
  return state.hunterId === null ? null : findPlayer(state, state.hunterId) ?? null;
}

/**
 * Busca al jugador vivo con más eliminaciones.
 * @param players Jugadores de la partida.
 * @returns El que más lleva, o null si nadie tiene; en un empate, el primero.
 */
export function findTopKiller(players: Player[]): Player | null {
  let top: Player | null = null;
  for (const player of players) {
    if (isAlive(player) && player.eliminations > 0 && (!top || player.eliminations > top.eliminations)) {
      top = player;
    }
  }
  return top;
}

/**
 * Busca a alguien que acaba de alcanzar o pasar al cazador.
 * @param state Estado de la partida.
 * @param hunter Jugador que lleva la marca.
 * @returns Quien le quita la marca, o null si nadie.
 */
function findChallenger(state: GameState, hunter: Player): Player | null {
  let challenger: Player | null = null;
  for (const killer of getKillersThisTick(state)) {
    // Basta con igualar al cazador, pero solo en el momento en que lo alcanza.
    if (killer !== hunter && isAlive(killer) && killer.eliminations >= hunter.eliminations
      && (!challenger || killer.eliminations > challenger.eliminations)) {
      challenger = killer;
    }
  }
  return challenger;
}

/**
 * Jugadores que eliminaron a alguien en este tick.
 * @param state Estado de la partida.
 * @returns Los que sumaron una eliminación ahora.
 */
function getKillersThisTick(state: GameState): Player[] {
  const killers: Player[] = [];
  for (const event of state.events) {
    const killer = event.type === 'elimination' && event.killerId ? findPlayer(state, event.killerId) : undefined;
    if (killer && !killers.includes(killer)) {
      killers.push(killer);
    }
  }
  return killers;
}
