/*
 * Las imágenes se importan para que Vite las copie al sitio publicado; una
 * ruta escrita como texto solo funciona con npm run dev.
 */
import soldierSpriteUrl from '../../../assets/sprites/soldier1_gun.png';
import {
  PLAYER_RADIUS,
  PLAYER_MAX_HEALTH
} from '../../core/config.ts';

import { isInSmoke } from '../../core/queries.ts';
import type {
  GameState,
  Player,
  ItemId,
  Obstacle,
  Point
} from '../../core/types.ts';

import {
  followTarget,
  splitViewports,
  type Camera,
  type Viewport
} from './camera.ts';
import { drawProjectile } from './projectiles.ts';

const soldierSprite: HTMLImageElement = new Image();
soldierSprite.onerror = () => {
  console.error('Error al cargar el soldado');
};
soldierSprite.src = soldierSpriteUrl;

/**
 * Capa que otro módulo dibuja sobre el mundo, en coordenadas del mapa
 * (por ejemplo, los efectos de las armas).
 */
export type WorldLayer = (context: CanvasRenderingContext2D, state: GameState, viewer: Player) => void;

/**
 * Capa que otro módulo dibuja sobre una vista, en coordenadas del canvas
 * (por ejemplo, el minimapa de cada jugador).
 */
export type ScreenLayer = (
  context: CanvasRenderingContext2D,
  state: GameState,
  viewer: Player,
  viewport: Viewport,
) => void;

/** Capas extra que se dibujan en cada vista. */
export interface RenderLayers {
  world: readonly WorldLayer[];
  screen: readonly ScreenLayer[];
  /** A quién sigue la cámara. Si no se da, sigue al dueño de la vista. */
  cameraTarget?: (state: GameState, viewer: Player) => Point;
}

/** Sin capas extra. */
const NO_LAYERS: RenderLayers = { world: [], screen: [] };

const COLORS = {
  ground: '#526B35',
  groundDark: '#354B28',
  groundLight: '#71884B',
  grass: '#84985A',
  outside: '#141A0C',
  obstacle: '#65472E',
  obstacleLight: '#9A7145',
  obstacleDark: '#382C20',
  metal: '#68736C',
  stone: '#77796A',
  zone: '#E8E4D0',
  nextZone: '#E8751A',
  projectile: '#FFF0B0',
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
export function renderFrame(context: CanvasRenderingContext2D, state: GameState, layers: RenderLayers = NO_LAYERS): void {
  const localPlayers = state.players.filter((player) => player.controller.startsWith('local'));
  const viewports = splitViewports(context.canvas.width, context.canvas.height, localPlayers.length);
  context.fillStyle = COLORS.outside;
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  localPlayers.forEach((player, index) => renderView(context, state, player, viewports[index], layers));
  drawDividers(context, viewports);
}

/**
 * Dibuja la vista centrada en un jugador: el mundo, las capas de mundo
 * (efectos) y, encima, las capas de pantalla (minimapa de esa vista).
 * @param context Contexto 2D del canvas.
 * @param state Estado de la partida.
 * @param viewer Jugador que sigue la cámara.
 * @param viewport Región del canvas de esta vista.
 * @param layers Capas extra que dibujan otros módulos.
 */
function renderView(
  context: CanvasRenderingContext2D,
  state: GameState,
  viewer: Player,
  viewport: Viewport,
  layers: RenderLayers,
): void {
  const camera = followTarget(layers.cameraTarget?.(state, viewer) ?? viewer, viewport);
  context.save();
  context.beginPath();
  context.rect(viewport.x, viewport.y, viewport.width, viewport.height);
  context.clip();
  context.save();
  context.translate(viewport.x - camera.x, viewport.y - camera.y);
  drawWorld(context, state, camera, viewport, viewer);
  layers.world.forEach((layer) => layer(context, state, viewer));
  context.restore();
  layers.screen.forEach((layer) => layer(context, state, viewer, viewport));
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

  drawBackground(context, state);

  // Zona y obstáculos.
  drawZone(context, state);

  state.map.obstacles.forEach((obstacle) => {
    drawObstacle(context, obstacle);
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

  // Proyectiles (cada arma con su estilo, ver projectiles.ts).
  state.projectiles.forEach((projectile) => drawProjectile(context, projectile));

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
  if (player.status !== 'alive') {
    return;
  }

  const size = PLAYER_RADIUS * 2;

  context.save();

  context.translate(player.x, player.y);
  context.rotate(player.aimAngle);
  context.globalAlpha = player.connected === false ? 0.45 : 1;

  // Dibujar el soldado cuando la imagen esté cargada.
  if (soldierSprite.complete && soldierSprite.naturalWidth > 0) {
    context.drawImage(
      soldierSprite,
      -size / 2,
      -size / 2,
      size,
      size
    );
  } else {
    context.fillStyle = COLORS.player[index % COLORS.player.length];
    context.beginPath();
    context.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
    context.fill();
  }

  context.restore();

  // Nombre del jugador.
  context.save();
  context.globalAlpha = player.connected === false ? 0.45 : 1;

  context.font = 'bold 13px sans-serif';
  context.textAlign = 'center';
  context.fillStyle = '#FFFFFF';

  context.fillText(
    player.connected === false ? `${player.name} (desconectado)` : player.name,
    player.x,
    player.y - PLAYER_RADIUS - 20
  );

  context.restore();

  // Barra de vida.
  const barWidth = 42;
  const barHeight = 5;
  const health = Math.max(
    0,
    Math.min(1, player.health / PLAYER_MAX_HEALTH)
  );

  context.fillStyle = '#343A32';
  context.fillRect(
    player.x - barWidth / 2,
    player.y - PLAYER_RADIUS - 12,
    barWidth,
    barHeight
  );

  context.fillStyle = health > 0.3 ? '#72B85B' : '#D85B45';
  context.fillRect(
    player.x - barWidth / 2,
    player.y - PLAYER_RADIUS - 12,
    barWidth * health,
    barHeight
  );

  // Marca del cazador.
  if (player.id === hunterId) {
    context.fillStyle = '#E8751A';
    context.font = 'bold 10px sans-serif';
    context.textAlign = 'center';

    context.fillText(
      'CAZADOR',
      player.x,
      player.y - PLAYER_RADIUS - 38
    );
  }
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
 * Dibuja una representación visual del objeto.
 * @param context Contexto 2D del canvas.
 * @param x Posición horizontal.
 * @param y Posición vertical.
 * @param itemId Tipo de objeto.
 */
function drawItemIcon(context: CanvasRenderingContext2D, x: number, y: number, itemId: ItemId): void {
  context.save();
  context.translate(x, y);

  context.fillStyle = '#252525';
  context.strokeStyle = '#252525';
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.lineJoin = 'round';

  switch (itemId) {

    case 'pistol':
      // Cañón.
      context.fillRect(-9, -5, 18, 5);

      // Empuñadura.
      context.beginPath();
      context.moveTo(-4, 0);
      context.lineTo(5, 0);
      context.lineTo(2, 10);
      context.lineTo(-3, 10);
      context.closePath();
      context.fill();
      break;

    case 'rifle':
      // Cañón y cuerpo.
      context.fillRect(-12, -3, 24, 5);

      // Culata.
      context.fillRect(-14, -5, 5, 9);

      // Empuñadura.
      context.beginPath();
      context.moveTo(-2, 2);
      context.lineTo(5, 2);
      context.lineTo(2, 10);
      context.lineTo(-1, 10);
      context.closePath();
      context.fill();
      break;

    case 'shotgun':
      // Cañón.
      context.fillRect(-12, -5, 24, 3);

      // Segundo tubo.
      context.fillRect(-12, 0, 24, 3);

      // Empuñadura.
      context.fillRect(-4, 3, 6, 7);
      break;

    case 'knife':
      // Hoja.
      context.beginPath();
      context.moveTo(-10, 3);
      context.lineTo(8, -5);
      context.lineTo(4, 5);
      context.closePath();
      context.fill();

      // Mango.
      context.strokeStyle = '#8B5A2B';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(-10, 3);
      context.lineTo(-5, 8);
      context.stroke();
      break;

    case 'medkit':
      // Caja del botiquín.
      context.fillStyle = '#EDEDED';
      context.fillRect(-9, -9, 18, 18);

      // Cruz médica.
      context.fillStyle = '#D93636';
      context.fillRect(-2, -7, 4, 14);
      context.fillRect(-7, -2, 14, 4);
      break;

    case 'frag-grenade':
      // Cuerpo de la granada.
      context.fillStyle = '#65764A';
      context.beginPath();
      context.arc(0, 2, 7, 0, Math.PI * 2);
      context.fill();

      // Seguro.
      context.strokeStyle = '#252525';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-2, -5);
      context.lineTo(2, -10);
      context.stroke();
      break;

    case 'smoke-grenade':
      // Cuerpo de la granada de humo.
      context.fillStyle = '#A6A9A3';
      context.beginPath();
      context.arc(0, 2, 7, 0, Math.PI * 2);
      context.fill();

      // Anillo superior.
      context.strokeStyle = '#252525';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, -5, 4, Math.PI, 0);
      context.stroke();
      break;
  }
  context.restore();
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

  let radius = 11;
  if (type === 'armory') {
    radius = 18;
  } else if (type === 'supply') {
    radius = 15;
  }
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
  drawItemIcon(context, x, y, itemId);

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

function drawBackground(
  context: CanvasRenderingContext2D,
  state: GameState
): void {
  const width = state.map.width;
  const height = state.map.height;

  const gradient = context.createLinearGradient(
    0, 0, width, height
  );

  gradient.addColorStop(0, COLORS.groundLight);
  gradient.addColorStop(0.5, COLORS.ground);
  gradient.addColorStop(1, COLORS.groundDark);

  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  // Vegetación decorativa.
  for (let x = 30; x < width; x += 100) {
    for (let y = 30; y < height; y += 100) {
      const variation = Math.sin(x * 0.13 + y * 0.17);

      context.fillStyle = variation > 0 ? 'rgb(35 65 29 / 18%)' : 'rgb(170 180 105 / 13%)';

      context.beginPath();
      context.ellipse(x, y, 35, 22, variation, 0, Math.PI * 2);
      context.fill();
    }
  }

  // Cuadrícula sutil.
  context.strokeStyle = 'rgb(220 225 185 / 8%)';
  context.lineWidth = 1;

  for (let x = 0; x <= width; x += 100) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }

  for (let y = 0; y <= height; y += 100) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
}

function drawObstacle(context: CanvasRenderingContext2D, obstacle: Obstacle): void {
  const { x, y, width, height } = obstacle;

  context.save();

  context.fillStyle = 'rgb(0 0 0 / 35%)';
  context.fillRect(x + 6, y + 7, width, height);


  context.fillStyle = COLORS.obstacle;
  context.fillRect(x, y, width, height);


  context.strokeStyle = COLORS.obstacleDark;
  context.lineWidth = 4;
  context.strokeRect(x, y, width, height);

  context.fillStyle = COLORS.obstacleLight;
  context.fillRect(x + 4, y + 4, width - 8, 5);

  context.strokeStyle = 'rgb(35 25 15 / 55%)';
  context.lineWidth = 2;

  if (width > height) {
    for (let offset = 20; offset < width; offset += 25) {
      context.beginPath();
      context.moveTo(x + offset, y + 7);
      context.lineTo(x + offset, y + height - 7);
      context.stroke();
    }
  } else {
    for (let offset = 20; offset < height; offset += 25) {
      context.beginPath();
      context.moveTo(x + 7, y + offset);
      context.lineTo(x + width - 7, y + offset);
      context.stroke();
    }
  }
  context.restore();
}