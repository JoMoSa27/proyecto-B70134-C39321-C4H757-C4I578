/** @typedef {import('./types.js').Armory} Armory */
/** @typedef {import('./types.js').Player} Player */
/** @typedef {import('./types.js').WeaponId} WeaponId */

/**
 * Lo que recogió un jugador en una armería.
 * @typedef {object} Pickup
 * @property {Player} player Jugador que la recogió.
 * @property {Armory} armory Armería de donde salió el arma.
 */

export const RESPAWN_TIME = 45;
export const ARMORY_RADIUS = 24;

/** @type {Record<WeaponId, number>} */
export const WEAPON_AMMO = {
    pistola: 12,
    rifle: 30,
    escopeta: 8,
    cuchillo: 0,
};

// Siempre están en el mismo lugar, así todos saben a dónde ir.
/** @type {{ id: string, position: { x: number, y: number }, weapon: WeaponId }[]} */
export const ARMORY_LIST = [
    { id: 'armeria-1', position: { x: 200, y: 150 }, weapon: 'rifle' },
    { id: 'armeria-2', position: { x: 1080, y: 150 }, weapon: 'escopeta' },
    { id: 'armeria-3', position: { x: 640, y: 120 }, weapon: 'cuchillo' },
    { id: 'armeria-4', position: { x: 200, y: 570 }, weapon: 'escopeta' },
    { id: 'armeria-5', position: { x: 1080, y: 570 }, weapon: 'rifle' },
    { id: 'armeria-6', position: { x: 640, y: 600 }, weapon: 'cuchillo' },
];

/**
 * Crea las seis armerías listas para usar.
 * @returns {Armory[]} Armerías al empezar la partida.
 */
export function createArmories() {
    return ARMORY_LIST.map((armory) => ({
        id: armory.id,
        position: { ...armory.position },
        weapon: armory.weapon,
        available: true,
        respawnTimeLeft: 0,
    }));
}

/**
 * Revisa si el jugador está parado encima de la armería.
 * @param {Player} player Jugador a revisar.
 * @param {Armory} armory Armería a revisar.
 * @returns {boolean} Verdadero si está encima.
 */
export function isOnArmory(player, armory) {
    const distance = Math.hypot(player.x - armory.position.x, player.y - armory.position.y);
    return distance <= ARMORY_RADIUS;
}

/**
 * Revisa si el jugador puede tomar el arma de esa armería.
 * @param {Player} player Jugador a revisar.
 * @param {Armory} armory Armería a revisar.
 * @returns {boolean} Verdadero si la puede tomar.
 */
export function canPickUp(player, armory) {
    return player.alive && armory.available && isOnArmory(player, armory);
}

/**
 * Le da al jugador el arma nueva con su munición completa.
 * @param {Player} player Jugador que recibe el arma.
 * @param {WeaponId} weapon Arma que recibe.
 */
export function giveWeapon(player, weapon) {
    player.weapon = weapon;
    player.ammo = WEAPON_AMMO[weapon];
}

/**
 * Deja la armería vacía hasta que vuelva a tener arma.
 * @param {Armory} armory Armería que se acaba de usar.
 */
export function markArmoryUsed(armory) {
    armory.available = false;
    armory.respawnTimeLeft = RESPAWN_TIME;
}

/**
 * Si el jugador está sobre una armería disponible, toma su arma.
 * @param {Player} player Jugador a revisar.
 * @param {Armory[]} armories Armerías del mapa.
 * @returns {Armory | null} Armería que usó, o null si ninguna.
 */
export function pickUpArmory(player, armories) {
    const armory = armories.find((candidate) => canPickUp(player, candidate));
    if (!armory) {
        return null;
    }
    giveWeapon(player, armory.weapon);
    markArmoryUsed(armory);
    return armory;
}

/**
 * Cuenta el tiempo de una armería vacía y la rellena cuando toca.
 * @param {Armory} armory Armería a actualizar.
 * @param {number} deltaTime Segundos desde la última vez.
 */
export function updateArmoryTimer(armory, deltaTime) {
    if (armory.available) {
        return;
    }
    armory.respawnTimeLeft = Math.max(0, armory.respawnTimeLeft - deltaTime);
    if (armory.respawnTimeLeft === 0) {
        armory.available = true;
    }
}

/**
 * Hace todo lo de las armerías en un momento del juego.
 * @param {Player[]} players Jugadores de la partida.
 * @param {Armory[]} armories Armerías del mapa.
 * @param {number} deltaTime Segundos desde la última vez.
 * @returns {Pickup[]} Lo que se recogió en este momento.
 */
export function updateArmories(players, armories, deltaTime) {
    armories.forEach((armory) => updateArmoryTimer(armory, deltaTime));

    const pickups = [];
    for (const player of players) {
        const armory = pickUpArmory(player, armories);
        if (armory) {
            pickups.push({ player, armory });
        }
    }
    return pickups;
}
