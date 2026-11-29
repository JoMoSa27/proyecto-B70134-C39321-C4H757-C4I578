/*
 * Dibujo del tablero en pantalla dividida.
 * Responsable: Jordan.
 *
 * Versión base con figuras simples, hecha por Josué para ver la partida.
 * Jordan la completa (ver "Jordan, tarea 4" en ARQUITECTURA.md) sin
 * cambiar la firma de renderFrame. Solo lee el estado.
 */

import { PICKUP_RADIUS, PLAYER_RADIUS } from '../../core/config.ts';
import type { GameState, Player } from '../../core/types.ts';
import { followTarget, splitViewports, type Camera, type Viewport } from './camera.ts';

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
  drawWorld(context, state, camera, viewport);
  context.restore();
}

/**
 * Dibuja el mundo en coordenadas del mapa.
 * @param context Contexto 2D ya trasladado a la cámara.
 * @param state Estado de la partida.
 * @param _camera Cámara de la vista (para descartar lo que no se ve).
 * @param _viewport Región del canvas de la vista.
 */
function drawWorld(context: CanvasRenderingContext2D, state: GameState, _camera: Camera, _viewport: Viewport): void {
  context.fillStyle = COLORS.ground;
  context.fillRect(0, 0, state.map.width, state.map.height);
  drawZone(context, state);
  context.fillStyle = COLORS.obstacle;
  state.map.obstacles.forEach((obstacle) => context.fillRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height));
  state.armories.forEach((point) => drawCircle(context, point.position.x, point.position.y, PICKUP_RADIUS, point.available ? COLORS.armory : COLORS.eliminated));
  state.supplies.forEach((point) => drawCircle(context, point.position.x, point.position.y, PICKUP_RADIUS / 2, point.available ? COLORS.supply : COLORS.eliminated));
  state.projectiles.forEach((projectile) => drawCircle(context, projectile.x, projectile.y, 3, COLORS.projectile));
  state.grenades.forEach((grenade) => {drawGrenade(context, grenade);});
  state.players.forEach((player, index) => drawPlayer(context, player, index));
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
 * Dibuja a un jugador con una línea hacia donde apunta.
 * @param context Contexto 2D ya trasladado a la cámara.
 * @param player Jugador a dibujar.
 * @param index Posición en la lista, para elegir el color.
 */
function drawPlayer(context: CanvasRenderingContext2D, player: Player, index: number): void {
  const alive = player.status === 'alive';
  const color = alive ? COLORS.player[index % COLORS.player.length] : COLORS.eliminated;
  drawCircle(context, player.x, player.y, PLAYER_RADIUS, color);
  context.strokeStyle = COLORS.zone;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(player.x, player.y);
  context.lineTo(player.x + Math.cos(player.aimAngle) * PLAYER_RADIUS * 1.6, player.y + Math.sin(player.aimAngle) * PLAYER_RADIUS * 1.6);
  context.stroke();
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
