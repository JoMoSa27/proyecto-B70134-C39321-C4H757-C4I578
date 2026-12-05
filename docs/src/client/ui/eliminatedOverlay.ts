import mascotUrl from '../../../assets/hongoArmado.png';
import type { GameMode, GameState, Player } from '../../core/types.ts';
import { clearIdentity } from '../net/identity.ts';
import { leaveRoom } from '../net/socket.ts';
import { splitViewports } from '../rendering/camera.ts';
import { getSwitchKeyName, getWatchedPlayer } from './spectator.ts';

let overlayRoot: HTMLDivElement | null = null;
const overlayViews = new Map<string, HTMLDivElement>();

/**
 * Muestra u oculta el overlay según el estado de los jugadores locales.
 * @param state Estado de la partida (solo lectura).
 */
export function updateEliminatedOverlay(state: GameState): void {
  const main = document.querySelector<HTMLElement>('.pantalla-juego');
  const canvas = document.querySelector<HTMLCanvasElement>('#tablero');

  if (!main || !canvas) {
    return;
  }

  if (!overlayRoot || overlayRoot.parentElement !== main) {
    overlayRoot = document.createElement('div');
    overlayRoot.className = 'overlay-eliminado';
    overlayRoot.setAttribute('aria-live', 'polite');
    main.appendChild(overlayRoot);
    overlayViews.clear();
  }

  // Mantener exactamente el orden utilizado por renderFrame().
  const localPlayers = state.players.filter((player) =>
    player.controller.startsWith('local')
  );

  const canvasRect = canvas.getBoundingClientRect();
  const mainRect = main.getBoundingClientRect();

  const viewports = splitViewports(
    canvas.width,
    canvas.height,
    localPlayers.length
  );
  const activeIds = new Set<string>();

  localPlayers.forEach((player, index) => {
    const playerId = String(player.id);

    if (player.status === 'alive') {
      const existingView = overlayViews.get(playerId);

      if (existingView) {
        existingView.remove();
        overlayViews.delete(playerId);
      }

      return;
    }

    activeIds.add(playerId);

    let view = overlayViews.get(playerId);

    if (!view) {
      view = createEliminatedView(player, state.mode);
      overlayViews.set(playerId, view);
      overlayRoot?.appendChild(view);
    }

    updateCardContent(view, player);
    updateWatchLabel(view, state, player);
    showResultsWhenFinished(view, state);

    // Obtener la mitad que corresponde a este jugador.
    const viewport = viewports[index];

    if (!viewport) {
      return;
    }

    // Convertir las coordenadas del canvas a coordenadas de la página.
    const scaleX = canvasRect.width / canvas.width;
    const scaleY = canvasRect.height / canvas.height;

    view.style.left =
      `${canvasRect.left - mainRect.left + viewport.x * scaleX}px`;

    view.style.top =
      `${canvasRect.top - mainRect.top + viewport.y * scaleY}px`;

    view.style.width = `${viewport.width * scaleX}px`;
    view.style.height = `${viewport.height * scaleY}px`;
  });

  // Eliminar tarjetas de jugadores que ya no están en la lista local.
  overlayViews.forEach((view, playerId) => {
    if (!activeIds.has(playerId)) {
      view.remove();
      overlayViews.delete(playerId);
    }
  });
}

/**
 * Crea la estructura HTML de la tarjeta de eliminado.
 * @param player Jugador eliminado.
 * @param mode Modo de la partida.
 * @returns Contenedor de la vista del jugador.
 */
function createEliminatedView(player: Player, mode: GameMode): HTMLDivElement {
  const view = document.createElement('div');
  view.className = 'overlay-eliminado-vista';
  view.dataset.playerId = String(player.id);

  const card = document.createElement('section');
  card.className = 'tarjeta-eliminado';

  const mascot = document.createElement('img');
  mascot.src = mascotUrl;
  mascot.alt = 'Mascota del juego, un hongo soldado, derrotado';
  mascot.className = 'mascota';
  mascot.width = 120;
  mascot.height = 120;

  const title = document.createElement('h2');
  title.textContent = 'Has sido eliminado';

  const placement = document.createElement('p');
  placement.className = 'dato';
  placement.dataset.dato = 'puesto';

  const eliminations = document.createElement('p');
  eliminations.className = 'dato';
  eliminations.dataset.dato = 'eliminaciones';

  const message = document.createElement('p');
  message.className = 'aviso';
  message.textContent = 'Ahora estás en modo espectador.';

  // Esconde la tarjeta para que se vea la partida.
  const watchButton = document.createElement('button');
  watchButton.type = 'button';
  watchButton.className = 'boton boton-principal';
  watchButton.textContent = 'Ver el resto de la partida';
  watchButton.addEventListener('click', () => {
    view.classList.add('viendo-partida');
    watchButton.blur();
  });

  const watchLabel = document.createElement('p');
  watchLabel.className = 'observando-jugador';

  const resultsLink = createActionLink(
    'Ver resultados',
    'resultados.html',
    'boton'
  );

  // Los resultados solo existen cuando termina la partida.
  const resultsAction = createActionParagraph(resultsLink);
  resultsAction.dataset.accion = 'resultados';
  resultsAction.hidden = true;

  const exitLink = createActionLink(
    'Salir',
    'index.html',
    'boton boton-salir'
  );
  if (mode === 'online') {
    exitLink.addEventListener('click', (event) => {
      event.preventDefault();
      void leaveMatch();
    });
  }

  card.append(
    mascot,
    title,
    placement,
    eliminations,
    message,
    createActionParagraph(watchButton),
    resultsAction,
    createActionParagraph(exitLink)
  );

  view.append(card, watchLabel);

  updateCardContent(view, player);

  return view;
}

/**
 * Crea un enlace de acción para la tarjeta.
 * @param text Texto visible del enlace.
 * @param href Destino del enlace.
 * @param className Clases CSS del enlace.
 * @returns Enlace creado.
 */
function createActionLink(
  text: string,
  href: string,
  className: string
): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = href;
  link.className = className;
  link.textContent = text;
  return link;
}

/**
 * Coloca un enlace dentro de un párrafo de acción.
 * @param link Enlace que se desea insertar.
 * @returns Párrafo que contiene el enlace.
 */
function createActionParagraph(link: HTMLElement): HTMLParagraphElement {
  const paragraph = document.createElement('p');
  paragraph.className = 'accion';
  paragraph.appendChild(link);
  return paragraph;
}

/**
 * Saca al jugador de la sala y lo lleva al inicio.
 */
async function leaveMatch(): Promise<void> {
  try {
    await leaveRoom();
  } catch {
    // Si el servidor no responde, igual se sale.
  }
  clearIdentity();
  window.location.assign('index.html');
}

/**
 * Muestra el botón de resultados cuando la partida ya terminó.
 * @param view Contenedor de la vista del jugador.
 * @param state Estado de la partida.
 */
function showResultsWhenFinished(view: HTMLDivElement, state: GameState): void {
  const resultsAction = view.querySelector<HTMLElement>('[data-accion="resultados"]');
  if (resultsAction) {
    resultsAction.hidden = state.status !== 'finished';
  }
}

/**
 * Dice a quién se está mirando y con qué tecla se cambia.
 * @param view Contenedor de la vista del jugador.
 * @param state Estado de la partida.
 * @param player Jugador eliminado.
 */
function updateWatchLabel(view: HTMLDivElement, state: GameState, player: Player): void {
  const label = view.querySelector<HTMLParagraphElement>('.observando-jugador');
  const watched = getWatchedPlayer(state, player);
  if (!label) {
    return;
  }
  const text = watched
    ? `Observando a: ${watched.name} (${getSwitchKeyName(player)} para cambiar)`
    : 'No queda nadie para observar';
  if (label.textContent !== text) {
    label.textContent = text;
  }
}

/**
 * Actualiza los datos visibles de la tarjeta.
 * @param view Contenedor de la vista del jugador.
 * @param player Jugador eliminado.
 */
function updateCardContent(view: HTMLDivElement, player: Player): void {
  const placement = view.querySelector<HTMLElement>('[data-dato="puesto"]');
  const eliminations = view.querySelector<HTMLElement>(
    '[data-dato="eliminaciones"]'
  );

  if (!placement || !eliminations) {
    return;
  }

  const positionText = player.placement === null
    ? '—'
    : `${player.placement}.º`;

  placement.textContent = `Puesto actual: ${positionText}`;
  eliminations.textContent = `Eliminaciones: ${player.eliminations}`;
}