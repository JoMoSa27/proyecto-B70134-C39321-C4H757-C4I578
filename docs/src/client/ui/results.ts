
/*
 * Renderizado de los resultados finales de la partida.
 * Lee los resultados recibidos y los muestra en resultados.html.
 */

import type { MatchResults, ResultRow } from '../../core/types.ts';
import { formatTime } from '../format.ts';

/**
 * Muestra los resultados finales de la última partida.
 * @param results Resultados guardados de la partida, o null si no existen.
 * @param ownPlayerId ID del jugador de esta ventana, para mostrar victoria o derrota.
 */
export function renderResults(results: MatchResults | null, ownPlayerId: string | null = null): void {
  const main = document.querySelector<HTMLElement>('main');
  const title = main?.querySelector<HTMLHeadingElement>('h1');
  const subtitle = main?.querySelector<HTMLHeadingElement>('h2');
  const table = main?.querySelector<HTMLTableElement>('table');
  const tbody = table?.querySelector<HTMLTableSectionElement>('tbody');

  if (!main || !title || !subtitle || !table || !tbody) {
    return;
  }

  if (results === null) {
    showNoResults(main, title, subtitle, table);
    return;
  }

    showMatchResults(results, ownPlayerId, title, subtitle, tbody);
}



/**
 * Muestra el título y las estadísticas de la partida.
 * @param results Resultados finales.
 * @param ownPlayerId Jugador de esta ventana en una partida online; null en los demás modos.
 * @param title Encabezado principal.
 * @param subtitle Encabezado secundario.
 * @param tbody Cuerpo de la tabla.
 */
function showMatchResults(
  results: MatchResults,
  ownPlayerId: string | null,
  title: HTMLHeadingElement,
  subtitle: HTMLHeadingElement,
  tbody: HTMLTableSectionElement
): void {
  if (results.isDraw) {
    title.textContent = 'Empate';
    subtitle.textContent = 'La partida terminó en empate.';
  } else if (results.winnerId !== null) {
    const winner = results.rows.find(
      (row) => row.playerId === results.winnerId
    );

    const lost = ownPlayerId !== null && ownPlayerId !== results.winnerId;

    title.textContent = lost ? 'Derrota' : '¡Victoria!';
    subtitle.textContent = winner
      ? `${winner.name} es el último superviviente.`
      : 'La partida ha terminado.';
  } else {
    title.textContent = 'Partida terminada';
    subtitle.textContent = 'Partida de práctica finalizada.';
  }
  tbody.replaceChildren();

  results.rows.forEach((result) => {
    tbody.appendChild(createResultRow(result));
  });

  showTopKiller(results.rows);
}

/**
 * Destaca a quien hizo más eliminaciones. Si hubo empate, salen todos.
 * @param rows Filas de la tabla final.
 */
function showTopKiller(rows: ResultRow[]): void {
  const highlight = document.querySelector<HTMLParagraphElement>('.mas-eliminaciones');
  const most = Math.max(0, ...rows.map((row) => row.eliminations));
  if (!highlight || most === 0) {
    return;
  }
  const names = rows.filter((row) => row.eliminations === most).map((row) => row.name);
  const label = most === 1 ? 'eliminación' : 'eliminaciones';
  highlight.textContent = `Más eliminaciones: ${names.join(' y ')} con ${most} ${label}`;
  highlight.hidden = false;
}





/**
 * Construye una fila de la tabla con las estadísticas de un jugador.
 * @param result Datos del jugador.
 * @returns Fila HTML con sus estadísticas.
 */
function createResultRow(result: ResultRow): HTMLTableRowElement {
  const row = document.createElement('tr');

  const placement = document.createElement('td');
  placement.textContent = `${result.placement}.º`;

  const name = document.createElement('td');
  name.textContent = result.name;

  const eliminations = document.createElement('td');
  eliminations.textContent = String(result.eliminations);

  const time = document.createElement('td');
  time.textContent = formatTime(result.survivalTime);

  row.append(placement, name, eliminations, time);

  return row;
}

/**
 * Muestra un mensaje cuando no existen resultados guardados.
 * @param main Contenedor principal.
 * @param title Encabezado principal.
 * @param subtitle Encabezado secundario.
 * @param table Tabla de resultados.
 */
function showNoResults(
  main: HTMLElement,
  title: HTMLHeadingElement,
  subtitle: HTMLHeadingElement,
  table: HTMLTableElement
): void {
  title.textContent = 'Resultados no disponibles';
  subtitle.hidden = true;
  table.hidden = true;

  const message = document.createElement('p');
  message.className = 'mensaje-sin-resultados';
  message.textContent =
    'No hay resultados guardados de una partida anterior.';

  const link = document.createElement('a');
  link.href = 'index.html';
  link.textContent = 'Volver al inicio';

  const paragraph = document.createElement('p');
  paragraph.appendChild(link);

  main.insertBefore(message, table);
  main.insertBefore(paragraph, table);
}
