/** Identidad que permite recuperar el asiento de un jugador online. */
export interface OnlineIdentity {
  code: string;
  playerId: string;
  token: string;
}

const IDENTITY_KEY = 'war-battle:online-identity';

/**
 * Guarda la identidad de la sala en la sesión de esta pestaña.
 * @param identity Código, jugador y token emitidos por el servidor.
 */
export function saveIdentity(identity: OnlineIdentity): void {
  sessionStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
}

/**
 * Lee la identidad guardada, rechazando datos parciales o dañados.
 * @returns La identidad o null si no existe.
 */
export function loadIdentity(): OnlineIdentity | null {
  const raw = sessionStorage.getItem(IDENTITY_KEY);
  if (raw === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === 'object'
      && value !== null
      && 'code' in value
      && typeof value.code === 'string'
      && 'playerId' in value
      && typeof value.playerId === 'string'
      && 'token' in value
      && typeof value.token === 'string'
    ) {
      return { code: value.code, playerId: value.playerId, token: value.token };
    }
  } catch {
    clearIdentity();
    return null;
  }
  clearIdentity();
  return null;
}

/** Elimina la identidad online de esta pestaña. */
export function clearIdentity(): void {
  sessionStorage.removeItem(IDENTITY_KEY);
}
