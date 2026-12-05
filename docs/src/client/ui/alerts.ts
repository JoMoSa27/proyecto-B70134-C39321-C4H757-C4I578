/*
 * Avisos accesibles para todas las páginas: errores del servidor, servidor
 * caído y avisos que llegan desde otra página. Cada aviso es un elemento con
 * role="alert", así que los lectores de pantalla lo anuncian al aparecer.
 */
import type { ServerError, ServerErrorCode } from '../../../../server/protocol.ts';
import { onConnectError, onDisconnect, onError, socket } from '../net/socket.ts';

/** Identificador del aviso de conexión perdida. */
const CONNECTION_ALERT_ID = 'conexion';

/** Identificador del aviso de errores enviados por el servidor. */
const SERVER_ERROR_ALERT_ID = 'error-servidor';

/** Texto del aviso cuando no se alcanza al servidor. */
export const CONNECTION_LOST_MESSAGE = 'No se pudo conectar al servidor.';

/** Opciones de un aviso. */
export interface AlertOptions {
  /** Un aviso nuevo con el mismo id reemplaza el texto del anterior en vez de apilarse. */
  id?: string;
  /** Texto del botón de acción, por ejemplo «Reintentar». Sin texto no hay botón. */
  actionLabel?: string;
  /** Se ejecuta al pulsar el botón de acción. */
  onAction?: (handle: AlertHandle) => void;
  /** Si es false no se puede cerrar a mano; solo se quita desde el código. */
  dismissible?: boolean;
}

/** Control sobre un aviso que ya está en pantalla. */
export interface AlertHandle {
  /** Quita el aviso de la pantalla. */
  dismiss: () => void;
  /** Cambia el texto; con busy deja el botón de acción deshabilitado. */
  update: (message: string, busy?: boolean) => void;
}

/**
 * Busca el contenedor de avisos y lo crea la primera vez.
 * @returns El contenedor, ya insertado en el documento.
 */
function getContainer(): HTMLElement {
  const existing = document.getElementById('avisos');
  if (existing) {
    return existing;
  }
  const container = document.createElement('div');
  container.id = 'avisos';
  container.className = 'avisos';
  document.body.append(container);
  return container;
}

/**
 * Busca un aviso ya mostrado por su identificador.
 * @param id Identificador del aviso.
 * @returns El elemento, o null si no está en pantalla.
 */
function findAlert(id: string): HTMLElement | null {
  return getContainer().querySelector<HTMLElement>(`[data-aviso="${id}"]`);
}

/**
 * Crea un botón del aviso.
 * @param className Clase del botón.
 * @param label Texto visible.
 * @returns Botón de tipo button.
 */
function createButton(className: string, label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  return button;
}

/**
 * Crea el control de un aviso para cambiar su texto o quitarlo.
 * @param element Aviso en pantalla.
 * @returns El control del aviso.
 */
function createHandle(element: HTMLElement): AlertHandle {
  return {
    dismiss: () => element.remove(),
    update: (message, busy = false) => {
      const text = element.querySelector('.aviso-texto');
      if (text && text.textContent !== message) {
        text.textContent = message;
      }
      const action = element.querySelector<HTMLButtonElement>('.aviso-accion');
      if (action) {
        action.disabled = busy;
      }
    },
  };
}

/**
 * Muestra un aviso accesible en la parte superior de la página.
 * @param message Texto del aviso.
 * @param options Identificador, botón de acción y si se puede cerrar.
 * @returns Control para cambiar o quitar el aviso.
 */
export function showAlert(message: string, options: AlertOptions = {}): AlertHandle {
  const existing = options.id ? findAlert(options.id) : null;
  if (existing) {
    const handle = createHandle(existing);
    handle.update(message);
    return handle;
  }
  const element = document.createElement('div');
  element.className = 'aviso';
  element.setAttribute('role', 'alert');
  if (options.id) {
    element.dataset.aviso = options.id;
  }
  const text = document.createElement('p');
  text.className = 'aviso-texto';
  text.textContent = message;
  element.append(text);
  const handle = createHandle(element);
  if (options.actionLabel) {
    const action = createButton('aviso-accion', options.actionLabel);
    action.addEventListener('click', () => options.onAction?.(handle));
    element.append(action);
  }
  if (options.dismissible !== false) {
    const close = createButton('aviso-cerrar', '×');
    close.setAttribute('aria-label', 'Cerrar aviso');
    close.addEventListener('click', () => handle.dismiss());
    element.append(close);
  }
  getContainer().append(element);
  return handle;
}

/**
 * Quita un aviso por su identificador si está en pantalla.
 * @param id Identificador del aviso.
 */
export function dismissAlert(id: string): void {
  findAlert(id)?.remove();
}

/**
 * Muestra un error enviado por el servidor con el evento `server:error`.
 * @param error Error recibido.
 * @returns Control del aviso mostrado.
 */
export function showServerError(error: ServerError): AlertHandle {
  return showAlert(error.message, { id: SERVER_ERROR_ALERT_ID });
}

/**
 * Muestra en un aviso todos los errores que envía el servidor.
 * @param ignore Códigos que la página ya atiende de otra forma.
 * @returns Función que cancela la suscripción.
 */
export function bindServerErrors(ignore: readonly ServerErrorCode[] = []): () => void {
  return onError((error) => {
    if (!ignore.includes(error.code)) {
      showServerError(error);
    }
  });
}

/**
 * Fuerza un intento nuevo de conexión sin esperar el siguiente turno de la
 * reconexión automática.
 * @param handle Aviso de conexión perdida, que queda ocupado mientras se intenta.
 */
function retryConnection(handle: AlertHandle): void {
  handle.update('Reintentando conexión…', true);
  socket.disconnect();
  socket.connect();
}

/**
 * Avisa cuando se pierde la conexión con el servidor y la restaura al volver.
 * El botón «Reintentar» abre otra conexión; si la sala ya no existe, la capa de
 * red devuelve al inicio con un aviso, y si sigue viva el aviso desaparece.
 * @returns Función que cancela la vigilancia.
 */
export function watchConnection(): () => void {
  const showLost = (): void => {
    showAlert(CONNECTION_LOST_MESSAGE, {
      id: CONNECTION_ALERT_ID,
      actionLabel: 'Reintentar',
      onAction: retryConnection,
      dismissible: false,
    });
  };
  const onConnect = (): void => dismissAlert(CONNECTION_ALERT_ID);
  socket.on('connect', onConnect);
  const unsubscribers = [
    onConnectError(showLost),
    // Si fuimos nosotros quienes cerramos la conexión, no es una falla.
    onDisconnect((reason) => {
      if (reason !== 'io client disconnect') {
        showLost();
      }
    }),
  ];
  return () => {
    socket.off('connect', onConnect);
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    dismissAlert(CONNECTION_ALERT_ID);
  };
}
