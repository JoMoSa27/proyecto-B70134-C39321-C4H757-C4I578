/*
 * Bucle de juego del navegador: simulación a paso fijo (TICK_RATE) y
 * dibujo a la frecuencia de la pantalla con requestAnimationFrame. La
 * simulación no depende de cuántos cuadros por segundo dibuje el equipo.
 */

import { TICK_DURATION } from '../core/config.ts';
import { step } from '../core/simulation.ts';
import type { GameEvent, GameState, PlayerInputs } from '../core/types.ts';

/** Máximo de tiempo que se simula de una sola vez (evita saltos tras pausar la pestaña). */
const MAX_FRAME_TIME = 0.25;

/** Lo que el bucle necesita para funcionar. */
export interface GameLoopOptions {
  state: GameState;
  /** Entradas de todos los jugadores; se llama una vez por tick. */
  readInputs: () => PlayerInputs;
  /** Dibuja el estado; recibe los eventos de todos los ticks desde el último cuadro. */
  render: (state: GameState, events: readonly GameEvent[]) => void;
  /** Se llama una vez cuando la partida termina. */
  onFinished: (state: GameState) => void;
}

/** Control del bucle. */
export interface GameLoop {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

/**
 * Crea el bucle de juego de una partida.
 * @param options Estado, entradas, dibujo y aviso de fin.
 * @returns Bucle detenido; llamar start() para comenzar.
 */
export function createGameLoop(options: GameLoopOptions): GameLoop {
  let frameId: number | null = null;
  let lastTime: number | null = null;
  let accumulator = 0;
  let pendingEvents: GameEvent[] = [];

  /**
   * Ejecuta los ticks que tocan según el tiempo real transcurrido.
   * @param elapsedSeconds Segundos desde el cuadro anterior.
   */
  function simulate(elapsedSeconds: number): void {
    accumulator += Math.min(elapsedSeconds, MAX_FRAME_TIME);
    while (accumulator >= TICK_DURATION && options.state.status === 'running') {
      step(options.state, options.readInputs(), TICK_DURATION);
      pendingEvents.push(...options.state.events);
      accumulator -= TICK_DURATION;
    }
  }

  /**
   * Un cuadro: simula, dibuja y decide si seguir.
   * @param now Marca de tiempo de requestAnimationFrame, en milisegundos.
   */
  function frame(now: number): void {
    simulate(lastTime === null ? 0 : (now - lastTime) / 1000);
    lastTime = now;
    options.render(options.state, pendingEvents);
    pendingEvents = [];
    if (options.state.status === 'finished') {
      stop();
      options.onFinished(options.state);
      return;
    }
    frameId = window.requestAnimationFrame(frame);
  }

  /** Arranca el bucle si no estaba corriendo. */
  function start(): void {
    if (frameId !== null) {
      return;
    }
    lastTime = null;
    frameId = window.requestAnimationFrame(frame);
  }

  /** Detiene el bucle. */
  function stop(): void {
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId);
    }
    frameId = null;
  }

  return { start, stop, isRunning: () => frameId !== null };
}
