/*
 * Utilidades pequeñas para el arranque de las páginas.
 */

/**
 * Ejecuta una función cuando el documento ya está listo.
 * @param callback Función de arranque de la página.
 */
export function onDocumentReady(callback: () => void): void {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', callback, { once: true });
    return;
  }
  callback();
}

/**
 * Busca un elemento obligatorio y falla con un mensaje claro si no está.
 * @param selector Selector CSS del elemento.
 * @param type Clase esperada del elemento, por ejemplo HTMLCanvasElement.
 * @returns El elemento encontrado.
 */
export function requireElement<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) {
    throw new Error(`No se encontró el elemento ${selector} en la página.`);
  }
  return element;
}
