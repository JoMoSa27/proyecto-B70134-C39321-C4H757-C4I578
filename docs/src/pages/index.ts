/*
 * Punto de entrada de index.html: prellena el nombre, crea una sala o se une a
 * una con su código y pasa al lobby. Práctica y Local siguen siendo el
 * formulario normal de la página, que envía el nombre por la URL.
 */
import { onDocumentReady, requireElement } from '../client/dom.ts';
import { describeRoomError, normalizeRoomCode, validateNickname } from '../client/lobbyView.ts';
import { clearIdentity } from '../client/net/identity.ts';
import { createRoom, joinRoom, socket } from '../client/net/socket.ts';
import { saveMatchSetup, takeNotice } from '../client/session.ts';
import { getPlayerName, setPlayerName } from '../client/storage.ts';
import { CONNECTION_LOST_MESSAGE, showAlert } from '../client/ui/alerts.ts';
import type { RoomResponse } from '../../../server/protocol.ts';

/** Qué quiere hacer el jugador con la sala. */
type RoomAction = 'create' | 'join';

/** Elementos del formulario de inicio. */
interface HomeElements {
  form: HTMLFormElement;
  nameInput: HTMLInputElement;
  nameError: HTMLElement;
  codeInput: HTMLInputElement;
  codeError: HTMLElement;
  createButton: HTMLButtonElement;
  joinButton: HTMLButtonElement;
}

/** Prepara la página de inicio. */
function startHomePage(): void {
  const elements: HomeElements = {
    form: requireElement('#formulario-inicio', HTMLFormElement),
    nameInput: requireElement('#nombre-usuario', HTMLInputElement),
    nameError: requireElement('#error-nombre', HTMLElement),
    codeInput: requireElement('#codigo-sala', HTMLInputElement),
    codeError: requireElement('#error-codigo', HTMLElement),
    createButton: requireElement('#crear-sala', HTMLButtonElement),
    joinButton: requireElement('#unirse-sala', HTMLButtonElement),
  };
  // Si el navegador ya restauró lo escrito (al volver atrás), se respeta.
  if (elements.nameInput.value === '') {
    elements.nameInput.value = getPlayerName();
  }
  const notice = takeNotice();
  if (notice) {
    showAlert(notice, { id: 'aviso-pagina' });
  }

  elements.form.addEventListener('submit', () => setPlayerName(elements.nameInput.value));
  elements.createButton.addEventListener('click', () => void enterRoom('create', elements));
  elements.joinButton.addEventListener('click', () => void enterRoom('join', elements));
  elements.codeInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      // Sin esto, Enter enviaría el formulario como si fuera Práctica.
      event.preventDefault();
      void enterRoom('join', elements);
    }
  });
  elements.nameInput.addEventListener('input', () => setFieldError(elements.nameInput, elements.nameError, ''));
  elements.codeInput.addEventListener('input', () => setFieldError(elements.codeInput, elements.codeError, ''));
}

/**
 * Muestra u oculta el error de un campo, y lo marca como inválido para los
 * lectores de pantalla.
 * @param input Campo con el problema.
 * @param error Elemento bajo el campo donde va el texto.
 * @param message Texto del error; vacío lo quita.
 */
function setFieldError(input: HTMLInputElement, error: HTMLElement, message: string): void {
  error.textContent = message;
  if (message === '') {
    input.removeAttribute('aria-invalid');
  } else {
    input.setAttribute('aria-invalid', 'true');
  }
}

/**
 * Habilita o deshabilita los botones de sala mientras se espera al servidor.
 * @param elements Elementos del formulario.
 * @param busy Verdadero mientras hay una solicitud en curso.
 */
function setBusy(elements: HomeElements, busy: boolean): void {
  elements.createButton.disabled = busy;
  elements.joinButton.disabled = busy;
}

/**
 * Abre la conexión con el servidor; falla en cuanto el primer intento no llega.
 * Al fallar se cierra el socket para que no siga reintentando en segundo plano.
 * @returns Promesa que termina al conectar.
 */
function connectToServer(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (socket.connected) {
      resolve();
      return;
    }
    const onConnect = (): void => {
      socket.off('connect_error', onFailure);
      resolve();
    };
    const onFailure = (): void => {
      socket.off('connect', onConnect);
      socket.disconnect();
      reject(new Error(CONNECTION_LOST_MESSAGE));
    };
    socket.once('connect', onConnect);
    socket.once('connect_error', onFailure);
    socket.connect();
  });
}

/**
 * Valida los campos, crea la sala o se une a ella y pasa al lobby. Si algo
 * falla, el error se muestra bajo el campo y la página no cambia.
 * @param action Crear una sala o unirse a una con código.
 * @param elements Elementos del formulario.
 */
async function enterRoom(action: RoomAction, elements: HomeElements): Promise<void> {
  setFieldError(elements.nameInput, elements.nameError, '');
  setFieldError(elements.codeInput, elements.codeError, '');
  const nickname = validateNickname(elements.nameInput.value);
  if (!nickname.ok) {
    setFieldError(elements.nameInput, elements.nameError, nickname.message);
    elements.nameInput.focus();
    return;
  }
  const code = normalizeRoomCode(elements.codeInput.value);
  if (action === 'join' && code === '') {
    setFieldError(elements.codeInput, elements.codeError, 'Escribe el código de la sala.');
    elements.codeInput.focus();
    return;
  }

  setBusy(elements, true);
  let leaving = false;
  try {
    // Se descarta una sala anterior antes de conectar: así la conexión nueva
    // no intenta recuperar un asiento viejo.
    clearIdentity();
    await connectToServer();
    const response = action === 'create'
      ? await createRoom(nickname.name)
      : await joinRoom(code, nickname.name);
    if (!response.success) {
      showRoomError(response, elements);
      return;
    }
    setPlayerName(nickname.name);
    saveMatchSetup({ mode: 'online', participants: [{ name: nickname.name, controller: 'remote' }] });
    leaving = true;
    window.location.assign('lobby.html?modo=online');
  } catch (error) {
    showAlert(error instanceof Error ? error.message : CONNECTION_LOST_MESSAGE, {
      id: 'conexion',
      actionLabel: 'Reintentar',
      onAction: (handle) => {
        handle.dismiss();
        void enterRoom(action, elements);
      },
    });
  } finally {
    if (!leaving) {
      setBusy(elements, false);
    }
  }
}

/**
 * Muestra el error de una sala rechazada bajo el campo que corresponde.
 * @param response Respuesta con error del servidor.
 * @param elements Elementos del formulario.
 */
function showRoomError(response: RoomResponse, elements: HomeElements): void {
  const code = response.error?.code;
  const message = describeRoomError(code, response.error?.message ?? 'No se pudo entrar a la sala.');
  if (code === 'NAME_INVALID') {
    setFieldError(elements.nameInput, elements.nameError, message);
    elements.nameInput.focus();
    return;
  }
  setFieldError(elements.codeInput, elements.codeError, message);
  elements.codeInput.focus();
}

onDocumentReady(startHomePage);
