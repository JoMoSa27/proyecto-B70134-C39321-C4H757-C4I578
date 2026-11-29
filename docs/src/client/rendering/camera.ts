/*
 * Cámaras y pantalla dividida.
 * Responsable: Jordan (versión inicial de Josué para probar el bucle).
 */

import type { Point, Rect } from '../../core/types.ts';

/** Región del canvas donde se dibuja la vista de un jugador. */
export type Viewport = Rect;

/** Esquina superior izquierda del mundo visible dentro de un viewport. */
export type Camera = Point;

/**
 * Divide el canvas en columnas iguales, una por jugador local.
 * @param width Ancho del canvas.
 * @param height Alto del canvas.
 * @param count Cantidad de vistas.
 * @returns Un viewport por vista, de izquierda a derecha.
 */
export function splitViewports(width: number, height: number, count: number): Viewport[] {
  const columnWidth = width / Math.max(1, count);
  return Array.from({ length: count }, (_, index) => ({
    x: index * columnWidth,
    y: 0,
    width: columnWidth,
    height,
  }));
}

/**
 * Centra la cámara en un punto. No se limita a los bordes del mapa: así el
 * jugador siempre queda al centro de su vista y nunca debajo del HUD; lo
 * que está fuera del mapa se ve oscuro.
 * @param target Punto a seguir (el jugador).
 * @param viewport Región del canvas de esa vista.
 * @returns Esquina superior izquierda visible.
 */
export function followTarget(target: Point, viewport: Viewport): Camera {
  return { x: target.x - viewport.width / 2, y: target.y - viewport.height / 2 };
}
