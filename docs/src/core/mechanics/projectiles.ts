/*
 * Avance de proyectiles e impactos (Reglas 2 y 3).
 *
 * Cada proyectil avanza en pasos cortos para no atravesar paredes ni
 * jugadores aunque vaya rápido. Desaparece al chocar con un obstáculo, al
 * salir del mapa, al agotar su alcance o al impactar a un jugador vivo
 * distinto de quien lo disparó. El daño pasa siempre por applyDamage().
 *
 * Escribe: state.projectiles (y la vida de los jugadores vía applyDamage).
 */

import { PLAYER_RADIUS, PROJECTILE_RADIUS } from '../config.ts';
import { distance } from '../geometry.ts';
import { applyDamage } from '../match.ts';
import { isAlive } from '../queries.ts';
import type { GameState, Player, Projectile } from '../types.ts';
import { isBlocked } from './collisions.ts';

/** Distancia máxima de cada paso al revisar choques. */
const MAX_SUBSTEP_DISTANCE = PLAYER_RADIUS / 2;

/**
 * Mueve los proyectiles y resuelve sus impactos.
 * @param state Estado de la partida.
 * @param dt Duración del tick en segundos.
 */
export function updateProjectiles(state: GameState, dt: number): void {
  state.projectiles = state.projectiles.filter((projectile) => advanceProjectile(state, projectile, dt));
}

/**
 * Avanza un proyectil durante un tick.
 * @param state Estado de la partida.
 * @param projectile Proyectil a mover.
 * @param dt Duración del tick en segundos.
 * @returns Verdadero si sigue en vuelo; falso si hay que quitarlo.
 */
function advanceProjectile(state: GameState, projectile: Projectile, dt: number): boolean {
  const speed = Math.hypot(projectile.velocityX, projectile.velocityY);
  const substeps = Math.max(1, Math.ceil((speed * dt) / MAX_SUBSTEP_DISTANCE));
  const substepTime = dt / substeps;
  for (let index = 0; index < substeps; index += 1) {
    projectile.x += projectile.velocityX * substepTime;
    projectile.y += projectile.velocityY * substepTime;
    projectile.distanceTraveled += speed * substepTime;
    if (hasExpired(state, projectile) || hitPlayer(state, projectile)) {
      return false;
    }
  }
  return true;
}

/**
 * Indica si el proyectil agotó su alcance o chocó con el escenario.
 * @param state Estado de la partida.
 * @param projectile Proyectil a revisar.
 * @returns Verdadero si hay que quitarlo.
 */
function hasExpired(state: GameState, projectile: Projectile): boolean {
  return projectile.distanceTraveled >= projectile.maxDistance
    || isBlocked(state.map, projectile, PROJECTILE_RADIUS);
}

/**
 * Si el proyectil toca a un rival vivo, le aplica el daño.
 * @param state Estado de la partida.
 * @param projectile Proyectil a revisar.
 * @returns Verdadero si impactó (y hay que quitarlo).
 */
function hitPlayer(state: GameState, projectile: Projectile): boolean {
  const target = state.players.find((player) => canBeHit(player, projectile));
  if (!target) {
    return false;
  }
  applyDamage(state, target, projectile.damage, projectile.ownerId, 'projectile');
  return true;
}

/**
 * Indica si un jugador puede recibir el impacto de ese proyectil.
 * @param player Posible objetivo.
 * @param projectile Proyectil a revisar.
 * @returns Verdadero si es un rival vivo y lo está tocando.
 */
function canBeHit(player: Player, projectile: Projectile): boolean {
  return isAlive(player)
    && player.id !== projectile.ownerId
    && distance(player, projectile) < PLAYER_RADIUS + PROJECTILE_RADIUS;
}
