/*
 * Armerías, suministros y objetos en el suelo (Regla 6 e inventario).
 * Responsable: Jean. Guía paso a paso en ARQUITECTURA.md.
 *
 * updateDrops: si input.drop y la ranura activa tiene algo, moverlo a un
 * GroundItem en la posición del jugador y vaciar la ranura.
 *
 * updatePickups:
 * - bajar respawnTimeLeft de armerías y suministros y reactivarlos al
 *   llegar a 0. El tiempo depende de la duración de la fase de zona:
 *   ARMORY_RESPAWN_PHASES y SUPPLY_RESPAWN_PHASES (1 y 0,5 fases);
 * - si un jugador vivo está a menos de PICKUP_RADIUS de un punto
 *   disponible o de un GroundItem, intentar meterlo al inventario:
 *     1. si ya tiene esa arma, sumar sus balas a la reserva (hasta maxReserve);
 *     2. si es granada y hay una ranura de esa granada con menos de
 *        stackLimit, sumar ahí;
 *     3. si no, usar la primera ranura vacía;
 *     4. si no hay espacio, NO se recoge y se emite 'inventory-full'
 *        (la interfaz se encarga de no repetir el mensaje en cada tick).
 *
 * Puede escribir: player.inventory, state.armories, state.supplies,
 * state.groundItems.
 * Emite: 'pickup', 'inventory-full', 'item-dropped'.
 */

import { ARMORY_RESPAWN_PHASES, PICKUP_RADIUS, SUPPLY_RESPAWN_PHASES } from '../config.ts';
import { emitEvent } from '../events.ts';
import { distance } from '../geometry.ts';
import { createSlot, getItem, isGrenade, isWeapon } from '../items.ts';
import { findPlayer, getAlivePlayers } from '../queries.ts';
import { createEntityId } from '../state.ts';
import { getPhaseDuration } from './safeZone.ts';
import type {
  GameState,
  GroundItem,
  InventorySlot,
  PickupPoint,
  Player,
  PlayerInputs,
  Point,
} from '../types.ts';

/**
 * Suelta al piso el objeto activo de quien lo pida.
 * @param state Estado de la partida.
 * @param inputs Entrada de cada jugador en este tick.
 */
export function updateDrops(state: GameState, inputs: PlayerInputs): void {
  for (const player of getAlivePlayers(state)) {
    if (inputs.get(player.id)?.drop) {
      dropActiveItem(state, player);
    }
  }
}

/**
 * Deja en el piso lo que el jugador tiene en la mano.
 * @param state Estado de la partida.
 * @param player Jugador que suelta el objeto.
 */
function dropActiveItem(state: GameState, player: Player): void {
  const slot = player.inventory[player.activeSlot];
  if (slot === null) {
    return;
  }

  // Queda donde está parado, y él no lo vuelve a tomar hasta alejarse.
  state.groundItems.push({
    id: createEntityId(state, 'objeto'),
    position: { x: player.x, y: player.y },
    slot: { ...slot },
    droppedBy: player.id,
  });
  player.inventory[player.activeSlot] = null;
  emitEvent(state, { type: 'item-dropped', playerId: player.id, itemId: slot.itemId });
}

/**
 * Reactiva puntos de recogida y entrega objetos a quien los pise.
 * @param state Estado de la partida.
 * @param dt Duración del tick en segundos.
 */
export function updatePickups(state: GameState, dt: number): void {
  updateRespawnTimers(state.armories, dt);
  updateRespawnTimers(state.supplies, dt);
  const phaseDuration = getPhaseDuration(state.players.length);
  for (const player of getAlivePlayers(state)) {
    pickUpFromPoints(state, player, state.armories, phaseDuration * ARMORY_RESPAWN_PHASES);
    pickUpFromPoints(state, player, state.supplies, phaseDuration * SUPPLY_RESPAWN_PHASES);
    pickUpFromGround(state, player);
  }
  releaseDroppedItems(state);
}

/**
 * Intenta guardar un objeto en el inventario del jugador.
 * @param player Jugador que recoge.
 * @param slot Objeto que quiere guardar.
 * @returns Verdadero si lo pudo guardar.
 */
export function addToInventory(player: Player, slot: InventorySlot): boolean {
  const item = getItem(slot.itemId);
  const sameItem = player.inventory.find((owned) => owned?.itemId === slot.itemId) ?? null;

  // Si ya tiene esa arma, sus balas pasan a la reserva, sin pasar del máximo.
  if (sameItem && isWeapon(item)) {
    if (item.magazineSize !== null) {
      const incoming = (slot.ammo ?? 0) + (slot.reserveAmmo ?? 0);
      sameItem.reserveAmmo = Math.min(item.maxReserve, (sameItem.reserveAmmo ?? 0) + incoming);
    }
    return true;
  }
  if (sameItem && isGrenade(item) && sameItem.quantity + slot.quantity <= item.stackLimit) {
    sameItem.quantity += slot.quantity;
    return true;
  }

  const emptyIndex = player.inventory.indexOf(null);
  if (emptyIndex === -1) {
    return false;
  }
  player.inventory[emptyIndex] = { ...slot };
  return true;
}

/**
 * Revisa si al jugador le sirve el objeto o ya lo tiene igual.
 * @param player Jugador que recoge.
 * @param slot Objeto en el piso o en el punto.
 * @returns Falso si ya tiene esa arma y no le cabe más reserva (o es el cuchillo).
 */
function isWorthPicking(player: Player, slot: InventorySlot): boolean {
  const owned = player.inventory.find((candidate) => candidate?.itemId === slot.itemId);
  const item = getItem(slot.itemId);
  if (!owned || !isWeapon(item)) {
    return true;
  }
  return item.magazineSize !== null && (owned.reserveAmmo ?? 0) < item.maxReserve;
}

/**
 * Le da el objeto al jugador y avisa si salió bien o no.
 * @param state Estado de la partida.
 * @param player Jugador que recoge.
 * @param slot Objeto que quiere guardar.
 * @returns Verdadero si lo recogió.
 */
function tryPickUp(state: GameState, player: Player, slot: InventorySlot): boolean {
  if (!isWorthPicking(player, slot)) {
    return false;
  }
  if (!addToInventory(player, slot)) {
    emitEvent(state, { type: 'inventory-full', playerId: player.id, itemId: slot.itemId });
    return false;
  }
  emitEvent(state, { type: 'pickup', playerId: player.id, itemId: slot.itemId });
  return true;
}

/**
 * Baja el tiempo de los puntos vacíos y los vuelve a llenar.
 * @param points Armerías o puntos de suministro.
 * @param dt Duración del tick en segundos.
 */
function updateRespawnTimers(points: PickupPoint[], dt: number): void {
  for (const point of points) {
    if (point.available) {
      continue;
    }
    point.respawnTimeLeft = Math.max(0, point.respawnTimeLeft - dt);
    point.available = point.respawnTimeLeft === 0;
  }
}

/**
 * Revisa si el jugador está lo bastante cerca para recoger algo.
 * @param player Jugador a revisar.
 * @param position Dónde está el objeto.
 * @returns Verdadero si está encima.
 */
function isWithinReach(player: Player, position: Point): boolean {
  return distance(player, position) < PICKUP_RADIUS;
}

/**
 * Entrega al jugador lo que haya en los puntos que está pisando.
 * @param state Estado de la partida.
 * @param player Jugador que recoge.
 * @param points Armerías o puntos de suministro.
 * @param respawnTime Segundos que el punto queda vacío.
 */
function pickUpFromPoints(state: GameState, player: Player, points: PickupPoint[], respawnTime: number): void {
  for (const point of points) {
    if (point.available && isWithinReach(player, point.position) && tryPickUp(state, player, createSlot(point.itemId))) {
      point.available = false;
      point.respawnTimeLeft = respawnTime;
    }
  }
}

/**
 * Revisa si el jugador puede tomar un objeto del piso.
 * @param player Jugador que recoge.
 * @param groundItem Objeto en el piso.
 * @returns Verdadero si lo tiene cerca y no lo acaba de soltar él.
 */
function canTakeFromGround(player: Player, groundItem: GroundItem): boolean {
  return groundItem.droppedBy !== player.id && isWithinReach(player, groundItem.position);
}

/**
 * Entrega al jugador lo que haya en el piso a su alcance.
 * @param state Estado de la partida.
 * @param player Jugador que recoge.
 */
function pickUpFromGround(state: GameState, player: Player): void {
  state.groundItems = state.groundItems.filter(
    (groundItem) => !(canTakeFromGround(player, groundItem) && tryPickUp(state, player, groundItem.slot)),
  );
}

/**
 * Cuando quien soltó algo ya se alejó, cualquiera lo puede recoger.
 * @param state Estado de la partida.
 */
function releaseDroppedItems(state: GameState): void {
  for (const groundItem of state.groundItems) {
    if (groundItem.droppedBy === null) {
      continue;
    }
    const owner = findPlayer(state, groundItem.droppedBy);
    if (!owner || !isWithinReach(owner, groundItem.position)) {
      groundItem.droppedBy = null;
    }
  }
}
