/*
 * Punto de entrada de juego.html: arma la partida local y une el motor con
 * la entrada, el dibujo y la realimentación.
 */

import { createInitialState, startMatch } from '../core/state.ts';
import type { GameEvent, GameState, Player } from '../core/types.ts';
import { onDocumentReady, requireElement } from '../client/dom.ts';
import { createGameLoop } from '../client/gameLoop.ts';
import { readInputs, type InputSource } from '../client/input/inputSource.ts';
import { createKeyboardInput, PLAYER_ONE_KEYS, PLAYER_TWO_KEYS } from '../client/input/keyboard.ts';
import { createHud, type HudRenderer } from '../client/rendering/hud.ts';
import { renderMinimap } from '../client/rendering/minimap.ts';
import { renderFrame } from '../client/rendering/renderer.ts';
import { loadMatchSetup, saveMatchResults } from '../client/session.ts';
import { updateEliminatedOverlay } from '../client/ui/eliminatedOverlay.ts';
import { handleGameEvents } from '../client/ui/feedback.ts';

/** Milisegundos que se ve el final de la partida antes de ir a resultados. */
const RESULTS_DELAY_MS = 3000;

/** Arranca la partida local en la página del tablero. */
function startGamePage(): void {
  const board = requireElement('#tablero', HTMLCanvasElement).getContext('2d');
  const minimap = requireElement('#minimapa', HTMLCanvasElement).getContext('2d');
  if (!board || !minimap) {
    throw new Error('El navegador no permite dibujar en el canvas.');
  }
  const state = createInitialState(loadMatchSetup());
  const sources = createLocalInputSources(state.players);
  const renderHud = createHud(document);
  const loop = createGameLoop({
    state,
    readInputs: () => readInputs(sources),
    render: (current, events) => renderAll({ board, minimap, renderHud }, current, events),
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
    if (player.controller === 'local-1') {
      sources.push(createKeyboardInput(window, player.id, PLAYER_ONE_KEYS));
    } else if (player.controller === 'local-2') {
      sources.push(createKeyboardInput(window, player.id, PLAYER_TWO_KEYS));
    }
  }
  return sources;
}

/** Superficies donde se dibuja la partida. */
interface GameView {
  board: CanvasRenderingContext2D;
  minimap: CanvasRenderingContext2D;
  renderHud: HudRenderer;
}

/**
 * Dibuja todo lo que se deriva del estado en un cuadro.
 * @param view Canvas y HUD de la página.
 * @param state Estado de la partida.
 * @param events Eventos desde el cuadro anterior.
 */
function renderAll(view: GameView, state: GameState, events: readonly GameEvent[]): void {
  renderFrame(view.board, state);
  renderMinimap(view.minimap, state);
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

onDocumentReady(startGamePage);
