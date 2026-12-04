/*
 * Contrato de datos de la partida.
 *
 * Este archivo define la única fuente de verdad del juego: el tipo GameState
 * y todo lo que contiene. Todas las mecánicas reciben el GameState, lo leen
 * y lo modifican; la interfaz solo lo lee para dibujar. Ningún módulo debe
 * guardar información de la partida fuera de esta estructura.
 *
 * Convenciones:
 * - Distancias en píxeles del mapa, tiempos en segundos de simulación.
 * - Los temporizadores son cuentas regresivas (…TimeLeft) que bajan con dt.
 * - Las entidades que se mueven usan x/y planos; las fijas usan position.
 * - Los ángulos están en radianes, 0 apunta a la derecha y crece en sentido
 *   horario (el eje y del canvas apunta hacia abajo).
 *
 * Cambiar este archivo afecta a todo el equipo: coordinar con Josué.
 */

/** Punto o posición en el mapa, en píxeles. */
export interface Point {
  x: number;
  y: number;
}

/** Rectángulo alineado con los ejes; (x, y) es la esquina superior izquierda. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Identificador único de un jugador dentro de la partida. */
export type PlayerId = string;

/** Identificador único de una entidad (proyectil, granada, objeto…). */
export type EntityId = string;

/** Fase general de la partida (README 3.2: espera / en curso / finalizada). */
export type MatchStatus = 'waiting' | 'running' | 'finished';

/** Situación de un jugador dentro de la partida. */
export type PlayerStatus = 'alive' | 'eliminated';

/**
 * Quién controla al jugador: los 2 jugadores locales del mismo teclado.
 * 'remote' y 'bot' quedan reservados para la Entrega 06.
 */
export type ControllerId = 'local-1' | 'local-2' | 'remote' | 'bot';

/**
 * Modo de juego elegido en el inicio. En 'practice' hay un solo jugador y la
 * partida solo termina si muere; el modo online usa simulación autoritativa
 * del servidor.
 */
export type GameMode = 'practice' | 'local' | 'online';

/** Objetos que existen en el juego. */
export type ItemId =
  | 'pistol'
  | 'rifle'
  | 'shotgun'
  | 'knife'
  | 'medkit'
  | 'frag-grenade'
  | 'smoke-grenade';

/** Objetos que son armas (disparan proyectiles; el cuchillo es de corto alcance). */
export type WeaponItemId = 'pistol' | 'rifle' | 'shotgun' | 'knife';

/** Objetos que son granadas (se lanzan y se acumulan hasta 2 por ranura). */
export type GrenadeItemId = 'frag-grenade' | 'smoke-grenade';

/** Tipo de objeto: decide qué pasa al usarlo. */
export type ItemCategory = 'primary' | 'secondary' | 'melee' | 'medkit' | 'grenade';

/** Datos comunes de la definición de cualquier objeto del catálogo. */
interface ItemDefinitionBase {
  id: ItemId;
  /** Nombre que se muestra al jugador. */
  name: string;
  /** Cuántas unidades caben en una misma ranura (1 = no se acumula). */
  stackLimit: number;
}

/** Definición de un arma del catálogo. */
export interface WeaponDefinition extends ItemDefinitionBase {
  id: WeaponItemId;
  category: 'primary' | 'secondary' | 'melee';
  /** Daño de cada proyectil. */
  damage: number;
  /** Segundos mínimos entre dos disparos (cadencia). */
  fireInterval: number;
  /** Velocidad del proyectil en píxeles por segundo. */
  projectileSpeed: number;
  /** Distancia máxima que recorre el proyectil antes de desaparecer. */
  range: number;
  /** Balas por cargador; null = no usa munición (cuchillo). */
  magazineSize: number | null;
  /** Balas de reserva con las que se recoge el arma (además del cargador lleno). */
  reserveOnPickup: number;
  /** Máximo de balas de reserva que se pueden cargar. */
  maxReserve: number;
  /** Segundos que tarda en recargar. */
  reloadTime: number;
  /** Proyectiles por disparo (la escopeta dispara varios). */
  projectilesPerShot: number;
  /** Apertura total en radianes entre el primer y el último proyectil. */
  spreadAngle: number;
}

/** Definición del botiquín. */
export interface MedkitDefinition extends ItemDefinitionBase {
  id: 'medkit';
  category: 'medkit';
  /** Vida que recupera, sin pasar del máximo. */
  healAmount: number;
  /** Segundos que el jugador queda ocupado al usarlo. */
  useTime: number;
}

/** Definición de una granada. */
export interface GrenadeDefinition extends ItemDefinitionBase {
  id: GrenadeItemId;
  category: 'grenade';
  /** Distancia a la que cae, en la dirección de apuntado. */
  throwDistance: number;
  /** Velocidad de vuelo en píxeles por segundo. */
  flightSpeed: number;
  /** Segundos desde el lanzamiento hasta que estalla. */
  fuseTime: number;
  /** Radio del efecto (explosión o nube de humo). */
  effectRadius: number;
  /** Daño máximo en el centro de la explosión (0 para el humo). */
  damage: number;
  /** Segundos que dura la nube de humo (0 para la explosiva). */
  smokeDuration: number;
}

/** Cualquier definición del catálogo; se distingue por category. */
export type ItemDefinition = WeaponDefinition | MedkitDefinition | GrenadeDefinition;

/** Índice de una de las 4 ranuras del inventario. */
export type SlotIndex = 0 | 1 | 2 | 3;

/** Contenido de una ranura ocupada. */
export interface InventorySlot {
  itemId: ItemId;
  /** Unidades en la ranura: 1 para armas y botiquín, hasta 2 para granadas. */
  quantity: number;
  /** Balas en el cargador; null si el objeto no usa munición. */
  ammo: number | null;
  /** Balas de reserva para recargar; null si el objeto no usa munición. */
  reserveAmmo: number | null;
}

/**
 * Las 4 ranuras libres del jugador. Cualquier objeto puede ir en cualquier
 * ranura; null significa ranura vacía.
 */
export type Inventory = [
  InventorySlot | null,
  InventorySlot | null,
  InventorySlot | null,
  InventorySlot | null,
];

/** Un participante de la partida. */
export interface Player {
  id: PlayerId;
  /** Nickname que se muestra en el HUD y en los resultados. */
  name: string;
  controller: ControllerId;
  x: number;
  y: number;
  /** Velocidad horizontal actual en píxeles por segundo (sube y baja de forma gradual). */
  velocityX: number;
  /** Velocidad vertical actual en píxeles por segundo. */
  velocityY: number;
  /** Ángulo de apuntado en radianes; gira de forma gradual hacia el pedido. */
  aimAngle: number;
  /** Vida actual, de 0 a PLAYER_MAX_HEALTH. */
  health: number;
  inventory: Inventory;
  activeSlot: SlotIndex;
  /** Segundos que faltan para poder volver a usar un objeto (cadencia, botiquín). */
  useCooldown: number;
  /**
   * Segundos que faltan para terminar de recargar el arma de la ranura
   * activa; 0 si no está recargando. Mientras recarga no puede disparar.
   */
  reloadTimeLeft: number;
  status: PlayerStatus;
  /** Eliminaciones conseguidas en la partida. */
  eliminations: number;
  /** Segundo de la partida en que fue eliminado; null si sigue vivo. */
  eliminatedAt: number | null;
  /** Quién lo eliminó; null si sigue vivo o si lo eliminó la zona. */
  eliminatedBy: PlayerId | null;
  /** Puesto final; se asigna al ser eliminado o al terminar la partida. */
  placement: number | null;
  /** Estado de conexión añadido por el cliente online para presentarlo en pantalla. */
  connected?: boolean;
}

/** Valor de un eje de movimiento: -1, 0 o 1. */
export type Axis = -1 | 0 | 1;

/**
 * Intención de un jugador durante un tick. Es lo único que el teclado (o en
 * la Entrega 06, la red) entrega al motor: las mecánicas nunca leen eventos
 * del DOM directamente.
 *
 * Las acciones de un solo toque (selectSlot, drop, reload) deben llegar en true solo
 * en el tick en que se presionó la tecla, no mientras se mantiene.
 */
export interface PlayerInput {
  /** Dirección horizontal: -1 izquierda, 1 derecha. */
  moveX: Axis;
  /** Dirección vertical: -1 arriba, 1 abajo. */
  moveY: Axis;
  /** Nuevo ángulo de apuntado; null = conservar el actual. */
  aimAngle: number | null;
  /** Mantener presionado para usar el objeto de la ranura activa. */
  use: boolean;
  /** Cambiar de ranura: un índice concreto, 'next' para la siguiente, o null. */
  selectSlot: SlotIndex | 'next' | null;
  /** Soltar al suelo el objeto de la ranura activa. */
  drop: boolean;
  /** Recargar el arma de la ranura activa. */
  reload: boolean;
}

/** Entradas de todos los jugadores en un tick. */
export type PlayerInputs = ReadonlyMap<PlayerId, PlayerInput>;

/** Proyectil en vuelo. */
export interface Projectile {
  id: EntityId;
  ownerId: PlayerId;
  itemId: WeaponItemId;
  x: number;
  y: number;
  /** Velocidad horizontal en píxeles por segundo. */
  velocityX: number;
  /** Velocidad vertical en píxeles por segundo. */
  velocityY: number;
  damage: number;
  distanceTraveled: number;
  maxDistance: number;
}

/** Granada lanzada que todavía no estalla. */
export interface ThrownGrenade {
  id: EntityId;
  ownerId: PlayerId;
  itemId: GrenadeItemId;
  x: number;
  y: number;
  /** Punto donde caerá si no choca antes con un obstáculo. */
  targetX: number;
  targetY: number;
  /** Segundos que faltan para que estalle. */
  fuseTimeLeft: number;
}

/** Nube de una granada de humo: oculta a quien está dentro. */
export interface SmokeCloud {
  id: EntityId;
  position: Point;
  radius: number;
  timeLeft: number;
}

/**
 * Punto fijo del mapa donde se recoge un objeto: las 6 armerías (Regla 6) y
 * los puntos de suministro de botiquines y granadas.
 */
export interface PickupPoint {
  id: EntityId;
  /** Posición fija, igual en cada partida. */
  position: Point;
  /** Objeto que entrega. */
  itemId: ItemId;
  /** Verdadero si se puede recoger. */
  available: boolean;
  /** Segundos para volver a estar disponible; 0 si ya lo está. */
  respawnTimeLeft: number;
}

/** Armería: punto fijo que entrega un arma. */
export type Armory = PickupPoint;

/** Punto de suministro: entrega botiquines o granadas. */
export type SupplyPoint = PickupPoint;

/** Objeto que un jugador soltó en el suelo; cualquiera lo puede recoger. */
export interface GroundItem {
  id: EntityId;
  position: Point;
  slot: InventorySlot;
  /**
   * Quién lo soltó. No lo vuelve a recoger hasta alejarse más de
   * PICKUP_RADIUS; entonces pasa a null.
   */
  droppedBy: PlayerId | null;
}

/** Obstáculo del escenario: bloquea jugadores, proyectiles y granadas. */
export interface Obstacle extends Rect {
  id: EntityId;
}

/** Lado de un edificio. */
export type BuildingSide = 'north' | 'south' | 'east' | 'west';

/** Puerta: un hueco en uno de los muros del edificio. */
export interface BuildingDoor {
  side: BuildingSide;
  /** Distancia desde la esquina izquierda (norte/sur) o superior (este/oeste) del muro. */
  offset: number;
  /** Ancho del hueco en píxeles. */
  width: number;
}

/**
 * Edificio con interior: muros con puertas y un techo. Los muros se
 * convierten en obstáculos del mapa; el techo tapa el interior para quien
 * está afuera.
 */
export interface Building {
  id: EntityId;
  /** Contorno exterior del edificio. */
  bounds: Rect;
  /** Grosor de los muros. */
  wallThickness: number;
  doors: BuildingDoor[];
}

/** Datos fijos del mapa. */
export interface GameMap {
  width: number;
  height: number;
  obstacles: Obstacle[];
  /** Posiciones de aparición posibles (la única aleatoriedad del juego). */
  spawnPoints: Point[];
  /** Dónde está cada armería y qué arma da. */
  armorySpots: { position: Point; itemId: WeaponItemId }[];
  /** Dónde está cada punto de suministro y qué objeto da. */
  supplySpots: { position: Point; itemId: 'medkit' | GrenadeItemId }[];
  /** Edificios con interior; sus muros ya están incluidos en obstacles. */
  buildings: Building[];
}

/** Configuración fija de una fase de la zona. */
export interface ZonePhase {
  center: Point;
  radius: number;
  /** Daño por segundo a quien esté fuera (README Regla 4: 2, 4, 7, 12). */
  damagePerSecond: number;
}

/** Contracción en curso: la zona pasa poco a poco de un círculo al siguiente. */
export interface ZoneShrink {
  fromCenter: Point;
  fromRadius: number;
  toCenter: Point;
  toRadius: number;
  /** Segundos que faltan para terminar de cerrarse. */
  timeLeft: number;
}

/** Estado de la zona segura. */
export interface Zone {
  center: Point;
  radius: number;
  /** Fase actual, de 1 a 4. */
  phase: number;
  /** Segundos para la siguiente fase. */
  phaseTimeLeft: number;
  /** Centro siguiente; solo se conoce durante los 20 s de anuncio (Regla 8). */
  nextCenter: Point | null;
  /** Radio siguiente; igual que nextCenter. */
  nextRadius: number | null;
  /** Contracción en curso, o null. */
  shrink: ZoneShrink | null;
}

/** Qué causó un daño o una eliminación. */
export type DamageCause = 'projectile' | 'grenade' | 'zone';

/**
 * Algo que pasó durante un tick. Las mecánicas los registran con emitEvent()
 * y la interfaz los usa para mensajes, sonidos y el feed de eliminaciones.
 * Se vacían al inicio de cada tick. No llevan texto: la interfaz decide cómo
 * mostrarlos (así el servidor de la Entrega 06 puede reenviarlos tal cual).
 */
export type GameEvent =
  | { type: 'match-started' }
  | { type: 'damage'; targetId: PlayerId; sourceId: PlayerId | null; amount: number; cause: DamageCause }
  | { type: 'heal'; playerId: PlayerId; amount: number }
  | { type: 'elimination'; targetId: PlayerId; killerId: PlayerId | null; cause: DamageCause }
  | { type: 'shot'; playerId: PlayerId; itemId: WeaponItemId }
  | { type: 'out-of-ammo'; playerId: PlayerId; itemId: WeaponItemId }
  | { type: 'reload-started'; playerId: PlayerId; itemId: WeaponItemId }
  | { type: 'reload-finished'; playerId: PlayerId; itemId: WeaponItemId }
  | { type: 'item-not-usable'; playerId: PlayerId; itemId: ItemId }
  | { type: 'grenade-thrown'; playerId: PlayerId; itemId: GrenadeItemId }
  | { type: 'grenade-exploded'; grenadeId: EntityId; itemId: GrenadeItemId; position: Point }
  | { type: 'slot-changed'; playerId: PlayerId; slot: SlotIndex }
  | { type: 'pickup'; playerId: PlayerId; itemId: ItemId }
  | { type: 'inventory-full'; playerId: PlayerId; itemId: ItemId }
  | { type: 'item-dropped'; playerId: PlayerId; itemId: ItemId }
  | { type: 'zone-announced'; nextPhase: number }
  | { type: 'zone-phase-started'; phase: number }
  | { type: 'hunter-changed'; hunterId: PlayerId | null }
  | { type: 'match-ended'; winnerId: PlayerId | null; isDraw: boolean };

/** Nombre de cualquier tipo de evento. */
export type GameEventType = GameEvent['type'];

/** Un participante tal como se configura en el lobby. */
export interface ParticipantSetup {
  name: string;
  controller: ControllerId;
}

/** Configuración con la que arranca una partida (viene del lobby). */
export interface MatchSetup {
  mode: GameMode;
  participants: ParticipantSetup[];
}

/** Una fila de la tabla de posiciones (Regla 5). */
export interface ResultRow {
  playerId: PlayerId;
  name: string;
  placement: number;
  eliminations: number;
  /** Segundos que sobrevivió. */
  survivalTime: number;
}

/** Resumen que se guarda al terminar, para mostrarlo en resultados.html. */
export interface MatchResults {
  winnerId: PlayerId | null;
  isDraw: boolean;
  duration: number;
  rows: ResultRow[];
}

/**
 * Estado completo de la partida en un instante dado: la única fuente de
 * verdad. Lo que se ve en pantalla se deriva de aquí, nunca al revés.
 */
export interface GameState {
  mode: GameMode;
  status: MatchStatus;
  /** Ticks de simulación transcurridos desde el inicio. */
  tick: number;
  /** Segundos de simulación transcurridos desde el inicio. */
  elapsed: number;
  /** Mapa de la partida (datos fijos). */
  map: GameMap;
  /** Todos los jugadores, vivos o eliminados. */
  players: Player[];
  projectiles: Projectile[];
  grenades: ThrownGrenade[];
  smokeClouds: SmokeCloud[];
  /** Las 6 armerías fijas. */
  armories: Armory[];
  /** Puntos fijos de botiquines y granadas. */
  supplies: SupplyPoint[];
  /** Objetos soltados por los jugadores. */
  groundItems: GroundItem[];
  zone: Zone;
  /** Jugador con la marca del cazador; null si nadie tiene eliminaciones. */
  hunterId: PlayerId | null;
  /** Eventos ocurridos en el último tick. */
  events: GameEvent[];
  /**
   * Ganador; null mientras se juega, si hubo empate o si terminó una
   * práctica (en ese caso isDraw es falso).
   */
  winnerId: PlayerId | null;
  isDraw: boolean;
  /** Tabla final; null hasta que la partida termina. */
  results: MatchResults | null;
  /** Contador para generar identificadores únicos de entidades. */
  nextEntityId: number;
}
