/*
 * Granadas: lanzamiento, vuelo, explosión y nubes de humo.
 * Responsable: Adrián. Guía paso a paso en ARQUITECTURA.md.
 *
 * combat.ts ya llama a throwGrenade cuando el jugador usa una granada de su
 * ranura activa; simulation.ts ya llama a updateGrenades y
 * updateSmokeClouds en cada tick.
 */

import { GRENADE_THROW_COOLDOWN } from '../config.ts';
import { emitEvent } from '../events.ts';
import { getItem, isGrenade } from '../items.ts';
import { applyDamage } from '../match.ts';
import { isAlive } from '../queries.ts';
import { createEntityId } from '../state.ts';
import type { GameState, Player, SlotIndex, ThrownGrenade } from '../types.ts';
import { isBlocked } from './collisions.ts';
import { consumeFromSlot } from './inventory.ts';

const GRENADE_COLLISION_RADIUS = 4;

/**
 * Lanza una granada de la ranura indicada hacia donde apunta el jugador.
 * @param state Estado de la partida.
 * @param player Jugador que lanza.
 * @param slotIndex Ranura donde está la granada.
 */
export function throwGrenade(state: GameState, player: Player, slotIndex: SlotIndex): void 
{
  const slot = player.inventory[slotIndex];
  if (!slot) 
  {
    return;
  }

  const item = getItem(slot.itemId);
  if (!isGrenade(item)) 
  {
    return;
  }

  state.grenades.push(
  {
    id: createEntityId(state, 'granada'),
    ownerId: player.id,
    itemId: item.id,
    x: player.x,
    y: player.y,
    targetX: player.x + Math.cos(player.aimAngle) * item.throwDistance,
    targetY: player.y + Math.sin(player.aimAngle) * item.throwDistance,
    fuseTimeLeft: item.fuseTime,
  });

  consumeFromSlot(player, slotIndex);
  player.useCooldown = GRENADE_THROW_COOLDOWN;
  emitEvent(state, { type: 'grenade-thrown', playerId: player.id, itemId: item.id });
}

/**
 * Mueve las granadas y hace estallar las que se les acabó la mecha.
 * @param state Estado de la partida.
 * @param dt Duración del tick en segundos.
 */
export function updateGrenades(state: GameState, dt: number): void 
{
  const exploded: ThrownGrenade[] = [];

  for (const grenade of state.grenades) 
  {
    grenade.fuseTimeLeft -= dt;
    moveGrenade(state, grenade, dt);
    if (grenade.fuseTimeLeft <= 0) 
    {
      exploded.push(grenade);
    }
  }

  if (exploded.length === 0) 
  {
    return;
  }

  for (const grenade of exploded) 
  {
    explodeGrenade(state, grenade);
  }

  state.grenades = state.grenades.filter((grenade) => !exploded.includes(grenade));
}

/**
 * Avanza una granada hacia su objetivo sin pasarse; si la siguiente posición
 * está bloqueada, se queda donde está.
 * @param state Estado de la partida.
 * @param grenade Granada en vuelo.
 * @param dt Duración del tick en segundos.
 */
function moveGrenade(state: GameState, grenade: ThrownGrenade, dt: number): void {
  const item = getItem(grenade.itemId);
  if (!isGrenade(item)) 
  {
    return;
  }

  const dx = grenade.targetX - grenade.x;
  const dy = grenade.targetY - grenade.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) 
  {
    return;
  }

  const step = Math.min(item.flightSpeed * dt, distance);
  const next = 
  {
    x: grenade.x + (dx / distance) * step,
    y: grenade.y + (dy / distance) * step,
  };
  if (isBlocked(state.map, next, GRENADE_COLLISION_RADIUS)) 
  {
    return;
  }
  grenade.x = next.x;
  grenade.y = next.y;
}

/**
 * Resuelve la explosión: daño en área (granada explosiva) o nube (humo).
 * @param state Estado de la partida.
 * @param grenade Granada que estalla.
 */
function explodeGrenade(state: GameState, grenade: ThrownGrenade): void 
{
  const item = getItem(grenade.itemId);
  if (!isGrenade(item)) {
    return;
  }

  if (item.smokeDuration > 0) 
  {
    state.smokeClouds.push(
    {
      id: createEntityId(state, 'humo'),
      position: { x: grenade.x, y: grenade.y },
      radius: item.effectRadius,
      timeLeft: item.smokeDuration,
    });
  } else 
  {
    for (const target of state.players) 
    {
      if (!isAlive(target)) 
      {
        continue;
      }
      const distance = Math.hypot(target.x - grenade.x, target.y - grenade.y);
      if (distance >= item.effectRadius) 
      {
        continue;
      }
      const damage = item.damage * (1 - distance / item.effectRadius);
      applyDamage(state, target, damage, grenade.ownerId, 'grenade');
    }
  }

  emitEvent(state, 
  {
    type: 'grenade-exploded',
    grenadeId: grenade.id,
    itemId: item.id,
    position: { x: grenade.x, y: grenade.y },
  });
}

/**
 * Baja el tiempo de las nubes de humo y quita las que terminaron.
 * @param state Estado de la partida.
 * @param dt Duración del tick en segundos.
 */
export function updateSmokeClouds(state: GameState, dt: number): void 
{
  for (const cloud of state.smokeClouds) 
  {
    cloud.timeLeft -= dt;
  }
  state.smokeClouds = state.smokeClouds.filter((cloud) => cloud.timeLeft > 0);
}