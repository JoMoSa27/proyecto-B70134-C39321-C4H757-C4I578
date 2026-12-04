
import { randomUUID } from 'node:crypto';

import type { MatchResults } from '../docs/src/core/types.ts';

/**
 * Representa a un jugador conectado dentro de una sala.
 */
export interface RoomPlayer {
    socketId: string;
    playerId: string;
    name: string;
}

/**
 * Representa el estado y los participantes de una sala de juego.
 */
export interface Room {
    id: string;
    players: Map<string, RoomPlayer>;
    status: 'waiting' | 'running';
    lastResults: MatchResults | null;
    nextPlayerNumber: number;
}

export class RoomStore {
    private readonly rooms = new Map<string, Room>();

    /**
     * Crea una sala y registra al primer jugador.
     */
    createRoom(socketId: string, name: string): Room {
        const id = randomUUID().slice(0, 6).toUpperCase();

        const room: Room = {
            id,
            players: new Map(),
            status: 'waiting',
            lastResults: null,
            nextPlayerNumber: 1
        };

        this.rooms.set(id, room);
        this.addPlayer(room, socketId, name);

        return room;
    }

    /**
     * Agrega un jugador a una sala existente.
     */
    joinRoom(roomId: string, socketId: string, name: string): Room | null {
        const room = this.rooms.get(roomId.toUpperCase());

        if (!room || room.status !== 'waiting' || room.players.size >= 16) {
            return null;
        }

        this.addPlayer(room, socketId, name);

        return room;
    }

    /**
     * Busca una sala.
     */
    getRoom(roomId: string): Room | undefined {
        return this.rooms.get(roomId.toUpperCase());
    }

    /**
     * Busca la sala a la que pertenece un socket.
     */
    findBySocket(socketId: string): Room | undefined {
        for (const room of this.rooms.values()) {
            if (room.players.has(socketId)) {
                return room;
            }
        }

        return undefined;
    }

    /**
     * Elimina un jugador de su sala.
     */
    removePlayer(socketId: string): Room | null {
        const room = this.findBySocket(socketId);

        if (!room) {
            return null;
        }

        room.players.delete(socketId);

        if (room.players.size === 0) {
            this.rooms.delete(room.id);
        }

        return room;
    }

    /**
     * Cambia el estado de una sala.
     */
    setStatus(roomId: string, status: Room['status']): void {
        const room = this.rooms.get(roomId);

        if (room) {
            room.status = status;
        }
    }

    /**
     * Guarda los resultados de la última partida.
     */
    setLastResults(roomId: string, results: MatchResults): void {
        const room = this.rooms.get(roomId);

        if (room) {
            room.lastResults = results;
        }
    }

    private addPlayer(room: Room, socketId: string, name: string): void {
        const playerNumber = room.nextPlayerNumber;
        room.nextPlayerNumber += 1;

        room.players.set(socketId, {
            socketId,
            playerId: `jugador-${playerNumber}`,
            name
        });
    }
}