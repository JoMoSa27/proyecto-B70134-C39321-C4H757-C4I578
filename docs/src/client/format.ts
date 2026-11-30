/*
 * Formatos de texto que comparten el HUD y la página de resultados.
 */

/**
 * Convierte segundos en texto mm:ss.
 * @param seconds Segundos (se redondean hacia arriba para cuentas regresivas).
 * @returns Texto como "01:05".
 */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
