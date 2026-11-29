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
