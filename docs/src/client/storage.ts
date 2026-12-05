/*
 * Lo que el juego recuerda entre visitas: El nombre del jugador y sus
 * mejores marcadores.
 *
 * Si el navegador no deja guardar nada, el juego sigue igual, solo que
 * no se acuerda.
 */

const STORAGE_KEY = "war-battle:datos";

/** Versión de los datos. Si cambia, lo viejo se borra. */
const STORAGE_VERSION = 1;

/** Máximo de marcadores que se guardan. */
const MAX_SCORES = 20;

/** Largo máximo del nombre, igual que en la sala. */
const MAX_NAME_LENGTH = 16;

/** Una partida jugada, vista desde un jugador. */
export interface MatchScore {
  /** Día en que se jugó. */
  date: string;
  name: string;
  placement: number;
  eliminations: number;
  /** Segundos que sobrevivió. */
  survivalTime: number;
}

/** Todo lo que se guarda, junto con su versión. */
interface StoredData {
  version: number;
  playerName: string | null;
  scores: MatchScore[];
}

/**
 * Lee el nombre que el jugador usó la última vez.
 * @returns El nombre guardado, o vacío si no hay.
 */
export function getPlayerName(): string {
  return readData().playerName ?? "";
}

/**
 * Guarda el nombre del jugador para la próxima visita.
 * @param name Nombre escrito por el jugador.
 */
export function setPlayerName(name: string): void {
  const cleanName = name.trim().slice(0, MAX_NAME_LENGTH);
  if (cleanName === "") {
    return;
  }
  const data = readData();
  data.playerName = cleanName;
  writeData(data);
}

/**
 * Agrega el marcador de una partida y se queda solo con los mejores.
 * @param score Marcador de la partida.
 */
export function addMatchScore(score: MatchScore): void {
  if (!isValidScore(score)) {
    return;
  }
  const data = readData();
  data.scores = [...data.scores, score]
    .sort(compareScores)
    .slice(0, MAX_SCORES);
  writeData(data);
}

/**
 * Devuelve los mejores marcadores guardados.
 * @param count Cuántos se quieren.
 * @returns Los mejores, del mejor al peor.
 */
export function getTopScores(count: number): MatchScore[] {
  return readData().scores.slice(0, Math.max(0, count));
}

/**
 * Ordena del mejor al peor: Primero el puesto, después las eliminaciones
 * y al final quien aguantó más.
 * @param a Un marcador.
 * @param b Otro marcador.
 * @returns Negativo si a va primero.
 */
function compareScores(a: MatchScore, b: MatchScore): number {
  return (
    a.placement - b.placement ||
    b.eliminations - a.eliminations ||
    b.survivalTime - a.survivalTime
  );
}

/**
 * Revisa que un marcador tenga lo que debe tener.
 * @param score Marcador a revisar.
 * @returns Verdadero si se puede guardar.
 */
function isValidScore(score: unknown): score is MatchScore {
  if (typeof score !== "object" || score === null) {
    return false;
  }
  const candidate = score as Partial<MatchScore>;
  return (
    typeof candidate.date === "string" &&
    typeof candidate.name === "string" &&
    Number.isFinite(candidate.placement) &&
    Number.isFinite(candidate.eliminations) &&
    Number.isFinite(candidate.survivalTime)
  );
}

/**
 * Datos vacíos, para cuando no hay nada guardado.
 * @returns Datos sin nombre ni marcadores.
 */
function emptyData(): StoredData {
  return { version: STORAGE_VERSION, playerName: null, scores: [] };
}

/**
 * Lee lo guardado. Si no se puede leer o está dañado, empieza de cero.
 * @returns Los datos guardados.
 */
function readData(): StoredData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return emptyData();
    }
    const saved = JSON.parse(raw) as Partial<StoredData>;
    if (saved.version !== STORAGE_VERSION) {
      return emptyData();
    }
    return {
      version: STORAGE_VERSION,
      playerName:
        typeof saved.playerName === "string" ? saved.playerName : null,
      scores: Array.isArray(saved.scores)
        ? saved.scores.filter(isValidScore)
        : [],
    };
  } catch {
    return emptyData();
  }
}

/**
 * Guarda los datos. Si el navegador no deja, no pasa nada.
 * @param data Datos a guardar.
 */
function writeData(data: StoredData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Si no hay espacio o está bloqueado, esta vez no se guarda.
  }
}
