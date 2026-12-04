/*
 * Teclado compartido para los dos jugadores locales.
 *
 * Ambos usan solo teclado y apuntan hacia donde se mueven; al quedarse
 * quietos conservan el último ángulo. Como es casi imposible soltar dos
 * teclas en el mismo instante, al dejar una diagonal se conserva su ángulo
 * durante DIAGONAL_GRACE_MS: así apuntar en diagonal no salta a derecha o
 * arriba al soltar. Las teclas se identifican por
 * KeyboardEvent.code (posición física), así funcionan igual con teclado en
 * español o en inglés. Cada jugador solo reacciona a sus propias teclas.
 */

import type { Axis, ControllerId, PlayerId, PlayerInput } from '../../core/types.ts';
import type { InputSource } from './inputSource.ts';

/** Teclas de un jugador (valores de KeyboardEvent.code). */
export interface KeyBindings {
  up: string;
  down: string;
  left: string;
  right: string;
  /** Usar el objeto activo (disparar, curarse, lanzar). */
  use: string;
  /** Pasar a la siguiente ranura ocupada. */
  nextSlot: string;
  /** Soltar el objeto activo. */
  drop: string;
  /** Recargar el arma activa. */
  reload: string;
}

/** Acciones de un solo toque pedidas desde la última lectura. */
interface OneShotActions {
  nextSlot: boolean;
  drop: boolean;
  reload: boolean;
}

/** Milisegundos que se conserva el ángulo diagonal al soltar una de sus teclas. */
const DIAGONAL_GRACE_MS = 150;

/** Última diagonal en la que apuntó un jugador. */
interface DiagonalMemory {
  angle: number;
  time: number;
}

/** Teclas del jugador 1 (lado izquierdo del teclado). */
export const PLAYER_ONE_KEYS: KeyBindings = {
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD',
  use: 'Space', nextSlot: 'KeyQ', drop: 'KeyE', reload: 'KeyR',
};

/** Teclas del jugador 2 (flechas y alrededores). */
export const PLAYER_TWO_KEYS: KeyBindings = {
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  use: 'Enter', nextSlot: 'ShiftRight', drop: 'Slash', reload: 'Period',
};

/** Teclas de cada jugador local. */
export const KEYS_BY_CONTROLLER: Readonly<Partial<Record<ControllerId, KeyBindings>>> = {
  'local-1': PLAYER_ONE_KEYS,
  'local-2': PLAYER_TWO_KEYS,
};

/** Resumen de teclas de cada jugador local, para mostrarlo en el lobby. */
export const KEY_HINTS: Readonly<Partial<Record<ControllerId, string>>> = {
  'local-1': 'WASD · Espacio · Q · E · R',
  'local-2': 'Flechas · Enter · Shift der. · - · .',
};

/**
 * Crea la fuente de entrada de teclado de un jugador.
 * @param target Ventana donde escuchar las teclas.
 * @param playerId Jugador que controla.
 * @param bindings Teclas asignadas.
 * @returns Fuente de entrada lista para el bucle de juego.
 */
export function createKeyboardInput(target: Window, playerId: PlayerId, bindings: KeyBindings): InputSource {
  const ownKeys = new Set(Object.values(bindings));
  const pressed = new Set<string>();
  let actions: OneShotActions = { nextSlot: false, drop: false, reload: false };
  let lastDiagonal: DiagonalMemory | null = null;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!ownKeys.has(event.code)) {
      return;
    }
    event.preventDefault();
    pressed.add(event.code);
    if (!event.repeat) {
      actions = {
        nextSlot: actions.nextSlot || event.code === bindings.nextSlot,
        drop: actions.drop || event.code === bindings.drop,
        reload: actions.reload || event.code === bindings.reload,
      };
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    pressed.delete(event.code);
  };
  const onBlur = (): void => pressed.clear();

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  const read = (): PlayerInput => {
    const input = buildInput(pressed, bindings, actions);
    lastDiagonal = keepDiagonalAim(input, lastDiagonal, performance.now());
    actions = { nextSlot: false, drop: false, reload: false };
    return input;
  };
  const dispose = (): void => {
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
    target.removeEventListener('blur', onBlur);
  };
  return { playerId, read, dispose };
}

/**
 * Traduce las teclas presionadas a una intención.
 * @param pressed Teclas presionadas en este momento.
 * @param bindings Teclas del jugador.
 * @param actions Acciones de un solo toque pedidas desde la última lectura.
 * @returns Intención del jugador para el tick.
 */
function buildInput(pressed: ReadonlySet<string>, bindings: KeyBindings, actions: OneShotActions): PlayerInput {
  const moveX = toAxis(pressed.has(bindings.left), pressed.has(bindings.right));
  const moveY = toAxis(pressed.has(bindings.up), pressed.has(bindings.down));
  const isMoving = moveX !== 0 || moveY !== 0;
  return {
    moveX,
    moveY,
    aimAngle: isMoving ? Math.atan2(moveY, moveX) : null,
    use: pressed.has(bindings.use),
    selectSlot: actions.nextSlot ? 'next' : null,
    drop: actions.drop,
    reload: actions.reload,
  };
}

/**
 * Recuerda la última diagonal y, si se acaba de soltar, mantiene su ángulo.
 * @param input Intención recién calculada; se ajusta su aimAngle.
 * @param memory Última diagonal recordada.
 * @param now Momento actual en milisegundos.
 * @returns La diagonal a recordar para la próxima lectura.
 */
function keepDiagonalAim(input: PlayerInput, memory: DiagonalMemory | null, now: number): DiagonalMemory | null {
  if (input.moveX !== 0 && input.moveY !== 0 && input.aimAngle !== null) {
    return { angle: input.aimAngle, time: now };
  }
  if (memory && now - memory.time <= DIAGONAL_GRACE_MS) {
    input.aimAngle = memory.angle;
  }
  return memory;
}

/**
 * Combina dos teclas opuestas en un eje.
 * @param negative Tecla hacia el lado negativo presionada.
 * @param positive Tecla hacia el lado positivo presionada.
 * @returns -1, 0 o 1 (0 si están las dos o ninguna).
 */
function toAxis(negative: boolean, positive: boolean): Axis {
  return ((positive ? 1 : 0) - (negative ? 1 : 0)) as Axis;
}
