import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildLobbyView,
  describeRoomError,
  normalizeRoomCode,
  validateNickname,
} from '../docs/src/client/lobbyView.ts';

/**
 * Arma un lobby:update como lo envía el servidor.
 * @param players Jugadores como [id, nombre, conectado].
 * @param overrides Campos a reemplazar.
 * @returns Mensaje de lobby.
 */
function lobby(players, overrides = {}) {
  return {
    code: 'AB12C',
    id: 'AB12C',
    hostId: 'jugador-1',
    maxPlayers: 8,
    status: 'waiting',
    lastResults: null,
    players: players.map(([id, name, connected]) => ({ id, playerId: id, name, connected })),
    ...overrides,
  };
}

describe('validateNickname', () => {
  it('acepta de 1 a 16 caracteres y recorta los espacios', () => {
    assert.deepEqual(validateNickname('  Ana  '), { ok: true, name: 'Ana' });
    assert.equal(validateNickname('a').ok, true);
    assert.equal(validateNickname('x'.repeat(16)).ok, true);
  });

  it('rechaza vacío, solo espacios y más de 16', () => {
    for (const raw of ['', '    ', 'x'.repeat(17)]) {
      const result = validateNickname(raw);
      assert.equal(result.ok, false);
      assert.match(result.message, /entre 1 y 16/);
    }
  });
});

describe('códigos y errores de sala', () => {
  it('normaliza el código a mayúsculas sin espacios', () => {
    assert.equal(normalizeRoomCode('  ab12c '), 'AB12C');
  });

  it('traduce los tres errores de sala y deja pasar los demás', () => {
    assert.equal(describeRoomError('ROOM_NOT_FOUND', 'x'), 'No existe una sala con ese código.');
    assert.equal(describeRoomError('ROOM_FULL', 'x'), 'La sala está llena.');
    assert.equal(describeRoomError('MATCH_IN_PROGRESS', 'x'), 'La partida de esa sala ya empezó.');
    assert.equal(describeRoomError('NAME_INVALID', 'Ya hay un jugador con ese nombre en la sala.'),
      'Ya hay un jugador con ese nombre en la sala.');
    assert.equal(describeRoomError(undefined, 'respaldo'), 'respaldo');
  });
});

describe('buildLobbyView', () => {
  const players = [['jugador-1', 'Ana', true], ['jugador-2', 'Beto', true], ['jugador-3', 'Cris', false]];

  it('marca Anfitrión, Tú y Desconectado', () => {
    const view = buildLobbyView(lobby(players), 'jugador-2');
    assert.deepEqual(view.players.map((player) => player.marks), [['Anfitrión'], ['Tú'], ['Desconectado']]);
  });

  it('combina marcas cuando un jugador cumple varias', () => {
    const view = buildLobbyView(lobby(players), 'jugador-1');
    assert.deepEqual(view.players[0].marks, ['Anfitrión', 'Tú']);
    const away = buildLobbyView(lobby([['jugador-1', 'Ana', false]]), 'jugador-1');
    assert.deepEqual(away.players[0].marks, ['Anfitrión', 'Tú', 'Desconectado']);
  });

  it('cuenta a todos los de la sala contra el máximo', () => {
    assert.equal(buildLobbyView(lobby(players, { maxPlayers: 5 }), null).counter, '3 de 5 jugadores');
  });

  it('solo el anfitrión es anfitrión; sin identidad nadie lo es', () => {
    assert.equal(buildLobbyView(lobby(players), 'jugador-1').isHost, true);
    assert.equal(buildLobbyView(lobby(players), 'jugador-2').isHost, false);
    assert.equal(buildLobbyView(lobby(players), null).isHost, false);
  });

  it('iniciar exige al menos 2 conectados', () => {
    const alone = buildLobbyView(lobby([['jugador-1', 'Ana', true]]), 'jugador-1');
    assert.equal(alone.canStart, false);
    assert.match(alone.startHint, /al menos 2 jugadores conectados/);
    const oneAway = buildLobbyView(lobby([['jugador-1', 'Ana', true], ['jugador-2', 'Beto', false]]), 'jugador-1');
    assert.equal(oneAway.canStart, false);
    const ready = buildLobbyView(lobby(players), 'jugador-1');
    assert.equal(ready.canStart, true);
    assert.equal(ready.startHint, '');
  });

  it('no se puede iniciar si la partida ya corre', () => {
    const view = buildLobbyView(lobby(players, { status: 'running' }), 'jugador-1');
    assert.equal(view.waiting, false);
    assert.equal(view.canStart, false);
    assert.equal(view.startHint, '');
  });

  it('el límite más bajo elegible no baja de 2 ni de los jugadores presentes', () => {
    assert.equal(buildLobbyView(lobby([['jugador-1', 'Ana', true]]), null).lowestSelectableLimit, 2);
    assert.equal(buildLobbyView(lobby(players), null).lowestSelectableLimit, 3);
  });
});
