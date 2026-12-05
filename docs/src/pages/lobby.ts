/*
 * Punto de entrada de lobby.html: arma la partida según el modo elegido en
 * index.html y la guarda al presionar "Listo".
 * - Práctica: un solo jugador en el mapa para probar las mecánicas.
 * - Local: 2 jugadores en el mismo teclado.
 * - Online: sala de espera en tiempo real. La sala se crea o se une desde
 *   index.html; aquí se recupera con la identidad guardada y se redibuja con
 *   cada `lobby:update`.
 */

import type { GameMode, MatchSetup, ParticipantSetup } from '../core/types.ts';
import { onDocumentReady, requireElement } from '../client/dom.ts';
import { KEY_HINTS } from '../client/input/keyboard.ts';
import { buildLobbyView, type LobbyPlayerView, type LobbyView } from '../client/lobbyView.ts';
import { clearIdentity, loadIdentity, saveIdentity } from '../client/net/identity.ts';
import {
  configureRoom,
  connectAndRejoin,
  leaveRoom,
  onGameStart,
  onLobbyUpdate,
  startMatch,
} from '../client/net/socket.ts';
import { queueNotice, saveMatchSetup } from '../client/session.ts';
import { getPlayerName } from '../client/storage.ts';
import { bindServerErrors, showAlert, watchConnection } from '../client/ui/alerts.ts';
import type { LobbyUpdateMessage } from '../../../server/protocol.ts';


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
  if (new URLSearchParams(window.location.search).get(MODE_PARAM) === 'online') {
    startOnlineLobby();
    return;
  }
  const mode = readMode();
  const setup = createSetup(mode, readNickname());
  renderHeader(mode);
  renderParticipants(setup.participants);
  requireElement('.lobby-boton-listo', HTMLAnchorElement)
    .addEventListener('click', () => saveMatchSetup(setup));
}

/** Clase de estilo de cada marca de jugador. */
const MARK_CLASSES: Record<string, string> = {
  Anfitrión: 'marca-anfitrion',
  Tú: 'marca-tu',
  Desconectado: 'marca-desconectado',
  Conectado: 'marca-conectado',
};

/** Milisegundos que «Salir» espera a que termine de recuperarse la sala antes de salir igual. */
const LEAVE_WAIT_MS = 1500;

/** Elementos del lobby que solo se usan en el modo online. */
interface OnlineElements {
  title: HTMLHeadingElement;
  codeActions: HTMLElement;
  copyButton: HTMLButtonElement;
  copyStatus: HTMLElement;
  counter: HTMLElement;
  list: HTMLUListElement;
  hostPanel: HTMLElement;
  limit: HTMLSelectElement;
  startButton: HTMLButtonElement;
  startHint: HTMLElement;
  waitingForHost: HTMLElement;
  leaveLink: HTMLAnchorElement;
}

/**
 * Busca los elementos del lobby online, que ya están en lobby.html.
 * @returns Los elementos encontrados.
 */
function findOnlineElements(): OnlineElements {
  return {
    title: requireElement('.codigo-lobby', HTMLHeadingElement),
    codeActions: requireElement('#acciones-codigo', HTMLElement),
    copyButton: requireElement('#copiar-codigo', HTMLButtonElement),
    copyStatus: requireElement('#estado-copia', HTMLElement),
    counter: requireElement('#contador-jugadores', HTMLElement),
    list: requireElement('.lista-jugadores-lobby', HTMLUListElement),
    hostPanel: requireElement('#panel-anfitrion', HTMLElement),
    limit: requireElement('#limite-jugadores', HTMLSelectElement),
    startButton: requireElement('#iniciar-partida', HTMLButtonElement),
    startHint: requireElement('#ayuda-inicio', HTMLElement),
    waitingForHost: requireElement('#esperando-anfitrion', HTMLElement),
    leaveLink: requireElement('.lobby-boton-salir', HTMLAnchorElement),
  };
}

/**
 * Prepara el lobby del modo online: muestra el código de la sala, la lista en
 * vivo y, según el rol, el panel del anfitrión o el aviso de espera.
 */
function startOnlineLobby(): void {
  const identity = loadIdentity();
  if (!identity) {
    queueNotice('No estás en ninguna sala. Crea una o únete con un código.');
    window.location.replace('index.html');
    return;
  }
  const elements = findOnlineElements();
  prepareOnlineLayout(elements, identity.code);
  let lastLobby: LobbyUpdateMessage | null = null;
  const render = (): void => {
    if (lastLobby) {
      renderOnlineLobby(elements, buildLobbyView(lastLobby, loadIdentity()?.playerId ?? null));
    }
  };

  onLobbyUpdate((lobby) => {
    lastLobby = lobby;
    render();
  });
  onGameStart((message) => {
    // La partida renumera a los jugadores: `you` es el identificador definitivo.
    const current = loadIdentity();
    if (current) {
      saveIdentity({ ...current, playerId: message.you });
    }
    const own = lastLobby?.players.find((player) => player.playerId === message.you);
    goToGame(own?.name ?? (getPlayerName() || 'Jugador'));
  });
  // ROOM_NOT_FOUND lo atiende la capa de red devolviendo al inicio con un aviso.
  bindServerErrors(['ROOM_NOT_FOUND']);
  watchConnection();

  const ready = connectAndRejoin()
    .then(render)
    .catch((error: unknown) => {
      showAlert(error instanceof Error ? error.message : 'No se pudo recuperar la sala.', { id: 'error-sala' });
    });
  elements.copyButton.addEventListener('click', () => {
    void copyRoomCode(identity.code, elements.copyStatus);
  });
  elements.limit.addEventListener('change', () => {
    void changeLimit(Number(elements.limit.value), render);
  });
  elements.startButton.addEventListener('click', () => {
    void startFromHost(elements.startButton, render);
  });
  elements.leaveLink.addEventListener('click', (event) => {
    event.preventDefault();
    void leaveAndGoHome(ready);
  });
}

/**
 * Cambia los textos y controles del lobby al formato online.
 * @param elements Elementos del lobby.
 * @param code Código de la sala, conocido desde la identidad guardada.
 */
function prepareOnlineLayout(elements: OnlineElements, code: string): void {
  elements.title.textContent = `Sala: ${code}`;
  elements.codeActions.hidden = false;
  elements.counter.hidden = false;
  elements.counter.textContent = 'Conectando…';
  requireElement('.titulo-jugadores-lobby', HTMLHeadingElement).textContent = 'Jugadores en la sala';
  // El texto de ejemplo desaparece hasta que llegue el primer `lobby:update`.
  elements.list.replaceChildren();
  requireElement('.timer', HTMLParagraphElement).hidden = true;
  // En online la partida la inicia el anfitrión: no hay botón «Listo».
  requireElement('.lobby-boton-listo:not(button)', HTMLAnchorElement).hidden = true;
}

/**
 * Dibuja la sala completa a partir de un `lobby:update`.
 * @param elements Elementos del lobby.
 * @param view Datos de la sala listos para dibujar.
 */
function renderOnlineLobby(elements: OnlineElements, view: LobbyView): void {
  elements.title.textContent = `Sala: ${view.code}`;
  elements.counter.textContent = view.counter;
  elements.list.replaceChildren(...view.players.map(createOnlinePlayerItem));

  elements.hostPanel.hidden = !view.isHost;
  elements.waitingForHost.hidden = view.isHost || !view.waiting;
  if (!view.isHost) {
    return;
  }
  for (const option of Array.from(elements.limit.options)) {
    option.disabled = Number(option.value) < view.lowestSelectableLimit;
  }
  elements.limit.value = String(view.maxPlayers);
  elements.limit.disabled = !view.waiting;
  elements.startButton.disabled = !view.canStart;
  elements.startHint.textContent = view.startHint;
}

/**
 * Crea el elemento de lista de un jugador de la sala, con la misma estructura
 * que el de los otros modos y las marcas «Anfitrión», «Tú» y «Desconectado».
 * @param player Jugador a mostrar.
 * @returns Elemento li listo para insertar.
 */
function createOnlinePlayerItem(player: LobbyPlayerView): HTMLLIElement {
  const item = createLobbyItem(player.name, '');
  item.classList.add('jugador-lobby-online');
  if (!player.connected) {
    item.classList.add('jugador-lobby-desconectado');
  }
  const strong = requireStrong(item, 'p');
  strong.replaceChildren(...createMarkElements(player));
  return item;
}

/**
 * Crea las marcas de un jugador; sin marcas especiales se indica que está conectado.
 * @param player Jugador a mostrar.
 * @returns Un span por marca.
 */
function createMarkElements(player: LobbyPlayerView): HTMLSpanElement[] {
  const labels: string[] = player.marks.length > 0 ? player.marks : ['Conectado'];
  return labels.map((label) => {
    const mark = document.createElement('span');
    mark.className = `marca ${MARK_CLASSES[label] ?? ''}`.trim();
    mark.textContent = label;
    return mark;
  });
}

/**
 * Copia el código de la sala al portapapeles y lo avisa en pantalla.
 * @param code Código de la sala.
 * @param status Elemento donde se anuncia el resultado.
 */
async function copyRoomCode(code: string, status: HTMLElement): Promise<void> {
  const copied = await writeToClipboard(code);
  status.textContent = copied ? 'Código copiado' : 'No se pudo copiar; selecciónalo a mano.';
  window.setTimeout(() => {
    status.textContent = '';
  }, 2500);
}

/**
 * Escribe un texto en el portapapeles. Si el navegador no ofrece la API
 * moderna (por ejemplo, fuera de HTTPS), usa un campo temporal.
 * @param text Texto a copiar.
 * @returns Verdadero si se copió.
 */
async function writeToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', 'readonly');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  }
}

/**
 * Pide al servidor el nuevo límite de jugadores. Si falla, la lista vuelve a
 * dibujarse para que el selector muestre el límite real de la sala.
 * @param maxPlayers Límite elegido por el anfitrión.
 * @param render Función que redibuja la sala con el último estado conocido.
 */
async function changeLimit(maxPlayers: number, render: () => void): Promise<void> {
  try {
    const response = await configureRoom(maxPlayers);
    if (!response.success) {
      render();
    }
  } catch (error) {
    showAlert(error instanceof Error ? error.message : 'No se pudo cambiar el límite.', { id: 'error-limite' });
    render();
  }
}

/**
 * Pide al servidor iniciar la partida. Los errores de reglas (pocos jugadores,
 * no ser anfitrión) llegan por `server:error` y ya se muestran en un aviso.
 * @param button Botón «Iniciar partida», deshabilitado mientras se espera.
 * @param render Función que redibuja la sala con el último estado conocido.
 */
async function startFromHost(button: HTMLButtonElement, render: () => void): Promise<void> {
  button.disabled = true;
  try {
    await startMatch();
  } catch (error) {
    showAlert(error instanceof Error ? error.message : 'No se pudo iniciar la partida.', { id: 'error-inicio' });
  } finally {
    render();
  }
}

/**
 * Sale de la sala: avisa al servidor, borra la identidad y vuelve al inicio.
 * Si el servidor no responde igual se sale, porque la sala lo quita por tiempo.
 * @param ready Promesa que termina cuando la sala ya se recuperó en esta página.
 */
async function leaveAndGoHome(ready: Promise<void>): Promise<void> {
  const grace = new Promise<void>((resolve) => window.setTimeout(resolve, LEAVE_WAIT_MS));
  await Promise.race([ready, grace]);
  try {
    await leaveRoom();
  } catch {
    // Sin respuesta del servidor, se sale de todas formas.
  }
  clearIdentity();
  window.location.assign('index.html');
}

/**
 * Guarda la configuración online y pasa a la partida.
 * @param name Nombre de este jugador.
 */
function goToGame(name: string): void {
  saveMatchSetup({ mode: 'online', participants: [{ name, controller: 'remote' }] });
  window.location.assign('juego.html');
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
  return createLobbyItem(participant.name, KEY_HINTS[participant.controller] ?? '');
}

/**
 * Crea el li.jugador-lobby con nombre y detalle; lo comparten todos los modos.
 * @param name Nombre del jugador.
 * @param detail Texto del recuadro de la derecha.
 * @returns Elemento li listo para insertar.
 */
function createLobbyItem(name: string, detail: string): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'jugador-lobby';
  item.append(wrapStrong('h2', name), wrapStrong('p', detail));
  return item;
}

/**
 * Busca el strong de un recuadro del li, para cambiar su contenido.
 * @param item Elemento li de un jugador.
 * @param tag Recuadro donde está el strong.
 * @returns El strong encontrado.
 */
function requireStrong(item: HTMLLIElement, tag: 'h2' | 'p'): HTMLElement {
  const strong = item.querySelector<HTMLElement>(`${tag} > strong`);
  if (!strong) {
    throw new Error('El elemento del jugador no tiene su strong.');
  }
  return strong;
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
