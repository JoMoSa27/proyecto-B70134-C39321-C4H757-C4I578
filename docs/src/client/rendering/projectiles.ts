/*
 * Dibujo de los proyectiles: cada arma con su propia bala.
 *
 * - Pistola: bala amarilla mediana con una estela corta.
 * - Rifle: trazadora naranja delgada con una estela larga.
 * - Escopeta: perdigones claros y pequeños.
 * - Cuchillo: no se dibuja la bala; el corte lo dibuja effects.ts.
 *
 * renderer.ts llama a drawProjectile por cada proyectil, en coordenadas del
 * mapa. Solo lee el proyectil; nunca lo modifica.
 */

import type { Projectile, WeaponItemId } from '../../core/types.ts';

/** Aspecto de la bala de un arma. */
interface ProjectileStyle {
  color: string;
  /** Radio de la cabeza de la bala. */
  radius: number;
  /** Largo de la estela detrás de la bala; 0 sin estela. */
  trailLength: number;
  /** Ancho de la estela. */
  trailWidth: number;
}

/** Aspecto de la bala de cada arma; null si no se dibuja. */
const STYLES: Readonly<Record<WeaponItemId, ProjectileStyle | null>> = {
  pistol: { color: '#FFE08A', radius: 3, trailLength: 14, trailWidth: 3 },
  rifle: { color: '#FFB347', radius: 2, trailLength: 34, trailWidth: 2 },
  shotgun: { color: '#E8E4D0', radius: 2.5, trailLength: 8, trailWidth: 2 },
  knife: null,
};

/** Transparencia de la estela respecto a la bala. */
const TRAIL_ALPHA = 0.45;

/**
 * Dibuja un proyectil según el arma que lo disparó.
 * @param context Contexto 2D ya trasladado a la cámara.
 * @param projectile Proyectil a dibujar.
 */
export function drawProjectile(context: CanvasRenderingContext2D, projectile: Projectile): void {
  const style = STYLES[projectile.itemId];
  if (style === null) {
    return;
  }
  drawTrail(context, projectile, style);
  context.fillStyle = style.color;
  context.beginPath();
  context.arc(projectile.x, projectile.y, style.radius, 0, Math.PI * 2);
  context.fill();
}

/**
 * Dibuja la estela detrás de la bala, en sentido contrario a su velocidad.
 * La estela no pasa del punto donde salió la bala.
 * @param context Contexto 2D ya trasladado a la cámara.
 * @param projectile Proyectil a dibujar.
 * @param style Aspecto de la bala.
 */
function drawTrail(context: CanvasRenderingContext2D, projectile: Projectile, style: ProjectileStyle): void {
  const speed = Math.hypot(projectile.velocityX, projectile.velocityY);
  const length = Math.min(style.trailLength, projectile.distanceTraveled);
  if (speed === 0 || length <= 0) {
    return;
  }
  context.save();
  context.globalAlpha = TRAIL_ALPHA;
  context.strokeStyle = style.color;
  context.lineWidth = style.trailWidth;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(projectile.x, projectile.y);
  context.lineTo(projectile.x - (projectile.velocityX / speed) * length, projectile.y - (projectile.velocityY / speed) * length);
  context.stroke();
  context.restore();
}
