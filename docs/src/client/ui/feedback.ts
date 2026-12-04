/*
 * Realimentación al jugador: mensajes, sonidos y animaciones, y el feed de
 * eliminaciones. Responsable: Jordan.
 *
 * Se alimenta solo de los GameEvent del tick (daño, eliminación, recogida,
 * inventario lleno, sin munición, zona anunciada, cambio de cazador…). No
 * cambia las reglas ni el estado.
 */

import type { GameEvent, GameState } from '../../core/types.ts';

/** Contexto compartido para generar sonidos. */
let audioContext: AudioContext | null = null;
/**
 * Obtiene el contexto de audio o lo crea si todavía no existe.
 */
function getAudioContext(): AudioContext | null {
  if (audioContext === null) {
    const AudioContextClass = window.AudioContext;

    if (!AudioContextClass) {
      return null;
    }

    audioContext = new AudioContextClass();
  }

  if (audioContext.state === 'suspended') {
    void audioContext.resume();
  }

  return audioContext;
}

/** Tiempo mínimo entre mensajes iguales para un mismo jugador (segundos). */
const MESSAGE_COOLDOWN = 1.5;

/** Último segundo en que se mostró cada mensaje. */
const lastMessageAt = new Map<string, number>();

/**
 * Agrega un mensaje al contenedor si no se mostró recientemente.
 * @param feed Lista donde se muestran los mensajes.
 * @param key Identificador del mensaje y jugador.
 * @param message Texto que se mostrará.
 * @param elapsed Tiempo actual de simulación.
 */
function showFeedbackMessage(
  feed: HTMLUListElement,
  key: string,
  message: string,
  elapsed: number
): void {
  const lastTime = lastMessageAt.get(key);

  // Evitar repetir el mismo mensaje durante 1.5 segundos.
  if (lastTime !== undefined && elapsed - lastTime < MESSAGE_COOLDOWN) {
    return;
  }

  lastMessageAt.set(key, elapsed);

  const listItem = document.createElement('li');
  listItem.textContent = message;

  feed.appendChild(listItem);

  // Conservar solamente los últimos tres mensajes.
  while (feed.children.length > 3) {
    feed.removeChild(feed.firstElementChild!);
  }
}

/**
 * Muestra las últimas cinco eliminaciones en el feed.
 * @param events Eventos ocurridos desde el último cuadro.
 * @param state Estado de la partida (para consultar los nombres).
 */
export function handleGameEvents(events: readonly GameEvent[], state: GameState): void {
  const feed = document.querySelector<HTMLUListElement>('.feed-eliminaciones');
  if (!feed) {
    return;
  }

  for (const event of events) {
    // Solo nos interesan los eventos de eliminación.
    if (event.type !== 'elimination') {
      continue;
    }

    const eliminated = state.players.find(
      player => player.id === event.targetId
    );
    if (!eliminated) {
      continue;
    }

    let message: string;

    // Si tiene asesino, mostrar quién lo eliminó.
    if (event.killerId !== null) {
      const killer = state.players.find(
        player => player.id === event.killerId
      );
      if (!killer) {
        continue;
      }
      message = `${killer.name} eliminó a ${eliminated.name}`;
    } else {
      // Si no tiene asesino, murió por la zona.
      message = `${eliminated.name} cayó en la zona`;
    }

    const listItem = document.createElement('li');
    listItem.textContent = message;
    feed.prepend(listItem);

    // Conservar únicamente las últimas cinco eliminaciones.
    while (feed.children.length > 5) {
      feed.removeChild(feed.lastElementChild!);
    }
  }

  const messageFeed = document.querySelector<HTMLUListElement>(
    '.lista-mensajes'
  );
  if (!messageFeed) {
    return;
  }

  // Reiniciar el control de mensajes cuando comienza una partida nueva.
  if (events.some(event => event.type === 'match-started')) {
    lastMessageAt.clear();
  }

  for (const event of events) {
    let message = '';
    let key = '';

    // Eventos relacionados con un jugador específico.
    if (
      event.type === 'pickup' ||
      event.type === 'inventory-full' ||
      event.type === 'out-of-ammo' ||
      event.type === 'item-not-usable'
    ) {
      const player = state.players.find(
        currentPlayer => currentPlayer.id === event.playerId
      );
      // Solo se avisa a quien juega en esta pantalla.
      if (!player || !isOwnPlayer(state, player.id)) {
        continue;
      }

      key = `${player.id}:${event.type}`;

      switch (event.type) {
        case 'pickup':
          message = `${player.name} recogió ${event.itemId}`;
          break;

        case 'inventory-full':
          message = `${player.name}: inventario lleno`;
          break;

        case 'out-of-ammo':
          message = `${player.name}: sin munición`;
          break;

        case 'item-not-usable':
          message = `${player.name}: no puedes usar ese objeto`;
          break;
      }
    }

    // Anuncio de la zona: es un evento global.
    else if (event.type === 'zone-announced') {
      message = `¡La zona se ha anunciado! Próxima fase: ${event.nextPhase}`;
      key = `global:${event.type}:${event.nextPhase}`;
    }

    // Cambio de cazador: también es un evento global.
    else if (event.type === 'hunter-changed') {
      if (event.hunterId === null) {
        message = 'El cazador ya no está asignado';
      } else {
        const hunter = state.players.find(
          player => player.id === event.hunterId
        );

        if (!hunter) {
          continue;
        }

        message = `¡${hunter.name} es el nuevo cazador!`;
      }

      key = `global:${event.type}:${event.hunterId}`;
    }

    // Mostrar el mensaje si corresponde.
    if (message !== '') {
      showFeedbackMessage(
        messageFeed,
        key,
        message,
        state.elapsed
      );
    }
  }
  for (const event of events) {
    switch (event.type) {
      case 'shot':
        playShotSound();
        break;

      case 'damage':
        if (isOwnPlayer(state, event.targetId)) {
          playDamageSound();
          showDamageFlash();
        }
        break;

      case 'elimination':
        playEliminationSound();
        break;
    }
  }
}

/**
 * Revisa si un jugador se controla desde esta pantalla.
 * @param state Estado de la partida.
 * @param playerId Jugador a revisar.
 * @returns Verdadero si es uno de los de aquí.
 */
function isOwnPlayer(state: GameState, playerId: string): boolean {
  const player = state.players.find(current => current.id === playerId);
  return player !== undefined && player.controller.startsWith('local');
}

/**
 * Genera un sonido breve mediante un oscilador.
 * @param startFrequency Frecuencia inicial en Hz.
 * @param endFrequency Frecuencia final en Hz.
 * @param duration Duración en segundos.
 * @param volume Volumen del sonido.
 */
function playTone(
  startFrequency: number,
  endFrequency: number,
  duration: number,
  volume: number
): void {
  const context = getAudioContext();

  if (!context) {
    return;
  }

  const oscillator = context.createOscillator();
  const gain = context.createGain();

  const now = context.currentTime;

  oscillator.type = 'sawtooth';
  oscillator.frequency.setValueAtTime(startFrequency, now);
  oscillator.frequency.exponentialRampToValueAtTime(
    endFrequency,
    now + duration
  );

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    now + duration
  );

  oscillator.connect(gain);
  gain.connect(context.destination);

  oscillator.start(now);
  oscillator.stop(now + duration);
}

/**
 * Reproduce el sonido de un disparo.
 */
function playShotSound(): void {
  playTone(180, 55, 0.12, 0.12);
}

/**
 * Reproduce el sonido de un impacto.
 */
function playDamageSound(): void {
  playTone(420, 100, 0.09, 0.15);
}

/**
 * Reproduce el sonido de una eliminación.
 */
function playEliminationSound(): void {
  playTone(650, 180, 0.35, 0.12);
}
/**
 * Muestra un destello visual cuando un jugador recibe daño.
 */
function showDamageFlash(): void {
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  if (reducedMotion) {
    return;
  }

  const screen = document.querySelector<HTMLElement>('.pantalla-juego');

  if (!screen) {
    return;
  }

  screen.classList.remove('destello-dano');

  void screen.offsetWidth;

  screen.classList.add('destello-dano');

  screen.addEventListener(
    'animationend',
    () => {
      screen.classList.remove('destello-dano');
    },
    { once: true }
  );
}