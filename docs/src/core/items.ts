/*
 * Catálogo de objetos. La munición es realista (pistola 9, rifle 30,
 * escopeta 6) y no hay recarga: se repone recogiendo la misma arma en una
 * armería. Los demás valores los ajusta Alejandro al probar el balance.
 */

import type {
  GrenadeDefinition,
  InventorySlot,
  ItemDefinition,
  ItemId,
  WeaponDefinition,
} from './types.ts';

/** Definición de cada objeto del juego, indexada por su identificador. */
export const ITEMS: Readonly<Record<ItemId, ItemDefinition>> = {
  pistol: {
    id: 'pistol', name: 'Pistola', category: 'secondary', stackLimit: 1,
    damage: 20, fireInterval: 0.3, projectileSpeed: 900, range: 650,
    ammoOnPickup: 9, projectilesPerShot: 1, spreadAngle: 0,
  },
  rifle: {
    id: 'rifle', name: 'Rifle', category: 'primary', stackLimit: 1,
    damage: 13, fireInterval: 0.13, projectileSpeed: 1300, range: 1000,
    ammoOnPickup: 30, projectilesPerShot: 1, spreadAngle: 0,
  },
  shotgun: {
    id: 'shotgun', name: 'Escopeta', category: 'primary', stackLimit: 1,
    damage: 14, fireInterval: 0.9, projectileSpeed: 1000, range: 350,
    ammoOnPickup: 6, projectilesPerShot: 6, spreadAngle: 0.35,
  },
  knife: {
    id: 'knife', name: 'Cuchillo', category: 'melee', stackLimit: 1,
    damage: 40, fireInterval: 0.4, projectileSpeed: 600, range: 40,
    ammoOnPickup: null, projectilesPerShot: 1, spreadAngle: 0,
  },
  medkit: {
    id: 'medkit', name: 'Botiquín', category: 'medkit', stackLimit: 1,
    healAmount: 40, useTime: 2,
  },
  'frag-grenade': {
    id: 'frag-grenade', name: 'Granada', category: 'grenade', stackLimit: 2,
    throwDistance: 300, flightSpeed: 600, fuseTime: 1.5, effectRadius: 120,
    damage: 60, smokeDuration: 0,
  },
  'smoke-grenade': {
    id: 'smoke-grenade', name: 'Granada de humo', category: 'grenade', stackLimit: 2,
    throwDistance: 300, flightSpeed: 600, fuseTime: 1, effectRadius: 150,
    damage: 0, smokeDuration: 8,
  },
};

/**
 * Devuelve la definición de un objeto.
 * @param itemId Identificador del objeto.
 * @returns Su definición en el catálogo.
 */
export function getItem(itemId: ItemId): ItemDefinition {
  return ITEMS[itemId];
}

/**
 * Indica si una definición es un arma.
 * @param item Definición a revisar.
 * @returns Verdadero si es pistola, rifle, escopeta o cuchillo.
 */
export function isWeapon(item: ItemDefinition): item is WeaponDefinition {
  return item.category === 'primary' || item.category === 'secondary' || item.category === 'melee';
}

/**
 * Indica si una definición es una granada.
 * @param item Definición a revisar.
 * @returns Verdadero si es granada explosiva o de humo.
 */
export function isGrenade(item: ItemDefinition): item is GrenadeDefinition {
  return item.category === 'grenade';
}

/**
 * Crea el contenido de una ranura tal como queda al recoger el objeto.
 * @param itemId Objeto recogido.
 * @returns Ranura con una unidad y la munición inicial si es arma.
 */
export function createSlot(itemId: ItemId): InventorySlot {
  const item = getItem(itemId);
  return { itemId, quantity: 1, ammo: isWeapon(item) ? item.ammoOnPickup : null };
}
