/*
 * Punto de entrada de lobby.html: arma la partida según el modo elegido en
 * index.html y la guarda al presionar "Listo".
 * - Práctica: un solo jugador en el mapa para probar las mecánicas.
 * - Local: 2 jugadores en el mismo teclado.
 * - Online: llega en la Entrega 06; el botón de inicio está deshabilitado.
 */

import type { GameMode, MatchSetup, ParticipantSetup } from '../core/types.ts';
import { onDocumentReady, requireElement } from '../client/dom.ts';
import { KEY_HINTS } from '../client/input/keyboard.ts';
import { saveMatchSetup } from '../client/session.ts';

/** Nombre del campo de nickname del formulario de index.html. */
const NICKNAME_PARAM = 'nombre-usuario';

/** Nombre del botón de modo del formulario de index.html. */
const MODE_PARAM = 'modo';

/** Textos del encabezado según el modo. */
const MODE_TEXTS: Record<Exclude<GameMode, 'online'>, { title: string; description: string }> = {
  practice: { title: 'Modo práctica', description: 'Tú solo en el mapa para probar armas, objetos y la zona.' },
  local: { title: 'Modo local', description: 'Dos jugadores en el mismo teclado, con la pantalla dividida.' },
};

/** Prepara el lobby. */
function startLobbyPage(): void {
  const mode = readMode();
  const setup = createSetup(mode, readNickname());
  renderHeader(mode);
  renderParticipants(setup.participants);
  requireElement('.lobby-boton-listo', HTMLAnchorElement)
    .addEventListener('click', () => saveMatchSetup(setup));
}

/**
 * Lee el modo elegido en index.html.
 * @returns 'practice' si se eligió práctica; 'local' en cualquier otro caso.
 */
function readMode(): Exclude<GameMode, 'online'> {
  return new URLSearchParams(window.location.search).get(MODE_PARAM) === 'practica' ? 'practice' : 'local';
}

/**
 * Lee el nickname enviado desde index.html.
 * @returns El nickname sin espacios sobrantes, o null si no vino.
 */
function readNickname(): string | null {
  const nickname = new URLSearchParams(window.location.search).get(NICKNAME_PARAM)?.trim();
  return nickname ? nickname : null;
}

/**
 * Arma la configuración de la partida.
 * @param mode Modo elegido.
 * @param nickname Nombre del jugador 1, o null para usar el predeterminado.
 * @returns Configuración con los participantes del modo.
 */
function createSetup(mode: Exclude<GameMode, 'online'>, nickname: string | null): MatchSetup {
  const firstPlayer: ParticipantSetup = { name: nickname ?? 'Jugador_01', controller: 'local-1' };
  if (mode === 'practice') {
    return { mode, participants: [firstPlayer] };
  }
  return { mode, participants: [firstPlayer, { name: 'Jugador_02', controller: 'local-2' }] };
}

/**
 * Cambia los textos de ejemplo del encabezado por los del modo.
 * @param mode Modo elegido.
 */
function renderHeader(mode: Exclude<GameMode, 'online'>): void {
  const texts = MODE_TEXTS[mode];
  requireElement('.codigo-lobby', HTMLHeadingElement).textContent = texts.title;
  requireElement('.encabezado-lobby p', HTMLParagraphElement).textContent = texts.description;
  requireElement('.titulo-jugadores-lobby', HTMLHeadingElement).textContent = 'Participantes';
  requireElement('.timer', HTMLParagraphElement).textContent = 'Presiona "Listo" para empezar la partida.';
}

/**
 * Reemplaza la lista de ejemplo por los participantes reales.
 * @param participants Participantes de la partida.
 */
function renderParticipants(participants: readonly ParticipantSetup[]): void {
  const list = requireElement('.lista-jugadores-lobby', HTMLUListElement);
  list.replaceChildren(...participants.map(createParticipantItem));
}

/**
 * Crea el elemento de lista de un participante, con la misma estructura que
 * la maqueta del lobby: nombre y, a la derecha, sus teclas.
 * @param participant Participante a mostrar.
 * @returns Elemento li listo para insertar.
 */
function createParticipantItem(participant: ParticipantSetup): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'jugador-lobby';
  const detail = KEY_HINTS[participant.controller] ?? '';
  item.append(wrapStrong('h2', participant.name), wrapStrong('p', detail));
  return item;
}

/**
 * Crea un elemento con su texto dentro de un strong.
 * @param tag Etiqueta del elemento contenedor.
 * @param text Texto a mostrar.
 * @returns El elemento creado.
 */
function wrapStrong(tag: 'h2' | 'p', text: string): HTMLElement {
  const element = document.createElement(tag);
  const strong = document.createElement('strong');
  strong.textContent = text;
  element.append(strong);
  return element;
}

onDocumentReady(startLobbyPage);
