import type { Server } from 'socket.io';

import { TICK_DURATION } from '../docs/src/core/config.ts';
import { createInitialState, startMatch } from '../docs/src/core/state.ts';
import { step } from '../docs/src/core/simulation.ts';

import type {
    GameState,
    MatchResults,
    PlayerId,
    PlayerInput,
    GameMap
} from '../docs/src/core/types.ts';

import { createIdleInput } from '../docs/src/client/input/inputSource.ts';
import type { RoomPlayer } from './rooms.ts';
import { SOCKET_EVENTS } from './protocol.ts';



export class GameRunner {
    private state: GameState;
    private interval: ReturnType<typeof setInterval> | null = null;

    private readonly playerSockets = new Map<PlayerId, string>();
    private readonly pendingInputs = new Map<PlayerId, PlayerInput>();

    private finished = false;

    private readonly roomId: string;
    private readonly participants: RoomPlayer[];
    private readonly io: Server;
    private readonly onFinish: (results: MatchResults | null) => void;

    constructor(
        roomId: string,
        participants: RoomPlayer[],
        io: Server,
        onFinish: (results: MatchResults | null) => void
    ) {
        this.roomId = roomId;
        this.participants = participants;
        this.io = io;
        this.onFinish = onFinish;

        this.state = createInitialState({
            mode: 'online',
            participants: participants.map((participant) => ({
                name: participant.name,
                controller: 'remote'
            }))
        });

        this.state.players.forEach((player, index) => {
            const participant = this.participants[index];

            if (participant) {
                // El playerId del participante lo asigna RoomStore.commitStart
                // (jugador-N, igual que el motor); aquí solo se enlaza el socket.
                this.playerSockets.set(player.id, participant.socketId);
            }
        });
    }

    /**
     * Inicia la partida y el ciclo de simulación.
     */
    start(): void {
        if (this.interval !== null || this.state.status !== 'waiting') {
            return;
        }

        startMatch(this.state);

        this.interval = setInterval(
            () => this.tick(),
            TICK_DURATION * 1000
        );
    }

    private isMatchFinished(): boolean {
    return this.state.status === 'finished';
}

    /**
     * Recibe una entrada de un jugador.
     */
    handleInput(socketId: string, input: PlayerInput): boolean {
        if (this.finished || this.state.status !== 'running') {
            return false;
        }

        for (const [playerId, registeredSocket] of this.playerSockets) {
            if (registeredSocket === socketId) {
                this.pendingInputs.set(playerId, input);
                return true;
            }
        }

        return false;
    }

    /**
     * Elimina la conexión de un jugador desconectado.
     */
    removeSocket(socketId: string): void {
        for (const [playerId, registeredSocket] of this.playerSockets) {
            if (registeredSocket === socketId) {
                this.playerSockets.delete(playerId);
                this.pendingInputs.delete(playerId);
                break;
            }
        }
    }

    /**
     * Devuelve el mapa y el estado actual por separado, para el mensaje
     * game:start (el mapa solo se envía una vez).
     * @returns Mapa y estado sin el mapa.
     */
    getSnapshot(): { map: GameMap; state: Omit<GameState, 'map'> } {
        const { map, ...state } = this.state;
        return { map, state };
    }

    /**
     * Vincula un socket nuevo con un jugador que se reconectó, para que
     * sus entradas vuelvan a aceptarse.
     * @param playerId Jugador del motor ('jugador-N').
     * @param socketId Socket nuevo.
     */
    rebindSocket(playerId: PlayerId, socketId: string): void {
        if (this.state.players.some((player) => player.id === playerId)) {
            this.playerSockets.set(playerId, socketId);
        }
    }

    /**
     * Ejecuta un tick de simulación.
     */
    private tick(): void {
        if (this.finished || this.state.status !== 'running') {
            return;
        }

        const inputs = new Map<PlayerId, PlayerInput>();

        for (const player of this.state.players) {
            const input = this.pendingInputs.get(player.id) ?? createIdleInput();

            inputs.set(player.id, input);

            // Las acciones de un solo toque se consumen una sola vez.
            this.pendingInputs.set(player.id, {
                ...input,
                selectSlot: null,
                drop: false
            });
        }

        step(this.state, inputs, TICK_DURATION);

        this.broadcastState();

        if (this.isMatchFinished()) {
            this.finish();
        }
    }

    /**
     * Envía el estado autoritativo sin el mapa.
     */
    private broadcastState(): void {
        const { map, ...publicState } = this.state;
        void map;

        const connected = Object.fromEntries(
            this.participants.map((participant) => [participant.playerId, participant.connected])
        );

        this.io.to(this.roomId).emit(SOCKET_EVENTS.GAME_STATE, {
            state: publicState,
            connected,
            serverTime: Date.now()
        });
    }

    /**
     * Finaliza la simulación y notifica los resultados.
     */
    private finish(): void {
        if (this.finished) {
            return;
        }

        this.finished = true;

        this.stop();

        const results = this.state.results;

        if (results !== null) {
            this.io.to(this.roomId).emit(SOCKET_EVENTS.GAME_END, {
                results
            });
        }

        this.onFinish(results);
    }

    /**
     * Detiene el ciclo de simulación.
     */
    stop(): void {
        if (this.interval !== null) {
            clearInterval(this.interval);
            this.interval = null;
        }
    }
}