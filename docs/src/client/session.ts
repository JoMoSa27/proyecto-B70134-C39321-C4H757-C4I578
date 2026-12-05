/*
 * Datos que pasan de una página a otra dentro de la misma pestaña:
 * lobby → juego (configuración) y juego → resultados (tabla final).
 * Se guardan en sessionStorage y se derivan del estado; no son una
 * segunda fuente de verdad durante la partida.
 */
import type { MatchResults, MatchSetup } from '../core/types.ts';

const SETUP_KEY = 'war-battle:match-setup';
const RESULTS_KEY = 'war-battle:match-results';


const ONLINE_SESSION_KEY = 'war-battle:online-session';
const ONLINE_KEY = 'war-battle:online-room';
const OWN_PLAYER_KEY = 'war-battle:own-player';
/**
 * Representa la sesión activa de un jugador conectado a una sala en línea.
 */
export interface OnlineSession {
    roomId: string;
    playerId: string;
}

/** Configuración usada si se abre juego.html sin pasar por el lobby. */
export const DEFAULT_SETUP: MatchSetup = {
  mode: 'local',
  participants: [
    { name: 'Jugador_01', controller: 'local-1' },
    { name: 'Jugador_02', controller: 'local-2' },
  ],
};

/**
 * Guarda la configuración elegida en el lobby.
 * @param setup Participantes de la partida.
 */
export function saveMatchSetup(setup: MatchSetup): void {
  sessionStorage.setItem(SETUP_KEY, JSON.stringify(setup));
}

/**
 * Lee la tabla final de la última partida.
 * @returns El resumen guardado, o null si no hay partida terminada.
 */
export function loadMatchResults(): MatchResults | null {
  const saved = readJson<MatchResults>(RESULTS_KEY);
  return saved && Array.isArray(saved.rows) ? saved : null;
}

/**
 * Lee la configuración guardada por el lobby.
 * @returns La configuración guardada, o DEFAULT_SETUP si no hay una válida.
 */
export function loadMatchSetup(): MatchSetup {
  const saved = readJson<MatchSetup>(SETUP_KEY);
  return saved && Array.isArray(saved.participants) ? saved : DEFAULT_SETUP;
}

/**
 * Guarda la tabla final para que la muestre resultados.html.
 * @param results Resumen de la partida terminada.
 * @param ownPlayerId Jugador de esta ventana en una partida online; null en el resto de modos.
 */
export function saveMatchResults(results: MatchResults, ownPlayerId: string | null = null): void {
  sessionStorage.setItem(RESULTS_KEY, JSON.stringify(results));
  if (ownPlayerId === null) {
    sessionStorage.removeItem(OWN_PLAYER_KEY);
  } else {
    sessionStorage.setItem(OWN_PLAYER_KEY, ownPlayerId);
  }
}


/**
 * Lee el jugador de esta ventana en la última partida online.
 * @returns Su identificador, o null si la última partida no fue online.
 */
export function loadOwnPlayerId(): string | null {
  return sessionStorage.getItem(OWN_PLAYER_KEY);
}

/**
 * Lee y decodifica un valor JSON de sessionStorage.
 * @param key Clave a leer.
 * @returns El valor decodificado, o null si no existe o está dañado.
 */
function readJson<T>(key: string): T | null {
  const raw = sessionStorage.getItem(key);
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Guarda los identificadores de la sesión online.
 * @param session Identificadores asignados por el servidor.
 */
export function saveOnlineSession(session: OnlineSession): void {
    sessionStorage.setItem(ONLINE_SESSION_KEY, JSON.stringify(session));
}

/**
 * Recupera los identificadores de la sesión online.
 * @returns La sesión guardada o null si no existe.
 */
export function loadOnlineSession(): OnlineSession | null {
    const saved = readJson<OnlineSession>(ONLINE_SESSION_KEY);

    if (
        !saved ||
        typeof saved.roomId !== 'string' ||
        typeof saved.playerId !== 'string'
    ) {
        return null;
    }

    return saved;
}

/**
 * Elimina los datos de la sesión online.
 */
export function clearOnlineSession(): void {
    sessionStorage.removeItem(ONLINE_SESSION_KEY);
}

/**
 * Guarda a qué sala online se quiere entrar desde el lobby.
 * @param roomId Código de la sala, o null para crear una nueva.
 */
export function saveOnlineRoom(roomId: string | null): void {
  sessionStorage.setItem(ONLINE_KEY, JSON.stringify({ roomId }));
}

/**
 * Lee la sala online elegida en el lobby.
 * @returns El código de la sala, o null si hay que crear una nueva.
 */
export function loadOnlineRoom(): string | null {
  const saved = readJson<{ roomId: string | null }>(ONLINE_KEY);
  return typeof saved?.roomId === 'string' ? saved.roomId : null;
}

const NOTICE_KEY = 'war-battle:aviso-pendiente';

/**
 * Deja un aviso para mostrarlo en la próxima página que se abra en esta
 * pestaña, por ejemplo en el inicio después de que la sala desaparece.
 * @param message Texto del aviso.
 */
export function queueNotice(message: string): void {
  try {
    sessionStorage.setItem(NOTICE_KEY, message);
  } catch {
    // Sin almacenamiento el aviso se pierde, pero la navegación sigue.
  }
}

/**
 * Lee y borra el aviso pendiente, para que se muestre una sola vez.
 * @returns El aviso pendiente, o null si no hay.
 */
export function takeNotice(): string | null {
  try {
    const message = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    return message;
  } catch {
    return null;
  }
}
