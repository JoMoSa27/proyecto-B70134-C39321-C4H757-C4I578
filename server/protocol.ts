/**
 * nombres de eventos compartidos entre el cliente y el servidor
 * para la comunicación.
 */
export const SOCKET_EVENTS = {
    ROOM_CREATE: 'room:create',
    ROOM_JOIN: 'room:join',
    ROOM_REJOIN: 'room:rejoin',
    ROOM_LEAVE: 'room:leave',
    ROOM_CONFIG: 'room:config',
    ROOM_START: 'room:start',

    GAME_INPUT: 'game:input',
    GAME_START: 'game:start',
    GAME_STATE: 'game:state',
    GAME_END: 'game:end',

    LOBBY_UPDATE: 'lobby:update',
    SERVER_ERROR: 'server:error',

    PING: 'ping',
    PONG: 'pong'
} as const;

/**
 * Códigos que identifican el tipo de error devuelto por el servidor
 */
export type ServerErrorCode =
    | 'INVALID_INPUT'
    | 'UNAUTHORIZED'
    | 'INVALID_ACTION'
    | 'ROOM_NOT_FOUND'
    | 'ROOM_FULL'
    | 'ROOM_NOT_READY'
    | 'RATE_LIMITED'
    | 'NAME_INVALID'
    | 'MATCH_IN_PROGRESS'
    | 'NOT_ENOUGH_PLAYERS'
    | 'NOT_HOST';

/**
 * error estructurado enviado desde el servidor
 */
export interface ServerError {
    code: ServerErrorCode;
    message: string;
}

/**
 * Respuesta devuelta al gestionar operaciones de sala
 */
export interface RoomResponse {
    success: boolean;
    roomId?: string;

    //lo mismo que roomId, pero por complicaciones con la implementacion que hizo P1 en el front entonces se dejo asi para que no rompa nada y que el resto igual pueda usar code como acordado
    code?: string;

    /**
     * Identificador del jugador en la sala. Provisional mientras la sala está en
     * espera: al iniciar la partida se renumera. La fuente de verdad es `you` en game:start.
     */
    playerId?: string;
    token?: string;
    status?: 'waiting' | 'running';
    error?: ServerError;
}

/**
 * Carga útil de game:start: el mapa viaja una sola vez, junto con el
 * identificador del jugador que lo recibe y el estado inicial.
 * `you` es el playerId definitivo: al iniciar, el servidor quita a los
 * desconectados y renumera (jugador-1..N), por lo que el playerId recibido
 * antes en el ack de room:create/join puede haber cambiado.
 */
export interface GameStartMessage {
    map: import('../docs/src/core/types.ts').GameMap;
    you: string;
    state: Omit<import('../docs/src/core/types.ts').GameState, 'map'>;
}

/**
 * Carga útil enviada en eventos de sincronización del estado de la partida
 */
export interface GameStateMessage {
    state: Omit<import('../docs/src/core/types.ts').GameState, 'map'>;
    connected: Record<string, boolean>;
    serverTime: number;
}

/**
 * Carga útil enviada al concluir una partida
 */
export interface GameEndMessage {
    results: import('../docs/src/core/types.ts').MatchResults;
}

/** Resumen público de una sala, enviado a sus integrantes. */
export interface LobbyUpdateMessage {
    code: string;
    id: string;
    hostId: string;
    maxPlayers: number;
    status: 'waiting' | 'running';
    players: { id: string; playerId: string; name: string; connected: boolean }[];
    lastResults: import('../docs/src/core/types.ts').MatchResults | null;
}

/** Entrada permitida desde el cliente junto con su contador de secuencia. */
export type GameInputMessage = import('../docs/src/core/types.ts').PlayerInput & { seq: number };

/** Eventos que el cliente puede enviar al servidor. */
export interface ClientToServerEvents {
    [SOCKET_EVENTS.ROOM_CREATE]: (payload: { name: string }, ack: (response: RoomResponse) => void) => void;
    [SOCKET_EVENTS.ROOM_JOIN]: (payload: { code: string; name: string }, ack: (response: RoomResponse) => void) => void;
    [SOCKET_EVENTS.ROOM_REJOIN]: (payload: { code: string; token: string }, ack: (response: RoomResponse) => void) => void;
    [SOCKET_EVENTS.ROOM_CONFIG]: (payload: { maxPlayers: number }, ack: (response: RoomResponse) => void) => void;
    [SOCKET_EVENTS.ROOM_START]: (payload: null, ack: (response: RoomResponse) => void) => void;
    [SOCKET_EVENTS.ROOM_LEAVE]: (payload: null, ack: (response: RoomResponse) => void) => void;
    [SOCKET_EVENTS.GAME_INPUT]: (payload: GameInputMessage) => void;
    [SOCKET_EVENTS.PING]: () => void;
}

/** Eventos que el servidor puede enviar al cliente. */
export interface ServerToClientEvents {
    [SOCKET_EVENTS.GAME_START]: (message: GameStartMessage) => void;
    [SOCKET_EVENTS.GAME_STATE]: (message: GameStateMessage) => void;
    [SOCKET_EVENTS.GAME_END]: (message: GameEndMessage) => void;
    [SOCKET_EVENTS.LOBBY_UPDATE]: (message: LobbyUpdateMessage) => void;
    [SOCKET_EVENTS.SERVER_ERROR]: (error: ServerError) => void;
    [SOCKET_EVENTS.PONG]: (message: { serverTime: number }) => void;
}

