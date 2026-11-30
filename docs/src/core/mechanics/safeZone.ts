/*
 * Zona segura (Reglas 4 y 8). Basado en la versión de Jean
 * (rama jean/special-mechanics), adaptado al estado del equipo.
 *
 * Cada fase dura PHASE_DURATION (o SHORT_PHASE_DURATION con menos de 4
 * jugadores). ZONE_ANNOUNCE_TIME segundos antes del cambio se publica el
 * círculo siguiente; al cambiar de fase la zona se cierra poco a poco
 * durante ZONE_SHRINK_DURATION. Quien está fuera pierde damagePerSecond de
 * la fase actual.
 *
 * Escribe: state.zone (y la vida de los jugadores vía applyDamage).
 * Emite: 'zone-announced', 'zone-phase-started'.
 */

import {
  MIN_PLAYERS_FOR_FULL_TIME,
  PHASE_DURATION,
  SHORT_PHASE_DURATION,
  ZONE_ANNOUNCE_TIME,
  ZONE_PHASES,
  ZONE_SHRINK_DURATION,
} from '../config.ts';
import { emitEvent } from '../events.ts';
import { isInsideCircle } from '../geometry.ts';
import { applyDamage } from '../match.ts';
import { getAlivePlayers } from '../queries.ts';
import type { GameState, Point, Zone, ZonePhase } from '../types.ts';

/**
 * Duración de cada fase según cuántos jugadores empezaron (README 3.3).
 * @param playerCount Jugadores que empezaron la partida.
 * @returns Duración en segundos.
 */
export function getPhaseDuration(playerCount: number): number {
  return playerCount < MIN_PLAYERS_FOR_FULL_TIME ? SHORT_PHASE_DURATION : PHASE_DURATION;
}

/**
 * Crea la zona como está al empezar la partida.
 * @param playerCount Jugadores que empezaron la partida.
 * @returns Zona en la fase 1.
 */
export function createZone(playerCount: number): Zone {
  const firstPhase = ZONE_PHASES[0];
  return {
    center: { ...firstPhase.center },
    radius: firstPhase.radius,
    phase: 1,
    phaseTimeLeft: getPhaseDuration(playerCount),
    nextCenter: null,
    nextRadius: null,
    shrink: null,
  };
}

/**
 * Indica si la zona ya está en su última fase.
 * @param zone Zona de la partida.
 * @returns Verdadero si ya no quedan fases.
 */
export function isLastPhase(zone: Zone): boolean {
  return zone.phase >= ZONE_PHASES.length;
}

/**
 * Avanza el reloj de la zona, la cierra y daña a quien esté fuera.
 * @param state Estado de la partida.
 * @param dt Duración del tick en segundos.
 */
export function updateSafeZone(state: GameState, dt: number): void {
  updateShrink(state.zone, dt);
  updatePhaseTimer(state, dt);
  damagePlayersOutside(state, dt);
}

/**
 * Baja el tiempo de la fase, anuncia la siguiente y cambia de fase.
 * @param state Estado de la partida.
 * @param dt Duración del tick en segundos.
 */
function updatePhaseTimer(state: GameState, dt: number): void {
  const zone = state.zone;
  if (isLastPhase(zone)) {
    return;
  }
  zone.phaseTimeLeft = Math.max(0, zone.phaseTimeLeft - dt);
  if (zone.nextCenter === null && zone.phaseTimeLeft <= ZONE_ANNOUNCE_TIME) {
    announceNextPhase(state);
  }
  if (zone.phaseTimeLeft === 0) {
    startNextPhase(state);
  }
}

/**
 * Publica el centro y el radio de la siguiente fase (Regla 8).
 * @param state Estado de la partida.
 */
function announceNextPhase(state: GameState): void {
  const next = getPhase(state.zone.phase + 1);
  state.zone.nextCenter = { ...next.center };
  state.zone.nextRadius = next.radius;
  emitEvent(state, { type: 'zone-announced', nextPhase: state.zone.phase + 1 });
}

/**
 * Pasa a la siguiente fase y empieza a cerrar la zona hacia ella.
 * @param state Estado de la partida.
 */
function startNextPhase(state: GameState): void {
  const zone = state.zone;
  zone.phase += 1;
  const target = getPhase(zone.phase);
  zone.shrink = {
    fromCenter: { ...zone.center },
    fromRadius: zone.radius,
    toCenter: { ...target.center },
    toRadius: target.radius,
    timeLeft: ZONE_SHRINK_DURATION,
  };
  zone.nextCenter = null;
  zone.nextRadius = null;
  zone.phaseTimeLeft = isLastPhase(zone) ? 0 : getPhaseDuration(state.players.length);
  emitEvent(state, { type: 'zone-phase-started', phase: zone.phase });
}

/**
 * Avanza el cierre de la zona mientras se está cerrando.
 * @param zone Zona de la partida.
 * @param dt Duración del tick en segundos.
 */
function updateShrink(zone: Zone, dt: number): void {
  const shrink = zone.shrink;
  if (!shrink) {
    return;
  }
  shrink.timeLeft = Math.max(0, shrink.timeLeft - dt);
  const progress = 1 - shrink.timeLeft / ZONE_SHRINK_DURATION;
  zone.center = mixPoint(shrink.fromCenter, shrink.toCenter, progress);
  zone.radius = mix(shrink.fromRadius, shrink.toRadius, progress);
  if (shrink.timeLeft === 0) {
    zone.shrink = null;
  }
}

/**
 * Resta vida a cada jugador vivo que esté fuera de la zona (Regla 4).
 * @param state Estado de la partida.
 * @param dt Duración del tick en segundos.
 */
function damagePlayersOutside(state: GameState, dt: number): void {
  const { zone } = state;
  const damage = getPhase(zone.phase).damagePerSecond * dt;
  for (const player of getAlivePlayers(state)) {
    if (!isInsideCircle(player, zone.center, zone.radius)) {
      applyDamage(state, player, damage, null, 'zone');
    }
  }
}

/**
 * Datos fijos de una fase.
 * @param phase Número de fase, desde 1.
 * @returns Su configuración.
 */
function getPhase(phase: number): ZonePhase {
  return ZONE_PHASES[Math.min(phase, ZONE_PHASES.length) - 1];
}

/**
 * Mezcla dos números según el avance, de 0 a 1.
 * @param from Valor inicial.
 * @param to Valor final.
 * @param progress Avance, de 0 a 1.
 * @returns Valor intermedio.
 */
function mix(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

/**
 * Mezcla dos puntos según el avance, de 0 a 1.
 * @param from Punto inicial.
 * @param to Punto final.
 * @param progress Avance, de 0 a 1.
 * @returns Punto intermedio.
 */
function mixPoint(from: Point, to: Point, progress: number): Point {
  return { x: mix(from.x, to.x, progress), y: mix(from.y, to.y, progress) };
}
