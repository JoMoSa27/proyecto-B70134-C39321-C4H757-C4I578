/**
 * nombres de eventos compartidos entre el cliente y el servidor
 * para la comunicación.
 */
export const SOCKET_EVENTS = {
    ROOM_CREATE: 'room:create',
    ROOM_JOIN: 'room:join',
    ROOM_START: 'room:start',

    GAME_INPUT: 'game:input',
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
    | 'RATE_LIMITED';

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
    playerId?: string;
    error?: ServerError;
}

/**
 * Carga útil enviada en eventos de sincronización del estado de la partida
 */
export interface GameStateMessage {
    state: object;
    serverTime: number;
}

/**
 * Carga útil enviada al concluir una partida
 */
export interface GameEndMessage {
    results: import('../docs/src/core/types.ts').MatchResults;
}
