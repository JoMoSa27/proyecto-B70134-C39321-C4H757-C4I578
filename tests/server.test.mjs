/*
 * Pruebas del servidor de verdad: Se levanta en un puerto libre y se
 * conectan varios jugadores con socket.io-client, como si fueran ventanas.
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { after, afterEach, before, describe, it } from 'node:test';
import { io } from 'socket.io-client';

/** Lo máximo que se espera una respuesta del servidor. */
const WAIT_MS = 3000;

/** Entrada sin hacer nada. */
const IDLE_INPUT = { moveX: 0, moveY: 0, aimAngle: null, use: false, selectSlot: null, drop: false, reload: false };

let server;
let url;
const openSockets = [];

/** Pide al sistema un puerto que nadie esté usando. */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** Espera a que el servidor conteste en /health. */
async function waitForServer() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) {
        return;
      }
    } catch {
      // Todavía está arrancando.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('El servidor no arrancó a tiempo.');
}

/** Conecta un jugador nuevo. */
async function connect() {
  const socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  openSockets.push(socket);
  await waitFor(socket, 'connect');
  return socket;
}

/** Espera un mensaje del servidor que cumpla la condición. */
function waitFor(socket, event, check = () => true) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`No llegó ${event}`));
    }, WAIT_MS);
    function listener(data) {
      if (check(data)) {
        clearTimeout(timer);
        socket.off(event, listener);
        resolve(data);
      }
    }
    socket.on(event, listener);
  });
}

/** Manda un mensaje y espera la respuesta. */
function send(socket, event, data = null) {
  return socket.timeout(WAIT_MS).emitWithAck(event, data);
}

/** Crea una sala y devuelve al anfitrión con sus datos. */
async function createRoom(name = 'Ana') {
  const socket = await connect();
  const ack = await send(socket, 'room:create', { name });
  assert.equal(ack.success, true);
  return { socket, ...ack };
}

/** Une un jugador a la sala. */
async function joinRoom(code, name) {
  const socket = await connect();
  const ack = await send(socket, 'room:join', { code, name });
  return { socket, ...ack };
}

/** Arma una sala con dos jugadores y arranca la partida. */
async function startMatch() {
  const host = await createRoom('Ana');
  const guest = await joinRoom(host.code, 'Beto');
  const hostStart = waitFor(host.socket, 'game:start');
  const guestStart = waitFor(guest.socket, 'game:start');
  const ack = await send(host.socket, 'room:start');
  assert.equal(ack.success, true);
  return { host, guest, hostStart: await hostStart, guestStart: await guestStart };
}

before(async () => {
  const port = await getFreePort();
  url = `http://localhost:${port}`;
  server = spawn('node_modules/.bin/tsx', ['server/index.ts'], {
    env: { ...process.env, PORT: String(port), NODE_ENV: 'production' },
    stdio: 'ignore',
  });
  await waitForServer();
});

afterEach(() => {
  openSockets.splice(0).forEach((socket) => socket.disconnect());
});

after(() => {
  server?.kill();
});

describe('servidor: crear y unirse', () => {
  it('crear sala devuelve código, jugador y token', async () => {
    const socket = await connect();
    const lobby = waitFor(socket, 'lobby:update');
    const ack = await send(socket, 'room:create', { name: 'Ana' });

    assert.equal(ack.success, true);
    assert.match(ack.code, /^[A-HJ-NP-Z2-9]{5}$/);
    assert.equal(typeof ack.token, 'string');
    assert.equal((await lobby).hostId, ack.playerId);
  });

  it('dos salas seguidas tienen códigos distintos', async () => {
    const first = await createRoom('Ana');
    const second = await createRoom('Beto');
    assert.notEqual(first.code, second.code);
  });

  it('se puede unir con el código en minúsculas y los demás lo ven', async () => {
    const host = await createRoom('Ana');
    const update = waitFor(host.socket, 'lobby:update', (lobby) => lobby.players.length === 2);
    const guest = await joinRoom(host.code.toLowerCase(), 'Beto');

    assert.equal(guest.success, true);
    assert.deepEqual((await update).players.map((player) => player.name), ['Ana', 'Beto']);
  });

  it('si el anfitrión sale, el cargo pasa al siguiente', async () => {
    const host = await createRoom('Ana');
    const guest = await joinRoom(host.code, 'Beto');
    const update = waitFor(guest.socket, 'lobby:update', (lobby) => lobby.players.length === 1);
    await send(host.socket, 'room:leave');

    assert.equal((await update).hostId, guest.playerId);
  });
});

describe('servidor: errores del contrato', () => {
  it('ROOM_NOT_FOUND con un código que no existe', async () => {
    const guest = await joinRoom('ZZZZ9', 'Beto');
    assert.equal(guest.error.code, 'ROOM_NOT_FOUND');
  });

  it('NAME_INVALID con nombre vacío o repetido', async () => {
    const socket = await connect();
    const empty = await send(socket, 'room:create', { name: '   ' });
    assert.equal(empty.error.code, 'NAME_INVALID');

    const host = await createRoom('Ana');
    const repeated = await joinRoom(host.code, 'Ana');
    assert.equal(repeated.error.code, 'NAME_INVALID');
  });

  it('ROOM_FULL al pasar el límite de 2', async () => {
    const host = await createRoom('Ana');
    assert.equal((await send(host.socket, 'room:config', { maxPlayers: 2 })).success, true);
    await joinRoom(host.code, 'Beto');
    const third = await joinRoom(host.code, 'Caro');
    assert.equal(third.error.code, 'ROOM_FULL');
  });

  it('NOT_HOST si otro jugador cambia la sala', async () => {
    const host = await createRoom('Ana');
    const guest = await joinRoom(host.code, 'Beto');
    const ack = await send(guest.socket, 'room:config', { maxPlayers: 4 });
    assert.equal(ack.error.code, 'NOT_HOST');
  });

  it('INVALID_INPUT con un límite fuera de 2 a 8', async () => {
    const host = await createRoom('Ana');
    const ack = await send(host.socket, 'room:config', { maxPlayers: 9 });
    assert.equal(ack.error.code, 'INVALID_INPUT');
  });

  it('NOT_ENOUGH_PLAYERS al iniciar solo', async () => {
    const host = await createRoom('Ana');
    const ack = await send(host.socket, 'room:start');
    assert.equal(ack.error.code, 'NOT_ENOUGH_PLAYERS');
  });

  it('MATCH_IN_PROGRESS al entrar a una partida empezada', async () => {
    const { host } = await startMatch();
    const late = await joinRoom(host.code, 'Caro');
    assert.equal(late.error.code, 'MATCH_IN_PROGRESS');
  });

  it('UNAUTHORIZED con un token falso', async () => {
    const host = await createRoom('Ana');
    const socket = await connect();
    const ack = await send(socket, 'room:rejoin', { code: host.code, token: 'falso' });
    assert.equal(ack.error.code, 'UNAUTHORIZED');
  });

  it('UNAUTHORIZED al mandar teclas sin estar en una sala', async () => {
    const socket = await connect();
    const error = waitFor(socket, 'server:error');
    socket.emit('game:input', IDLE_INPUT);
    assert.equal((await error).code, 'UNAUTHORIZED');
  });

  it('INVALID_ACTION al crear otra sala estando en una', async () => {
    const host = await createRoom('Ana');
    const ack = await send(host.socket, 'room:create', { name: 'Ana' });
    assert.equal(ack.error.code, 'INVALID_ACTION');
  });
});

describe('servidor: partida', () => {
  it('al iniciar, cada uno recibe quién es, el mapa y el estado', async () => {
    const { host, guest, hostStart, guestStart } = await startMatch();

    assert.equal(hostStart.you, host.playerId);
    assert.equal(guestStart.you, guest.playerId);
    assert.ok(hostStart.map.obstacles.length > 0);
    assert.equal(hostStart.state.players.length, 2);
  });

  it('las fotos de cada tick llegan sin el mapa', async () => {
    const { host } = await startMatch();
    const message = await waitFor(host.socket, 'game:state');

    assert.equal(message.state.map, undefined);
    assert.equal(message.state.status, 'running');
  });

  it('una entrada con basura responde INVALID_INPUT y la partida sigue', async () => {
    const { host } = await startMatch();
    const error = waitFor(host.socket, 'server:error');
    host.socket.emit('game:input', { moveX: 5, use: 'si' });

    assert.equal((await error).code, 'INVALID_INPUT');
    await waitFor(host.socket, 'game:state');
  });

  it('mandar vida o posición en la entrada no cambia nada', async () => {
    const { host, hostStart } = await startMatch();
    const before = hostStart.state.players.find((player) => player.id === host.playerId);
    host.socket.emit('game:input', { ...IDLE_INPUT, health: 1, x: 0, y: 0 });

    // Se espera unos ticks para que el servidor la haya procesado.
    let state;
    for (let count = 0; count < 5; count += 1) {
      state = (await waitFor(host.socket, 'game:state')).state;
    }
    const after = state.players.find((player) => player.id === host.playerId);
    assert.equal(after.health, before.health);
    assert.equal(after.x, before.x);
  });
});

describe('servidor: reconexión', () => {
  it('quien se cae vuelve a su lugar y los demás lo ven desconectado', async () => {
    const { host, guest } = await startMatch();
    const disconnected = waitFor(host.socket, 'lobby:update', (lobby) =>
      lobby.players.some((player) => player.id === guest.playerId && !player.connected));
    guest.socket.disconnect();
    await disconnected;

    const socket = await connect();
    const start = waitFor(socket, 'game:start');
    const ack = await send(socket, 'room:rejoin', { code: guest.code, token: guest.token });

    assert.equal(ack.success, true);
    assert.equal(ack.status, 'running');
    const restored = await start;
    assert.equal(restored.you, guest.playerId);
    const player = restored.state.players.find((current) => current.id === guest.playerId);
    assert.equal(player.status, 'alive');
  });

  it('en la sala de espera también recupera su lugar', async () => {
    const host = await createRoom('Ana');
    host.socket.disconnect();

    const socket = await connect();
    const lobby = waitFor(socket, 'lobby:update');
    const ack = await send(socket, 'room:rejoin', { code: host.code, token: host.token });

    assert.equal(ack.success, true);
    assert.equal((await lobby).hostId, host.playerId);
  });
});
