/*
 * Uso del objeto de la ranura activa (Regla 2).
 *
 * Mientras el jugador mantiene "usar" y su useCooldown llegó a 0:
 * - arma: dispara (este archivo), con una asistencia de puntería leve:
 *   si un rival visible está a menos de AIM_ASSIST_ANGLE de donde se
 *   apunta y dentro del alcance, el disparo va hacia él;
 * - botiquín: useMedkit() de consumables.ts;
 * - granada: throwGrenade() de grenades.ts.
 *
 * Mientras recarga (reload.ts) el arma no dispara. Con el cargador vacío y
 * reserva disponible no se dispara: reload.ts inicia la recarga sola. Sin
 * cargador ni reserva se emite 'out-of-ammo'.
 *
 * Escribe: player.inventory (munición), player.useCooldown, state.projectiles.
 * Emite: 'shot', 'out-of-ammo'.
 */

import { AIM_ASSIST_ANGLE, PLAYER_RADIUS } from '../config.ts';
import { emitEvent } from '../events.ts';
import { getItem, isWeapon } from '../items.ts';
import { angleDifference, distance } from '../geometry.ts';
import { isAlive, isInSmoke } from '../queries.ts';
import { createEntityId } from '../state.ts';
import type { GameState, InventorySlot, Player, PlayerInputs, WeaponDefinition } from '../types.ts';
import { useMedkit } from './consumables.ts';
import { throwGrenade } from './grenades.ts';
import { isReloading } from './reload.ts';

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
 * Dispara el arma si tiene balas en el cargador y no está recargando.
 * @param state Estado de la partida.
 * @param player Jugador que dispara.
 * @param slot Ranura del arma.
 * @param weapon Definición del arma.
 */
function fireWeapon(state: GameState, player: Player, slot: InventorySlot, weapon: WeaponDefinition): void {
  if (isReloading(player)) {
    return;
  }
  player.useCooldown = weapon.fireInterval;
  if (slot.ammo !== null && slot.ammo <= 0) {
    if ((slot.reserveAmmo ?? 0) === 0) {
      emitEvent(state, { type: 'out-of-ammo', playerId: player.id, itemId: weapon.id });
    }
    return;
  }
  if (slot.ammo !== null) {
    slot.ammo -= 1;
  }
  for (const angle of getShotAngles(getAssistedAim(state, player, weapon), weapon)) {
    spawnProjectile(state, player, weapon, angle);
  }
  emitEvent(state, { type: 'shot', playerId: player.id, itemId: weapon.id });
}

/**
 * Ángulo final del disparo: el del jugador, o el del rival más alineado si
 * está dentro de la asistencia de puntería.
 * @param state Estado de la partida.
 * @param shooter Jugador que dispara.
 * @param weapon Definición del arma.
 * @returns Ángulo hacia donde sale el disparo.
 */
function getAssistedAim(state: GameState, shooter: Player, weapon: WeaponDefinition): number {
  let bestAngle = shooter.aimAngle;
  let bestDifference = AIM_ASSIST_ANGLE;
  for (const target of state.players) {
    if (!canBeTargeted(state, shooter, target, weapon.range)) {
      continue;
    }
    const angle = Math.atan2(target.y - shooter.y, target.x - shooter.x);
    const difference = Math.abs(angleDifference(shooter.aimAngle, angle));
    if (difference <= bestDifference) {
      bestAngle = angle;
      bestDifference = difference;
    }
  }
  return bestAngle;
}

/**
 * Indica si un jugador puede recibir asistencia de puntería.
 * @param state Estado de la partida.
 * @param shooter Jugador que dispara.
 * @param target Posible objetivo.
 * @param range Alcance del arma.
 * @returns Verdadero si es un rival vivo, visible y al alcance.
 */
function canBeTargeted(state: GameState, shooter: Player, target: Player, range: number): boolean {
  return target.id !== shooter.id
    && isAlive(target)
    && distance(shooter, target) <= range + PLAYER_RADIUS
    && !isInSmoke(state, target);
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
