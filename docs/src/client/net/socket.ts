import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  GameEndMessage,
  GameInputMessage,
  GameStartMessage,
  GameStateMessage,
  LobbyUpdateMessage,
  RoomResponse,
  ServerError,
  ServerToClientEvents,
} from '../../../../server/protocol.ts';
import { SOCKET_EVENTS } from '../../../../server/protocol.ts';
import type { PlayerInput } from '../../core/types.ts';
import { queueNotice } from '../session.ts';
import { clearIdentity, loadIdentity, saveIdentity } from './identity.ts';

/** Socket compartido por todas las páginas del cliente. */
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
  autoConnect: false,
  reconnection: true,
}) as Socket<ServerToClientEvents, ClientToServerEvents>;

type Listener<T> = (message: T) => void;
type Unsubscribe = () => void;

let restoredSocketId: string | null = null;
let restoredResponse: RoomResponse | null = null;
let restoreInFlight: Promise<RoomResponse> | null = null;

/**
 * Abre la conexión y recupera la identidad guardada al cargar una página.
 * @returns Respuesta de rejoin cuando había una identidad; null al entrar nuevo.
 */
export async function connectAndRejoin(): Promise<RoomResponse | null> {
  if (!socket.connected) {
    const connected = new Promise<void>((resolve) => {
      const onConnect = (): void => {
        resolve();
      };
      socket.once('connect', onConnect);
      socket.connect();
    });
    await connected;
  }
  const identity = loadIdentity();
  return identity ? restoreIdentity() : null;
}

/**
 * Crea una sala y guarda el asiento asignado por el servidor.
 * @param name Nombre elegido por el jugador.
 * @returns Respuesta confirmada por el servidor.
 */
export async function createRoom(name: string): Promise<RoomResponse> {
  const response = await request<RoomResponse>((ack) => socket.emit(SOCKET_EVENTS.ROOM_CREATE, { name }, ack));
  storeRoomResponse(response);
  return response;
}

/**
 * Entra a una sala y guarda el asiento asignado por el servidor.
 * @param code Código de la sala.
 * @param name Nombre elegido por el jugador.
 * @returns Respuesta confirmada por el servidor.
 */
export async function joinRoom(code: string, name: string): Promise<RoomResponse> {
  const response = await request<RoomResponse>((ack) => socket.emit(SOCKET_EVENTS.ROOM_JOIN, { code, name }, ack));
  storeRoomResponse(response);
  return response;
}

/**
 * Recupera la sala usando el token de la identidad guardada.
 * @returns Respuesta confirmada por el servidor.
 */
export async function rejoin(): Promise<RoomResponse> {
  const identity = loadIdentity();
  if (!identity) {
    throw new Error('No hay una identidad online para recuperar.');
  }
  const response = await request<RoomResponse>((ack) => socket.emit(
    SOCKET_EVENTS.ROOM_REJOIN,
    { code: identity.code, token: identity.token },
    ack,
  ));
  if (response.success) {
    storeRoomResponse(response, identity.code);
  } else if (response.error?.code === 'UNAUTHORIZED' || response.error?.code === 'ROOM_NOT_FOUND') {
    clearIdentity();
    queueNotice(response.error.code === 'ROOM_NOT_FOUND'
      ? 'La sala ya no existe. Crea una nueva o únete con otro código.'
      : 'Ya no tienes un lugar en esa sala. Crea una nueva o únete de nuevo.');
    window.location.assign('index.html');
  }
  return response;
}

/** Configura el límite de jugadores de la sala. */
export function configureRoom(maxPlayers: number): Promise<RoomResponse> {
  return request<RoomResponse>((ack) => socket.emit(SOCKET_EVENTS.ROOM_CONFIG, { maxPlayers }, ack));
}

/** Solicita al anfitrión iniciar la partida. */
export function startMatch(): Promise<RoomResponse> {
  return request<RoomResponse>((ack) => socket.emit(SOCKET_EVENTS.ROOM_START, null, ack));
}

/** Abandona la sala y elimina la identidad guardada. */
export async function leaveRoom(): Promise<RoomResponse> {
  const response = await request<RoomResponse>((ack) => socket.emit(SOCKET_EVENTS.ROOM_LEAVE, null, ack));
  if (response.success) {
    clearIdentity();
  }
  return response;
}

/**
 * Envía una intención de jugador; no incluye datos de estado de juego.
 * @param input Intención leída del dispositivo.
 * @param seq Secuencia creciente de esta conexión de juego.
 */
export function sendInput(input: PlayerInput, seq: number): void {
  const message: GameInputMessage = { ...input, seq };
  if (socket.connected) {
    socket.emit(SOCKET_EVENTS.GAME_INPUT, message);
  }
}

/** Se suscribe a las actualizaciones del lobby. */
export function onLobbyUpdate(listener: Listener<LobbyUpdateMessage>): Unsubscribe {
  socket.on(SOCKET_EVENTS.LOBBY_UPDATE, listener);
  return () => socket.off(SOCKET_EVENTS.LOBBY_UPDATE, listener);
}

/** Se suscribe al inicio de la partida. */
export function onGameStart(listener: Listener<GameStartMessage>): Unsubscribe {
  socket.on(SOCKET_EVENTS.GAME_START, listener);
  return () => socket.off(SOCKET_EVENTS.GAME_START, listener);
}

/** Se suscribe a las fotos autoritativas de la partida. */
export function onGameState(listener: Listener<GameStateMessage>): Unsubscribe {
  socket.on(SOCKET_EVENTS.GAME_STATE, listener);
  return () => socket.off(SOCKET_EVENTS.GAME_STATE, listener);
}

/** Se suscribe al resultado final. */
export function onGameEnd(listener: Listener<GameEndMessage>): Unsubscribe {
  socket.on(SOCKET_EVENTS.GAME_END, listener);
  return () => socket.off(SOCKET_EVENTS.GAME_END, listener);
}

/** Se suscribe a errores enviados por el servidor. */
export function onError(listener: Listener<ServerError>): Unsubscribe {
  socket.on(SOCKET_EVENTS.SERVER_ERROR, listener);
  return () => socket.off(SOCKET_EVENTS.SERVER_ERROR, listener);
}

/** Se suscribe a desconexiones transitorias. */
export function onDisconnect(listener: Listener<string>): Unsubscribe {
  socket.on('disconnect', listener);
  return () => socket.off('disconnect', listener);
}

/** Se suscribe a errores de conexión. */
export function onConnectError(listener: Listener<Error>): Unsubscribe {
  socket.on('connect_error', listener);
  return () => socket.off('connect_error', listener);
}

/**
 * Ejecuta un evento con ack con límite explícito para no dejar promesas colgadas.
 * @param emit Emisión que recibe el callback tipado.
 * @returns Respuesta del servidor.
 */
function request<T>(emit: (ack: (response: T) => void) => void): Promise<T> {
  if (!socket.connected) {
    return Promise.reject(new Error('El cliente no está conectado al servidor.'));
  }
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('El servidor no respondió a tiempo.')), 8000);
    emit((response) => {
      window.clearTimeout(timeout);
      resolve(response);
    });
  });
}

/** Persiste la identidad recibida en el ack de sala. */
function storeRoomResponse(response: RoomResponse, fallbackCode?: string): void {
  if (response.success) {
    const code = response.code ?? response.roomId ?? fallbackCode;
    if (!code || !response.playerId || !response.token) {
      throw new Error('El servidor confirmó la sala sin devolver una identidad completa.');
    }
    saveIdentity({ code, playerId: response.playerId, token: response.token });
  }
}

/** Ejecuta rejoin una sola vez por conexión, incluso en reconexiones automáticas. */
function restoreIdentity(): Promise<RoomResponse> {
  if (restoredSocketId === socket.id) {
    if (restoreInFlight) {
      return restoreInFlight;
    }
    if (restoredResponse) {
      return Promise.resolve(restoredResponse);
    }
  }
  restoredSocketId = socket.id ?? null;
  restoredResponse = null;
  restoreInFlight = rejoin()
    .then((response) => {
      restoredResponse = response;
      return response;
    })
    .catch((error: unknown) => {
      restoredSocketId = null;
      throw error;
    })
    .finally(() => {
      restoreInFlight = null;
    });
  return restoreInFlight;
}

socket.on('connect', () => {
  if (loadIdentity()) {
    void restoreIdentity().catch((error: unknown) => {
      console.error('No se pudo recuperar la sesión online:', error);
    });
  }
});

socket.on('disconnect', () => {
  restoredSocketId = null;
  restoredResponse = null;
});
