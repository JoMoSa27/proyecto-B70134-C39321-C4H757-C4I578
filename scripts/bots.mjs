/*
 * Jugadores de mentira para probar salas llenas sin juntar a 8 personas.
 *
 * Uso: npm run bots -- --code ABCDE --n 3
 * Opcional: --url http://192.168.1.20:3000 (por defecto localhost:3000)
 *
 * Cada bot se une a la sala, y cuando empieza la partida se mueve y
 * dispara al azar. Al final muestra los resultados y si hubo pausas
 * largas entre fotos del servidor.
 */

import { io } from 'socket.io-client';

/** Cada cuánto manda teclas un bot, igual que el juego (30 por segundo). */
const SEND_EVERY_MS = 1000 / 30;

/** Cada cuánto cambia de idea sobre hacia dónde ir. */
const CHANGE_EVERY_MS = 800;

/** Una pausa entre fotos más larga que esto se cuenta como caída. */
const SLOW_GAP_MS = 150;

const options = readOptions(process.argv.slice(2));
const bots = [];
let finished = false;

for (let index = 1; index <= options.count; index += 1) {
  bots.push(startBot(`Bot_${index}`, index === 1));
}

process.on('SIGINT', () => stopAll(0));

/**
 * Lee las opciones de la línea de comandos.
 * @param args Argumentos recibidos.
 * @returns Código de sala, cantidad de bots y dirección del servidor.
 */
function readOptions(args) {
  const value = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? undefined : args[index + 1];
  };
  const code = value('--code');
  const count = Number(value('--n') ?? 1);
  const url = value('--url') ?? 'http://localhost:3000';

  if (!code || !Number.isInteger(count) || count < 1 || count > 7) {
    console.error('Uso: npm run bots -- --code ABCDE --n 3 (de 1 a 7 bots)');
    process.exit(1);
  }
  return { code: code.toUpperCase(), count, url };
}

/**
 * Conecta un bot y lo deja jugando.
 * @param name Nombre del bot.
 * @param watchTicks Si este bot lleva la cuenta de las pausas.
 * @returns La conexión del bot.
 */
function startBot(name, watchTicks) {
  const socket = io(options.url, { transports: ['websocket'] });
  let sender = null;
  let input = randomInput();
  let lastChange = Date.now();
  let lastState = 0;
  let slowGaps = 0;
  let longestGap = 0;

  socket.on('connect', async () => {
    const ack = await socket.timeout(3000).emitWithAck('room:join', { code: options.code, name })
      .catch(() => ({ success: false, error: { message: 'El servidor no respondió' } }));
    console.log(ack.success ? `${name} entró a la sala` : `${name} no pudo entrar: ${ack.error?.message}`);
  });

  socket.on('connect_error', () => {
    console.error(`${name} no se pudo conectar a ${options.url}`);
    stopAll(1);
  });

  socket.on('server:error', (error) => console.error(`${name} recibió un error: ${error.code}`));

  socket.on('game:start', () => {
    if (sender !== null) {
      return;
    }
    console.log(`${name} empezó a jugar`);
    sender = setInterval(() => {
      if (Date.now() - lastChange > CHANGE_EVERY_MS) {
        input = randomInput();
        lastChange = Date.now();
      }
      socket.emit('game:input', input);
      // Cambiar de ranura y soltar son de un solo toque.
      input = { ...input, selectSlot: null, drop: false };
    }, SEND_EVERY_MS);
  });

  socket.on('game:state', () => {
    if (!watchTicks) {
      return;
    }
    const now = Date.now();
    if (lastState > 0) {
      const gap = now - lastState;
      longestGap = Math.max(longestGap, gap);
      slowGaps += gap > SLOW_GAP_MS ? 1 : 0;
    }
    lastState = now;
  });

  socket.on('game:end', ({ results }) => {
    clearInterval(sender);
    sender = null;
    if (!watchTicks || finished) {
      return;
    }
    finished = true;
    console.log('\nPartida terminada');
    console.table(results.rows.map((row) => ({
      puesto: row.placement,
      jugador: row.name,
      eliminaciones: row.eliminations,
      segundos: Math.round(row.survivalTime),
    })));
    console.log(`Pausa más larga entre fotos: ${longestGap} ms, pausas de más de ${SLOW_GAP_MS} ms: ${slowGaps}`);
    stopAll(0);
  });

  return socket;
}

/**
 * Inventa unas teclas al azar.
 * @returns Una entrada válida para el servidor.
 */
function randomInput() {
  const axis = () => Math.floor(Math.random() * 3) - 1;
  return {
    moveX: axis(),
    moveY: axis(),
    aimAngle: null,
    use: Math.random() < 0.4,
    selectSlot: Math.random() < 0.1 ? 'next' : null,
    drop: false,
    reload: Math.random() < 0.05,
  };
}

/**
 * Desconecta a todos los bots y termina.
 * @param exitCode Código de salida.
 */
function stopAll(exitCode) {
  bots.forEach((socket) => socket.disconnect());
  process.exit(exitCode);
}
