/*
 * Página de resultados: Muestra cómo terminó la última partida y los
 * mejores marcadores del jugador.
 */

import type { MatchResults, ResultRow } from '../core/types.ts';
import { onDocumentReady } from '../client/dom.ts';
import { clearOnlineSession, loadMatchResults, loadMatchSetup, loadOnlineSession } from '../client/session.ts';
import { addMatchScore, getTopScores } from '../client/storage.ts';
import { renderResults } from '../client/ui/results.ts';
import { renderTopScores } from '../client/ui/topScores.ts';

/** Cuántos marcadores se muestran. */
const TOP_SCORES_SHOWN = 5;

/** Marca para no contar la misma partida dos veces al recargar. */
const SAVED_RESULTS_KEY = 'war-battle:marcador-guardado';

onDocumentReady(() => {
  const results = loadMatchResults();
  renderResults(results);
  if (results) {
    saveScoresOnce(results);
  }
  renderTopScores(getTopScores(TOP_SCORES_SHOWN));
  if (loadMatchSetup().mode === 'online') {
    setUpOnlineLinks();
  }
});

/**
 * En online los botones llevan de vuelta a la sala o sacan al jugador de ella.
 */
function setUpOnlineLinks(): void {
  const playAgain = document.querySelector<HTMLAnchorElement>('.enlace-jugar');
  const leave = document.querySelector<HTMLAnchorElement>('.enlace-salir');
  if (!playAgain || !leave) {
    return;
  }
  const params = new URLSearchParams({ modo: 'online', 'nombre-usuario': getOwnName() });
  playAgain.href = `lobby.html?${params.toString()}`;
  playAgain.textContent = 'Volver a la sala';
  leave.textContent = 'Salir de la sesión';
  // Al salir se olvida la sala, así no vuelve a entrar sin querer.
  leave.addEventListener('click', () => clearOnlineSession());
}

/**
 * Nombre con el que se jugó en esta ventana.
 * @returns El nombre del jugador.
 */
function getOwnName(): string {
  return loadMatchSetup().participants[0]?.name ?? 'Jugador';
}

/**
 * Guarda los marcadores de quienes jugaron en esta computadora, una sola vez.
 * @param results Resultados de la partida.
 */
function saveScoresOnce(results: MatchResults): void {
  const fingerprint = JSON.stringify(results);
  if (readSavedFingerprint() === fingerprint) {
    return;
  }
  const date = new Date().toISOString();
  for (const row of getOwnRows(results)) {
    addMatchScore({
      date,
      name: row.name,
      placement: row.placement,
      eliminations: row.eliminations,
      survivalTime: row.survivalTime,
    });
  }
  writeSavedFingerprint(fingerprint);
}

/**
 * En online solo cuenta el jugador de esta ventana. En local y práctica
 * cuentan los que jugaron con el teclado.
 * @param results Resultados de la partida.
 * @returns Las filas de quienes jugaron aquí.
 */
function getOwnRows(results: MatchResults): ResultRow[] {
  const setup = loadMatchSetup();
  if (setup.mode === 'online') {
    // Si todavía no está guardada la sesión, se busca por el nombre.
    const ownId = loadOnlineSession()?.playerId;
    return results.rows.filter((row) => (ownId ? row.playerId === ownId : row.name === getOwnName()));
  }
  const participants = setup.participants;
  return results.rows.filter((row) => {
    // jugador-1 es el primer participante, jugador-2 el segundo, y así.
    const index = Number(row.playerId.replace('jugador-', '')) - 1;
    const controller = participants[index]?.controller;
    return controller === 'local-1' || controller === 'local-2';
  });
}

/**
 * Lee cuál fue la última partida que ya se guardó.
 * @returns La partida guardada, o null.
 */
function readSavedFingerprint(): string | null {
  try {
    return sessionStorage.getItem(SAVED_RESULTS_KEY);
  } catch {
    return null;
  }
}

/**
 * Anota que esta partida ya se guardó.
 * @param fingerprint La partida guardada.
 */
function writeSavedFingerprint(fingerprint: string): void {
  try {
    sessionStorage.setItem(SAVED_RESULTS_KEY, fingerprint);
  } catch {
    // Si no se puede anotar, a lo sumo se cuenta dos veces al recargar.
  }
}
