/*
 * Tipos de datos de las mecánicas especiales: zona segura, armerías
 * y marca del cazador. Solo contiene definiciones JSDoc; los demás
 * módulos los importan con import('./types.js').
 */

/**
 * Punto o posición en el mapa, en píxeles.
 * @typedef {object} Point
 * @property {number} x
 * @property {number} y
 */

/**
 * Identificador de un arma. La pistola es el arma inicial de todos;
 * las demás solo se obtienen en armerías.
 * @typedef {'pistola' | 'rifle' | 'escopeta' | 'cuchillo'} WeaponId
 */

/**
 * Datos de un jugador que usan las mecánicas especiales.
 * @typedef {object} Player
 * @property {string} id Identificador único del jugador.
 * @property {number} x Posición horizontal.
 * @property {number} y Posición vertical.
 * @property {number} health Vida actual, de 0 a 100.
 * @property {boolean} alive Falso cuando el jugador fue eliminado.
 * @property {WeaponId} weapon Arma equipada.
 * @property {number} ammo Munición del arma equipada.
 * @property {number} kills Eliminaciones conseguidas en la partida.
 */

/**
 * Configuración fija de una fase de la zona.
 * @typedef {object} ZonePhase
 * @property {Point} center Centro de la zona en esa fase.
 * @property {number} radius Radio de la zona en esa fase.
 * @property {number} damagePerSecond Daño a quien esté fuera.
 */

/**
 * Contracción en curso: la zona pasa poco a poco del círculo
 * inicial al final durante unos segundos.
 * @typedef {object} ZoneShrink
 * @property {Point} fromCenter Centro al iniciar la contracción.
 * @property {number} fromRadius Radio al iniciar la contracción.
 * @property {Point} toCenter Centro al terminar la contracción.
 * @property {number} toRadius Radio al terminar la contracción.
 * @property {number} timeLeft Segundos que faltan para terminar.
 */

/**
 * Estado de la zona segura.
 * @typedef {object} Zone
 * @property {Point} center Centro actual.
 * @property {number} radius Radio actual.
 * @property {number} phase Fase actual, de 1 a 4.
 * @property {number} phaseTimeLeft Segundos para la siguiente fase.
 * @property {Point | null} nextCenter Centro siguiente; solo se
 *     conoce durante los 20 s de anuncio, si no es null.
 * @property {number | null} nextRadius Radio siguiente; igual que
 *     nextCenter.
 * @property {ZoneShrink | null} shrink Contracción en curso o null.
 */

/**
 * Armería en una posición fija del mapa.
 * @typedef {object} Armory
 * @property {string} id Identificador de la armería.
 * @property {Point} position Posición fija, igual en cada partida.
 * @property {WeaponId} weapon Arma que entrega.
 * @property {boolean} available Verdadero si se puede recoger.
 * @property {number} respawnTimeLeft Segundos para volver a estar
 *     disponible; 0 si ya lo está.
 */

/**
 * Mensaje de realimentación para mostrar al jugador.
 * @typedef {object} GameMessage
 * @property {string} text Texto del mensaje.
 * @property {'info' | 'exito' | 'aviso' | 'peligro'} kind Tipo,
 *     se muestra con texto e ícono, no solo con color.
 * @property {number} timeLeft Segundos que sigue visible.
 */

/**
 * Parte del estado de la partida que leen y modifican las
 * mecánicas especiales. El resto de campos los define el modelo
 * de estado del equipo.
 * @typedef {object} GameState
 * @property {'espera' | 'en-curso' | 'finalizada'} status
 * @property {number} elapsed Segundos desde que empezó la partida.
 * @property {Player[]} players Todos los jugadores, vivos o no.
 * @property {Zone} zone Zona segura.
 * @property {Armory[]} armories Las 6 armerías del mapa.
 * @property {string | null} hunterId Jugador con la marca del
 *     cazador, o null si nadie tiene eliminaciones.
 * @property {GameMessage[]} messages Mensajes visibles.
 */

export {};
