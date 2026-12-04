/*
 * Constantes de la partida. Los valores marcados en el README son los
 * iniciales y se pueden ajustar al probar.
 */

import type { ZonePhase } from './types.ts';

/** Ticks de simulación por segundo. */
export const TICK_RATE = 30;

/** Duración de un tick en segundos. */
export const TICK_DURATION = 1 / TICK_RATE;

/** Mínimo de jugadores para que la partida tenga sentido. */
export const MIN_PLAYERS = 2;

/** Máximo de jugadores por partida. */
export const MAX_PLAYERS = 16;

/** Vida con la que aparece cada jugador. */
export const PLAYER_MAX_HEALTH = 100;

/** Radio del círculo que representa a un jugador (colisiones y dibujo). */
export const PLAYER_RADIUS = 22;

/** Velocidad de movimiento en píxeles por segundo (Regla 1). */
export const PLAYER_SPEED = 220;

/** Segundos que tarda un jugador en llegar a su velocidad o en frenar. */
export const PLAYER_ACCELERATION_TIME = 0.1;

/** Velocidad de giro del apuntado en radianes por segundo (720°/s). */
export const PLAYER_TURN_SPEED = Math.PI * 4;

/**
 * Asistencia de puntería: si un rival está a menos de este ángulo (en
 * radianes, unos 14°) de donde se apunta y dentro del alcance, el disparo
 * va hacia él. Compensa que con teclado solo hay 8 direcciones.
 */
export const AIM_ASSIST_ANGLE = 0.25;

/** Radio de un proyectil, para sus impactos. */
export const PROJECTILE_RADIUS = 5;

/** Segundos que el jugador espera después de lanzar una granada. */
export const GRENADE_THROW_COOLDOWN = 0.5;

/** Cantidad de ranuras del inventario. */
export const INVENTORY_SIZE = 4;

/**
 * Cuánto tarda en volver una armería, medido en fases de zona: 1 fase
 * completa (90 s, o 45 s con menos de 4 jugadores). Así los recursos se
 * ajustan solos si cambia la duración de las fases.
 */
export const ARMORY_RESPAWN_PHASES = 1;

/** Cuánto tarda en volver un punto de suministro, en fases de zona: media fase. */
export const SUPPLY_RESPAWN_PHASES = 0.5;

/** Distancia desde el centro del jugador a la que recoge un objeto. */
export const PICKUP_RADIUS = 28;

/** Duración de cada fase con 4 jugadores o más. */
export const PHASE_DURATION = 90;

/** Duración de cada fase con menos de 4 jugadores (README 3.3). */
export const SHORT_PHASE_DURATION = 45;

/** Desde cuántos jugadores se usa la duración completa. */
export const MIN_PLAYERS_FOR_FULL_TIME = 4;

/** Segundos de anuncio de la siguiente zona antes de cerrarse (Regla 8). */
export const ZONE_ANNOUNCE_TIME = 20;

/** Segundos que tarda la zona en cerrarse de un círculo al siguiente. */
export const ZONE_SHRINK_DURATION = 10;

/**
 * Fases de la zona, siempre las mismas para que nadie dependa de la suerte.
 * El mapa mide 4500×4500; la fase 1 lo cubre entero.
 */
export const ZONE_PHASES: readonly ZonePhase[] = [
  { center: { x: 2250, y: 2250 }, radius: 3225, damagePerSecond: 2 },
  { center: { x: 2100, y: 2400 }, radius: 1950, damagePerSecond: 4 },
  { center: { x: 2400, y: 2175 }, radius: 1050, damagePerSecond: 7 },
  { center: { x: 2250, y: 2325 }, radius: 450, damagePerSecond: 12 },
];
