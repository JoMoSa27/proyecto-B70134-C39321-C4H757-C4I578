/*
 * Un tick de simulación. Es puro respecto al navegador: no usa el DOM, ni
 * window, ni el reloj del sistema. Por eso el servidor de la Entrega 06 lo
 * podrá ejecutar igual en Node.
 *
 * El orden importa y es el contrato entre módulos:
 *   1. cambio de ranura        (inventory.ts)
 *   2. soltar objetos          (pickups.ts)
 *   3. movimiento              (movement.ts)
 *   4. recarga                 (reload.ts)
 *   5. uso de objetos          (combat.ts, consumables.ts, grenades.ts)
 *   6. proyectiles e impactos  (projectiles.ts)
 *   7. granadas y humo         (grenades.ts)
 *   8. recogida de objetos     (pickups.ts)
 *   9. zona segura y su daño   (safeZone.ts)
 *  10. marca del cazador       (hunterMark.ts)
 *  11. puestos y fin           (match.ts)
 */

import { clearEvents } from './events.ts';
import { updateMatchEnd } from './match.ts';
import { updateItemUse } from './mechanics/combat.ts';
import { updateGrenades, updateSmokeClouds } from './mechanics/grenades.ts';
import { updateHunterMark } from './mechanics/hunterMark.ts';
import { updateSlotSelection } from './mechanics/inventory.ts';
import { updateMovement } from './mechanics/movement.ts';
import { updateDrops, updatePickups } from './mechanics/pickups.ts';
import { updateProjectiles } from './mechanics/projectiles.ts';
import { updateReload } from './mechanics/reload.ts';
import { updateSafeZone } from './mechanics/safeZone.ts';
import type { GameState, PlayerInputs } from './types.ts';

/**
 * Avanza la partida un tick. No hace nada si la partida no está en curso.
 * @param state Estado de la partida; se modifica en el lugar.
 * @param inputs Entrada de cada jugador en este tick.
 * @param dt Duración del tick en segundos.
 */
export function step(state: GameState, inputs: PlayerInputs, dt: number): void {
  if (state.status !== 'running') {
    return;
  }
  clearEvents(state);
  state.tick += 1;
  state.elapsed += dt;

  updateSlotSelection(state, inputs);
  updateDrops(state, inputs);
  updateMovement(state, inputs, dt);
  updateReload(state, inputs, dt);
  updateItemUse(state, inputs, dt);
  updateProjectiles(state, dt);
  updateGrenades(state, dt);
  updateSmokeClouds(state, dt);
  updatePickups(state, dt);
  updateSafeZone(state, dt);
  updateHunterMark(state);
  updateMatchEnd(state);
}
