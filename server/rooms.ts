import { randomInt, randomUUID } from 'node:crypto';
import { MIN_PLAYERS } from '../docs/src/core/config.ts';
import type { MatchResults } from '../docs/src/core/types.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;
const DEFAULT_MAX_PLAYERS = 8;
const MAX_NAME_LENGTH = 16;
const MIN_ROOM_CAPACITY = 2;
const MAX_ROOM_CAPACITY = 8;
const DISCONNECT_GRACE_MS = 30_000;
const EMPTY_ROOM_TIMEOUT_MS = 60_000;


/**
 * Representa a un jugador dentro de una sala.
 */
export interface RoomPlayer {
    socketId: string;
    playerId: string;
    name: string;
    token: string;
    connected: boolean;
    disconnectedAt: number | null;
}

/**
 * Representa el estado y los participantes de una sala de juego.
 */
export interface Room {
    id: string;
    hostId: string;
    maxPlayers: number;
    players: Map<string, RoomPlayer>;
    status: 'waiting' | 'running';
    lastResults: MatchResults | null;
    nextPlayerNumber: number;
    emptySince: number | null;
}

/**
 * Recorta un nombre y comprueba que tenga de 1 a 16 caracteres.
 * @param raw Valor recibido del cliente.
 * @returns El nombre recortado, o null si no es válido (NAME_INVALID).
 */
export function normalizeName(raw: unknown): string | null {
    if (typeof raw !== 'string') {
        return null;
    }
    const name = raw.trim();
    return name.length >= 1 && name.length <= MAX_NAME_LENGTH ? name : null;
}

/** 
 * Resultado de unirse a una sala: la sala y el jugador, o el motivo del rechazo. 
 */
export type JoinRoomResult =
    | { ok: true; room: Room; player: RoomPlayer }
    | { ok: false; code: 'ROOM_NOT_FOUND' | 'MATCH_IN_PROGRESS' | 'ROOM_FULL' | 'NAME_INVALID' };

/** 
 * Motivos por los que se rechaza configurar o iniciar la sala. 
 */
export type HostActionError =
    | 'UNAUTHORIZED'
    | 'NOT_HOST'
    | 'INVALID_ACTION'
    | 'INVALID_INPUT'
    | 'NOT_ENOUGH_PLAYERS';

/**
 * Motivos por los que se rechaza room:config: los de {@link HostActionError} más
 * pedir un límite menor que los jugadores que ya hay en la sala.
 */
export type ConfigureRoomError = HostActionError | 'CAPACITY_BELOW_PLAYERS';

/** 
 * Resultado de room:config. 
 **/
export type ConfigureRoomResult =
    | { ok: true; room: Room }
    | { ok: false; code: ConfigureRoomError };

/** 
 * Resultado de validar room:start: la sala y los participantes (los conectados,
 * en orden de ingreso). No modifica la sala; eso lo hace {@link RoomStore.commitStart}.
 */
export type PrepareStartResult =
    | { ok: true; room: Room; participants: RoomPlayer[] }
    | { ok: false; code: HostActionError };

/** 
 * Resultado de room:rejoin: la sala, el jugador y su socket anterior, o el motivo del rechazo. 
 */
export type RejoinResult =
    | { ok: true; room: Room; player: RoomPlayer; previousSocketId: string }
    | { ok: false; code: 'ROOM_NOT_FOUND' | 'UNAUTHORIZED' | 'INVALID_ACTION' };

/** 
 * Resultado de un barrido: salas con jugadores vencidos y salas eliminadas. 
 */
export interface SweepResult {
    changed: Room[];
    deleted: Room[];
}

/**
 * Deja un código de sala en su forma canónica, sin importar mayúsculas ni espacios.
 * @param raw Código escrito por el jugador.
 * @returns El código recortado y en mayúsculas.
 */
export function normalizeRoomCode(raw: string): string {
    return raw.trim().toUpperCase();
}
export class RoomStore {
    private readonly rooms = new Map<string, Room>();

    /**
     * Crea una sala y registra al primer jugador como anfitrión.
     * @param socketId Socket del creador.
     * @param name Nombre ya validado del creador.
     * @returns La sala nueva, con el creador dentro.
     */
    createRoom(socketId: string, name: string): Room {
        const room: Room = {
            id: this.generateCode(),
            hostId: '',
            maxPlayers: DEFAULT_MAX_PLAYERS,
            players: new Map(),
            status: 'waiting',
            lastResults: null,
            nextPlayerNumber: 1,
            emptySince: null,
        };

        const host = this.addPlayer(room, socketId, name);
        room.hostId = host.playerId;
        this.rooms.set(room.id, room);

        return room;
    }

    /**
     * Agrega un jugador a una sala en espera.
     * Valida en orden: existe, está en espera, tiene lugar y el nombre es único.
     * @param roomId Código de la sala; no distingue mayúsculas.
     * @param socketId Socket del jugador que entra.
     * @param name Nombre ya recortado y con largo válido.
     * @returns La sala y el jugador, o el código del error.
     */
    joinRoom(roomId: string, socketId: string, name: string): JoinRoomResult {
        const room = this.getRoom(roomId);

        if (!room) {
            return { ok: false, code: 'ROOM_NOT_FOUND' };
        }
        if (room.status !== 'waiting') {
            return { ok: false, code: 'MATCH_IN_PROGRESS' };
        }
        if (room.players.size >= room.maxPlayers) {
            return { ok: false, code: 'ROOM_FULL' };
        }
        if (this.isNameTaken(room, name)) {
            return { ok: false, code: 'NAME_INVALID' };
        }

        const player = this.addPlayer(room, socketId, name);
        return { ok: true, room, player };
    }

    /**
     * Busca una sala por su código.
     * @param roomId Código de la sala; no distingue mayúsculas.
     * @returns La sala, o undefined si no existe.
     */
    getRoom(roomId: string): Room | undefined {
        return this.rooms.get(normalizeRoomCode(roomId));
    }

    /**
     * Busca la sala a la que pertenece un socket.
     * @param socketId Socket a buscar.
     * @returns La sala donde está ese socket, o undefined si no está en ninguna.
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
     * Recupera el lugar de un jugador con su token y le asocia el socket nuevo.
     * Si el token ya estaba en uso por otro socket, el nuevo lo reemplaza.
     * @param roomId Código de la sala; no distingue mayúsculas.
     * @param token Token que recibió al crear la sala o unirse.
     * @param socketId Socket nuevo del jugador.
     * @returns La sala, el jugador y su socket anterior, o el motivo del rechazo.
     */
    rejoin(roomId: string, token: string, socketId: string): RejoinResult {
        const room = this.getRoom(roomId);
        if (!room) {
            return { ok: false, code: 'ROOM_NOT_FOUND' };
        }

        const player = Array.from(room.players.values()).find((candidate) => candidate.token === token);
        if (!player) {
            return { ok: false, code: 'UNAUTHORIZED' };
        }

        const current = this.findBySocket(socketId);
        const occupant = room.players.get(socketId);
        if ((current && current !== room) || (occupant && occupant !== player)) {
            return { ok: false, code: 'INVALID_ACTION' };
        }

        const previousSocketId = player.socketId;
        if (previousSocketId !== socketId) {
            this.rebindSocket(room, player, socketId);
        }

        player.connected = true;
        player.disconnectedAt = null;
        room.emptySince = null;

        return { ok: true, room, player, previousSocketId };
    }

    /**
     * Aplica los plazos: en espera, quita a quien lleva 30 s desconectado;
     * en cualquier estado, elimina las salas sin nadie conectado por 60 s.
     * Pensado para llamarse cada segundo.
     * @returns Salas que cambiaron (para avisar a los jugadores) y salas eliminadas (para detener su partida).
     */
    sweep(): SweepResult {
        const now = this.now();
        const changed: Room[] = [];
        const deleted: Room[] = [];

        for (const room of Array.from(this.rooms.values())) {
            const modified = room.status === 'waiting' && this.expirePlayers(room, now);

            if (room.players.size === 0 || this.isIdleTooLong(room, now)) {
                this.rooms.delete(room.id);
                deleted.push(room);
                continue;
            }

            if (modified) {
                changed.push(room);
            }
        }

        return { changed, deleted };
    }

    /**
     * Cambia el socket de un jugador sin alterar el orden de ingreso del Map.
     * @param room Sala del jugador.
     * @param player Jugador que se reconecta.
     * @param socketId Socket nuevo.
     */
    private rebindSocket(room: Room, player: RoomPlayer, socketId: string): void {
        const entries = Array.from(room.players.entries());
        room.players.clear();
        for (const [key, value] of entries) {
            room.players.set(value === player ? socketId : key, value);
        }
        player.socketId = socketId;
    }

    /**
     * Quita de la sala a los jugadores que superaron el plazo de desconexión.
     * @param room Sala en espera.
     * @param now Hora actual en milisegundos.
     * @returns Verdadero si quitó a alguien.
     */
    private expirePlayers(room: Room, now: number): boolean {
        let removed = false;
        for (const player of Array.from(room.players.values())) {
            const expired = !player.connected
                && player.disconnectedAt !== null
                && now - player.disconnectedAt >= DISCONNECT_GRACE_MS;
            if (expired) {
                this.detachPlayer(room, player.socketId);
                removed = true;
            }
        }
        return removed;
    }

    /**
     * Indica si la sala lleva demasiado tiempo sin nadie conectado.
     * @param room Sala a revisar.
     * @param now Hora actual en milisegundos.
     * @returns Verdadero si superó los 60 s.
     */
    private isIdleTooLong(room: Room, now: number): boolean {
        if (Array.from(room.players.values()).some((player) => player.connected)) {
            room.emptySince = null;
            return false;
        }
        room.emptySince ??= now;
        return now - room.emptySince >= EMPTY_ROOM_TIMEOUT_MS;
    }

    /**
     * Borra a un jugador de la sala y, si era el anfitrión, pasa el cargo
     * al más antiguo que siga conectado (o, si no hay, al más antiguo).
     * No elimina la sala.
     * @param room Sala del jugador.
     * @param socketId Socket del jugador a quitar.
     */
    private detachPlayer(room: Room, socketId: string): void {
        const leaving = room.players.get(socketId);
        room.players.delete(socketId);

        if (leaving?.playerId === room.hostId && room.players.size > 0) {
            const remaining = Array.from(room.players.values());
            room.hostId = (remaining.find((player) => player.connected) ?? remaining[0]).playerId;
        }
    }

    /**
     * Saca a un jugador de su sala. Si era el anfitrión, el cargo pasa al
     * jugador más antiguo (con preferencia por los conectados); si la sala
     * queda vacía, se elimina.
     * @param socketId Socket del jugador que sale.
     * @returns La sala de la que salió (puede haber quedado vacía), o null si no estaba en ninguna.
     */
    removePlayer(socketId: string): Room | null {
        const room = this.findBySocket(socketId);

        if (!room) {
            return null;
        }

        this.detachPlayer(room, socketId);

        if (room.players.size === 0) {
            this.rooms.delete(room.id);
        }

        return room;
    }

    /**
     * Marca a un jugador como desconectado sin quitarlo de la sala,
     * para que pueda recuperar su lugar con room:rejoin.
     * @param socketId Socket que se desconectó.
     * @returns La sala del jugador, o null si ese socket ya no está en ninguna.
     */
    markDisconnected(socketId: string): Room | null {
        const room = this.findBySocket(socketId);
        const player = room?.players.get(socketId);

        if (!room || !player) {
            return null;
        }

        const now = this.now();
        player.connected = false;
        player.disconnectedAt = now;

        if (!Array.from(room.players.values()).some((other) => other.connected)) {
            room.emptySince ??= now;
        }

        return room;
    }

    /**
     * Cambia el estado de una sala. Al volver a 'waiting', los jugadores
     * que siguen desconectados empiezan sus 30 s de gracia desde ese momento.
     * @param roomId Código de la sala.
     * @param status Estado nuevo.
     */
    setStatus(roomId: string, status: Room['status']): void {
        const room = this.rooms.get(roomId);

        if (!room) {
            return;
        }

        room.status = status;

        if (status === 'waiting') {
            const now = this.now();
            for (const player of room.players.values()) {
                if (!player.connected) {
                    player.disconnectedAt = now;
                }
            }
        }
    }

    /**
     * Guarda los resultados de la última partida.
     * @param roomId Código de la sala.
     * @param results Resultados de la partida que terminó.
     */
    setLastResults(roomId: string, results: MatchResults): void {
        const room = this.rooms.get(roomId);

        if (room) {
            room.lastResults = results;
        }
    }

    /**
     * Cambia el límite de jugadores. Solo el anfitrión, con la sala en espera,
     * entre 2 y 8 y sin bajar del número de jugadores actuales.
     * @param socketId Socket que pide el cambio.
     * @param maxPlayers Límite pedido, sin validar.
     * @returns La sala actualizada, o el motivo del rechazo.
     */
    configureRoom(socketId: string, maxPlayers: unknown): ConfigureRoomResult {
        const room = this.findBySocket(socketId);
        if (!room) {
            return { ok: false, code: 'UNAUTHORIZED' };
        }
        if (!this.isHost(room, socketId)) {
            return { ok: false, code: 'NOT_HOST' };
        }
        if (room.status !== 'waiting') {
            return { ok: false, code: 'INVALID_ACTION' };
        }
        if (
            typeof maxPlayers !== 'number'
            || !Number.isInteger(maxPlayers)
            || maxPlayers < MIN_ROOM_CAPACITY
            || maxPlayers > MAX_ROOM_CAPACITY
        ) {
            return { ok: false, code: 'INVALID_INPUT' };
        }
        if (maxPlayers < room.players.size) {
            return { ok: false, code: 'CAPACITY_BELOW_PLAYERS' };
        }

        room.maxPlayers = maxPlayers;
        return { ok: true, room };
    }

    /**
     * Valida room:start. Solo participan los jugadores conectados. No modifica
     * la sala: si el arranque falla, la sala queda tal como estaba. Cuando la
     * partida ya se creó, hay que llamar a {@link RoomStore.commitStart}.
     * @param socketId Socket que pide iniciar.
     * @returns Sala y participantes en orden, o el motivo del rechazo.
     */
    prepareStart(socketId: string): PrepareStartResult {
        const room = this.findBySocket(socketId);
        if (!room) {
            return { ok: false, code: 'UNAUTHORIZED' };
        }
        if (!this.isHost(room, socketId)) {
            return { ok: false, code: 'NOT_HOST' };
        }
        if (room.status !== 'waiting') {
            return { ok: false, code: 'INVALID_ACTION' };
        }

        const participants = Array.from(room.players.values()).filter((player) => player.connected);
        if (participants.length < MIN_PLAYERS) {
            return { ok: false, code: 'NOT_ENOUGH_PLAYERS' };
        }

        return { ok: true, room, participants };
    }

    /**
     * Aplica a la sala lo que implica arrancar: quita a los desconectados y
     * renumera a los participantes como jugador-1..N (igual que el motor),
     * conservando al anfitrión. Se llama solo después de crear la partida con
     * éxito. No cambia el estado a 'running'.
     * @param room Sala que arranca.
     * @param participants Participantes devueltos por prepareStart, en orden.
     */
    commitStart(room: Room, participants: RoomPlayer[]): void {
        for (const player of Array.from(room.players.values())) {
            if (!player.connected) {
                room.players.delete(player.socketId);
            }
        }

        const previousHostId = room.hostId;
        participants.forEach((player, index) => {
            if (player.playerId === previousHostId) {
                room.hostId = `jugador-${index + 1}`;
            }
            player.playerId = `jugador-${index + 1}`;
        });
        room.nextPlayerNumber = participants.length + 1;
    }

    private readonly now: () => number;

    /**
     * Crea la tienda de salas con un reloj que se puede reemplazar en las pruebas.
     * @param now Reloj en milisegundos; por defecto, la hora real.
     */
    constructor(now: () => number = Date.now) {
        this.now = now;
    }

    /**
     * Indica si el socket pertenece al anfitrión de la sala.
     * @param room Sala a revisar.
     * @param socketId Socket a comprobar.
     * @returns Verdadero si es el anfitrión.
     */
    private isHost(room: Room, socketId: string): boolean {
        return room.players.get(socketId)?.playerId === room.hostId;
    }

    /**
     * Genera un código de sala que no esté en uso.
     * @returns Código de 5 caracteres sin caracteres confusos.
     */
    private generateCode(): string {
        let code: string;
        do {
            code = Array.from(
                { length: CODE_LENGTH },
                () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
            ).join('');
        } while (this.rooms.has(code));
        return code;
    }

    /**
     * Registra un jugador nuevo en la sala con su número, token y estado conectado.
     * @param room Sala donde entra.
     * @param socketId Socket del jugador.
     * @param name Nombre ya validado.
     * @returns El jugador creado.
     */
    private addPlayer(room: Room, socketId: string, name: string): RoomPlayer {
        const playerNumber = room.nextPlayerNumber;
        room.nextPlayerNumber += 1;

        const player: RoomPlayer = {
            socketId,
            playerId: `jugador-${playerNumber}`,
            name,
            token: randomUUID(),
            connected: true,
            disconnectedAt: null,
        };
        room.players.set(socketId, player);
        return player;
    }

    /**
     * Indica si ya hay un jugador con ese nombre en la sala, sin distinguir mayúsculas.
     * @param room Sala a revisar.
     * @param name Nombre ya recortado.
     * @returns Verdadero si el nombre está repetido.
     */
    private isNameTaken(room: Room, name: string): boolean {
        const wanted = name.toLowerCase();
        return Array.from(room.players.values()).some(
            (player) => player.name.toLowerCase() === wanted
        );
    }
}