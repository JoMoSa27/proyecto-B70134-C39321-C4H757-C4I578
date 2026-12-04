/*
 * Pruebas del núcleo del juego, sin navegador: npm test
 * Cada mecánica nueva debería agregar aquí sus casos.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createEffectsLayer } from '../docs/src/client/rendering/effects.ts';
import { drawViewMinimap, renderMinimap } from '../docs/src/client/rendering/minimap.ts';
import { DEFAULT_MAP } from '../docs/src/core/map.ts';
import { isBlocked } from '../docs/src/core/mechanics/collisions.ts';
import { PLAYER_RADIUS, PLAYER_SPEED, TICK_DURATION, ZONE_ANNOUNCE_TIME, GRENADE_THROW_COOLDOWN  } from '../docs/src/core/config.ts';
import { createSlot, ITEMS } from '../docs/src/core/items.ts';
import { applyDamage } from '../docs/src/core/match.ts';
import { updateHunterMark } from '../docs/src/core/mechanics/hunterMark.ts';
import { createInitialState, startMatch } from '../docs/src/core/state.ts';
import { step } from '../docs/src/core/simulation.ts';
import { throwGrenade, updateGrenades, updateSmokeClouds } from '../docs/src/core/mechanics/grenades.ts';

/** Mapa pequeño sin obstáculos salvo un muro, para pruebas. */
const TEST_MAP = {
  width: 1000,
  height: 1000,
  obstacles: [{ id: 'muro', x: 600, y: 0, width: 50, height: 1000 }],
  spawnPoints: [{ x: 100, y: 500 }, { x: 400, y: 500 }, { x: 300, y: 300 }],
  armorySpots: [],
  supplySpots: [],
};

const IDLE = { moveX: 0, moveY: 0, aimAngle: null, use: false, selectSlot: null, drop: false };

/**
 * Crea una partida en curso con aparición en orden fijo.
 * @param count Jugadores.
 * @returns Estado en curso.
 */
function runningMatch(count = 2) {
  const participants = Array.from({ length: count }, (_, index) => ({ name: `J${index + 1}`, controller: 'local-1' }));
  const state = createInitialState({ mode: 'local', participants }, () => 0.999, TEST_MAP);
  state.players.forEach((player, index) => Object.assign(player, TEST_MAP.spawnPoints[index]));
  startMatch(state);
  return state;
}

/**
 * Ejecuta varios ticks con la misma entrada.
 * @param state Estado de la partida.
 * @param ticks Cantidad de ticks.
 * @param inputsById Entrada por id de jugador.
 */
function run(state, ticks, inputsById = {}) {
  const inputs = new Map(Object.entries(inputsById).map(([id, input]) => [id, { ...IDLE, ...input }]));
  for (let index = 0; index < ticks; index += 1) {
    step(state, inputs, TICK_DURATION);
  }
}

describe('estado y fin de partida', () => {
  it('empieza en espera, con pistola y vida completa', () => {
    const state = createInitialState({ mode: 'local', participants: [{ name: 'A', controller: 'local-1' }, { name: 'B', controller: 'local-2' }] });
    assert.equal(state.status, 'waiting');
    assert.equal(state.players[0].inventory[0].itemId, 'pistol');
    assert.equal(state.players[0].health, 100);
    assert.equal(state.armories.length, 6);
  });

  it('gana el último vivo y la tabla queda en orden inverso de eliminación', () => {
    const state = runningMatch(3);
    const [first, second, third] = state.players;
    applyDamage(state, third, 100, first.id, 'projectile');
    run(state, 1);
    applyDamage(state, second, 100, null, 'zone');
    run(state, 1);
    assert.equal(state.status, 'finished');
    assert.equal(state.winnerId, first.id);
    assert.deepEqual(state.results.rows.map((row) => row.name), ['J1', 'J2', 'J3']);
    assert.equal(first.eliminations, 1);
  });

  it('es empate si los dos últimos caen en el mismo tick', () => {
    const state = runningMatch(2);
    applyDamage(state, state.players[0], 100, null, 'zone');
    applyDamage(state, state.players[1], 100, null, 'zone');
    run(state, 1);
    assert.equal(state.isDraw, true);
    assert.equal(state.winnerId, null);
  });
});

describe('modo práctica', () => {
  it('con un solo jugador la partida sigue y termina solo cuando muere', () => {
    const state = createInitialState({ mode: 'practice', participants: [{ name: 'Ana', controller: 'local-1' }] }, () => 0.999, TEST_MAP);
    startMatch(state);
    run(state, 30);
    assert.equal(state.status, 'running');
    applyDamage(state, state.players[0], 100, null, 'zone');
    run(state, 1);
    assert.equal(state.status, 'finished');
    assert.equal(state.winnerId, null);
    assert.equal(state.isDraw, false);
    assert.equal(state.results.rows[0].placement, 1);
  });

  it('fuera de la práctica se necesitan al menos 2 jugadores', () => {
    assert.throws(() => createInitialState({ mode: 'local', participants: [{ name: 'Ana', controller: 'local-1' }] }));
  });
});

describe('movimiento', () => {
  it('acelera de forma gradual y luego va a velocidad constante, también en diagonal', () => {
    const state = runningMatch();
    const player = state.players[0];
    const inputs = { [player.id]: { moveX: 1, moveY: 1 } };
    run(state, 1, inputs);
    assert.ok(Math.hypot(player.velocityX, player.velocityY) < PLAYER_SPEED, 'no arranca de golpe');
    run(state, 5, inputs);
    const start = { x: player.x, y: player.y };
    run(state, 30, inputs);
    const moved = Math.hypot(player.x - start.x, player.y - start.y);
    assert.ok(Math.abs(moved - PLAYER_SPEED) < 1, `recorrió ${moved}`);
  });

  it('frena al soltar las teclas', () => {
    const state = runningMatch();
    const player = state.players[1];
    run(state, 10, { [player.id]: { moveY: 1 } });
    run(state, 5);
    assert.equal(player.velocityY, 0);
  });

  it('el apuntado gira de forma gradual, sin saltos', () => {
    const state = runningMatch();
    const player = state.players[0];
    run(state, 1, { [player.id]: { aimAngle: Math.PI } });
    assert.ok(player.aimAngle > 0 && player.aimAngle < Math.PI, `ángulo ${player.aimAngle}`);
    run(state, 15, { [player.id]: { aimAngle: Math.PI } });
    assert.ok(Math.abs(Math.abs(player.aimAngle) - Math.PI) < 1e-9);
  });

  it('se detiene en el muro y no sale del mapa', () => {
    const state = runningMatch();
    const [left, right] = state.players;
    run(state, 120, { [left.id]: { moveX: -1 }, [right.id]: { moveX: 1 } });
    assert.ok(Math.abs(left.x - PLAYER_RADIUS) < 0.1, `quedó en ${left.x}`);
    assert.ok(Math.abs(right.x - (600 - PLAYER_RADIUS)) < 0.1, `quedó en ${right.x}`);
  });
});

describe('disparo e impactos', () => {
  it('gasta munición, respeta la cadencia y daña al rival', () => {
    const state = runningMatch();
    const [shooter, target] = state.players;
    run(state, 1, { [shooter.id]: { use: true, aimAngle: 0 } });
    assert.equal(shooter.inventory[0].ammo, 8);
    run(state, 2, { [shooter.id]: { use: true } });
    assert.equal(shooter.inventory[0].ammo, 8, 'la cadencia impide el segundo disparo');
    run(state, 30);
    assert.equal(target.health, 80);
    assert.equal(state.projectiles.length, 0);
  });

  it('el proyectil desaparece contra un obstáculo sin hacer daño', () => {
    const state = runningMatch();
    const [, shooter] = state.players;
    shooter.x = 560;
    run(state, 1, { [shooter.id]: { use: true, aimAngle: 0 } });
    run(state, 10);
    assert.equal(state.projectiles.length, 0);
    assert.equal(state.players[0].health, 100);
  });

  it('la asistencia de puntería corrige un apuntado casi alineado', () => {
    const state = runningMatch();
    const [shooter, target] = state.players;
    target.y += 40;
    run(state, 1, { [shooter.id]: { use: true } });
    run(state, 30);
    assert.equal(target.health, 80);
  });

  it('la asistencia no apunta a quien está en el humo', () => {
    const state = runningMatch();
    const [shooter, target] = state.players;
    target.y += 40;
    state.smokeClouds.push({ id: 'humo', position: { x: target.x, y: target.y }, radius: 100, timeLeft: 10 });
    run(state, 1, { [shooter.id]: { use: true } });
    run(state, 30);
    assert.equal(target.health, 100);
  });

  it('sin cargador ni reserva no dispara y avisa', () => {
    const state = runningMatch();
    const shooter = state.players[0];
    shooter.inventory[0].ammo = 0;
    shooter.inventory[0].reserveAmmo = 0;
    run(state, 1, { [shooter.id]: { use: true } });
    assert.equal(state.projectiles.length, 0);
    assert.ok(state.events.some((event) => event.type === 'out-of-ammo'));
  });
});

describe('zona segura', () => {
  it('anuncia la siguiente zona 20 s antes y luego cambia de fase', () => {
    const state = runningMatch();
    const ticksToAnnounce = Math.ceil((state.zone.phaseTimeLeft - ZONE_ANNOUNCE_TIME) / TICK_DURATION) + 1;
    run(state, ticksToAnnounce);
    assert.notEqual(state.zone.nextCenter, null);
    run(state, Math.ceil(ZONE_ANNOUNCE_TIME / TICK_DURATION) + 1);
    assert.equal(state.zone.phase, 2);
    assert.notEqual(state.zone.shrink, null);
  });

  it('daña a quien está fuera según la fase', () => {
    const state = runningMatch();
    state.zone.radius = 10;
    run(state, 30);
    assert.ok(Math.abs(state.players[0].health - 98) < 0.01, `vida ${state.players[0].health}`);
  });
});

/**
 * Pone una granada en una ranura del jugador y la deja como ranura activa.
 * @param player Jugador.
 * @param itemId 'frag-grenade' o 'smoke-grenade'.
 * @param quantity Unidades en la ranura.
 */
function giveGrenade(player, itemId, quantity = 2) {
  player.inventory[1] = { ...createSlot(itemId), quantity };
  player.activeSlot = 1;
}

/**
 * Agrega una granada en vuelo a punto de estallar (mecha casi agotada).
 * @param state Estado de la partida.
 * @param ownerId Quién la lanzó.
 * @param itemId Tipo de granada.
 * @param x Posición x donde estalla.
 * @param y Posición y donde estalla.
 */
function placePrimedGrenade(state, ownerId, itemId, x, y) {
  state.grenades.push({ id: 'granada-prueba', ownerId, itemId, x, y, targetX: x, targetY: y, fuseTimeLeft: 0.01 });
}

/**
 * Compara dos números con tolerancia.
 * @param actual Valor obtenido.
 * @param expected Valor esperado.
 * @param epsilon Tolerancia.
 */
function assertClose(actual, expected, epsilon = 0.01) {
  assert.ok(Math.abs(actual - expected) < epsilon, `esperaba ${expected}, llegó ${actual}`);
}

describe('granadas', () => {
  it('sale desde el jugador hacia donde apunta, con la mecha del catálogo', () => {
    const state = runningMatch();
    const thrower = state.players[0];
    const item = ITEMS['frag-grenade'];
    giveGrenade(thrower, 'frag-grenade');

    thrower.aimAngle = 0;
    throwGrenade(state, thrower, 1);
    const right = state.grenades[0];
    assert.equal(right.ownerId, thrower.id);
    assertClose(right.x, thrower.x);
    assertClose(right.targetX, thrower.x + item.throwDistance);
    assertClose(right.targetY, thrower.y);
    assertClose(right.fuseTimeLeft, item.fuseTime);

    thrower.aimAngle = Math.PI / 2;
    throwGrenade(state, thrower, 1);
    const down = state.grenades[1];
    assertClose(down.targetX, thrower.x);
    assertClose(down.targetY, thrower.y + item.throwDistance);
    assert.ok(state.events.some((event) => event.type === 'grenade-thrown'));
  });

  it('la cantidad baja de 2 a 1 y luego la ranura queda vacía', () => {
    const state = runningMatch();
    const thrower = state.players[0];
    giveGrenade(thrower, 'frag-grenade', 2);
    throwGrenade(state, thrower, 1);
    assert.equal(thrower.inventory[1].quantity, 1);
    throwGrenade(state, thrower, 1);
    assert.equal(thrower.inventory[1], null);
    assert.equal(state.grenades.length, 2);
  });

  it('al usarla desde el teclado se lanza una sola vez y deja enfriamiento', () => {
    const state = runningMatch();
    const [thrower, rival] = state.players;
    rival.x = 100;
    rival.y = 900;
    giveGrenade(thrower, 'frag-grenade', 2);
    run(state, 1, { [thrower.id]: { use: true } });
    assert.equal(state.grenades.length, 1);
    assert.equal(thrower.inventory[1].quantity, 1);
    assert.ok(thrower.useCooldown > 0 && thrower.useCooldown <= GRENADE_THROW_COOLDOWN);
  });

  it('vuela hacia el objetivo sin pasarse', () => {
    const state = runningMatch();
    const thrower = state.players[0];
    giveGrenade(thrower, 'frag-grenade');
    thrower.aimAngle = 0;
    throwGrenade(state, thrower, 1);
    const grenade = state.grenades[0];

    updateGrenades(state, TICK_DURATION);
    assertClose(grenade.x, thrower.x + ITEMS['frag-grenade'].flightSpeed * TICK_DURATION);

    for (let index = 0; index < 20; index += 1) {
      updateGrenades(state, TICK_DURATION);
    }
    assert.equal(state.grenades.length, 1, 'todavía no estalla: la mecha dura más que el vuelo');
    assertClose(grenade.x, grenade.targetX);
  });

  it('se queda quieta si choca con un obstáculo', () => {
    const state = runningMatch();
    const thrower = state.players[0];
    state.grenades.push({
      id: 'granada-prueba', ownerId: thrower.id, itemId: 'frag-grenade',
      x: 550, y: 500, targetX: 700, targetY: 500, fuseTimeLeft: 1.5,
    });
    for (let index = 0; index < 10; index += 1) {
      updateGrenades(state, TICK_DURATION);
    }
    assert.ok(state.grenades[0].x < 600, `atravesó el muro: x = ${state.grenades[0].x}`);
  });

  it('la explosiva daña según la distancia y no toca a quien está fuera del radio', () => {
    const state = runningMatch();
    const [thrower, target] = state.players;
    const item = ITEMS['frag-grenade'];
    const distance = 60;
    placePrimedGrenade(state, thrower.id, 'frag-grenade', target.x - distance, target.y);

    updateGrenades(state, TICK_DURATION);

    assertClose(target.health, 100 - item.damage * (1 - distance / item.effectRadius));
    assert.equal(thrower.health, 100, 'el lanzador estaba lejos del radio');
    assert.equal(state.grenades.length, 0);
    assert.ok(state.events.some((event) => event.type === 'grenade-exploded'));
  });

  it('la explosiva también daña a quien la lanzó', () => {
    const state = runningMatch();
    const thrower = state.players[0];
    placePrimedGrenade(state, thrower.id, 'frag-grenade', thrower.x, thrower.y);
    updateGrenades(state, TICK_DURATION);
    assertClose(thrower.health, 100 - ITEMS['frag-grenade'].damage);
  });

  it('la explosión puede eliminar y atribuye la eliminación a quien la lanzó', () => {
    const state = runningMatch();
    const [thrower, target] = state.players;
    target.health = 10;
    placePrimedGrenade(state, thrower.id, 'frag-grenade', target.x, target.y);
    updateGrenades(state, TICK_DURATION);
    assert.equal(target.status, 'eliminated');
    assert.equal(target.eliminatedBy, thrower.id);
    assert.equal(thrower.eliminations, 1);
  });

  it('el humo crea una nube sin hacer daño y la nube desaparece al terminar su tiempo', () => {
    const state = runningMatch();
    const [thrower, target] = state.players;
    const item = ITEMS['smoke-grenade'];
    placePrimedGrenade(state, thrower.id, 'smoke-grenade', target.x, target.y);

    updateGrenades(state, TICK_DURATION);

    assert.equal(state.grenades.length, 0);
    assert.equal(state.smokeClouds.length, 1);
    const cloud = state.smokeClouds[0];
    assert.equal(cloud.radius, item.effectRadius);
    assert.equal(cloud.timeLeft, item.smokeDuration);
    assertClose(cloud.position.x, target.x);
    assertClose(cloud.position.y, target.y);
    assert.equal(target.health, 100, 'el humo no daña');

    for (let second = 0; second < item.smokeDuration - 1; second += 1) {
      updateSmokeClouds(state, 1);
    }
    assert.equal(state.smokeClouds.length, 1, 'todavía queda 1 s de humo');
    updateSmokeClouds(state, 1);
    assert.equal(state.smokeClouds.length, 0);
  });
});

 /** Crea un punto de recogida disponible.
 * @param itemId Objeto que entrega.
 * @param position Dónde está.
 * @returns Punto listo para recoger.
 */
function pickupPoint(itemId, position) {
  return { id: `punto-${itemId}`, position, itemId, available: true, respawnTimeLeft: 0 };
}

/**
 * Ticks que hacen falta para que pasen esos segundos.
 * @param seconds Segundos de simulación.
 * @returns Cantidad de ticks.
 */
function ticksFor(seconds) {
  return Math.ceil(seconds / TICK_DURATION);
}

describe('recarga', () => {
  it('se recarga sola al vaciar el cargador y pasa balas de la reserva', () => {
    const state = runningMatch();
    const shooter = state.players[0];
    shooter.inventory[0].ammo = 1;
    run(state, 1, { [shooter.id]: { use: true, aimAngle: Math.PI } });
    run(state, 1);
    assert.ok(shooter.reloadTimeLeft > 0, 'empezó a recargar');
    assert.ok(state.events.some((event) => event.type === 'reload-started'));
    run(state, ticksFor(1.3));
    assert.equal(shooter.reloadTimeLeft, 0);
    assert.equal(shooter.inventory[0].ammo, 9);
    assert.equal(shooter.inventory[0].reserveAmmo, 9);
  });

  it('con la tecla de recargar llena el cargador aunque no esté vacío', () => {
    const state = runningMatch();
    const shooter = state.players[0];
    shooter.inventory[0].ammo = 6;
    run(state, 1, { [shooter.id]: { reload: true } });
    run(state, ticksFor(1.3));
    assert.equal(shooter.inventory[0].ammo, 9);
    assert.equal(shooter.inventory[0].reserveAmmo, 15);
  });

  it('no dispara mientras recarga', () => {
    const state = runningMatch();
    const shooter = state.players[0];
    shooter.inventory[0].ammo = 6;
    run(state, 1, { [shooter.id]: { reload: true } });
    run(state, 10, { [shooter.id]: { use: true, aimAngle: Math.PI } });
    assert.equal(state.projectiles.length, 0);
    assert.equal(shooter.inventory[0].ammo, 6);
  });

  it('cambiar de ranura cancela la recarga', () => {
    const state = runningMatch();
    const shooter = state.players[0];
    shooter.inventory[0].ammo = 6;
    shooter.inventory[1] = createSlot('rifle');
    run(state, 1, { [shooter.id]: { reload: true } });
    run(state, 1, { [shooter.id]: { selectSlot: 1 } });
    assert.equal(shooter.reloadTimeLeft, 0);
    run(state, ticksFor(1.5), { [shooter.id]: { selectSlot: 0 } });
    assert.equal(shooter.inventory[0].ammo, 6);
  });

  it('sin reserva no recarga', () => {
    const state = runningMatch();
    const shooter = state.players[0];
    shooter.inventory[0].ammo = 3;
    shooter.inventory[0].reserveAmmo = 0;
    run(state, 1, { [shooter.id]: { reload: true } });
    assert.equal(shooter.reloadTimeLeft, 0);
  });
});

describe('reaparición según la zona', () => {
  it('con 4 jugadores la armería tarda una fase completa (90 s)', () => {
    const state = runningMatch(3);
    state.players.push({ ...state.players[2], id: 'jugador-4', x: 900, y: 900 });
    const player = state.players[0];
    state.armories = [pickupPoint('rifle', { x: player.x, y: player.y })];
    run(state, 1);
    assert.ok(Math.abs(state.armories[0].respawnTimeLeft - 90) < 0.01);
  });
});

describe('recogida de objetos', () => {
  it('recoge un arma y la armería vuelve a los 45 s', () => {
    const state = runningMatch();
    const player = state.players[0];
    state.armories = [pickupPoint('rifle', { x: player.x, y: player.y })];
    run(state, 1);
    assert.equal(player.inventory[1].itemId, 'rifle');
    assert.equal(player.inventory[1].ammo, 30);
    assert.equal(state.armories[0].available, false);
    assert.ok(state.events.some((event) => event.type === 'pickup' && event.itemId === 'rifle'));

    player.x += 200;
    run(state, ticksFor(44));
    assert.equal(state.armories[0].available, false);
    run(state, ticksFor(1.1));
    assert.equal(state.armories[0].available, true);
  });

  it('si ya tiene esa arma, suma sus balas a la reserva sin pasar del máximo', () => {
    const state = runningMatch();
    const player = state.players[0];
    player.inventory[1] = { ...createSlot('rifle'), ammo: 5, reserveAmmo: 0 };
    state.armories = [pickupPoint('rifle', { x: player.x, y: player.y })];
    run(state, 1);
    assert.equal(player.inventory[1].ammo, 5);
    assert.equal(player.inventory[1].reserveAmmo, 90);
    assert.equal(player.inventory.filter((slot) => slot?.itemId === 'rifle').length, 1);
  });

  it('no gasta la armería si ya tiene esa arma con la reserva llena', () => {
    const state = runningMatch();
    const player = state.players[0];
    player.inventory[0].reserveAmmo = 27;
    state.armories = [pickupPoint('pistol', { x: player.x, y: player.y })];
    run(state, 1);
    assert.equal(state.armories[0].available, true);
  });

  it('junta granadas hasta 2 y la siguiente va en otra ranura', () => {
    const state = runningMatch();
    const player = state.players[0];
    state.supplies = [pickupPoint('frag-grenade', { x: player.x, y: player.y })];
    run(state, 1);
    state.supplies[0].available = true;
    run(state, 1);
    assert.equal(player.inventory[1].quantity, 2);
    state.supplies[0].available = true;
    run(state, 1);
    assert.equal(player.inventory[2].itemId, 'frag-grenade');
    assert.equal(player.inventory[2].quantity, 1);
  });

  it('con el inventario lleno no recoge nada y avisa', () => {
    const state = runningMatch();
    const player = state.players[0];
    player.inventory = [createSlot('pistol'), createSlot('knife'), createSlot('medkit'), createSlot('shotgun')];
    state.armories = [pickupPoint('rifle', { x: player.x, y: player.y })];
    run(state, 1);
    assert.equal(state.armories[0].available, true);
    assert.ok(state.events.some((event) => event.type === 'inventory-full'));
  });

  it('el suministro vuelve en media fase (22,5 s con 2 jugadores)', () => {
    const state = runningMatch();
    const player = state.players[0];
    state.supplies = [pickupPoint('medkit', { x: player.x, y: player.y })];
    run(state, 1);
    player.x += 200;
    run(state, ticksFor(22));
    assert.equal(state.supplies[0].available, false);
    run(state, ticksFor(0.6));
    assert.equal(state.supplies[0].available, true);
  });

  it('quien suelta algo no lo recoge hasta alejarse, pero otro sí', () => {
    const state = runningMatch();
    const [owner, other] = state.players;
    state.groundItems = [{ id: 'suelo-1', position: { x: owner.x, y: owner.y }, slot: createSlot('rifle'), droppedBy: owner.id }];
    run(state, 1);
    assert.equal(state.groundItems.length, 1);

    owner.x += 200;
    run(state, 1);
    assert.equal(state.groundItems[0].droppedBy, null);
    owner.x -= 200;
    run(state, 1);
    assert.equal(state.groundItems.length, 0);
    assert.equal(owner.inventory[1].itemId, 'rifle');

    state.groundItems = [{ id: 'suelo-2', position: { x: other.x, y: other.y }, slot: createSlot('medkit'), droppedBy: owner.id }];
    run(state, 1);
    assert.equal(other.inventory[1].itemId, 'medkit');
  });
});

describe('soltar objetos', () => {
  it('deja en el piso el objeto activo y vacía la ranura', () => {
    const state = runningMatch();
    const player = state.players[0];
    run(state, 1, { [player.id]: { drop: true } });
    assert.equal(player.inventory[0], null);
    assert.equal(state.groundItems.length, 1);
    assert.equal(state.groundItems[0].slot.itemId, 'pistol');
    assert.equal(state.groundItems[0].droppedBy, player.id);
    assert.deepEqual(state.groundItems[0].position, { x: player.x, y: player.y });
    assert.ok(state.events.some((event) => event.type === 'item-dropped' && event.itemId === 'pistol'));
  });

  it('con la ranura activa vacía no suelta nada', () => {
    const state = runningMatch();
    const player = state.players[0];
    player.activeSlot = 1;
    run(state, 1, { [player.id]: { drop: true } });
    assert.equal(state.groundItems.length, 0);
    assert.ok(!state.events.some((event) => event.type === 'item-dropped'));
  });

  it('el arma soltada guarda su munición y otro la puede recoger', () => {
    const state = runningMatch();
    const [owner, other] = state.players;
    owner.inventory[1] = { ...createSlot('rifle'), ammo: 7 };
    owner.activeSlot = 1;
    run(state, 1, { [owner.id]: { drop: true } });
    other.x = owner.x;
    other.y = owner.y;
    run(state, 1);
    assert.equal(state.groundItems.length, 0);
    assert.equal(other.inventory[1].itemId, 'rifle');
    assert.equal(other.inventory[1].ammo, 7);
  });
});

/**
 * Crea una partida con varios jugadores en el mapa normal.
 * @param count Jugadores.
 * @returns Estado en curso.
 */
function bigMatch(count) {
  const participants = Array.from({ length: count }, (_, index) => ({ name: `J${index + 1}`, controller: 'local-1' }));
  const state = createInitialState({ mode: 'local', participants }, () => 0.5);
  startMatch(state);
  return state;
}

/**
 * Hace que un jugador elimine a otro y revisa la marca, como en un tick.
 * @param state Estado de la partida.
 * @param killer Quien elimina.
 * @param target Quien cae.
 */
function eliminate(state, killer, target) {
  state.events = [];
  applyDamage(state, target, 1000, killer.id, 'projectile');
  updateHunterMark(state);
}

describe('marca del cazador', () => {
  it('no hay marca mientras nadie tenga eliminaciones', () => {
    const state = bigMatch(4);
    run(state, 30);
    assert.equal(state.hunterId, null);
  });

  it('aparece con la primera eliminación y avisa una sola vez', () => {
    const state = bigMatch(4);
    const [a, , , d] = state.players;
    eliminate(state, a, d);
    assert.equal(state.hunterId, a.id);
    assert.ok(state.events.some((event) => event.type === 'hunter-changed' && event.hunterId === a.id));
    state.events = [];
    updateHunterMark(state);
    assert.ok(!state.events.some((event) => event.type === 'hunter-changed'));
  });

  it('pasa a quien iguala al cazador y no se devuelve sola', () => {
    const state = bigMatch(5);
    const [a, b, , d, e] = state.players;
    eliminate(state, a, d);
    eliminate(state, b, e);
    assert.equal(state.hunterId, b.id);
    for (let index = 0; index < 30; index += 1) {
      state.events = [];
      updateHunterMark(state);
    }
    assert.equal(state.hunterId, b.id);
  });

  it('no queda en un eliminado: pasa al vivo con más eliminaciones', () => {
    const state = bigMatch(5);
    const [a, b, c, d, e] = state.players;
    eliminate(state, a, d);
    eliminate(state, a, e);
    eliminate(state, b, c);
    assert.equal(state.hunterId, a.id);
    state.events = [];
    applyDamage(state, a, 1000, null, 'zone');
    updateHunterMark(state);
    assert.equal(state.hunterId, b.id);
  });

  it('se quita si ningún vivo tiene eliminaciones', () => {
    const state = bigMatch(3);
    const [a, , c] = state.players;
    eliminate(state, a, c);
    state.events = [];
    applyDamage(state, a, 1000, null, 'zone');
    updateHunterMark(state);
    assert.equal(state.hunterId, null);
  });
});

describe('botiquín', () => {
  /**
   * Deja a un jugador con un botiquín en la ranura activa y la vida indicada.
   * @param health Vida del jugador.
   * @returns Estado y jugador listos para usar el botiquín.
   */
  function withMedkit(health) {
    const state = runningMatch();
    const player = state.players[0];
    player.inventory[0] = createSlot('medkit');
    player.health = health;
    return { state, player };
  }

  it('cura 40 de vida, se gasta y deja al jugador ocupado 2 s', () => {
    const { state, player } = withMedkit(50);
    run(state, 1, { [player.id]: { use: true } });
    assert.equal(player.health, 90);
    assert.equal(player.inventory[0], null);
    assert.equal(player.useCooldown, 2);
    assert.ok(state.events.some((event) => event.type === 'heal' && event.amount === 40));
  });

  it('no pasa de la vida máxima', () => {
    const { state, player } = withMedkit(80);
    run(state, 1, { [player.id]: { use: true } });
    assert.equal(player.health, 100);
    assert.ok(state.events.some((event) => event.type === 'heal' && event.amount === 20));
  });

  it('con la vida llena no se gasta, avisa y no repite el aviso en cada tick', () => {
    const { state, player } = withMedkit(100);
    run(state, 1, { [player.id]: { use: true } });
    assert.equal(player.inventory[0].itemId, 'medkit');
    assert.equal(player.health, 100);
    assert.equal(player.useCooldown, 0.5);
    assert.ok(state.events.some((event) => event.type === 'item-not-usable' && event.itemId === 'medkit'));
    run(state, 1, { [player.id]: { use: true } });
    assert.ok(!state.events.some((event) => event.type === 'item-not-usable'));
  });

  it('no se puede usar otro objeto mientras dura la cura', () => {
    const { state, player } = withMedkit(50);
    player.inventory[1] = createSlot('pistol');
    run(state, 1, { [player.id]: { use: true } });
    player.activeSlot = 1;
    run(state, 10, { [player.id]: { use: true } });
    assert.equal(state.projectiles.length, 0);
    assert.equal(player.inventory[1].ammo, 9);
  });
});

describe('balance de armas', () => {
  it('con la pistola sola se puede eliminar a un rival antes de quedarse sin munición', () => {
    const state = runningMatch();
    const [shooter, target] = state.players;
    shooter.aimAngle = 0;
    run(state, 120, { [shooter.id]: { use: true, aimAngle: 0 } });
    assert.equal(target.status, 'eliminated');
    assert.ok(shooter.inventory[0].ammo > 0);
  });
});

/**
 * Crea un contexto 2D falso que solo anota las llamadas de dibujo.
 * @returns Contexto simulado y la lista de llamadas hechas.
 */
function recordingContext() {
  const calls = [];
  const context = new Proxy({ canvas: { width: 200, height: 200 } }, {
    get: (target, name) => (name in target ? target[name] : (...args) => { calls.push({ name, args }); }),
    set: () => true,
  });
  return { context, calls };
}

describe('minimapa', () => {
  const FACTOR = 200 / 4500;

  /**
   * Busca las llamadas de un tipo de dibujo.
   * @param calls Llamadas anotadas.
   * @param name Nombre del método de dibujo.
   * @returns Los argumentos de cada llamada con ese nombre.
   */
  const callsOf = (calls, name) => calls.filter((call) => call.name === name).map((call) => call.args);

  it('dibuja siempre las 6 armerías, también las que están inactivas', () => {
    const state = bigMatch(2);
    state.armories[0].available = false;
    const { context, calls } = recordingContext();
    renderMinimap(context, state);
    for (const armory of state.armories) {
      const drawn = callsOf(calls, 'fillRect').some(
        ([x, y]) => Math.abs(x + 2.5 - armory.position.x * FACTOR) < 0.01 && Math.abs(y + 2.5 - armory.position.y * FACTOR) < 0.01,
      );
      assert.ok(drawn, `falta la armería en (${armory.position.x}, ${armory.position.y})`);
    }
  });

  it('dibuja la zona actual y la siguiente solo cuando fue anunciada', () => {
    const state = bigMatch(2);
    const { context, calls } = recordingContext();
    renderMinimap(context, state);
    const radii = (list) => callsOf(list, 'arc').map(([, , radius]) => Math.round(radius * 100) / 100);
    assert.ok(radii(calls).includes(Math.round(state.zone.radius * FACTOR * 100) / 100));
    assert.ok(!radii(calls).includes(40));

    state.zone.nextCenter = { x: 2250, y: 2250 };
    state.zone.nextRadius = 900;
    const announced = recordingContext();
    renderMinimap(announced.context, state);
    assert.ok(radii(announced.calls).includes(40));
  });

  it('marca al cazador aunque no sea un jugador local, y no marca a nadie sin cazador', () => {
    const state = bigMatch(2);
    state.players[1].controller = 'remote';
    const hunterRings = (calls) => callsOf(calls, 'arc').filter(([, , radius]) => radius === 8);

    const none = recordingContext();
    renderMinimap(none.context, state);
    assert.equal(hunterRings(none.calls).length, 0);

    state.hunterId = state.players[1].id;
    const marked = recordingContext();
    renderMinimap(marked.context, state);
    const [ring] = hunterRings(marked.calls);
    assert.ok(ring);
    assert.ok(Math.abs(ring[0] - state.players[1].x * FACTOR) < 0.01);
    assert.ok(Math.abs(ring[1] - state.players[1].y * FACTOR) < 0.01);
  });

  it('solo lee el estado: no lo modifica', () => {
    const state = bigMatch(2);
    state.hunterId = state.players[0].id;
    const before = JSON.stringify(state);
    renderMinimap(recordingContext().context, state);
    assert.equal(JSON.stringify(state), before);
  });
});

describe('minimapa de cada vista', () => {
  const VIEWPORT = { x: 0, y: 0, width: 640, height: 720 };
  const playerDots = (calls) => calls.filter((call) => call.name === 'arc' && call.args[2] === 4).length;

  it('solo muestra al dueño de la vista, no al rival', () => {
    const state = bigMatch(2);
    const { context, calls } = recordingContext();
    drawViewMinimap(context, state, state.players[0], VIEWPORT);
    assert.equal(playerDots(calls), 1);
  });

  it('muestra al rival solo si lleva la marca del cazador', () => {
    const state = bigMatch(2);
    state.hunterId = state.players[1].id;
    const { context, calls } = recordingContext();
    drawViewMinimap(context, state, state.players[0], VIEWPORT);
    assert.equal(calls.filter((call) => call.name === 'arc' && call.args[2] === 8).length, 1);
  });
});

describe('mapa de 4500 × 4500', () => {
  it('ningún punto de aparición, armería ni suministro queda dentro de un muro', () => {
    const points = [
      ...DEFAULT_MAP.spawnPoints,
      ...DEFAULT_MAP.armorySpots.map((spot) => spot.position),
      ...DEFAULT_MAP.supplySpots.map((spot) => spot.position),
    ];
    assert.equal(DEFAULT_MAP.width, 4500);
    assert.deepEqual(points.filter((point) => isBlocked(DEFAULT_MAP, point, PLAYER_RADIUS + 2)), []);
  });
});

describe('efectos de armas', () => {
  /**
   * Reloj falso para controlar el tiempo de los efectos.
   * @returns Reloj y función para avanzarlo.
   */
  const fakeClock = () => {
    let time = 0;
    return { now: () => time, advance: (ms) => { time += ms; } };
  };

  it('un disparo crea un fogonazo que desaparece solo', () => {
    const state = bigMatch(2);
    const clock = fakeClock();
    const effects = createEffectsLayer(clock.now);
    effects.handleEvents([{ type: 'shot', playerId: state.players[0].id, itemId: 'pistol' }], state);
    const first = recordingContext();
    effects.draw(first.context, state, state.players[0]);
    assert.ok(first.calls.some((call) => call.name === 'fill'));
    clock.advance(500);
    const later = recordingContext();
    effects.draw(later.context, state, state.players[0]);
    assert.ok(!later.calls.some((call) => call.name === 'fill'));
  });

  it('la granada explosiva dibuja su explosión con el radio de la granada', () => {
    const state = bigMatch(2);
    const clock = fakeClock();
    const effects = createEffectsLayer(clock.now);
    effects.handleEvents([{ type: 'grenade-exploded', grenadeId: 'g', itemId: 'frag-grenade', position: { x: 100, y: 100 } }], state);
    clock.advance(540);
    const { context, calls } = recordingContext();
    effects.draw(context, state, state.players[0]);
    const radii = calls.filter((call) => call.name === 'arc').map((call) => call.args[2]);
    assert.ok(radii.some((radius) => radius > ITEMS['frag-grenade'].effectRadius * 0.9));
  });

  it('el cuchillo dibuja un corte en arco', () => {
    const state = bigMatch(2);
    const effects = createEffectsLayer(() => 0);
    effects.handleEvents([{ type: 'shot', playerId: state.players[0].id, itemId: 'knife' }], state);
    const { context, calls } = recordingContext();
    effects.draw(context, state, state.players[0]);
    assert.ok(calls.some((call) => call.name === 'arc' && call.args[2] === 48));
  });
});
