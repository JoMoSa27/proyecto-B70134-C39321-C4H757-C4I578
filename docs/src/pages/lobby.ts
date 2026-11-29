/*
 * Punto de entrada de lobby.html: arma la lista de participantes con el
 * nickname que llega de index.html y la guarda al presionar "Listo".
 * En la Entrega 05 son siempre dos jugadores locales; en la Entrega 06 aquí
 * se sumarán jugadores en red y bots.
 */

import type { MatchSetup, ParticipantSetup } from '../core/types.ts';
import { onDocumentReady, requireElement } from '../client/dom.ts';
import { DEFAULT_SETUP, saveMatchSetup } from '../client/session.ts';

/** Nombre del campo del formulario de index.html. */
const NICKNAME_PARAM = 'nombre-usuario';

/** Prepara el lobby. */
function startLobbyPage(): void {
  const setup = createSetup(readNickname());
  renderParticipants(setup.participants);
  requireElement('.lobby-boton-listo', HTMLAnchorElement)
    .addEventListener('click', () => saveMatchSetup(setup));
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
 * Arma la configuración de la partida local.
 * @param nickname Nombre del jugador 1, o null para usar el predeterminado.
 * @returns Configuración con los dos jugadores locales.
 */
function createSetup(nickname: string | null): MatchSetup {
  const [first, second] = DEFAULT_SETUP.participants;
  return { participants: [{ ...first, name: nickname ?? first.name }, { ...second }] };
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
 * Crea el elemento de lista de un participante, con la misma estructura
 * que la maqueta del lobby.
 * @param participant Participante a mostrar.
 * @returns Elemento li listo para insertar.
 */
function createParticipantItem(participant: ParticipantSetup): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'jugador-lobby';
  item.append(wrapStrong('h2', participant.name), wrapStrong('p', 'Listo'));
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
