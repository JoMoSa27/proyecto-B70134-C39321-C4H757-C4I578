/*
 * Pruebas del núcleo del juego, sin navegador: npm test
 * Cada mecánica nueva debería agregar aquí sus casos.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PLAYER_RADIUS, PLAYER_SPEED, TICK_DURATION, ZONE_ANNOUNCE_TIME } from '../docs/src/core/config.ts';
import { applyDamage } from '../docs/src/core/match.ts';
import { createInitialState, startMatch } from '../docs/src/core/state.ts';
import { step } from '../docs/src/core/simulation.ts';
import { GRENADE_THROW_COOLDOWN } from '../docs/src/core/config.ts';
import { ITEMS, createSlot } from '../docs/src/core/items.ts';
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

  it('sin munición no dispara y avisa', () => {
    const state = runningMatch();
    const shooter = state.players[0];
    shooter.inventory[0].ammo = 0;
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