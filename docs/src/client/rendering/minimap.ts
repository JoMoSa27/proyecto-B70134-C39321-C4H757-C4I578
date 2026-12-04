/*
 * Minimapa (Reglas 6, 7 y 8). Hecho por Alejandro; Josué agregó el
 * minimapa propio de cada vista.
 *
 * Muestra: el mapa escalado, las 6 armerías siempre, la zona actual, la
 * siguiente zona cuando zone.nextCenter no es null, y la posición de
 * state.hunterId (marca del cazador). En el minimapa de una vista solo se ve
 * al jugador dueño de esa vista: al rival no se le ve salvo que lleve la
 * marca del cazador. Solo lee el estado.
 */

import type { GameState, Player, Point, Rect } from '../../core/types.ts';
import type { Viewport } from './camera.ts';

const COLORS = {
  background: '#141A0C',
  ground: 'rgba(74, 93, 35, 0.55)',
  obstacle: '#1A2312',
  border: '#9CAF88',
  zone: '#E8E4D0',
  nextZone: '#E8751A',
  armory: '#B8A25C',
  armoryUsed: '#5C5F55',
  player: ['#E8751A', '#9CAF88'],
  hunter: '#B3261E',
};

/** Lado del minimapa de cada vista, en píxeles del canvas. */
const VIEW_MINIMAP_SIZE = 160;

/** Separación del minimapa de una vista respecto a sus bordes. */
const VIEW_MINIMAP_MARGIN = 12;

/** Tamaño en píxeles del canvas de los puntos del minimapa. */
const ARMORY_SIZE = 5;
const PLAYER_DOT_RADIUS = 4;
const HUNTER_RING_RADIUS = 8;

/** Cómo pasar de coordenadas del mapa a coordenadas del canvas. */
interface MapScale {
  factor: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Dibuja el minimapa.
 * @param context Contexto 2D del canvas #minimapa.
 * @param state Estado de la partida (solo lectura).
 */
export function renderMinimap(context: CanvasRenderingContext2D, state: GameState): void {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  drawMinimap(context, state, { x: 0, y: 0, width, height }, null);
}

/**
 * Minimapa propio de cada jugador, dibujado en la esquina de su vista que
 * da hacia la línea divisoria (donde no hay paneles del HUD).
 * @param context Contexto 2D del tablero, sin trasladar.
 * @param state Estado de la partida (solo lectura).
 * @param viewer Jugador dueño de esta vista.
 * @param viewport Región del canvas de la vista.
 */
export function drawViewMinimap(context: CanvasRenderingContext2D, state: GameState, viewer: Player, viewport: Viewport): void {
  drawMinimap(context, state, getViewMinimapArea(context.canvas.width, viewport), viewer);
}

/**
 * Elige dónde va el minimapa de una vista: junto a la división en pantalla
 * dividida, o arriba al centro si la vista ocupa todo el ancho.
 * @param canvasWidth Ancho del canvas del tablero.
 * @param viewport Región de la vista.
 * @returns Rectángulo del minimapa en el canvas.
 */
function getViewMinimapArea(canvasWidth: number, viewport: Viewport): Rect {
  const top = viewport.y + VIEW_MINIMAP_MARGIN;
  if (viewport.width >= canvasWidth) {
    return { x: viewport.x + (viewport.width - VIEW_MINIMAP_SIZE) / 2, y: top, width: VIEW_MINIMAP_SIZE, height: VIEW_MINIMAP_SIZE };
  }
  const isLeftView = viewport.x === 0;
  const x = isLeftView
    ? viewport.x + viewport.width - VIEW_MINIMAP_SIZE - VIEW_MINIMAP_MARGIN
    : viewport.x + VIEW_MINIMAP_MARGIN;
  return { x, y: top, width: VIEW_MINIMAP_SIZE, height: VIEW_MINIMAP_SIZE };
}

/**
 * Dibuja el minimapa dentro de un rectángulo del canvas.
 * @param context Contexto 2D donde dibujar.
 * @param state Estado de la partida (solo lectura).
 * @param area Rectángulo del canvas que ocupa el minimapa.
 * @param viewer Dueño de la vista, o null para mostrar a todos los jugadores locales.
 */
function drawMinimap(context: CanvasRenderingContext2D, state: GameState, area: Rect, viewer: Player | null): void {
  const scale = createScale(state, area);
  context.fillStyle = COLORS.background;
  context.fillRect(area.x, area.y, area.width, area.height);

  context.save();
  context.beginPath();
  context.rect(scale.offsetX, scale.offsetY, state.map.width * scale.factor, state.map.height * scale.factor);
  context.clip();
  context.fillStyle = COLORS.ground;
  context.fillRect(area.x, area.y, area.width, area.height);
  drawObstacles(context, state, scale);
  drawZones(context, state, scale);
  drawArmories(context, state, scale);
  drawLocalPlayers(context, state, scale, viewer);
  drawHunter(context, state, scale);
  context.restore();

  context.strokeStyle = COLORS.border;
  context.lineWidth = 1;
  context.strokeRect(
    scale.offsetX + 0.5,
    scale.offsetY + 0.5,
    state.map.width * scale.factor - 1,
    state.map.height * scale.factor - 1,
  );
}

/**
 * Calcula la escala que cabe en el rectángulo sin deformar el mapa.
 * @param state Estado de la partida.
 * @param area Rectángulo del canvas que ocupa el minimapa.
 * @returns Factor y desplazamiento para centrar el mapa.
 */
function createScale(state: GameState, area: Rect): MapScale {
  const factor = Math.min(area.width / state.map.width, area.height / state.map.height);
  return {
    factor,
    offsetX: area.x + (area.width - state.map.width * factor) / 2,
    offsetY: area.y + (area.height - state.map.height * factor) / 2,
  };
}

/**
 * Pasa un punto del mapa al canvas.
 * @param point Punto en coordenadas del mapa.
 * @param scale Escala del minimapa.
 * @returns Punto equivalente en el canvas.
 */
function toCanvas(point: Point, scale: MapScale): Point {
  return { x: scale.offsetX + point.x * scale.factor, y: scale.offsetY + point.y * scale.factor };
}

/**
 * Dibuja los obstáculos como rectángulos tenues.
 * @param context Contexto 2D del minimapa.
 * @param state Estado de la partida.
 * @param scale Escala del minimapa.
 */
function drawObstacles(context: CanvasRenderingContext2D, state: GameState, scale: MapScale): void {
  context.fillStyle = COLORS.obstacle;
  for (const obstacle of state.map.obstacles) {
    const corner = toCanvas({ x: obstacle.x, y: obstacle.y }, scale);
    context.fillRect(corner.x, corner.y, obstacle.width * scale.factor, obstacle.height * scale.factor);
  }
}

/**
 * Dibuja la zona actual y, si ya se anunció, la siguiente (Regla 8).
 * @param context Contexto 2D del minimapa.
 * @param state Estado de la partida.
 * @param scale Escala del minimapa.
 */
function drawZones(context: CanvasRenderingContext2D, state: GameState, scale: MapScale): void {
  const { zone } = state;
  strokeCircle(context, toCanvas(zone.center, scale), zone.radius * scale.factor, COLORS.zone, []);
  if (zone.nextCenter !== null && zone.nextRadius !== null) {
    strokeCircle(context, toCanvas(zone.nextCenter, scale), zone.nextRadius * scale.factor, COLORS.nextZone, [4, 3]);
  }
}

/**
 * Dibuja las armerías; siempre se ven, y las usadas se atenúan.
 * @param context Contexto 2D del minimapa.
 * @param state Estado de la partida.
 * @param scale Escala del minimapa.
 */
function drawArmories(context: CanvasRenderingContext2D, state: GameState, scale: MapScale): void {
  for (const armory of state.armories) {
    const center = toCanvas(armory.position, scale);
    context.fillStyle = armory.available ? COLORS.armory : COLORS.armoryUsed;
    context.fillRect(center.x - ARMORY_SIZE / 2, center.y - ARMORY_SIZE / 2, ARMORY_SIZE, ARMORY_SIZE);
  }
}

/**
 * Dibuja un punto por cada jugador local vivo, con el color de su jugador.
 * Si el minimapa es de una vista, solo dibuja al dueño de esa vista.
 * @param context Contexto 2D del minimapa.
 * @param state Estado de la partida.
 * @param scale Escala del minimapa.
 * @param viewer Dueño de la vista, o null para dibujar a todos los locales.
 */
function drawLocalPlayers(context: CanvasRenderingContext2D, state: GameState, scale: MapScale, viewer: Player | null): void {
  state.players.forEach((player, index) => {
    if (player.status !== 'alive' || !player.controller.startsWith('local')) {
      return;
    }
    if (viewer !== null && player.id !== viewer.id) {
      return;
    }
    const color = COLORS.player[index % COLORS.player.length];
    fillCircle(context, toCanvas(player, scale), PLAYER_DOT_RADIUS, color);
  });
}

/**
 * Marca al portador de la marca del cazador, sea local o no (Regla 7).
 * @param context Contexto 2D del minimapa.
 * @param state Estado de la partida.
 * @param scale Escala del minimapa.
 */
function drawHunter(context: CanvasRenderingContext2D, state: GameState, scale: MapScale): void {
  const hunter = findHunter(state);
  if (hunter === undefined) {
    return;
  }
  const center = toCanvas(hunter, scale);
  strokeCircle(context, center, HUNTER_RING_RADIUS, COLORS.hunter, []);
  fillCircle(context, center, 2, COLORS.hunter);
}

/**
 * Busca al jugador con la marca, siempre que siga vivo.
 * @param state Estado de la partida.
 * @returns El cazador, o undefined si no hay.
 */
function findHunter(state: GameState): Player | undefined {
  if (state.hunterId === null) {
    return undefined;
  }
  return state.players.find((player) => player.id === state.hunterId && player.status === 'alive');
}

/**
 * Dibuja un círculo relleno.
 * @param context Contexto 2D.
 * @param center Centro en el canvas.
 * @param radius Radio.
 * @param color Color de relleno.
 */
function fillCircle(context: CanvasRenderingContext2D, center: Point, radius: number, color: string): void {
  context.fillStyle = color;
  context.beginPath();
  context.arc(center.x, center.y, radius, 0, Math.PI * 2);
  context.fill();
}

/**
 * Dibuja el contorno de un círculo.
 * @param context Contexto 2D.
 * @param center Centro en el canvas.
 * @param radius Radio.
 * @param color Color del borde.
 * @param dash Patrón de línea discontinua; vacío para línea continua.
 */
function strokeCircle(context: CanvasRenderingContext2D, center: Point, radius: number, color: string, dash: number[]): void {
  context.strokeStyle = color;
  context.lineWidth = 1.5;
  context.setLineDash(dash);
  context.beginPath();
  context.arc(center.x, center.y, Math.max(0, radius), 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
}

