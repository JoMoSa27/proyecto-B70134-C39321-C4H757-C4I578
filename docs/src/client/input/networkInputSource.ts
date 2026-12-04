import type { PlayerId, PlayerInput } from '../../core/types.ts';
import { KEYS_BY_CONTROLLER, createKeyboardInput } from './keyboard.ts';
import type { InputSource } from './inputSource.ts';
import { sendInput, socket } from '../net/socket.ts';

/**
 * Entrada online del único jugador local de esta ventana.
 * Lee una vez por tick y envía únicamente la intención de control.
 */
export class NetworkInputSource implements InputSource {
  readonly playerId: PlayerId;
  private readonly keyboard: InputSource;
  private sequence = 0;

  /**
   * Crea la fuente de teclado que envía entradas al servidor.
   * @param playerId Identificador definitivo entregado por game:start.
   */
  constructor(playerId: PlayerId) {
    const bindings = KEYS_BY_CONTROLLER['local-1'];
    if (!bindings) {
      throw new Error('No hay teclas configuradas para el jugador online.');
    }
    this.playerId = playerId;
    this.keyboard = createKeyboardInput(window, playerId, bindings);
  }

  /** Lee la intención actual, consumiendo acciones de un solo toque. */
  read(): PlayerInput {
    return this.keyboard.read();
  }

  /** Lee y envía exactamente una intención con secuencia creciente. */
  sendNextInput(): void {
    if (!socket.connected) {
      return;
    }
    this.sequence += 1;
    sendInput(this.read(), this.sequence);
  }

  /** Libera los listeners del teclado. */
  dispose(): void {
    this.keyboard.dispose();
  }
}
