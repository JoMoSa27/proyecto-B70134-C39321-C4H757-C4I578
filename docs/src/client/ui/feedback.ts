/*
 * Realimentación al jugador: mensajes, sonidos y animaciones, y el feed de
 * eliminaciones. Responsable: Jordan.
 *
 * Se alimenta solo de los GameEvent del tick (daño, eliminación, recogida,
 * inventario lleno, sin munición, zona anunciada, cambio de cazador…). No
 * cambia las reglas ni el estado.
 */

import type { GameEvent, GameState } from '../../core/types.ts';

/**
 * Muestra las últimas cinco eliminaciones en el feed.
 * @param events Eventos ocurridos desde el último cuadro.
 * @param state Estado de la partida (para consultar los nombres).
 */
export function handleGameEvents(events: readonly GameEvent[], state: GameState): void {
  const feed = document.querySelector<HTMLUListElement>('.feed-eliminaciones');
  if (!feed) {
    return;
  }

  for (const event of events) {
    // Solo nos interesan los eventos de eliminación.
    if (event.type !== 'elimination') {
      continue;
    }

    const eliminated = state.players.find(
      player => player.id === event.targetId
    );
    if (!eliminated) {
      continue;
    }

    let message: string;

    // Si tiene asesino, mostrar quién lo eliminó.
    if (event.killerId !== null) {
      const killer = state.players.find(
        player => player.id === event.killerId
      );
      if (!killer) {
        continue;
      }
      message = `${killer.name} eliminó a ${eliminated.name}`;
    } else {
      // Si no tiene asesino, murió por la zona.
      message = `${eliminated.name} cayó en la zona`;
    }

    const listItem = document.createElement('li');
    listItem.textContent = message;
    feed.prepend(listItem);

    // Conservar únicamente las últimas cinco eliminaciones.
    while (feed.children.length > 5) {
      feed.removeChild(feed.lastElementChild!);
    }
  }
}
