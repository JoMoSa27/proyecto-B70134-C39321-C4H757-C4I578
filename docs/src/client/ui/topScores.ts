/*
 * Tabla de "Tus mejores marcadores" en resultados.html.
 */

import type { MatchScore } from "../storage.ts";
import { formatTime } from "../format.ts";

/**
 * Llena la tabla de mejores marcadores, o avisa si todavía no hay.
 * @param scores Marcadores guardados, del mejor al peor.
 */
export function renderTopScores(scores: MatchScore[]): void {
  const tbody = document.querySelector<HTMLTableSectionElement>(
    ".mejores-marcadores tbody"
  );
  const emptyMessage =
    document.querySelector<HTMLParagraphElement>(".sin-marcadores");
  if (!tbody || !emptyMessage) {
    return;
  }
  tbody.replaceChildren(...scores.map(createScoreRow));
  emptyMessage.hidden = scores.length > 0;
}

/**
 * Arma una fila con un marcador.
 * @param score Marcador a mostrar.
 * @returns Fila de la tabla.
 */
function createScoreRow(score: MatchScore): HTMLTableRowElement {
  const row = document.createElement("tr");
  const cells = [
    `${score.placement}.º`,
    score.name,
    String(score.eliminations),
    formatTime(score.survivalTime),
    formatDate(score.date),
  ];
  for (const text of cells) {
    const cell = document.createElement("td");
    cell.textContent = text;
    row.append(cell);
  }
  row.lastElementChild?.classList.add("fecha-marcador");
  return row;
}

/**
 * Muestra la fecha corta, como 04/12/2026.
 * @param isoDate Fecha guardada.
 * @returns La fecha lista para leer.
 */
function formatDate(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("es-CR");
}
