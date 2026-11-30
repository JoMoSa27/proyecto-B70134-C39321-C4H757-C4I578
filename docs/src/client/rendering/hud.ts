/*
 * HUD de juego.html: vida, munición y ranuras de cada jugador local, y
 * fase, tiempo y jugadores vivos de la partida.
 *
 * Solo lee el estado. Los elementos se buscan una vez al crear el HUD y
 * cada texto se escribe únicamente cuando cambia, para no tocar el DOM en
 * cada cuadro sin necesidad.
 */

import { getItem, isWeapon } from '../../core/items.ts';
import { getAlivePlayers } from '../../core/queries.ts';
import { isLastPhase } from '../../core/mechanics/safeZone.ts';
import type { GameState, InventorySlot, Player } from '../../core/types.ts';
import { formatTime } from '../format.ts';

/** Elementos del panel de un jugador. */
interface PlayerPanel {
  root: HTMLElement;
  name: HTMLElement;
  health: HTMLElement;
  healthBar: HTMLProgressElement;
  ammo: HTMLElement;
  slots: HTMLLIElement[];
}

/** Elementos del panel de la zona. */
interface ZonePanel {
  phase: HTMLElement;
  time: HTMLElement;
  alive: HTMLElement;
  total: HTMLElement;
}

/** Función que actualiza el HUD con el estado de un cuadro. */
export type HudRenderer = (state: GameState) => void;

/**
 * Busca los elementos del HUD en la página.
 * @param page Documento de juego.html.
 * @returns Función que actualiza el HUD en cada cuadro.
 */
export function createHud(page: Document): HudRenderer {
  const panels = [...page.querySelectorAll<HTMLElement>('[data-hud-jugador]')].map(findPlayerPanel);
  const zone = findZonePanel(page);
  return (state) => {
    const localPlayers = state.players.filter((player) => player.controller.startsWith('local'));
    panels.forEach((panel, index) => updatePlayerPanel(panel, localPlayers[index]));
    updateZonePanel(zone, state);
  };
}

/**
 * Busca un elemento dentro de otro y falla si no existe.
 * @param root Elemento donde buscar.
 * @param selector Selector CSS.
 * @returns El elemento encontrado.
 */
function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Falta ${selector} en el HUD.`);
  }
  return element;
}

/**
 * Reúne los elementos del panel de un jugador.
 * @param root Sección del jugador.
 * @returns Sus elementos.
 */
function findPlayerPanel(root: HTMLElement): PlayerPanel {
  return {
    root,
    name: find(root, '.hud-nombre'),
    health: find(root, '.hud-vida'),
    healthBar: find<HTMLProgressElement>(root, '.barra-vida'),
    ammo: find(root, '.hud-municion'),
    slots: [...root.querySelectorAll<HTMLLIElement>('.ranuras li')],
  };
}

/**
 * Reúne los elementos del panel de la zona.
 * @param page Documento de juego.html.
 * @returns Sus elementos.
 */
function findZonePanel(page: Document): ZonePanel {
  return {
    phase: find(page, '.hud-fase'),
    time: find(page, '.hud-tiempo'),
    alive: find(page, '.hud-vivos'),
    total: find(page, '.hud-total'),
  };
}

/**
 * Muestra los datos de un jugador en su panel; lo oculta si no hay jugador.
 * @param panel Elementos del panel.
 * @param player Jugador local correspondiente.
 */
function updatePlayerPanel(panel: PlayerPanel, player: Player | undefined): void {
  panel.root.hidden = player === undefined;
  if (!player) {
    return;
  }
  const health = Math.ceil(player.health);
  setText(panel.name, player.status === 'alive' ? player.name : `${player.name} (eliminado)`);
  setText(panel.health, String(health));
  if (panel.healthBar.value !== health) {
    panel.healthBar.value = health;
    panel.healthBar.textContent = `${health}%`;
  }
  setText(panel.ammo, player.reloadTimeLeft > 0 ? 'Recargando…' : describeAmmo(player.inventory[player.activeSlot]));
  panel.slots.forEach((element, index) => updateSlot(element, player.inventory[index], index === player.activeSlot));
}

/**
 * Muestra una ranura del inventario.
 * @param element Elemento de la ranura.
 * @param slot Contenido de la ranura.
 * @param active Si es la ranura activa.
 */
function updateSlot(element: HTMLLIElement, slot: InventorySlot | null, active: boolean): void {
  setText(element, describeSlot(slot));
  element.classList.toggle('activa', active);
  element.classList.toggle('vacia', slot === null);
  if (active) {
    element.setAttribute('aria-current', 'true');
  } else {
    element.removeAttribute('aria-current');
  }
}

/**
 * Muestra fase, tiempo y jugadores vivos.
 * @param panel Elementos del panel.
 * @param state Estado de la partida.
 */
function updateZonePanel(panel: ZonePanel, state: GameState): void {
  setText(panel.phase, String(state.zone.phase));
  setText(panel.time, isLastPhase(state.zone) ? 'Última fase' : formatTime(state.zone.phaseTimeLeft));
  setText(panel.alive, String(getAlivePlayers(state).length));
  setText(panel.total, String(state.players.length));
}

/**
 * Texto de una ranura: nombre del objeto y cantidad si se acumula.
 * @param slot Contenido de la ranura.
 * @returns Texto a mostrar.
 */
function describeSlot(slot: InventorySlot | null): string {
  if (slot === null) {
    return 'Vacía';
  }
  const name = getItem(slot.itemId).name;
  return slot.quantity > 1 ? `${name} ×${slot.quantity}` : name;
}

/**
 * Texto de munición del objeto activo: cargador / reserva.
 * @param slot Ranura activa.
 * @returns Por ejemplo "9 / 18"; "∞" si no usa munición, o "—" si no es arma.
 */
function describeAmmo(slot: InventorySlot | null): string {
  if (slot === null || !isWeapon(getItem(slot.itemId))) {
    return '—';
  }
  return slot.ammo === null ? '∞' : `${slot.ammo} / ${slot.reserveAmmo ?? 0}`;
}

/**
 * Cambia el texto de un elemento solo si es distinto.
 * @param element Elemento a actualizar.
 * @param text Texto nuevo.
 */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}
