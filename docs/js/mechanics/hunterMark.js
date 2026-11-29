/** @typedef {import('./types.js').GameState} GameState */
/** @typedef {import('./types.js').Player} Player */

/**
 * Busca al jugador que tiene la marca del cazador.
 * @param {GameState} state Estado de la partida.
 * @returns {Player | null} El cazador, o null si no hay.
 */
export function getHunter(state) {
    return state.players.find((player) => player.id === state.hunterId) ?? null;
}

/**
 * Busca al jugador vivo con más eliminaciones.
 * @param {Player[]} players Jugadores de la partida.
 * @returns {Player | null} El que más lleva, o null si nadie tiene.
 */
export function findTopKiller(players) {
    let top = null;
    for (const player of players) {
        if (player.alive && player.kills > 0 && (!top || player.kills > top.kills)) {
            top = player;
        }
    }
    return top;
}

/**
 * Le pone la marca a un jugador, o se la quita a todos con null.
 * @param {GameState} state Estado de la partida.
 * @param {Player | null} player Nuevo cazador.
 * @returns {boolean} Verdadero si la marca cambió de dueño.
 */
export function setHunter(state, player) {
    const newId = player ? player.id : null;
    const changed = state.hunterId !== newId;
    state.hunterId = newId;
    return changed;
}

/**
 * Revisa la marca justo después de que alguien elimina a otro.
 * @param {GameState} state Estado de la partida.
 * @param {Player} killer Jugador que acaba de eliminar a alguien.
 * @returns {boolean} Verdadero si la marca cambió de dueño.
 */
export function updateHunterAfterKill(state, killer) {
    const hunter = getHunter(state);

    // Basta con alcanzar al cazador para quitarle la marca.
    if (killer.alive && (!hunter || killer.kills >= hunter.kills)) {
        return setHunter(state, killer);
    }
    return false;
}

/**
 * Si el cazador ya no está vivo, la marca pasa al que más lleva.
 * @param {GameState} state Estado de la partida.
 * @returns {boolean} Verdadero si la marca cambió de dueño.
 */
export function keepHunterAlive(state) {
    const hunter = getHunter(state);
    if (hunter && hunter.alive) {
        return false;
    }
    return setHunter(state, findTopKiller(state.players));
}
