/*
 * Uso del objeto de la ranura activa (Regla 2).
 *
 * Mientras el jugador mantiene "usar" y su useCooldown llegó a 0:
 * - arma: dispara (este archivo);
 * - botiquín: useMedkit() de consumables.ts;
 * - granada: throwGrenade() de grenades.ts.
 *
 * Escribe: player.inventory (munición), player.useCooldown, state.projectiles.
 * Emite: 'shot', 'out-of-ammo'.
 */

import { PLAYER_RADIUS } from '../config.ts';
import { emitEvent } from '../events.ts';
import { getItem, isWeapon } from '../items.ts';
import { isAlive } from '../queries.ts';
import { createEntityId } from '../state.ts';
import type { GameState, InventorySlot, Player, PlayerInputs, WeaponDefinition } from '../types.ts';
import { useMedkit } from './consumables.ts';
import { throwGrenade } from './grenades.ts';

/** Distancia extra delante del jugador donde nace el proyectil. */
const MUZZLE_OFFSET = 4;

/**
 * Baja los temporizadores de uso y usa el objeto activo de quien lo pida.
 * @param state Estado de la partida.
 * @param inputs Entrada de cada jugador en este tick.
 * @param dt Duración del tick en segundos.
 */
export function updateItemUse(state: GameState, inputs: PlayerInputs, dt: number): void {
  for (const player of state.players) {
    player.useCooldown = Math.max(0, player.useCooldown - dt);
    const wantsToUse = inputs.get(player.id)?.use ?? false;
    if (wantsToUse && isAlive(player) && player.useCooldown === 0) {
      useActiveItem(state, player);
    }
  }
}

/**
 * Usa el objeto de la ranura activa según su categoría.
 * @param state Estado de la partida.
 * @param player Jugador que usa el objeto.
 */
function useActiveItem(state: GameState, player: Player): void {
  const slot = player.inventory[player.activeSlot];
  if (slot === null) {
    return;
  }
  const item = getItem(slot.itemId);
  if (isWeapon(item)) {
    fireWeapon(state, player, slot, item);
  } else if (item.category === 'medkit') {
    useMedkit(state, player, player.activeSlot);
  } else {
    throwGrenade(state, player, player.activeSlot);
  }
}

/**
 * Dispara el arma si tiene munición; si no, avisa.
 * @param state Estado de la partida.
 * @param player Jugador que dispara.
 * @param slot Ranura del arma.
 * @param weapon Definición del arma.
 */
function fireWeapon(state: GameState, player: Player, slot: InventorySlot, weapon: WeaponDefinition): void {
  player.useCooldown = weapon.fireInterval;
  if (slot.ammo !== null && slot.ammo <= 0) {
    emitEvent(state, { type: 'out-of-ammo', playerId: player.id, itemId: weapon.id });
    return;
  }
  if (slot.ammo !== null) {
    slot.ammo -= 1;
  }
  for (const angle of getShotAngles(player.aimAngle, weapon)) {
    spawnProjectile(state, player, weapon, angle);
  }
  emitEvent(state, { type: 'shot', playerId: player.id, itemId: weapon.id });
}

/**
 * Reparte los proyectiles de un disparo en abanico (la escopeta dispara
 * varios). Sin aleatoriedad: el abanico siempre es el mismo.
 * @param aimAngle Ángulo de apuntado del jugador.
 * @param weapon Definición del arma.
 * @returns Ángulo de cada proyectil.
 */
function getShotAngles(aimAngle: number, weapon: WeaponDefinition): number[] {
  const count = weapon.projectilesPerShot;
  if (count <= 1) {
    return [aimAngle];
  }
  const first = aimAngle - weapon.spreadAngle / 2;
  const gap = weapon.spreadAngle / (count - 1);
  return Array.from({ length: count }, (_, index) => first + gap * index);
}

/**
 * Crea un proyectil que sale del borde del jugador.
 * @param state Estado de la partida.
 * @param player Jugador que dispara.
 * @param weapon Definición del arma.
 * @param angle Dirección del proyectil.
 */
function spawnProjectile(state: GameState, player: Player, weapon: WeaponDefinition, angle: number): void {
  const directionX = Math.cos(angle);
  const directionY = Math.sin(angle);
  const offset = PLAYER_RADIUS + MUZZLE_OFFSET;
  state.projectiles.push({
    id: createEntityId(state, 'proyectil'),
    ownerId: player.id,
    itemId: weapon.id,
    x: player.x + directionX * offset,
    y: player.y + directionY * offset,
    velocityX: directionX * weapon.projectileSpeed,
    velocityY: directionY * weapon.projectileSpeed,
    damage: weapon.damage,
    distanceTraveled: 0,
    maxDistance: weapon.range,
  });
}
