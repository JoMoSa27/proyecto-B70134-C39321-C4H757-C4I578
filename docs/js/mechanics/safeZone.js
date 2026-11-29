/** @typedef {import('./types.js').Player} Player */
/** @typedef {import('./types.js').Point} Point */
/** @typedef {import('./types.js').Zone} Zone */
/** @typedef {import('./types.js').ZonePhase} ZonePhase */

// Las fases son siempre las mismas, así nadie depende de la suerte.
/** @type {ZonePhase[]} */
export const ZONE_PHASES = [
    { center: { x: 640, y: 360 }, radius: 740, damagePerSecond: 2 },
    { center: { x: 600, y: 380 }, radius: 450, damagePerSecond: 4 },
    { center: { x: 680, y: 340 }, radius: 260, damagePerSecond: 7 },
    { center: { x: 650, y: 370 }, radius: 120, damagePerSecond: 12 },
];

export const PHASE_DURATION = 90;
export const SHORT_PHASE_DURATION = 45;
export const MIN_PLAYERS_FOR_FULL_TIME = 4;
export const SHRINK_DURATION = 10;
export const ANNOUNCE_TIME = 20;

/**
 * Dice cuánto dura cada fase según cuántos juegan.
 * @param {number} playerCount Jugadores que empezaron la partida.
 * @returns {number} Duración en segundos.
 */
export function getPhaseDuration(playerCount) {
    // Con poca gente la partida va más rápido.
    if (playerCount < MIN_PLAYERS_FOR_FULL_TIME) {
        return SHORT_PHASE_DURATION;
    }
    return PHASE_DURATION;
}

/**
 * Crea la zona como está al empezar la partida.
 * @param {number} playerCount Jugadores que empezaron la partida.
 * @returns {Zone} Zona en la fase 1.
 */
export function createZone(playerCount) {
    const firstPhase = ZONE_PHASES[0];
    return {
        center: { ...firstPhase.center },
        radius: firstPhase.radius,
        phase: 1,
        phaseTimeLeft: getPhaseDuration(playerCount),
        nextCenter: null,
        nextRadius: null,
        shrink: null,
    };
}

/**
 * Devuelve los datos de la fase en la que está la zona.
 * @param {Zone} zone Zona de la partida.
 * @returns {ZonePhase} Datos de la fase actual.
 */
export function getCurrentPhase(zone) {
    return ZONE_PHASES[zone.phase - 1];
}

/**
 * Revisa si la zona ya llegó a su última fase.
 * @param {Zone} zone Zona de la partida.
 * @returns {boolean} Verdadero si ya no quedan fases.
 */
export function isLastPhase(zone) {
    return zone.phase >= ZONE_PHASES.length;
}

/**
 * Mezcla dos números según cuánto se ha avanzado, de 0 a 1.
 * @param {number} from Valor inicial.
 * @param {number} to Valor final.
 * @param {number} progress Avance, de 0 a 1.
 * @returns {number} Valor intermedio.
 */
function mix(from, to, progress) {
    return from + (to - from) * progress;
}

/**
 * Mezcla dos puntos según cuánto se ha avanzado, de 0 a 1.
 * @param {Point} from Punto inicial.
 * @param {Point} to Punto final.
 * @param {number} progress Avance, de 0 a 1.
 * @returns {Point} Punto intermedio.
 */
function mixPoint(from, to, progress) {
    return { x: mix(from.x, to.x, progress), y: mix(from.y, to.y, progress) };
}

/**
 * Pasa la zona a la siguiente fase y empieza a cerrarla.
 * @param {Zone} zone Zona de la partida.
 * @param {number} playerCount Jugadores que empezaron la partida.
 */
export function startNextPhase(zone, playerCount) {
    zone.phase += 1;
    const target = getCurrentPhase(zone);

    // La zona no salta de una vez, se va cerrando poco a poco.
    zone.shrink = {
        fromCenter: { ...zone.center },
        fromRadius: zone.radius,
        toCenter: { ...target.center },
        toRadius: target.radius,
        timeLeft: SHRINK_DURATION,
    };
    zone.phaseTimeLeft = isLastPhase(zone) ? 0 : getPhaseDuration(playerCount);
    clearAnnouncement(zone);
}

/**
 * Revisa si ya es momento de avisar a dónde va la siguiente zona.
 * @param {Zone} zone Zona de la partida.
 * @returns {boolean} Verdadero si faltan 20 segundos o menos.
 */
export function isAnnouncing(zone) {
    return !isLastPhase(zone) && zone.phaseTimeLeft <= ANNOUNCE_TIME;
}

/**
 * Muestra el centro y el radio de la siguiente zona.
 * @param {Zone} zone Zona de la partida.
 */
export function announceNextPhase(zone) {
    const next = ZONE_PHASES[zone.phase];
    zone.nextCenter = { ...next.center };
    zone.nextRadius = next.radius;
}

/**
 * Esconde de nuevo la siguiente zona.
 * @param {Zone} zone Zona de la partida.
 */
export function clearAnnouncement(zone) {
    zone.nextCenter = null;
    zone.nextRadius = null;
}

/**
 * Avisa la siguiente zona solo durante los últimos 20 segundos.
 * @param {Zone} zone Zona de la partida.
 */
export function updateAnnouncement(zone) {
    // Así los jugadores tienen tiempo de decidir hacia dónde ir.
    if (isAnnouncing(zone)) {
        announceNextPhase(zone);
    } else {
        clearAnnouncement(zone);
    }
}

/**
 * Avanza el cierre de la zona mientras se está cerrando.
 * @param {Zone} zone Zona de la partida.
 * @param {number} deltaTime Segundos desde la última vez.
 */
export function updateShrink(zone, deltaTime) {
    const shrink = zone.shrink;
    if (!shrink) {
        return;
    }

    shrink.timeLeft = Math.max(0, shrink.timeLeft - deltaTime);
    const progress = 1 - shrink.timeLeft / SHRINK_DURATION;
    zone.center = mixPoint(shrink.fromCenter, shrink.toCenter, progress);
    zone.radius = mix(shrink.fromRadius, shrink.toRadius, progress);

    if (shrink.timeLeft === 0) {
        zone.shrink = null;
    }
}

/**
 * Hace correr el tiempo de la zona y cambia de fase cuando toca.
 * @param {Zone} zone Zona de la partida.
 * @param {number} deltaTime Segundos desde la última vez.
 * @param {number} playerCount Jugadores que empezaron la partida.
 */
export function updateZoneTimer(zone, deltaTime, playerCount) {
    updateShrink(zone, deltaTime);

    // En la última fase la zona ya no se cierra más.
    if (isLastPhase(zone)) {
        return;
    }

    zone.phaseTimeLeft = Math.max(0, zone.phaseTimeLeft - deltaTime);
    if (zone.phaseTimeLeft === 0) {
        startNextPhase(zone, playerCount);
        return;
    }
    updateAnnouncement(zone);
}

/**
 * Revisa si un jugador quedó fuera de la zona.
 * @param {Player} player Jugador a revisar.
 * @param {Zone} zone Zona de la partida.
 * @returns {boolean} Verdadero si está fuera.
 */
export function isOutsideZone(player, zone) {
    const distance = Math.hypot(player.x - zone.center.x, player.y - zone.center.y);
    return distance > zone.radius;
}

/**
 * Le quita vida a un jugador y lo elimina si llega a cero.
 * @param {Player} player Jugador que recibe el daño.
 * @param {number} damage Vida que pierde.
 * @returns {boolean} Verdadero si con esto quedó eliminado.
 */
export function damagePlayer(player, damage) {
    player.health = Math.max(0, player.health - damage);
    if (player.health > 0) {
        return false;
    }
    player.alive = false;
    return true;
}

/**
 * Lastima a todos los que siguen vivos fuera de la zona.
 * @param {Player[]} players Jugadores de la partida.
 * @param {Zone} zone Zona de la partida.
 * @param {number} deltaTime Segundos desde la última vez.
 * @returns {Player[]} Jugadores que la zona eliminó en este momento.
 */
export function applyZoneDamage(players, zone, deltaTime) {
    // Entre más avanza la partida, más duele quedarse afuera.
    const damage = getCurrentPhase(zone).damagePerSecond * deltaTime;
    const eliminated = [];

    for (const player of players) {
        if (player.alive && isOutsideZone(player, zone) && damagePlayer(player, damage)) {
            eliminated.push(player);
        }
    }
    return eliminated;
}
