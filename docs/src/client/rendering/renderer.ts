import {
  PLAYER_RADIUS,
  PLAYER_MAX_HEALTH
} from '../../core/config.ts';

import { isInSmoke } from '../../core/queries.ts';
import type {
  GameState,
  Player,
  ItemId
} from '../../core/types.ts';

import {
  followTarget,
  splitViewports,
  type Camera,
  type Viewport
} from './camera.ts';

const COLORS = {
  ground: '#4A5D23',
  outside: '#141A0C',
  obstacle: '#1A2312',
  zone: '#E8E4D0',
  nextZone: '#E8751A',
  armory: '#B8A25C',
  supply: '#A8C45A',
  projectile: '#E8E4D0',
  player: ['#E8751A', '#9CAF88'],
  eliminated: '#5C5F55',
  divider: '#141A0C',
  grenade: '#D6B85A',
  grenadeOutline: '#343A24',
  smoke: 'rgb(150 155 145 / 45%)',
  smokeOutline: 'rgb(210 215 205 / 35%)',
  health: '#72B85B',
  healthBackground: '#343A32',
  hunter: '#E8751A',
};

/**
 * Dibuja una vista por cada jugador local.
 * @param context Contexto 2D del canvas del tablero.
 * @param state Estado de la partida (solo lectura).
 */
export function renderFrame(context: CanvasRenderingContext2D, state: GameState): void {
  const localPlayers = state.players.filter((player) => player.controller.startsWith('local'));
  const viewports = splitViewports(context.canvas.width, context.canvas.height, localPlayers.length);
  context.fillStyle = COLORS.outside;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  localPlayers.forEach((player, index) => renderView(context, state, player, viewports[index]));
  drawDividers(context, viewports);
}

/**
 * Dibuja la vista centrada en un jugador.
 * @param context Contexto 2D del canvas.
 * @param state Estado de la partida.
 * @param viewer Jugador que sigue la cámara.
 * @param viewport Región del canvas de esta vista.
 */
function renderView(context: CanvasRenderingContext2D, state: GameState, viewer: Player, viewport: Viewport): void {
  const camera = followTarget(viewer, viewport);
  context.save();
  context.beginPath();
  context.rect(viewport.x, viewport.y, viewport.width, viewport.height);
  context.clip();
  context.translate(viewport.x - camera.x, viewport.y - camera.y);
  drawWorld(context, state, camera, viewport, viewer);
  context.restore();
}

/**
 * Dibuja el mundo en coordenadas del mapa.
 * @param context Contexto 2D trasladado a la cámara.
 * @param state Estado de la partida.
 * @param _camera Cámara de la vista.
 * @param _viewport Región del canvas de la vista.
 * @param viewer Jugador que observa esta vista.
 */
function drawWorld(
  context: CanvasRenderingContext2D,
  state: GameState,
  _camera: Camera,
  _viewport: Viewport,
  viewer: Player
): void {

  // Fondo.
  context.fillStyle = COLORS.ground;
  context.fillRect(0, 0, state.map.width, state.map.height);

  // Zona y obstáculos.
  drawZone(context, state);

  context.fillStyle = COLORS.obstacle;
  state.map.obstacles.forEach((obstacle) => {
    context.fillRect(
      obstacle.x,
      obstacle.y,
      obstacle.width,
      obstacle.height
    );
  });

  // Armerías, suministros y objetos del suelo.
  state.armories.forEach((point) => {
    drawPickup(context, point.position.x, point.position.y,
      point.itemId, point.available, 'armory');
  });

  state.supplies.forEach((point) => {
    drawPickup(context, point.position.x, point.position.y,
    point.itemId, point.available, 'supply');
  });

  state.groundItems.forEach((item) => {
    drawPickup(context, item.position.x, item.position.y,
      item.slot.itemId, true, 'ground');
  });

  // Proyectiles.
  state.projectiles.forEach((projectile) => {
    drawCircle(
      context,
      projectile.x,
      projectile.y,
      3,
      COLORS.projectile
    );
  });

  // Granadas en vuelo.
  state.grenades.forEach((grenade) => {
    drawGrenade(context, grenade);
  });

  // Nubes de humo.
  state.smokeClouds.forEach((cloud) => {
    drawSmoke(context, cloud.position.x, cloud.position.y, cloud.radius);
  });

  // Jugadores.
  state.players.forEach((player, index) => {

    // Los rivales dentro del humo no son visibles.
    if (player.id !== viewer.id && isInSmoke(state, player)) {
      return;
    }
   drawPlayer(context, player, index, state.hunterId);
  });
}

/**
 * Dibuja el borde de la zona actual y, si se anunció, el de la siguiente.
 * @param context Contexto 2D ya trasladado a la cámara.
 * @param state Estado de la partida.
 */
function drawZone(context: CanvasRenderingContext2D, state: GameState): void {
  const { zone } = state;
  strokeCircle(context, zone.center.x, zone.center.y, zone.radius, COLORS.zone);
  if (zone.nextCenter && zone.nextRadius !== null) {
    strokeCircle(context, zone.nextCenter.x, zone.nextCenter.y, zone.nextRadius, COLORS.nextZone);
  }
}

/**
 * Dibuja un jugador con su nombre, vida y dirección de apuntado.
 * @param context Contexto 2D del canvas.
 * @param player Jugador que se va a dibujar.
 * @param index Posición en la lista para elegir el color.
 * @param hunterId Identificador del cazador actual.
 */
function drawPlayer(
  context: CanvasRenderingContext2D,
  player: Player,
  index: number,
  hunterId: string | null
): void {

  const alive = player.status === 'alive';
  const color = alive
    ? COLORS.player[index % COLORS.player.length]
    : COLORS.eliminated;

  context.save();

  // Cuerpo del jugador.
  drawCircle(context, player.x, player.y, PLAYER_RADIUS, color);

  // Dirección hacia donde apunta.
  context.strokeStyle = COLORS.zone;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(player.x, player.y);
  context.lineTo(
    player.x + Math.cos(player.aimAngle) * PLAYER_RADIUS * 1.6,
    player.y + Math.sin(player.aimAngle) * PLAYER_RADIUS * 1.6
  );
  context.stroke();

  // Nombre del jugador.
  context.font = 'bold 13px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  const labelY = player.y - PLAYER_RADIUS - 25;

  const nameWidth = context.measureText(player.name).width + 10;

  context.fillStyle = 'rgb(20 26 12 / 85%)';
  context.fillRect(
    player.x - nameWidth / 2,
    labelY - 8,
    nameWidth,
    17
  );

  context.fillStyle = '#FFFFFF';
  context.fillText(player.name, player.x, labelY);

  // Barra de vida.
  const barWidth = 48;
  const barHeight = 6;
  const barX = player.x - barWidth / 2;
  const barY = player.y - PLAYER_RADIUS - 12;
  const healthPercentage = Math.max(0,Math.min(1, player.health / PLAYER_MAX_HEALTH));

  context.fillStyle = COLORS.healthBackground;
  context.fillRect(barX, barY, barWidth, barHeight);

  context.fillStyle = COLORS.health;
  context.fillRect(
    barX,
    barY,
    barWidth * healthPercentage,
    barHeight
  );

  // Marca especial para el cazador.
  if (player.id === hunterId) {
    const markerY = player.y - PLAYER_RADIUS - 42;

    context.fillStyle = COLORS.hunter;
    context.beginPath();
    context.moveTo(player.x, markerY - 7);
    context.lineTo(player.x - 7, markerY + 4);
    context.lineTo(player.x + 7, markerY + 4);
    context.closePath();
    context.fill();

    context.font = 'bold 10px sans-serif';
    context.fillStyle = COLORS.hunter;
    context.fillText('CAZADOR', player.x, markerY - 14);
  }

  context.restore();
}

/**
 * Dibuja una granada en vuelo.
 * @param context Contexto 2D del canvas.
 * @param grenade Granada que se va a dibujar.
 */
function drawGrenade(
    context: CanvasRenderingContext2D,
    grenade: GameState['grenades'][number]
): void {

    const { x, y } = grenade;

    // Sombra de la granada.
    drawCircle(context, x + 3, y + 4, 7, 'rgb(0 0 0 / 35%)');
    // Contorno.
    drawCircle(context, x, y, 7, COLORS.grenadeOutline);
    // Cuerpo.
    drawCircle(context, x, y, 5, COLORS.grenade);
    // Detalle central.
    drawCircle(context, x, y, 2, '#59634C');
}

/**
 * Dibuja un círculo relleno.
 * @param context Contexto 2D.
 * @param x Centro, eje x.
 * @param y Centro, eje y.
 * @param radius Radio.
 * @param color Color de relleno.
 */
function drawCircle(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

/**
 * Dibuja el contorno de un círculo.
 * @param context Contexto 2D.
 * @param x Centro, eje x.
 * @param y Centro, eje y.
 * @param radius Radio.
 * @param color Color del borde.
 */
function strokeCircle(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  context.strokeStyle = color;
  context.lineWidth = 4;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.stroke();
}

/**
 * Dibuja la línea que separa las vistas.
 * @param context Contexto 2D del canvas.
 * @param viewports Vistas dibujadas.
 */
function drawDividers(context: CanvasRenderingContext2D, viewports: Viewport[]): void {
  context.fillStyle = COLORS.divider;
  viewports.slice(1).forEach((viewport) => context.fillRect(viewport.x - 2, 0, 4, viewport.height));
}

/**
 * Obtiene el color correspondiente a cada objeto.
 * @param itemId Identificador del objeto.
 * @returns Color para representar el objeto.
 */
function getItemColor(itemId: ItemId): string {
  switch (itemId) {
    case 'pistol': return '#8DA9D6';
    case 'rifle': return '#D6A45A';
    case 'shotgun': return '#C87555';
    case 'knife': return '#C5C9CC';
    case 'medkit': return '#72B85B';
    case 'frag-grenade': return '#D6B85A';
    case 'smoke-grenade': return '#A6A9A3';
  }
}

/**
 * Obtiene el símbolo de cada objeto.
 * @param itemId Identificador del objeto.
 * @returns Letra que representa el objeto.
 */
function getItemSymbol(itemId: ItemId): string {
  switch (itemId) {
    case 'pistol': return 'P';
    case 'rifle': return 'R';
    case 'shotgun': return 'E';
    case 'knife': return 'K';
    case 'medkit': return '+';
    case 'frag-grenade': return 'F';
    case 'smoke-grenade': return 'H';
  }
}

/**
 * Dibuja un punto de recogida u objeto del suelo.
 * @param context Contexto 2D del canvas.
 * @param x Posición horizontal.
 * @param y Posición vertical.
 * @param itemId Tipo de objeto.
 * @param available Indica si está disponible.
 * @param type Tipo de punto.
 */
function drawPickup(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  itemId: ItemId,
  available: boolean,
  type: 'armory' | 'supply' | 'ground'
): void {

  const radius = type === 'armory' ? 18 : type === 'supply' ? 15 : 11;
  const color = available ? getItemColor(itemId) : COLORS.eliminated;

  context.save();

  context.fillStyle = color;
  context.strokeStyle = '#202A20';
  context.lineWidth = 3;

  context.beginPath();

  if (type === 'armory') {
    context.rect(x - radius, y - radius, radius * 2, radius * 2);
  } else if (type === 'supply') {
    context.moveTo(x, y - radius);
    context.lineTo(x + radius, y);
    context.lineTo(x, y + radius);
    context.lineTo(x - radius, y);
    context.closePath();
  } else {
    context.arc(x, y, radius, 0, Math.PI * 2);
  }

  context.fill();
  context.stroke();

  // Símbolo identificador del objeto.
  context.fillStyle = '#141A0C';
  context.font = 'bold 12px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(getItemSymbol(itemId), x, y);

  context.restore();
}

/**
 * Dibuja una nube de humo.
 * @param context Contexto 2D del canvas.
 * @param x Centro horizontal de la nube.
 * @param y Centro vertical de la nube.
 * @param radius Radio de la nube.
 */
function drawSmoke(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number
): void {

  context.save();

  // Cuerpo principal de la nube.
  context.fillStyle = COLORS.smoke;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();

  // Borde
  context.strokeStyle = COLORS.smokeOutline;
  context.lineWidth = 5;
  context.stroke();

  // Algunas manchas interiores para darle apariencia de humo.
  context.fillStyle = 'rgb(210 215 205 / 12%)';

  context.beginPath();
  context.arc(x - radius * 0.3, y - radius * 0.15, radius * 0.35, 0, Math.PI * 2);
  context.fill();

  context.beginPath();
  context.arc(x + radius * 0.3, y + radius * 0.2, radius * 0.3, 0, Math.PI * 2);
  context.fill();

  context.restore();
}