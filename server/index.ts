import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';

import { GameRunner } from './gameRunner.ts';
import { parseInput } from './validation.ts';
import { SOCKET_EVENTS } from './protocol.ts';

import { RoomStore, normalizeName, type Room, type RoomPlayer } from './rooms.ts';

import type { RoomResponse, ServerErrorCode, GameStartMessage } from './protocol.ts';

const PORT = Number(process.env.PORT) || 3000;
const MAX_MESSAGES_PER_SECOND = 60;

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const roomStore = new RoomStore();
const runners = new Map<string, GameRunner>();

interface RateLimit {
    second: number;
    count: number;
}

const rateLimits = new Map<string, RateLimit>();

function sendError(
    socket: import('socket.io').Socket,
    code: ServerErrorCode,
    message: string
): void {
    socket.emit(SOCKET_EVENTS.SERVER_ERROR, {
        code,
        message
    });
}

const JOIN_ERROR_MESSAGES = {
    ROOM_NOT_FOUND: 'No se encontró una sala con ese código.',
    MATCH_IN_PROGRESS: 'La partida de esa sala ya empezó.',
    ROOM_FULL: 'La sala está llena.',
    NAME_INVALID: 'Ya hay un jugador con ese nombre en la sala.'
} as const;

const REJOIN_ERROR_MESSAGES = {
    ROOM_NOT_FOUND: 'Esa sala ya no existe.',
    UNAUTHORIZED: 'No se pudo recuperar tu lugar en la sala.',
    INVALID_ACTION: 'Esta conexión ya pertenece a otra sala.'
} as const;

const HOST_ERROR_MESSAGES = {
    UNAUTHORIZED: 'No perteneces a una sala.',
    NOT_HOST: 'Solo el anfitrión puede hacer esto.',
    INVALID_ACTION: 'Esa acción no corresponde al estado de la sala.',
    INVALID_INPUT: 'El límite debe ser un entero entre 2 y 8.',
    CAPACITY_BELOW_PLAYERS: 'El límite no puede ser menor que la cantidad de jugadores en la sala.',
    NOT_ENOUGH_PLAYERS: 'Se necesitan al menos 2 jugadores conectados.'
} as const;

function removeFromRoom(socket: import('socket.io').Socket): void {
    const room = roomStore.findBySocket(socket.id);

    if (!room) {
        return;
    }

    const runner = runners.get(room.id);
    runner?.removeSocket(socket.id);
    socket.leave(room.id);

    const updatedRoom = roomStore.removePlayer(socket.id);

    if (!updatedRoom || updatedRoom.players.size === 0) {
        runner?.stop();
        runners.delete(room.id);
        return;
    }

    broadcastLobby(updatedRoom);
}

function reply(ack: unknown, response: RoomResponse): void {
    if (typeof ack === 'function') {
        ack(response);
    }
}

function rejectWithAck(
    socket: import('socket.io').Socket,
    ack: unknown,
    code: ServerErrorCode,
    message: string
): void {
    sendError(socket, code, message);
    reply(ack, { success: false, error: { code, message } });
}

function roomSummary(room: Room) {
    return {
        code: room.id,
        id: room.id,
        hostId: room.hostId,
        maxPlayers: room.maxPlayers,
        status: room.status,
        players: Array.from(room.players.values()).map((player) => ({
            id: player.playerId,
            playerId: player.playerId,
            name: player.name,
            connected: player.connected
        })),
        lastResults: room.lastResults
    };
}

function extractCreateName(raw: unknown): unknown {
    if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
        return (raw as Record<string, unknown>).name;
    }
    return raw;
}

function isRateLimited(socketId: string): boolean {
    const currentSecond = Math.floor(Date.now() / 1000);
    const current = rateLimits.get(socketId);

    if (!current || current.second !== currentSecond) {
        rateLimits.set(socketId, {
            second: currentSecond,
            count: 1
        });

        return false;
    }

    current.count += 1;

    return current.count > MAX_MESSAGES_PER_SECOND;
}

function broadcastLobby(room: Room): void {
    io.to(room.id).emit(
        SOCKET_EVENTS.LOBBY_UPDATE,
        roomSummary(room)
    );
}

/**
 * Crea y arranca la partida de una sala. La sala solo cambia (se quitan los
 * desconectados, se renumeran los jugadores y pasa a 'running') cuando el
 * GameRunner se creó sin errores.
 * @param room Sala que arranca.
 * @param participants Participantes validados por RoomStore.prepareStart.
 * @returns Verdadero si la partida arrancó; falso si no se pudo crear.
 */
function startRoom(room: Room, participants: RoomPlayer[]): boolean {
    let runner: GameRunner;

    try {
        runner = new GameRunner(
            room.id,
            participants,
            io,
            (results) => {
                if (results !== null) {
                    roomStore.setLastResults(room.id, results);
                }

                roomStore.setStatus(room.id, 'waiting');
                runners.delete(room.id);

                const updatedRoom = roomStore.getRoom(room.id);

                if (updatedRoom) {
                    broadcastLobby(updatedRoom);
                }
            }
        );
    } catch (error: unknown) {
        console.error(`No se pudo crear la partida de la sala ${room.id}:`, error);
        return false;
    }

    roomStore.commitStart(room, participants);
    roomStore.setStatus(room.id, 'running');
    runners.set(room.id, runner);

    runner.start();

    for (const participant of participants) {
        sendGameStart(participant.socketId, participant.playerId, runner);
    }

    broadcastLobby(room);
    return true;
}

function sendGameStart(socketId: string, playerId: string, runner: GameRunner): void {
    const { map, state } = runner.getSnapshot();
    io.to(socketId).emit(SOCKET_EVENTS.GAME_START, {
        map,
        you: playerId,
        state
    } satisfies GameStartMessage);
}

io.on('connection', (socket) => {
    // console.log(`Cliente conectado: ${socket.id}`);

    // Crear sala.
    socket.on(SOCKET_EVENTS.ROOM_CREATE, (raw: unknown, ack?: unknown) => {
        const name = normalizeName(extractCreateName(raw));

        if (!name) {
            rejectWithAck(socket, ack, 'NAME_INVALID', 'El nombre debe tener de 1 a 16 caracteres.');
            return;
        }

        if (roomStore.findBySocket(socket.id)) {
            rejectWithAck(socket, ack, 'INVALID_ACTION', 'Ya estás en una sala.');
            return;
        }

        const room = roomStore.createRoom(socket.id, name);

        socket.join(room.id);

        const player = room.players.get(socket.id);

        reply(ack, {
            success: true,
            code: room.id,
            roomId: room.id,
            playerId: player?.playerId,
            token: player?.token
        });

        broadcastLobby(room);
    });

    // Unirse a una sala.
    socket.on(
        SOCKET_EVENTS.ROOM_JOIN,
        (raw: unknown, ack?: unknown) => {
            if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
                rejectWithAck(socket, ack, 'INVALID_ACTION', 'Solicitud inválida.');
                return;
            }

            const data = raw as Record<string, unknown>;
            const roomCode = typeof data.code === 'string' ? data.code : data.roomId;

            if (typeof roomCode !== 'string') {
                rejectWithAck(socket, ack, 'INVALID_ACTION', 'Datos inválidos.');
                return;
            }

            const name = normalizeName(data.name);

            if (!name) {
                rejectWithAck(socket, ack, 'NAME_INVALID', 'El nombre debe tener de 1 a 16 caracteres.');
                return;
            }

            if (roomStore.findBySocket(socket.id)) {
                rejectWithAck(socket, ack, 'INVALID_ACTION', 'Ya estás en una sala.');
                return;
            }

            const result = roomStore.joinRoom(roomCode, socket.id, name);

            if (!result.ok) {
                rejectWithAck(socket, ack, result.code, JOIN_ERROR_MESSAGES[result.code]);
                return;
            }

            const { room, player } = result;
            socket.join(room.id);

            reply(ack, {
                success: true,
                code: room.id,
                roomId: room.id,
                playerId: player.playerId,
                token: player.token
            });

            broadcastLobby(room);
        }
    );

    // Reingresar a una sala.
    socket.on(SOCKET_EVENTS.ROOM_REJOIN, (raw: unknown, ack?: unknown) => {
        if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
            rejectWithAck(socket, ack, 'INVALID_ACTION', 'Solicitud inválida.');
            return;
        }

        const data = raw as Record<string, unknown>;
        const roomCode = typeof data.code === 'string' ? data.code : data.roomId;

        if (typeof roomCode !== 'string' || typeof data.token !== 'string') {
            rejectWithAck(socket, ack, 'INVALID_ACTION', 'Datos inválidos.');
            return;
        }

        const result = roomStore.rejoin(roomCode, data.token, socket.id);

        if (!result.ok) {
            rejectWithAck(socket, ack, result.code, REJOIN_ERROR_MESSAGES[result.code]);
            return;
        }

        const { room, player, previousSocketId } = result;
        const runner = runners.get(room.id);

        if (previousSocketId !== socket.id) {
            const previous = io.sockets.sockets.get(previousSocketId);
            if (previous) {
                previous.leave(room.id);
                sendError(previous, 'UNAUTHORIZED', 'Tu sesión se abrió en otra ventana.');
            }
            runner?.rebindSocket(player.playerId, socket.id);
        }

        socket.join(room.id);

        reply(ack, {
            success: true,
            code: room.id,
            roomId: room.id,
            playerId: player.playerId,
            token: player.token,
            status: room.status
        });

        if (room.status === 'running' && runner) {
            sendGameStart(socket.id, player.playerId, runner);
        }

        broadcastLobby(room);
    });

    // Configurar sala.
    socket.on(SOCKET_EVENTS.ROOM_CONFIG, (raw: unknown, ack?: unknown) => {
        const maxPlayers =
            typeof raw === 'object' && raw !== null && !Array.isArray(raw)
                ? (raw as Record<string, unknown>).maxPlayers
                : undefined;

        const result = roomStore.configureRoom(socket.id, maxPlayers);

        if (!result.ok) {
            // Un límite menor que los jugadores actuales es un dato inválido, no un estado inválido.
            const code = result.code === 'CAPACITY_BELOW_PLAYERS' ? 'INVALID_INPUT' : result.code;
            rejectWithAck(socket, ack, code, HOST_ERROR_MESSAGES[result.code]);
            return;
        }

        reply(ack, { success: true });
        broadcastLobby(result.room);
    });

    // Iniciar partida.
    socket.on(SOCKET_EVENTS.ROOM_START, (_raw: unknown, ack?: unknown) => {
        const result = roomStore.prepareStart(socket.id);

        if (!result.ok) {
            rejectWithAck(socket, ack, result.code, HOST_ERROR_MESSAGES[result.code]);
            return;
        }

        if (!startRoom(result.room, result.participants)) {
            rejectWithAck(socket, ack, 'INVALID_ACTION', 'No se pudo iniciar la partida.');
            return;
        }

        reply(ack, { success: true });
    });

    // Recibir entradas del jugador.
    socket.on(SOCKET_EVENTS.GAME_INPUT, (raw: unknown) => {
        if (isRateLimited(socket.id)) {
            sendError(
                socket,
                'RATE_LIMITED',
                'Estás enviando demasiados mensajes.'
            );
            return;
        }

        const room = roomStore.findBySocket(socket.id);

        if (!room || room.status !== 'running') {
            sendError(
                socket,
                'UNAUTHORIZED',
                'No puedes enviar entradas a esta sala.'
            );
            return;
        }

        const input = parseInput(raw);

        if (!input) {
            sendError(
                socket,
                'INVALID_INPUT',
                'La entrada enviada no es válida.'
            );
            return;
        }

        const runner = runners.get(room.id);

        if (!runner || !runner.handleInput(socket.id, input)) {
            sendError(
                socket,
                'UNAUTHORIZED',
                'No estás autorizado para enviar esta entrada.'
            );
        }
    });

    // Ping / pong.
    socket.on(SOCKET_EVENTS.PING, () => {
        socket.emit(SOCKET_EVENTS.PONG, {
            serverTime: Date.now()
        });
    });

    // Salir de la sala.
    socket.on(SOCKET_EVENTS.ROOM_LEAVE, (_raw: unknown, ack?: unknown) => {
        if (!roomStore.findBySocket(socket.id)) {
            rejectWithAck(socket, ack, 'UNAUTHORIZED', 'No perteneces a una sala.');
            return;
        }

        removeFromRoom(socket);
        reply(ack, { success: true });
    });

    // Desconexión.
    socket.on('disconnect', () => {
        // console.log(`Cliente desconectado: ${socket.id}`);

        rateLimits.delete(socket.id);

        const room = roomStore.markDisconnected(socket.id);

        if (!room) {
            return;
        }

        runners.get(room.id)?.removeSocket(socket.id);
        broadcastLobby(room);
    });
});

async function startServer(): Promise<void> {
    app.get('/health', (_req, res) => {
        res.json({
            status: 'ok',
            server: 'WAR BATTLE.IO'
        });
    });

    if (process.env.NODE_ENV !== 'production') {
        const vite = await createViteServer({
            server: {
                middlewareMode: true
            },
            appType: 'spa'
        });

        app.use(vite.middlewares);
    } else {
        app.use(express.static(resolve(process.cwd(), 'dist')));
    }

    httpServer.listen(PORT, '0.0.0.0', () => {
        const lines = [
            'Servidor listo.',
            `En esta computadora: http://localhost:${PORT}`,
            ...getLanAddresses().map((ip) => `Desde otra computadora de la red: http://${ip}:${PORT}`)
        ];
        process.stdout.write(`${lines.join('\n')}\n`);
    });
}

/**
 * Busca las IP de esta computadora en la red local.
 * @returns Las direcciones IPv4 que no son internas.
 */
function getLanAddresses(): string[] {
    return Object.values(networkInterfaces())
        .flat()
        .filter((net) => net !== undefined && net.family === 'IPv4' && !net.internal)
        .map((net) => net?.address ?? '')
        .filter((address) => address !== '');
}

startServer().catch((error: unknown) => {
    console.error('No se pudo iniciar el servidor:', error);
    process.exitCode = 1;
});

//Aplica los tiempos de desconexión: 30s en espeara y 60s sin nadie conectado
setInterval(() => {
    const { changed, deleted } = roomStore.sweep();

    for (const room of deleted) {
        runners.get(room.id)?.stop();
        runners.delete(room.id);
    }

    for (const room of changed) {
        broadcastLobby(room);
    }
}, 1000).unref();