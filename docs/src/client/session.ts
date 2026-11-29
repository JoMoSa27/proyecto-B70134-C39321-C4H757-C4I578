/*
 * Datos que pasan de una página a otra dentro de la misma pestaña:
 * lobby → juego (configuración) y juego → resultados (tabla final).
 * Se guardan en sessionStorage y se derivan del estado; no son una
 * segunda fuente de verdad durante la partida.
 */

import type { MatchResults, MatchSetup } from '../core/types.ts';

const SETUP_KEY = 'war-battle:match-setup';
const RESULTS_KEY = 'war-battle:match-results';

/** Configuración usada si se abre juego.html sin pasar por el lobby. */
export const DEFAULT_SETUP: MatchSetup = {
  mode: 'local',
  participants: [
    { name: 'Jugador_01', controller: 'local-1' },
    { name: 'Jugador_02', controller: 'local-2' },
  ],
};

/**
 * Guarda la configuración elegida en el lobby.
 * @param setup Participantes de la partida.
 */
export function saveMatchSetup(setup: MatchSetup): void {
  sessionStorage.setItem(SETUP_KEY, JSON.stringify(setup));
}

/**
 * Lee la configuración guardada por el lobby.
 * @returns La configuración guardada, o DEFAULT_SETUP si no hay una válida.
 */
export function loadMatchSetup(): MatchSetup {
  const saved = readJson<MatchSetup>(SETUP_KEY);
  return saved && Array.isArray(saved.participants) ? saved : DEFAULT_SETUP;
}

/**
 * Guarda la tabla final para que la muestre resultados.html.
 * @param results Resumen de la partida terminada.
 */
export function saveMatchResults(results: MatchResults): void {
  sessionStorage.setItem(RESULTS_KEY, JSON.stringify(results));
}

/**
 * Lee la tabla final de la última partida.
 * @returns El resumen guardado, o null si no hay partida terminada.
 */
export function loadMatchResults(): MatchResults | null {
  const saved = readJson<MatchResults>(RESULTS_KEY);
  return saved && Array.isArray(saved.rows) ? saved : null;
}

/**
 * Lee y decodifica un valor JSON de sessionStorage.
 * @param key Clave a leer.
 * @returns El valor decodificado, o null si no existe o está dañado.
 */
function readJson<T>(key: string): T | null {
  const raw = sessionStorage.getItem(key);
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
