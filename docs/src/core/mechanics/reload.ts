/*
 * Recarga de armas.
 *
 * Cada arma de fuego tiene cargador (slot.ammo) y reserva (slot.reserveAmmo).
 * La recarga empieza sola cuando el cargador queda vacío, o al presionar la
 * tecla de recargar. Dura reloadTime segundos; mientras tanto el jugador no
 * dispara. Al terminar, pasa balas de la reserva al cargador. Cambiar de
 * ranura o soltar el arma cancela la recarga.
 *
 * Escribe: player.reloadTimeLeft, slot.ammo, slot.reserveAmmo.
 * Emite: 'reload-started', 'reload-finished'.
 */

import { emitEvent } from '../events.ts';
import { getItem, isWeapon } from '../items.ts';
import { getAlivePlayers } from '../queries.ts';
import type { GameState, InventorySlot, Player, PlayerInputs, WeaponDefinition } from '../types.ts';

/** Arma de fuego en la ranura activa, con su definición. */
interface ActiveFirearm {
  slot: InventorySlot;
  weapon: WeaponDefinition;
}

/**
 * Avanza las recargas en curso e inicia las nuevas.
 * @param state Estado de la partida.
 * @param inputs Entrada de cada jugador en este tick.
 * @param dt Duración del tick en segundos.
 */
export function updateReload(state: GameState, inputs: PlayerInputs, dt: number): void {
  for (const player of getAlivePlayers(state)) {
    const firearm = getActiveFirearm(player);
    if (!firearm) {
      player.reloadTimeLeft = 0;
      continue;
    }
    if (player.reloadTimeLeft > 0) {
      advanceReload(state, player, firearm, dt);
      continue;
    }
    const requested = inputs.get(player.id)?.reload ?? false;
    if ((requested || firearm.slot.ammo === 0) && canReload(firearm)) {
      startReload(state, player, firearm);
    }
  }
}

/**
 * Indica si el jugador está recargando.
 * @param player Jugador a revisar.
 * @returns Verdadero mientras dura la recarga.
 */
export function isReloading(player: Player): boolean {
  return player.reloadTimeLeft > 0;
}

/**
 * Busca el arma de fuego de la ranura activa.
 * @param player Jugador a revisar.
 * @returns El arma con su ranura, o null si la ranura activa no tiene un arma con cargador.
 */
function getActiveFirearm(player: Player): ActiveFirearm | null {
  const slot = player.inventory[player.activeSlot];
  if (slot === null) {
    return null;
  }
  const item = getItem(slot.itemId);
  if (!isWeapon(item) || item.magazineSize === null) {
    return null;
  }
  return { slot, weapon: item };
}

/**
 * Indica si tiene sentido recargar: el cargador no está lleno y hay reserva.
 * @param firearm Arma activa.
 * @returns Verdadero si se puede recargar.
 */
function canReload(firearm: ActiveFirearm): boolean {
  const { slot, weapon } = firearm;
  return (slot.ammo ?? 0) < (weapon.magazineSize ?? 0) && (slot.reserveAmmo ?? 0) > 0;
}

/**
 * Empieza una recarga.
 * @param state Estado de la partida.
 * @param player Jugador que recarga.
 * @param firearm Arma activa.
 */
function startReload(state: GameState, player: Player, firearm: ActiveFirearm): void {
  player.reloadTimeLeft = firearm.weapon.reloadTime;
  emitEvent(state, { type: 'reload-started', playerId: player.id, itemId: firearm.weapon.id });
}

/**
 * Baja el tiempo de la recarga y la completa al llegar a 0.
 * @param state Estado de la partida.
 * @param player Jugador que recarga.
 * @param firearm Arma activa.
 * @param dt Duración del tick en segundos.
 */
function advanceReload(state: GameState, player: Player, firearm: ActiveFirearm, dt: number): void {
  player.reloadTimeLeft = Math.max(0, player.reloadTimeLeft - dt);
  if (player.reloadTimeLeft > 0) {
    return;
  }
  const { slot, weapon } = firearm;
  const missing = (weapon.magazineSize ?? 0) - (slot.ammo ?? 0);
  const loaded = Math.min(missing, slot.reserveAmmo ?? 0);
  slot.ammo = (slot.ammo ?? 0) + loaded;
  slot.reserveAmmo = (slot.reserveAmmo ?? 0) - loaded;
  emitEvent(state, { type: 'reload-finished', playerId: player.id, itemId: weapon.id });
}
