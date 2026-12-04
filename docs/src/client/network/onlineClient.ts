/*
 * Cliente del modo online. Se conecta al servidor por Socket.IO, entra a una
 * sala (la crea o se une con un código), manda las teclas del jugador y
 * dibuja el estado que devuelve el servidor.
 *
 * El servidor es el único que simula: aquí solo se envían entradas y se
 * dibuja lo recibido. El mapa no viaja por la red porque es el mismo
 * archivo (core/map.ts) en los dos lados.
 *
 * Las salas son lo más básico posible: sala nueva o unirse con código, y
 * cualquiera de los jugadores presiona "Iniciar partida" cuando hay 2 o más.
 */

import { io, type Socket } from 'socket.io-client';

import { TICK_DURATION } from '../../core/config.ts';
import { DEFAULT_MAP } from '../../core/map.ts';
import type { GameEvent, GameState, MatchResults } from '../../core/types.ts';
import { PLAYER_ONE_KEYS, createKeyboardInput } from '../input/keyboard.ts';
import { SOCKET_EVENTS } from '../../../../server/protocol.ts';

/** Opciones para arrancar una partida online. */
export interface OnlineGameOptions {
  /** Nickname del jugador. */
  name: string;
  /** Código de la sala a la que unirse, o null para crear una nueva. */
  roomId: string | null;
  /** Dibuja el estado y los eventos nuevos; se llama en cada cuadro. */
  render: (state: GameState, events: readonly GameEvent[]) => void;
  /** Se llama una vez cuando el servidor anuncia el final de la partida. */
  onFinished: (results: MatchResults) => void;
}

/** Estado que manda el servidor: todo menos el mapa. */
type PublicState = Omit<GameState, 'map'>;

/** Resumen de sala que manda el servidor en lobby:update. */
interface LobbySummary {
  id: string;
  status: 'waiting' | 'running';
  players: { playerId: string; name: string }[];
}

/** Respuesta del servidor al crear o unirse a una sala. */
interface RoomAck {
  success: boolean;
  roomId?: string;
  playerId?: string;
}

/** Controlador con el que el renderer dibuja la vista del jugador de esta ventana. */
const OWN_CONTROLLER = 'local-1' as const;

/** Elementos del panel de espera. */
interface WaitingPanel {
  root: HTMLElement;
  title: HTMLElement;
  message: HTMLElement;
  list: HTMLElement;
  startButton: HTMLButtonElement;
}

/**
 * Conecta con el servidor y arranca la partida online.
 * @param options Nickname, sala y funciones de dibujo y fin.
 */
export function startOnlineGame(options: OnlineGameOptions): void {
  const panel = createWaitingPanel();
  const socket = io();
  const session = createSession(socket, panel, options);

  panel.startButton.addEventListener('click', () => socket.emit(SOCKET_EVENTS.ROOM_START));
  socket.on('connect', session.joinRoom);
  socket.on('connect_error', () => session.showMessage('No se pudo conectar. Abre el juego desde http://localhost:3000'));
  socket.on('disconnect', () => session.showMessage('Se perdió la conexión con el servidor.'));
  socket.on(SOCKET_EVENTS.SERVER_ERROR, (error: { message?: string }) => {
    session.showMessage(error.message ?? 'El servidor devolvió un error.');
  });
  socket.on(SOCKET_EVENTS.LOBBY_UPDATE, session.updateLobby);
  socket.on(SOCKET_EVENTS.GAME_START, session.startGame);
  socket.on(SOCKET_EVENTS.GAME_STATE, (message: { state: PublicState }) => session.receiveState(message.state));
  socket.on(SOCKET_EVENTS.GAME_END, (message: { results: MatchResults }) => session.finish(message.results));
}

/** Funciones que reaccionan a lo que pasa en la conexión. */
interface Session {
  joinRoom: () => void;
  showMessage: (text: string) => void;
  updateLobby: (lobby: LobbySummary) => void;
  startGame: (message: { you: string; state: PublicState }) => void;
  receiveState: (state: PublicState) => void;
  finish: (results: MatchResults) => void;
}

/**
 * Crea las funciones de la sesión, que comparten el estado de la conexión.
 * @param socket Conexión con el servidor.
 * @param panel Panel de espera de la página.
 * @param options Opciones de la partida.
 * @returns Funciones para enganchar a los eventos del socket.
 */
function createSession(socket: Socket, panel: WaitingPanel, options: OnlineGameOptions): Session {
  let ownPlayerId: string | null = null;
  let ownIndex = -1;
  let latest: GameState | null = null;
  let lastTick = -1;
  let pendingEvents: GameEvent[] = [];
  let running = false;
  let finished = false;
  let stopLoops: () => void = () => undefined;

  /** Crea la sala o se une a la indicada, solo la primera vez que conecta. */
  const joinRoom = (): void => {
    if (ownPlayerId !== null) {
      return;
    }
    const onAck = (response: RoomAck): void => {
      if (response.success && response.playerId) {
        ownPlayerId = response.playerId;
        panel.title.textContent = `Sala: ${response.roomId ?? ''}`;
        panel.message.textContent = 'Comparte el código con el otro jugador. Se necesitan 2 jugadores.';
      }
    };
    if (options.roomId === null) {
      socket.emit(SOCKET_EVENTS.ROOM_CREATE, options.name, onAck);
    } else {
      socket.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId: options.roomId, name: options.name }, onAck);
    }
  };

  /**
   * Muestra un aviso en el panel de espera (errores y desconexiones).
   * @param text Mensaje a mostrar.
   */
  const showMessage = (text: string): void => {
    if (finished) {
      return;
    }
    panel.message.textContent = text;
    panel.root.style.display = 'flex';
  };

  /**
   * Actualiza la lista de jugadores de la sala mientras se espera.
   * @param lobby Resumen de la sala.
   */
  const updateLobby = (lobby: LobbySummary): void => {
    if (running || lobby.status !== 'waiting') {
      return;
    }
    // El servidor reparte los jugadores de la partida en el orden de la sala.
    ownIndex = lobby.players.findIndex((player) => player.playerId === ownPlayerId);
    panel.list.replaceChildren(...lobby.players.map((player, index) => {
      const item = document.createElement('li');
      item.textContent = index === ownIndex ? `${player.name} (tú)` : player.name;
      return item;
    }));
    panel.startButton.disabled = lobby.players.length < 2;
  };

  /**
   * Fija quién es este jugador según game:start. Es la fuente de verdad: al
   * iniciar, el servidor quita a los desconectados y renumera los playerId,
   * así que el del ack de crear/unirse y el índice de la sala pueden haber cambiado.
   * @param message Mensaje game:start.
   * @param message.you Identificador definitivo de este jugador.
   * @param message.state Estado inicial de la partida enviado por el servidor.
   */
  const startGame = (message: { you: string; state: PublicState }): void => {
    ownPlayerId = message.you;
    ownIndex = message.state.players.findIndex((player) => player.id === message.you);
  };

  /**
   * Guarda el último estado recibido; con el primero arranca el dibujo y el envío de teclas.
   * @param state Estado que manda el servidor.
   */
  const receiveState = (state: PublicState): void => {
    // Si la misma foto llega dos veces, la segunda se ignora.
    if (state.tick <= lastTick) {
      return;
    }
    lastTick = state.tick;
    latest = toClientState(state, ownIndex);
    pendingEvents.push(...state.events);
    if (!running) {
      running = true;
      panel.root.style.display = 'none';
      stopLoops = startLoops(socket, () => {
        if (latest) {
          options.render(latest, pendingEvents);
          pendingEvents = [];
        }
      });
    }
  };

  /**
   * Termina la partida: detiene los bucles y avisa a la página.
   * @param results Tabla de posiciones.
   */
  const finish = (results: MatchResults): void => {
    if (finished) {
      return;
    }
    finished = true;
    stopLoops();
    if (latest) {
      options.render(latest, pendingEvents);
    }
    options.onFinished(results);
  };

  return { joinRoom, showMessage, updateLobby, startGame, receiveState, finish };
}

/**
 * Convierte el estado del servidor en uno que el renderer sabe dibujar: le
 * devuelve el mapa y marca como local al jugador de esta ventana, para que
 * el dibujo, el HUD y el minimapa sigan a ese jugador.
 * @param state Estado recibido, sin mapa.
 * @param ownIndex Posición de este jugador en la lista de jugadores.
 * @returns Estado completo.
 */
function toClientState(state: PublicState, ownIndex: number): GameState {
  const players = state.players.map((player, index) =>
    index === ownIndex ? { ...player, controller: OWN_CONTROLLER } : player,
  );
  return { ...state, players, map: DEFAULT_MAP };
}

/**
 * Arranca el envío de teclas al servidor (un mensaje por tick) y el bucle
 * de dibujo.
 * @param socket Conexión con el servidor.
 * @param draw Función que dibuja el último estado.
 * @returns Función que detiene ambos bucles y libera el teclado.
 */
function startLoops(socket: Socket, draw: () => void): () => void {
  const keyboard = createKeyboardInput(window, OWN_CONTROLLER, PLAYER_ONE_KEYS);
  const sender = window.setInterval(() => socket.emit(SOCKET_EVENTS.GAME_INPUT, keyboard.read()), TICK_DURATION * 1000);
  let frameId = 0;
  const frame = (): void => {
    draw();
    frameId = window.requestAnimationFrame(frame);
  };
  frameId = window.requestAnimationFrame(frame);
  return () => {
    window.clearInterval(sender);
    window.cancelAnimationFrame(frameId);
    keyboard.dispose();
  };
}

/**
 * Crea el panel que se ve sobre el tablero mientras se espera a los demás
 * jugadores: código de sala, lista de jugadores y botón de inicio.
 * @returns Elementos del panel, ya insertado en la página.
 */
function createWaitingPanel(): WaitingPanel {
  const root = document.createElement('section');
  root.setAttribute('aria-live', 'polite');
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '10',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '16px',
    padding: '24px',
    textAlign: 'center',
    background: 'rgb(20 26 12 / 92%)',
    color: '#E8E4D0',
  });
  const title = document.createElement('h2');
  title.textContent = 'Conectando…';
  const message = document.createElement('p');
  const list = document.createElement('ul');
  Object.assign(list.style, { listStyle: 'none', margin: '0', padding: '0' });
  const startButton = document.createElement('button');
  startButton.type = 'button';
  startButton.textContent = 'Iniciar partida';
  startButton.disabled = true;
  const exit = document.createElement('a');
  exit.href = 'index.html';
  exit.textContent = 'Salir';
  exit.style.color = 'inherit';
  root.append(title, message, list, startButton, exit);
  document.body.append(root);
  return { root, title, message, list, startButton };
}
