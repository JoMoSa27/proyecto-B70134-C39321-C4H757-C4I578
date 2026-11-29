/*
 * Punto de entrada de resultados.html: muestra la tabla guardada al
 * terminar la última partida.
 */

import { onDocumentReady } from '../client/dom.ts';
import { loadMatchResults } from '../client/session.ts';
import { renderResults } from '../client/ui/results.ts';

onDocumentReady(() => renderResults(loadMatchResults()));
