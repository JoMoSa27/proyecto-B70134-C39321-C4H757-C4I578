/*
 * Modo espectador: Cuando un jugador cae, su cámara sigue a alguien que
 * todavía está vivo. Con la tecla de cambiar ranura pasa al siguiente.
 */

import type { ControllerId, GameState, Player, PlayerId, Point } from '../../core/types.ts';
import { KEYS_BY_CONTROLLER } from '../input/keyboard.ts';

/** A quién está mirando cada jugador eliminado. */
const watching = new Map<PlayerId, PlayerId>();

/** Jugadores que pidieron pasar al siguiente. */
const switchRequests = new Set<ControllerId>();

/**
 * Escucha la tecla para cambiar de jugador observado.
 * @param target Ventana donde escuchar las teclas.
 */
export function listenSpectatorKeys(target: Window): void {
  target.addEventListener('keydown', (event) => {
    for (const [controller, keys] of Object.entries(KEYS_BY_CONTROLLER)) {
      if (keys?.nextSlot === event.code && !event.repeat) {
        switchRequests.add(controller as ControllerId);
      }
    }
  });
}

/**
 * Dice hacia dónde mira la cámara de un jugador.
 * @param state Estado de la partida.
 * @param viewer Dueño de la vista.
 * @returns El jugador mismo si está vivo, o a quien observa.
 */
export function getCameraTarget(state: GameState, viewer: Player): Point {
  return getWatchedPlayer(state, viewer) ?? viewer;
}

/**
 * Busca a quién observa un jugador eliminado.
 * @param state Estado de la partida.
 * @param viewer Dueño de la vista.
 * @returns El jugador observado, o null si el dueño sigue vivo o no queda nadie.
 */
export function getWatchedPlayer(state: GameState, viewer: Player): Player | null {
  if (viewer.status === 'alive') {
    watching.delete(viewer.id);
    return null;
  }
  const alive = state.players.filter((player) => player.status === 'alive');
  if (alive.length === 0) {
    return null;
  }

  let index = alive.findIndex((player) => player.id === watching.get(viewer.id));
  if (index === -1) {
    // Al principio se mira a quien lo eliminó, si sigue vivo.
    const killer = alive.findIndex((player) => player.id === findKillerId(state, viewer));
    index = Math.max(0, killer);
  }
  if (switchRequests.delete(viewer.controller)) {
    index = (index + 1) % alive.length;
  }

  const watched = alive[index];
  watching.set(viewer.id, watched.id);
  return watched;
}

/**
 * Nombre de la tecla para cambiar de jugador, para mostrarla en pantalla.
 * @param viewer Dueño de la vista.
 * @returns El nombre de la tecla.
 */
export function getSwitchKeyName(viewer: Player): string {
  return viewer.controller === 'local-2' ? 'Shift derecho' : 'Q';
}

/**
 * Busca quién eliminó al jugador en los eventos de este cuadro.
 * @param state Estado de la partida.
 * @param viewer Jugador eliminado.
 * @returns El id de quien lo eliminó, o null.
 */
function findKillerId(state: GameState, viewer: Player): PlayerId | null {
  const event = state.events.find((current) => current.type === 'elimination' && current.targetId === viewer.id);
  return event?.type === 'elimination' ? event.killerId : null;
}
