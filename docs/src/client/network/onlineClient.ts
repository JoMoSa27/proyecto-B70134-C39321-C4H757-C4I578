import { TICK_DURATION } from '../../core/config.ts';
import { createInitialState } from '../../core/state.ts';
import type { GameEvent, GameState, MatchResults } from '../../core/types.ts';
import type { GameStartMessage, GameStateMessage, LobbyUpdateMessage, ServerError } from '../../../../server/protocol.ts';
import { NetworkInputSource } from '../input/networkInputSource.ts';
import {
  connectAndRejoin,
  createRoom,
  joinRoom,
  onConnectError,
  onDisconnect,
  onError,
  onGameEnd,
  onGameStart,
  onGameState,
  onLobbyUpdate,
  startMatch,
} from '../net/socket.ts';
import { loadIdentity } from '../net/identity.ts';
import { watchConnection } from '../ui/alerts.ts';

/** Opciones para mostrar una partida online. */
export interface OnlineGameOptions {
  name: string;
  roomId: string | null;
  render: (state: GameState, events: readonly GameEvent[]) => void;
  onFinished: (results: MatchResults, ownPlayerId: string | null) => void;
}

type PublicState = Omit<GameState, 'map'>;

/**
 * Conecta, crea o recupera la sala y muestra únicamente el estado del servidor.
 * @param options Nombre, código de sala, dibujo y callback de fin.
 */
export function startOnlineGame(options: OnlineGameOptions): void {
  const overlay = createConnectionOverlay();
  const panel = createWaitingPanel();
  const unsubscribers = [
    onLobbyUpdate((lobby) => updateLobby(panel, lobby)),
    onGameStart((message) => startGame(message)),
    onGameState((message) => receiveState(message)),
    onGameEnd((message) => finish(message.results)),
    onDisconnect(() => showConnectionStatus(overlay, 'Reconectando…')),
    onConnectError(() => showConnectionStatus(overlay, 'Reconectando…')),
    onError((error) => handleServerError(error)),
    // Aviso accesible con «Reintentar» si el servidor deja de responder.
    watchConnection(),
  ];

  panel.startButton.addEventListener('click', () => {
    void startMatch().catch(showRequestError);
  });

  let state: GameState | null = null;
  let ownPlayerId: string | null = null;
  let map: GameStartMessage['map'] | null = null;
  let inputSource: NetworkInputSource | null = null;
  let senderId: number | null = null;
  let frameId: number | null = null;
  let pendingEvents: GameEvent[] = [];
  let finished = false;

  void connectAndRejoin()
    .then((response) => {
      if (response) {
        return;
      }
      const identity = loadIdentity();
      if (identity) {
        return;
      }
      return options.roomId === null
        ? createNewRoom(options.name)
        : enterExistingRoom(options.roomId, options.name);
    })
    .catch(showRequestError);

  function createNewRoom(name: string): Promise<void> {
    return createRoom(name).then((response) => {
      if (!response.success) {
        showRequestError(response.error?.message ?? 'No se pudo crear la sala.');
        return;
      }
      panel.title.textContent = `Sala: ${response.code ?? response.roomId ?? ''}`;
      panel.message.textContent = 'Comparte el código con el otro jugador.';
    });
  }

  function enterExistingRoom(code: string, name: string): Promise<void> {
    return joinRoom(code, name).then((response) => {
      if (!response.success) {
        showRequestError(response.error?.message ?? 'No se pudo entrar a la sala.');
        return;
      }
      panel.title.textContent = `Sala: ${response.code ?? response.roomId ?? code}`;
      panel.message.textContent = 'Esperando a que el anfitrión inicie la partida.';
    });
  }

  function startGame(message: GameStartMessage): void {
    const alreadyStarted = state !== null;
    ownPlayerId = message.you;
    map = message.map;
    const setup = {
      mode: 'online' as const,
      participants: message.state.players.map((player) => ({
        name: player.name,
        controller: 'remote' as const,
      })),
    };
    state = createInitialState(setup, Math.random, message.map);
    applySnapshot(message.state, {});
    if (!alreadyStarted) {
      pendingEvents.push(...message.state.events);
    }
    if (inputSource?.playerId !== ownPlayerId) {
      inputSource?.dispose();
      inputSource = new NetworkInputSource(ownPlayerId);
    }
    panel.root.style.display = 'none';
    overlay.style.display = 'none';
    startLoops();
  }

  function receiveState(message: GameStateMessage): void {
    // Si la misma foto llega dos veces, la segunda se ignora.
    if (!state || !map || message.state.tick <= state.tick) {
      return;
    }
    applySnapshot(message.state, message.connected);
    pendingEvents.push(...message.state.events);
    overlay.style.display = 'none';
    panel.root.style.display = 'none';
  }

  function applySnapshot(snapshot: PublicState, connected: Record<string, boolean>): void {
    if (!state || !map || !ownPlayerId) {
      return;
    }
    const players = snapshot.players.map((player) => ({
      ...player,
      controller: player.id === ownPlayerId ? 'local-1' as const : 'remote' as const,
      connected: connected[player.id] ?? true,
    }));
    Object.assign(state, snapshot, { map, players });
  }

  function updateLobby(panelView: WaitingPanel, lobby: LobbyUpdateMessage): void {
    if (lobby.status !== 'waiting') {
      return;
    }
    overlay.style.display = 'none';
    panelView.title.textContent = `Sala: ${lobby.code}`;
    panelView.list.replaceChildren(...lobby.players.map((player) => {
      const item = document.createElement('li');
      const identity = loadIdentity();
      item.textContent = `${player.name}${identity?.playerId === player.playerId ? ' (tú)' : ''}${player.connected ? '' : ' (desconectado)'}`;
      if (!player.connected) {
        item.style.opacity = '0.55';
      }
      return item;
    }));
    const identity = loadIdentity();
    panelView.startButton.disabled = lobby.players.filter((player) => player.connected).length < 2
      || lobby.hostId !== identity?.playerId;
  }

  function handleServerError(error: ServerError): void {
    if (error.code === 'UNAUTHORIZED' && state === null) {
      showRequestError(error.message);
      return;
    }
    panel.message.textContent = error.message;
    panel.root.style.display = 'flex';
  }

  function finish(results: MatchResults): void {
    if (finished) {
      return;
    }
    finished = true;
    stopLoops();
    if (state) {
      draw();
    }
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    options.onFinished(results, ownPlayerId);
  }

  function startLoops(): void {
    if (senderId !== null || frameId !== null) {
      return;
    }
    senderId = window.setInterval(() => inputSource?.sendNextInput(), TICK_DURATION * 1000);
    const frame = (): void => {
      draw();
      if (!finished) {
        frameId = window.requestAnimationFrame(frame);
      }
    };
    frameId = window.requestAnimationFrame(frame);
  }

  function draw(): void {
    if (!state) {
      return;
    }
    options.render(state, pendingEvents);
    pendingEvents = [];
  }

  function stopLoops(): void {
    if (senderId !== null) {
      window.clearInterval(senderId);
      senderId = null;
    }
    if (frameId !== null) {
      window.cancelAnimationFrame(frameId);
      frameId = null;
    }
    inputSource?.dispose();
    inputSource = null;
  }

  function showRequestError(error: unknown): void {
    panel.message.textContent = error instanceof Error ? error.message : String(error);
    panel.root.style.display = 'flex';
  }
}

interface WaitingPanel {
  root: HTMLElement;
  title: HTMLElement;
  message: HTMLElement;
  list: HTMLElement;
  startButton: HTMLButtonElement;
}

/** Panel visible mientras se crea/recupera la sala. */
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

/** Aviso transitorio superpuesto al tablero mientras vuelve la conexión. */
function createConnectionOverlay(): HTMLElement {
  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  overlay.textContent = 'Reconectando…';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '20',
    display: 'grid',
    placeItems: 'center',
    background: 'rgb(0 0 0 / 60%)',
    color: '#E8E4D0',
    fontSize: '1.5rem',
    fontWeight: '700',
  });
  overlay.style.display = 'none';
  document.body.append(overlay);
  return overlay;
}

/** Muestra un mensaje de reconexión sobre el canvas. */
function showConnectionStatus(overlay: HTMLElement, message: string): void {
  overlay.textContent = message;
  overlay.style.display = 'grid';
}
