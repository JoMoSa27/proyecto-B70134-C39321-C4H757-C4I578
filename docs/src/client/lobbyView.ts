/*
 * Lógica sin DOM del inicio y de la sala de espera online: validar el nombre y
 * el código, traducir errores de sala y convertir un `lobby:update` en lo que
 * se debe dibujar. Al no tocar el documento se prueba con node:test.
 */
import type { LobbyUpdateMessage, ServerErrorCode } from '../../../server/protocol.ts';
import { MIN_PLAYERS } from '../core/config.ts';

/** Largo mínimo del nombre; el servidor usa el mismo rango. */
export const MIN_NAME_LENGTH = 1;

/** Largo máximo del nombre; el servidor usa el mismo rango. */
export const MAX_NAME_LENGTH = 16;

/** Límite de jugadores más bajo que acepta el servidor para una sala. */
export const MIN_ROOM_LIMIT = 2;

/** Límite de jugadores más alto que acepta el servidor para una sala. */
export const MAX_ROOM_LIMIT = 8;

/** Marca que se muestra junto al nombre de un jugador de la sala. */
export type LobbyMark = 'Anfitrión' | 'Tú' | 'Desconectado';

/** Resultado de validar el nombre escrito en el inicio. */
export type NameValidation = { ok: true; name: string } | { ok: false; message: string };

/** Un jugador listo para dibujarse en la lista de la sala. */
export interface LobbyPlayerView {
  /** Identificador del jugador en la sala. */
  id: string;
  name: string;
  connected: boolean;
  marks: LobbyMark[];
}

/** Todo lo que el lobby online necesita dibujar a partir de un `lobby:update`. */
export interface LobbyView {
  code: string;
  /** Texto del contador, por ejemplo «3 de 8 jugadores». */
  counter: string;
  players: LobbyPlayerView[];
  /** Verdadero si esta ventana es la del anfitrión. */
  isHost: boolean;
  /** Límite de jugadores actual de la sala. */
  maxPlayers: number;
  /** Límite más bajo que se puede elegir: no menos que los jugadores presentes. */
  lowestSelectableLimit: number;
  connectedCount: number;
  /** Verdadero si el botón «Iniciar partida» debe estar habilitado. */
  canStart: boolean;
  /** Explica por qué no se puede iniciar; vacío si se puede o no aplica. */
  startHint: string;
  /** Verdadero mientras la sala espera; falso si la partida ya empezó. */
  waiting: boolean;
}

/** Mensajes bajo el campo de código para los errores de sala conocidos. */
const ROOM_ERROR_MESSAGES: Partial<Record<ServerErrorCode, string>> = {
  ROOM_NOT_FOUND: 'No existe una sala con ese código.',
  ROOM_FULL: 'La sala está llena.',
  MATCH_IN_PROGRESS: 'La partida de esa sala ya empezó.',
};

/**
 * Valida el nombre escrito en el inicio: de 1 a 16 caracteres sin contar los
 * espacios de los extremos.
 * @param raw Texto del campo.
 * @returns El nombre limpio, o el mensaje que se muestra bajo el campo.
 */
export function validateNickname(raw: string): NameValidation {
  const name = raw.trim();
  if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      message: `El nombre debe tener entre ${MIN_NAME_LENGTH} y ${MAX_NAME_LENGTH} caracteres.`,
    };
  }
  return { ok: true, name };
}

/**
 * Deja el código de sala como lo guarda el servidor.
 * @param raw Texto del campo de código.
 * @returns El código sin espacios en los extremos y en mayúsculas.
 */
export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/**
 * Traduce un error de sala al texto que se muestra bajo el campo.
 * @param code Código de error del servidor.
 * @param fallback Mensaje del servidor, para los códigos sin texto propio.
 * @returns Mensaje para el jugador.
 */
export function describeRoomError(code: ServerErrorCode | undefined, fallback: string): string {
  return (code && ROOM_ERROR_MESSAGES[code]) ?? fallback;
}

/**
 * Arma las marcas de un jugador en el orden en que se muestran.
 * @param isHost Si es el anfitrión.
 * @param isYou Si es el jugador de esta ventana.
 * @param connected Si está conectado.
 * @returns Las marcas que le corresponden.
 */
function buildMarks(isHost: boolean, isYou: boolean, connected: boolean): LobbyMark[] {
  const marks: LobbyMark[] = [];
  if (isHost) {
    marks.push('Anfitrión');
  }
  if (isYou) {
    marks.push('Tú');
  }
  if (!connected) {
    marks.push('Desconectado');
  }
  return marks;
}

/**
 * Convierte un `lobby:update` en lo que se dibuja en el lobby online.
 * @param lobby Resumen de la sala enviado por el servidor.
 * @param ownPlayerId Identificador del jugador de esta ventana, o null si no se conoce.
 * @returns Datos listos para dibujar.
 */
export function buildLobbyView(lobby: LobbyUpdateMessage, ownPlayerId: string | null): LobbyView {
  const players = lobby.players.map((player): LobbyPlayerView => ({
    id: player.playerId,
    name: player.name,
    connected: player.connected,
    marks: buildMarks(player.playerId === lobby.hostId, player.playerId === ownPlayerId, player.connected),
  }));
  const connectedCount = players.filter((player) => player.connected).length;
  const waiting = lobby.status === 'waiting';
  const enoughPlayers = connectedCount >= MIN_PLAYERS;
  return {
    code: lobby.code,
    counter: `${players.length} de ${lobby.maxPlayers} jugadores`,
    players,
    isHost: ownPlayerId !== null && lobby.hostId === ownPlayerId,
    maxPlayers: lobby.maxPlayers,
    lowestSelectableLimit: Math.max(MIN_ROOM_LIMIT, players.length),
    connectedCount,
    canStart: waiting && enoughPlayers,
    startHint: waiting && !enoughPlayers ? `Se necesitan al menos ${MIN_PLAYERS} jugadores conectados.` : '',
    waiting,
  };
}
