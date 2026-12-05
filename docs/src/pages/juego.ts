/*
 * Punto de entrada de juego.html: arma la partida local y une el motor con
 * la entrada, el dibujo y la realimentación.
 */

import { createInitialState, startMatch } from '../core/state.ts';
import type { GameEvent, GameState, MatchResults, Player } from '../core/types.ts';
import { onDocumentReady, requireElement } from '../client/dom.ts';
import { createGameLoop } from '../client/gameLoop.ts';
import { readInputs, type InputSource } from '../client/input/inputSource.ts';
import { createKeyboardInput, KEYS_BY_CONTROLLER } from '../client/input/keyboard.ts';
import { createHud, type HudRenderer } from '../client/rendering/hud.ts';
import { createEffectsLayer, type EffectsLayer } from '../client/rendering/effects.ts';
import { drawViewMinimap } from '../client/rendering/minimap.ts';
import { renderFrame, type RenderLayers } from '../client/rendering/renderer.ts';
import { updateEliminatedOverlay } from '../client/ui/eliminatedOverlay.ts';
import { handleGameEvents } from '../client/ui/feedback.ts';
import { getCameraTarget, listenSpectatorKeys } from '../client/ui/spectator.ts';
import { startOnlineGame } from '../client/network/onlineClient.ts';
import { loadMatchSetup, loadOnlineRoom, saveMatchResults } from '../client/session.ts';

/** Milisegundos que se ve el final de la partida antes de ir a resultados. */
const RESULTS_DELAY_MS = 3000;

/** Arranca la partida (local u online) en la página del tablero. */
function startGamePage(): void {
  const board = requireElement('#tablero', HTMLCanvasElement).getContext('2d');
  if (!board) {
    throw new Error('El navegador no permite dibujar en el canvas.');
  }
  const setup = loadMatchSetup();
  const effects = createEffectsLayer();
  const view: GameView = {
    board,
    renderHud: createHud(document),
    effects,
    layers: { world: [effects.draw], screen: [drawViewMinimap], cameraTarget: getCameraTarget },
  };
  listenSpectatorKeys(window);
  if (setup.mode === 'online') {
    startOnlineGame({
      name: setup.participants[0]?.name ?? 'Jugador',
      roomId: loadOnlineRoom(),
      render: (current, events) => renderAll(view, current, events),
      onFinished: endOnlineGame,
    });
    return;
  }
  const state = createInitialState(setup);
  const sources = createLocalInputSources(state.players);
  const loop = createGameLoop({
    state,
    readInputs: () => readInputs(sources),
    render: (current, events) => renderAll(view, current, events),
    onFinished: (finished) => endGame(finished, sources),
  });
  startMatch(state);
  loop.start();
}

/**
 * Crea una fuente de teclado para cada jugador local.
 * @param players Jugadores de la partida.
 * @returns Fuentes de entrada de los jugadores locales.
 */
function createLocalInputSources(players: readonly Player[]): InputSource[] {
  const sources: InputSource[] = [];
  for (const player of players) {
    const bindings = KEYS_BY_CONTROLLER[player.controller];
    if (bindings) {
      sources.push(createKeyboardInput(window, player.id, bindings));
    }
  }
  return sources;
}

/** Superficies y capas donde se dibuja la partida. */
interface GameView {
  board: CanvasRenderingContext2D;
  renderHud: HudRenderer;
  /** Efectos visuales de las armas (fogonazos, cortes, recargas). */
  effects: EffectsLayer;
  /** Capas extra que el renderer dibuja en cada vista. */
  layers: RenderLayers;
}

/**
 * Dibuja todo lo que se deriva del estado en un cuadro.
 * @param view Canvas y HUD de la página.
 * @param state Estado de la partida.
 * @param events Eventos desde el cuadro anterior.
 */
function renderAll(view: GameView, state: GameState, events: readonly GameEvent[]): void {
  view.effects.handleEvents(events, state);
  renderFrame(view.board, state, view.layers);
  view.renderHud(state);
  handleGameEvents(events, state);
  updateEliminatedOverlay(state);
}

/**
 * Guarda los resultados y pasa a resultados.html tras una pausa.
 * @param state Estado de la partida terminada.
 * @param sources Fuentes de entrada a liberar.
 */
function endGame(state: GameState, sources: readonly InputSource[]): void {
  sources.forEach((source) => source.dispose());
  if (state.results) {
    saveMatchResults(state.results);
  }
  window.setTimeout(() => window.location.assign('resultados.html'), RESULTS_DELAY_MS);
}

/**
 * Guarda los resultados de una partida online y pasa a resultados.html tras una pausa.
 * @param results Tabla final que envió el servidor.
 * @param ownPlayerId Jugador de esta ventana, para mostrar victoria o derrota.
 */
function endOnlineGame(results: MatchResults, ownPlayerId: string | null): void {
  saveMatchResults(results, ownPlayerId);
  window.setTimeout(() => window.location.assign('resultados.html'), RESULTS_DELAY_MS);
}

onDocumentReady(startGamePage);
