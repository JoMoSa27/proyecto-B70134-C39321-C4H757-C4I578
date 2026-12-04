/*
 * Efectos visuales de las armas y las granadas.
 *
 * - Disparo: fogonazo en la boca del arma; el de la escopeta es más grande
 *   y el del rifle más corto.
 * - Cuchillo: corte en arco frente al jugador.
 * - Granada explosiva: destello y onda expansiva del tamaño de su radio.
 * - Granada de humo: nube que se abre.
 * - Impacto: chispas sobre quien recibe daño (no por la zona).
 * - Recarga: anillo de progreso alrededor del jugador.
 *
 * Los efectos nacen de los eventos del tick y duran unas décimas de segundo.
 * Son solo decoración: no forman parte del estado de la partida ni cambian
 * las reglas, por eso viven aquí y no en GameState. El anillo de recarga no
 * se guarda: se calcula del estado en cada cuadro.
 */

import { PLAYER_RADIUS } from '../../core/config.ts';
import { getItem, isGrenade, isWeapon } from '../../core/items.ts';
import { findPlayer, isAlive, isInSmoke } from '../../core/queries.ts';
import type { GameEvent, GameState, Player, Point, WeaponItemId } from '../../core/types.ts';
import type { WorldLayer } from './renderer.ts';

/** Tipos de efecto. */
type EffectKind = 'muzzle' | 'slash' | 'explosion' | 'smoke' | 'hit';

/** Un efecto activo. */
interface Effect {
  kind: EffectKind;
  /** Jugador al que sigue el efecto (fogonazo, corte, impacto); null si es fijo. */
  playerId: string | null;
  /** Posición fija (explosiones); se ignora si sigue a un jugador. */
  position: Point;
  /** Ángulo del disparo o del corte. */
  angle: number;
  /** Tamaño en píxeles (largo del fogonazo, radio de la explosión…). */
  size: number;
  /** Momento en que empezó, en milisegundos. */
  startedAt: number;
  /** Duración en milisegundos. */
  duration: number;
}

/** Capa de efectos: recibe los eventos y dibuja lo que está activo. */
export interface EffectsLayer {
  /** Crea efectos nuevos a partir de los eventos del último cuadro. */
  handleEvents(events: readonly GameEvent[], state: GameState): void;
  /** Dibuja los efectos activos en la vista de un jugador. */
  draw: WorldLayer;
}

/** Fuente de tiempo en milisegundos; se inyecta para poder probar. */
export type Clock = () => number;

/** Tamaño y duración del fogonazo de cada arma de fuego. */
const MUZZLE: Readonly<Record<Exclude<WeaponItemId, 'knife'>, { size: number; duration: number }>> = {
  pistol: { size: 16, duration: 70 },
  rifle: { size: 12, duration: 50 },
  shotgun: { size: 28, duration: 100 },
};

const SLASH = { size: 48, duration: 160, sweep: 1.8 };
const EXPLOSION_DURATION = 550;
const SMOKE_OPEN_DURATION = 400;
const HIT = { size: 12, duration: 140 };
const RELOAD_RING_RADIUS = PLAYER_RADIUS + 9;

const COLORS = {
  muzzle: '#FFE7A3',
  muzzleCore: '#FFFFFF',
  slash: '#F4F1E4',
  explosion: '#E8751A',
  explosionCore: '#FFE08A',
  shockwave: '#FFFFFF',
  smoke: '#C9CCC3',
  hit: '#FF5A4E',
  reloadTrack: 'rgba(20, 26, 12, 0.6)',
  reload: '#A8C45A',
};

/**
 * Crea la capa de efectos de una partida.
 * @param now Reloj en milisegundos (por defecto, el del navegador).
 * @returns Capa lista para pasar a renderFrame.
 */
export function createEffectsLayer(now: Clock = () => performance.now()): EffectsLayer {
  let effects: Effect[] = [];

  const handleEvents = (events: readonly GameEvent[], state: GameState): void => {
    const time = now();
    for (const event of events) {
      const effect = createEffect(event, state, time);
      if (effect) {
        effects.push(effect);
      }
    }
  };

  const draw: WorldLayer = (context, state, viewer) => {
    const time = now();
    effects = effects.filter((effect) => time - effect.startedAt < effect.duration);
    for (const effect of effects) {
      if (isVisibleTo(state, effect, viewer)) {
        drawEffect(context, state, effect, (time - effect.startedAt) / effect.duration);
      }
    }
    drawReloadRings(context, state, viewer);
  };

  return { handleEvents, draw };
}

/**
 * Traduce un evento en un efecto, si le corresponde uno.
 * @param event Evento del tick.
 * @param state Estado de la partida.
 * @param time Momento actual en milisegundos.
 * @returns El efecto nuevo, o null.
 */
function createEffect(event: GameEvent, state: GameState, time: number): Effect | null {
  switch (event.type) {
    case 'shot':
      return createShotEffect(event.playerId, event.itemId, state, time);
    case 'grenade-exploded':
      return createExplosionEffect(event.itemId, event.position, time);
    case 'damage':
      return event.cause === 'zone' ? null : {
        kind: 'hit', playerId: event.targetId, position: { x: 0, y: 0 }, angle: 0,
        size: HIT.size, startedAt: time, duration: HIT.duration,
      };
    default:
      return null;
  }
}

/**
 * Efecto de un disparo: corte para el cuchillo, fogonazo para lo demás.
 * @param playerId Quien disparó.
 * @param itemId Arma usada.
 * @param state Estado de la partida.
 * @param time Momento actual en milisegundos.
 * @returns El efecto, o null si el jugador ya no existe.
 */
function createShotEffect(playerId: string, itemId: WeaponItemId, state: GameState, time: number): Effect | null {
  const shooter = findPlayer(state, playerId);
  if (!shooter) {
    return null;
  }
  const base = { playerId, position: { x: shooter.x, y: shooter.y }, angle: shooter.aimAngle, startedAt: time };
  if (itemId === 'knife') {
    return { ...base, kind: 'slash', size: SLASH.size, duration: SLASH.duration };
  }
  return { ...base, kind: 'muzzle', size: MUZZLE[itemId].size, duration: MUZZLE[itemId].duration };
}

/**
 * Efecto de una granada al estallar.
 * @param itemId Tipo de granada.
 * @param position Dónde estalló.
 * @param time Momento actual en milisegundos.
 * @returns Explosión o nube que se abre.
 */
function createExplosionEffect(itemId: 'frag-grenade' | 'smoke-grenade', position: Point, time: number): Effect {
  const item = getItem(itemId);
  const size = isGrenade(item) ? item.effectRadius : 100;
  const isSmoke = itemId === 'smoke-grenade';
  return {
    kind: isSmoke ? 'smoke' : 'explosion', playerId: null, position: { ...position }, angle: 0,
    size, startedAt: time, duration: isSmoke ? SMOKE_OPEN_DURATION : EXPLOSION_DURATION,
  };
}

/**
 * Indica si un efecto se ve en la vista de un jugador: los efectos de un
 * rival escondido en el humo no lo delatan.
 * @param state Estado de la partida.
 * @param effect Efecto a revisar.
 * @param viewer Jugador dueño de la vista.
 * @returns Verdadero si se debe dibujar.
 */
function isVisibleTo(state: GameState, effect: Effect, viewer: Player): boolean {
  if (effect.playerId === null || effect.playerId === viewer.id) {
    return true;
  }
  const owner = findPlayer(state, effect.playerId);
  return owner !== undefined && !isInSmoke(state, owner);
}

/**
 * Dibuja un efecto según su avance.
 * @param context Contexto 2D trasladado a la cámara.
 * @param state Estado de la partida.
 * @param effect Efecto a dibujar.
 * @param progress Avance de 0 a 1.
 */
function drawEffect(context: CanvasRenderingContext2D, state: GameState, effect: Effect, progress: number): void {
  const anchor = effect.playerId === null ? effect.position : findPlayer(state, effect.playerId);
  if (!anchor) {
    return;
  }
  context.save();
  context.globalAlpha = 1 - progress;
  if (effect.kind === 'muzzle') {
    drawMuzzle(context, anchor, effect);
  } else if (effect.kind === 'slash') {
    drawSlash(context, anchor, effect, progress);
  } else if (effect.kind === 'explosion') {
    drawExplosion(context, anchor, effect.size, progress);
  } else if (effect.kind === 'smoke') {
    drawRing(context, anchor, effect.size * (0.4 + 0.6 * progress), COLORS.smoke, 10);
  } else {
    drawHit(context, anchor, effect.size * (0.5 + progress));
  }
  context.restore();
}

/**
 * Fogonazo: un cono claro que sale de la boca del arma.
 * @param context Contexto 2D trasladado a la cámara.
 * @param origin Centro del jugador.
 * @param effect Efecto del disparo.
 */
function drawMuzzle(context: CanvasRenderingContext2D, origin: Point, effect: Effect): void {
  const cos = Math.cos(effect.angle);
  const sin = Math.sin(effect.angle);
  const tip = { x: origin.x + cos * (PLAYER_RADIUS + 4), y: origin.y + sin * (PLAYER_RADIUS + 4) };
  const half = effect.size * 0.45;
  context.fillStyle = COLORS.muzzle;
  context.beginPath();
  context.moveTo(tip.x - sin * half, tip.y + cos * half);
  context.lineTo(tip.x + cos * effect.size, tip.y + sin * effect.size);
  context.lineTo(tip.x + sin * half, tip.y - cos * half);
  context.closePath();
  context.fill();
  context.fillStyle = COLORS.muzzleCore;
  context.beginPath();
  context.arc(tip.x, tip.y, half * 0.6, 0, Math.PI * 2);
  context.fill();
}

/**
 * Corte del cuchillo: un arco que barre frente al jugador.
 * @param context Contexto 2D trasladado a la cámara.
 * @param origin Centro del jugador.
 * @param effect Efecto del corte.
 * @param progress Avance de 0 a 1.
 */
function drawSlash(context: CanvasRenderingContext2D, origin: Point, effect: Effect, progress: number): void {
  const start = effect.angle - SLASH.sweep / 2;
  context.strokeStyle = COLORS.slash;
  context.lineWidth = 5;
  context.lineCap = 'round';
  context.beginPath();
  context.arc(origin.x, origin.y, effect.size, start, start + SLASH.sweep * Math.max(0.15, progress));
  context.stroke();
}

/**
 * Explosión: destello al inicio, bola de fuego y onda que se expande.
 * @param context Contexto 2D trasladado a la cámara.
 * @param center Dónde estalló.
 * @param radius Radio del daño de la granada.
 * @param progress Avance de 0 a 1.
 */
function drawExplosion(context: CanvasRenderingContext2D, center: Point, radius: number, progress: number): void {
  const eased = 1 - (1 - progress) ** 3;
  context.fillStyle = COLORS.explosion;
  context.beginPath();
  context.arc(center.x, center.y, radius * (0.25 + 0.5 * eased), 0, Math.PI * 2);
  context.fill();
  if (progress < 0.35) {
    context.fillStyle = COLORS.explosionCore;
    context.beginPath();
    context.arc(center.x, center.y, radius * 0.3, 0, Math.PI * 2);
    context.fill();
  }
  drawRing(context, center, radius * eased, COLORS.shockwave, 4);
}

/**
 * Chispas de impacto: rayas cortas alrededor del jugador herido.
 * @param context Contexto 2D trasladado a la cámara.
 * @param center Centro del jugador.
 * @param size Largo de las rayas.
 */
function drawHit(context: CanvasRenderingContext2D, center: Point, size: number): void {
  context.strokeStyle = COLORS.hit;
  context.lineWidth = 3;
  context.beginPath();
  for (let index = 0; index < 6; index += 1) {
    const angle = (Math.PI / 3) * index;
    const inner = PLAYER_RADIUS * 0.6;
    context.moveTo(center.x + Math.cos(angle) * inner, center.y + Math.sin(angle) * inner);
    context.lineTo(center.x + Math.cos(angle) * (inner + size), center.y + Math.sin(angle) * (inner + size));
  }
  context.stroke();
}

/**
 * Dibuja un anillo.
 * @param context Contexto 2D trasladado a la cámara.
 * @param center Centro del anillo.
 * @param radius Radio.
 * @param color Color del borde.
 * @param width Grosor del borde.
 */
function drawRing(context: CanvasRenderingContext2D, center: Point, radius: number, color: string, width: number): void {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  context.arc(center.x, center.y, Math.max(0, radius), 0, Math.PI * 2);
  context.stroke();
}

/**
 * Anillo de progreso de quienes están recargando; no se dibuja a los rivales
 * escondidos en el humo.
 * @param context Contexto 2D trasladado a la cámara.
 * @param state Estado de la partida.
 * @param viewer Jugador dueño de la vista.
 */
function drawReloadRings(context: CanvasRenderingContext2D, state: GameState, viewer: Player): void {
  for (const player of state.players) {
    const total = getReloadTime(player);
    if (total === 0 || !isAlive(player) || (player.id !== viewer.id && isInSmoke(state, player))) {
      continue;
    }
    const progress = 1 - player.reloadTimeLeft / total;
    context.save();
    drawRing(context, player, RELOAD_RING_RADIUS, COLORS.reloadTrack, 4);
    context.strokeStyle = COLORS.reload;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(player.x, player.y, RELOAD_RING_RADIUS, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    context.stroke();
    context.restore();
  }
}

/**
 * Tiempo total de recarga del arma activa, si el jugador está recargando.
 * @param player Jugador a revisar.
 * @returns Segundos de recarga, o 0 si no está recargando.
 */
function getReloadTime(player: Player): number {
  const slot = player.inventory[player.activeSlot];
  if (player.reloadTimeLeft <= 0 || slot === null) {
    return 0;
  }
  const item = getItem(slot.itemId);
  return isWeapon(item) ? item.reloadTime : 0;
}
