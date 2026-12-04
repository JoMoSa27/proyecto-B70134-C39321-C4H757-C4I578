
import express from 'express';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';

import { RoomStore, type Room } from './rooms.ts';
import { GameRunner } from './gameRunner.ts';
import { parseInput } from './validation.ts';
import { SOCKET_EVENTS } from './protocol.ts';

import type { ServerErrorCode } from './protocol.ts';

const PORT = 3000;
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

function getName(raw: unknown): string | null {
    if (typeof raw !== 'string') {
        return null;
    }

    const name = raw.trim();

    if (name.length < 1 || name.length > 20) {
        return null;
    }

    return name;
}

function roomSummary(room: Room) {
    return {
        id: room.id,
        status: room.status,
        players: Array.from(room.players.values()).map((player) => ({
            playerId: player.playerId,
            name: player.name
        })),
        lastResults: room.lastResults
    };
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

function startRoom(room: Room): boolean {
    if (room.status !== 'waiting' || room.players.size < 2) {
        return false;
    }

    const participants = Array.from(room.players.values());

    roomStore.setStatus(room.id, 'running');

    const runner = new GameRunner(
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

    runners.set(room.id, runner);

    runner.start();
    broadcastLobby(room);

    return true;
}

io.on('connection', (socket) => {
    console.log(`Cliente conectado: ${socket.id}`);

    // Crear sala.
    socket.on(SOCKET_EVENTS.ROOM_CREATE, (raw: unknown, ack?: unknown) => {
        const name = getName(raw);

        if (!name) {
            sendError(socket, 'INVALID_ACTION', 'Nombre inválido.');
            return;
        }

        const room = roomStore.createRoom(socket.id, name);

        socket.join(room.id);

        const player = room.players.get(socket.id);

        if (typeof ack === 'function') {
            ack({
                success: true,
                roomId: room.id,
                playerId: player?.playerId
            });
        }

        broadcastLobby(room);
    });

    // Unirse a una sala.
    socket.on(
        SOCKET_EVENTS.ROOM_JOIN,
        (raw: unknown, ack?: unknown) => {
            if (
                typeof raw !== 'object'
                || raw === null
                || Array.isArray(raw)
            ) {
                sendError(socket, 'INVALID_ACTION', 'Solicitud inválida.');
                return;
            }

            const data = raw as Record<string, unknown>;
            const name = getName(data.name);

            if (typeof data.roomId !== 'string' || !name) {
                sendError(socket, 'INVALID_ACTION', 'Datos inválidos.');
                return;
            }

            const room = roomStore.joinRoom(
                data.roomId,
                socket.id,
                name
            );

            if (!room) {
                sendError(
                    socket,
                    'ROOM_NOT_FOUND',
                    'No se encontró una sala disponible.'
                );
                return;
            }

            socket.join(room.id);

            const player = room.players.get(socket.id);

            if (typeof ack === 'function') {
                ack({
                    success: true,
                    roomId: room.id,
                    playerId: player?.playerId
                });
            }

            broadcastLobby(room);
        }
    );

    // Iniciar partida.
    socket.on(SOCKET_EVENTS.ROOM_START, () => {
        const room = roomStore.findBySocket(socket.id);

        if (!room) {
            sendError(socket, 'UNAUTHORIZED', 'No perteneces a una sala.');
            return;
        }

        if (room.status !== 'waiting' || room.players.size < 2) {
            sendError(
                socket,
                'ROOM_NOT_READY',
                'La sala necesita al menos dos jugadores.'
            );
            return;
        }

        if (!startRoom(room)) {
            sendError(
                socket,
                'INVALID_ACTION',
                'No se pudo iniciar la partida.'
            );
        }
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

    // Desconexión.
    socket.on('disconnect', () => {
        console.log(`Cliente desconectado: ${socket.id}`);

        rateLimits.delete(socket.id);

        const room = roomStore.findBySocket(socket.id);

        if (!room) {
            return;
        }

        const runner = runners.get(room.id);

        if (runner) {
            runner.removeSocket(socket.id);
        }

        const updatedRoom = roomStore.removePlayer(socket.id);

        if (!updatedRoom) {
            // La sala quedó vacía.
            runner?.stop();
            runners.delete(room.id);
            return;
        }

        broadcastLobby(updatedRoom);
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
        console.log(`Servidor iniciado en http://localhost:${PORT}`);
        console.log(`Socket.IO disponible en el puerto ${PORT}`);
    });
}

startServer().catch((error: unknown) => {
    console.error('No se pudo iniciar el servidor:', error);
    process.exitCode = 1;
});