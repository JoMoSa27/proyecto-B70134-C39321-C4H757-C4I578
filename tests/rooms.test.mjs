/*
 * Pruebas de RoomStore (salas con código), sin servidor: npm test
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RoomStore } from '../server/rooms.ts';

/** Crea una sala con el anfitrión y los demás jugadores indicados. */
function roomWith(store, ...names) {
  const room = store.createRoom('s1', names[0]);
  names.slice(1).forEach((name, index) => {
    const result = store.joinRoom(room.id, `s${index + 2}`, name);
    assert.equal(result.ok, true);
  });
  return room;
}

describe('RoomStore.configureRoom', () => {
  it('rechaza un límite menor que los jugadores actuales con un código propio', () => {
    const store = new RoomStore();
    roomWith(store, 'Ana', 'Beto', 'Caro');

    const result = store.configureRoom('s1', 2);

    assert.deepEqual(result, { ok: false, code: 'CAPACITY_BELOW_PLAYERS' });
  });

  it('sigue devolviendo INVALID_INPUT para valores fuera de 2 a 8', () => {
    const store = new RoomStore();
    roomWith(store, 'Ana', 'Beto');

    assert.deepEqual(store.configureRoom('s1', 9), { ok: false, code: 'INVALID_INPUT' });
    assert.deepEqual(store.configureRoom('s1', 'x'), { ok: false, code: 'INVALID_INPUT' });
  });
});

describe('RoomStore.prepareStart / commitStart', () => {
  it('prepareStart no modifica la sala', () => {
    const store = new RoomStore();
    const room = roomWith(store, 'Ana', 'Beto', 'Caro');
    store.markDisconnected('s2');

    const result = store.prepareStart('s1');

    assert.equal(result.ok, true);
    assert.deepEqual(result.participants.map((p) => p.name), ['Ana', 'Caro']);
    assert.equal(room.players.size, 3, 'el desconectado sigue en la sala');
    assert.equal(room.players.get('s3').playerId, 'jugador-3', 'no se renumeró');
    assert.equal('setup' in result, false);
  });

  it('commitStart quita desconectados y renumera, conservando al anfitrión', () => {
    const store = new RoomStore();
    const room = roomWith(store, 'Ana', 'Beto', 'Caro');
    store.markDisconnected('s2');

    const result = store.prepareStart('s1');
    assert.equal(result.ok, true);
    store.commitStart(result.room, result.participants);

    assert.deepEqual(Array.from(room.players.keys()), ['s1', 's3']);
    assert.deepEqual(Array.from(room.players.values()).map((p) => p.playerId), ['jugador-1', 'jugador-2']);
    assert.equal(room.hostId, 'jugador-1');
    assert.equal(room.nextPlayerNumber, 3);
  });

  it('commitStart sigue al anfitrión cuando cambia de número', () => {
    const store = new RoomStore();
    const room = roomWith(store, 'Ana', 'Beto', 'Caro');
    store.removePlayer('s1'); // el cargo pasa a Beto (jugador-2)
    assert.equal(room.hostId, 'jugador-2');

    const result = store.prepareStart('s2');
    assert.equal(result.ok, true);
    store.commitStart(result.room, result.participants);

    assert.equal(room.players.get('s2').playerId, 'jugador-1');
    assert.equal(room.hostId, 'jugador-1');
  });

  it('rechaza iniciar con menos de 2 conectados sin tocar la sala', () => {
    const store = new RoomStore();
    const room = roomWith(store, 'Ana', 'Beto');
    store.markDisconnected('s2');

    assert.deepEqual(store.prepareStart('s1'), { ok: false, code: 'NOT_ENOUGH_PLAYERS' });
    assert.equal(room.players.size, 2);
  });
});
