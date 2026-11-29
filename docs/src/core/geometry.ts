/*
 * Funciones geométricas compartidas por movimiento, combate, granadas y
 * zona. Son puras: no leen ni modifican el estado.
 */

import type { Point, Rect } from './types.ts';

/**
 * Limita un número a un intervalo.
 * @param value Número a limitar.
 * @param min Límite inferior.
 * @param max Límite superior.
 * @returns El número dentro de [min, max].
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Distancia entre dos puntos.
 * @param from Primer punto.
 * @param to Segundo punto.
 * @returns Distancia en píxeles.
 */
export function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/**
 * Indica si un círculo toca un rectángulo.
 * @param center Centro del círculo.
 * @param radius Radio del círculo.
 * @param rect Rectángulo alineado con los ejes.
 * @returns Verdadero si se superponen.
 */
export function circleIntersectsRect(center: Point, radius: number, rect: Rect): boolean {
  const nearestX = clamp(center.x, rect.x, rect.x + rect.width);
  const nearestY = clamp(center.y, rect.y, rect.y + rect.height);
  return Math.hypot(center.x - nearestX, center.y - nearestY) < radius;
}

/**
 * Indica si un punto está dentro de un círculo.
 * @param point Punto a revisar.
 * @param center Centro del círculo.
 * @param radius Radio del círculo.
 * @returns Verdadero si el punto está dentro o en el borde.
 */
export function isInsideCircle(point: Point, center: Point, radius: number): boolean {
  return distance(point, center) <= radius;
}
