# *Battle royale 2D multijugador en línea*

Juego de acción multijugador en línea, en tiempo real, con vista cenital en dos dimensiones. De 2 a 8 jugadores compiten simultáneamente en un mapa cerrado que se reduce por fases. Gana el último superviviente.

**WAR BATTLE.IO**, proyecto del curso CI-0137 de la UCR.

---

## 1. Descripción general

Los jugadores se conectan desde el navegador a una misma partida. Todos aparecen en el mapa con el mismo armamento inicial y deben desplazarse hacia **armerías**: puntos fijos y conocidos del escenario donde reaparecen armas de forma periódica. La zona jugable se contrae en fases sucesivas, forzando el encuentro entre los supervivientes.

El juego parte del género *battle royale* en dos dimensiones, pero introduce modificaciones orientadas a **eliminar el azar como factor de resultado**, que es la característica que más lo distingue de sus referentes (ver reglas 6, 7 y 8).

---

## 2. Reglas del juego

Las reglas se describen con el nivel de precisión necesario para ser implementadas sin ambigüedad. Los valores numéricos indicados son iniciales y quedarán sujetos a ajuste durante el desarrollo.

### Modos de juego

| Modo | Cómo se juega |
|---|---|
| **Práctica** | Un solo jugador en el mapa para probar armas, objetos y la zona. No hay ganador: la práctica termina cuando el jugador cae. |
| **Local** | Dos jugadores en el mismo teclado, con pantalla dividida. Se aplican todas las reglas. |
| **Online** | Desde el inicio se crea una sala («Crear sala») o se entra con su código («Unirse»). La sala de espera muestra en vivo quién está conectado; solo el anfitrión elige el límite (2 a 8) e inicia la partida. |

### Controles

En el modo local juegan dos personas en el mismo teclado; en práctica se usan las teclas del jugador 1. No se usa el ratón: cada jugador apunta hacia donde se mueve.

| Acción | Jugador 1 | Jugador 2 |
|---|---|---|
| Moverse | `W` `A` `S` `D` | Flechas |
| Usar el objeto activo (disparar, curarse, lanzar) | `Espacio` | `Enter` |
| Cambiar de ranura | `Q` | `Shift` derecho |
| Soltar el objeto activo | `E` | `-` |

### Regla 1 — Movimiento continuo

Mientras el jugador mantiene pulsada una tecla de dirección (W, A, S, D para el jugador 1, o las flechas para el jugador 2), su personaje se desplaza en esa dirección a velocidad constante. El servidor recalcula la posición en cada tick de simulación y verifica que el desplazamiento no atraviese obstáculos ni los límites del mapa; si la trayectoria colisiona, el jugador se detiene en el punto de contacto.

**Efecto sobre el estado:** modifica la posición del jugador.

### Regla 2 — Apuntado y disparo

El jugador apunta en la dirección en la que se mueve; al quedarse quieto conserva el último ángulo. Dispara mientras mantiene la tecla de usar con un arma en la ranura activa. El disparo se produce únicamente si el arma tiene munición disponible y si ha transcurrido su intervalo de cadencia desde el disparo anterior. Al dispararse, se genera un **proyectil** con posición inicial en el jugador, dirección hacia donde apunta y velocidad propia del arma. El proyectil avanza en cada tick hasta impactar o agotar su alcance máximo. La escopeta lanza varios proyectiles en abanico y el cuchillo solo alcanza a corta distancia y no usa munición.

Como con el teclado solo hay 8 direcciones, el disparo tiene una **asistencia leve de puntería**: si un rival visible está a menos de unos 14° de donde se apunta y dentro del alcance del arma, el proyectil sale hacia él.

**Efecto sobre el estado:** reduce en 1 la munición del arma, crea una entidad proyectil, reinicia el temporizador de cadencia y actualiza el ángulo de apuntado del jugador.

### Regla 3 — Impacto y eliminación

Cuando un proyectil colisiona con un jugador distinto de quien lo disparó, se resta el daño del arma a la vida del objetivo y el proyectil se elimina. Si un proyectil colisiona con un obstáculo, se elimina sin causar daño. Cuando la vida de un jugador llega a 0 o menos, queda eliminado, deja de ser controlable y pasa a modo espectador; su posición de eliminación se registra para la tabla de resultados.

**Efecto sobre el estado:** modifica la vida del objetivo, destruye la entidad proyectil, y en caso de eliminación cambia el estado del jugador, reduce el contador de supervivientes e incrementa las eliminaciones del atacante.

### Regla 4 — Reducción de la zona segura

Cada 90 segundos, la zona segura entra en una nueva fase: su radio se reduce y su centro se desplaza hacia una nueva posición. Un jugador que se encuentre fuera del radio de la zona segura pierde vida de forma continua, con una intensidad que aumenta en cada fase (2, 4, 7 y 12 puntos de vida por segundo en las fases 1 a 4 respectivamente). El daño de zona puede eliminar a un jugador según la Regla 3.

**Efecto sobre el estado:** modifica el centro, el radio y la fase de la zona; reduce la vida de los jugadores situados fuera de ella.

### Regla 5 — Condición de fin

La partida termina cuando queda un único jugador con vida, que se declara ganador. Si el último par de jugadores es eliminado en el mismo tick de simulación, la partida termina en **empate**. Al finalizar se muestra una tabla de posiciones ordenada de forma inversa al orden de eliminación, indicando para cada participante su puesto, número de eliminaciones y tiempo de supervivencia.

**Efecto sobre el estado:** cambia el estado de la partida a finalizada y genera la tabla de resultados.

---

### Reglas de identidad propia

Las siguientes reglas constituyen la adaptación del equipo respecto al género de origen. Las tres comparten un propósito común: **trasladar el resultado de la partida desde el azar hacia la decisión y la habilidad del jugador.**

### Regla 6 — Armerías fijas *(identidad propia)*

**En el género de origen**, las armas aparecen en posiciones y con tipos aleatorios, de modo que un jugador afortunado puede obtener ventaja decisiva sobre otro sin que medie ninguna decisión.

**En este juego se elimina esa aleatoriedad.** Todos los jugadores comienzan con el mismo arma básica, la pistola. Las demás armas solo pueden obtenerse en **armerías**: 6 posiciones fijas del mapa, idénticas en cada partida, visibles permanentemente en el minimapa e identificadas por el arma concreta que proveen (rifle, escopeta o cuchillo). Un jugador que se sitúa sobre una armería disponible recoge su arma de forma automática. Tras ser recogida, la armería queda inactiva durante 45 segundos, transcurridos los cuales vuelve a estar disponible.

Los botiquines y las granadas se obtienen de la misma forma en 6 **puntos de suministro**, también fijos, que vuelven a estar disponibles 30 segundos después de ser recogidos.

Si el jugador ya tiene el arma de esa armería, solo se le recarga la munición. Si la tiene con la munición completa, no la recoge y la armería sigue disponible para los demás. Si no le queda espacio en el inventario (Regla 9), no recoge nada y recibe un aviso.

**Efecto sobre el estado:** agrega el objeto al inventario del jugador o recarga la munición del arma repetida; marca el punto como inactivo e inicia su temporizador de reaparición.

**Consecuencia de diseño:** el acceso a mejor armamento deja de depender de la suerte y pasa a depender del conocimiento del mapa, de la elección de ruta y de la capacidad de disputar posiciones que todos los jugadores saben valiosas.

### Regla 7 — Marca del cazador *(identidad propia)*

El jugador que acumule más eliminaciones en la partida recibe la **marca del cazador**: su posición se muestra de forma permanente en el minimapa de todos los demás jugadores. La marca se reasigna automáticamente en cuanto otro jugador iguale o supere ese número de eliminaciones, y no se aplica mientras ningún jugador haya conseguido eliminaciones.

**Efecto sobre el estado:** asigna el identificador del jugador marcado en el estado de la partida, lo que modifica la información de posiciones transmitida al resto de clientes.

**Consecuencia de diseño:** introduce un mecanismo de equilibrio basado en el mérito y no en la compensación aleatoria. Genera además una decisión estratégica real: eliminar rivales otorga ventaja material pero incrementa la exposición, de modo que el jugador debe valorar cuándo conviene combatir y cuándo evitar el enfrentamiento.

### Regla 8 — Zona anunciada *(identidad propia)*

El centro y el radio de la **siguiente** fase de la zona se muestran en el minimapa 20 segundos antes de que la contracción comience.

**Efecto sobre el estado:** expone en el estado de partida el centro y radio de la fase siguiente durante la ventana de anuncio.

**Consecuencia de diseño:** el reposicionamiento deja de ser una reacción a un suceso imprevisto y se convierte en una decisión anticipada. Los jugadores pueden optar por desplazarse pronto en busca de posición ventajosa, o permanecer para disputar una armería asumiendo el riesgo. Se elimina el componente de sorpresa que en el género de origen puede eliminar a un jugador por causas ajenas a su desempeño.

---

### Reglas de inventario

### Regla 9: Inventario y consumibles

Cada jugador tiene 4 ranuras libres: cualquier objeto puede ir en cualquier ranura. Las armas y el botiquín ocupan una ranura cada uno; las granadas del mismo tipo se acumulan hasta 2 por ranura. La tecla de cambiar de ranura pasa a la siguiente ranura ocupada, y la tecla de usar actúa según lo que haya en la ranura activa:

- **Arma:** dispara (Regla 2).
- **Botiquín:** recupera 40 puntos de vida, sin pasar de 100, y deja al jugador ocupado 2 segundos. No se gasta si la vida ya está completa.
- **Granada:** se lanza hacia donde apunta el jugador. La explosiva daña más cuanto más cerca del centro; la de humo crea una nube que oculta a quien está dentro durante 8 segundos.

La munición no se recarga con una tecla. Cada arma trae una cantidad fija al recogerla (pistola 9, rifle 30, escopeta 6); cuando se acaba, solo se rellena recogiendo esa misma arma otra vez, en una armería o del piso.

El jugador puede soltar el objeto de la ranura activa. El objeto queda en el piso con su munición o su cantidad, y cualquier otro jugador lo puede recoger al pasar encima. Quien lo soltó no lo vuelve a recoger hasta alejarse de él.

**Efecto sobre el estado:** modifica el inventario y la ranura activa del jugador, y agrega o quita objetos del piso.

---

## 3. Justificación de complejidad

### 3.1 Mecánica de progreso: tiempo real

El juego funciona **en tiempo real**: todos los jugadores actúan a la vez y de forma continua, sin turnos.

El servidor tiene la autoridad sobre el estado. Corre un bucle de **30 ticks por segundo** en el que toma la última entrada de cada jugador, mueve jugadores y proyectiles, resuelve impactos, aplica el daño de la zona y revisa si terminó la partida. Al final de cada tick manda una foto del estado a todos los jugadores de la sala, o sea **30 fotos por segundo**.

El cliente solo manda intenciones, una vez por tick: hacia dónde moverse, usar, cambiar de ranura, soltar y recargar. Nunca manda posición, vida ni daño, y el servidor valida cada entrada antes de usarla. El cliente dibuja la última foto que recibió, sin predecir el movimiento. En la red local la latencia es baja y el control responde bien.

Si un jugador pierde la conexión, su lugar se conserva. Al volver con su token recupera la partida en el mismo punto, con la misma vida e inventario.

### 3.2 Estado que debe sincronizarse

| Ámbito | Información | Frecuencia de cambio |
|---|---|---|
| **Por jugador** | Identificador, nombre, posición (x, y), ángulo de apuntado, vida, inventario de 4 ranuras con munición, recarga en curso, estado (vivo / eliminado), eliminaciones, conexión | Cada tick |
| **Proyectiles y granadas** | Posición, dirección, alcance, daño y dueño; nubes de humo activas | Cada tick |
| **Armerías y suministros** | Posición (fija), objeto que dan, disponibilidad, tiempo para reaparecer | Al ser recogidos |
| **Objetos en el suelo** | Posición, objeto y munición, quién lo soltó | Al soltar o recoger |
| **Zona** | Centro y radio actuales, fase, tiempo de la fase, y la zona siguiente durante el anuncio | Por fase y cada tick |
| **Partida** | Estado (espera / en curso / terminada), portador de la marca del cazador, cronómetro, eventos del tick y tabla de resultados | Según evento |

El servidor manda el estado completo de la sala en cada foto, menos el mapa. El mapa no cambia, así que viaja una sola vez al iniciar la partida. Con un máximo de 8 jugadores por sala, cada foto es pequeña para una red local.

Una limitación conocida: como cada cliente recibe las posiciones de todos, alguien que revise el tráfico del navegador podría ver a un rival que está dentro del humo. El humo lo esconde solo en el dibujo.

### 3.3 Jugadores simultáneos

**De 2 a 8 jugadores** en una misma sala. El anfitrión elige el límite.

El juego funciona desde 2 jugadores. Con menos de 4, cada fase de la zona dura 45 segundos en vez de 90, para que la partida no se alargue. Una partida de 8 se probó con jugadores simulados (`npm run bots`).

### 3.4 Cumplimiento del criterio de mérito sobre azar

El juego contiene un único elemento de aleatoriedad: **la posición inicial de aparición de los jugadores**. Todo lo demás es determinista.

- Las armas están en posiciones fijas y conocidas por todos (Regla 6).
- El armamento inicial es idéntico para todos los participantes (Regla 6).
- La contracción de la zona se anuncia con antelación y sus centros son siempre los mismos (Regla 8).
- No existe aleatoriedad en el daño, la dispersión ni la resolución de impactos: el proyectil es una entidad simulada cuya trayectoria depende exclusivamente de la puntería del jugador.

El resultado depende por tanto de la puntería, la elección de ruta, el conocimiento del mapa, la gestión del posicionamiento frente a la zona y la decisión sobre cuándo combatir o evitar el combate.

---

## 4. Equipo y roles

| Integrante | Rol | Responsabilidad principal |
|---|---|---|
| Alejandro Quesada | Servidor | Servidor, protocolo de mensajes, sincronización de estado, y manejo de salas y reconexión. |
| Josué Morera | Cliente | Lógica del juego del lado del cliente, modelo de estado e interacción en el tablero. |
| Jean Aguilar | Diseño | Wireframes e identidad visual, documentación (`design.md`, `README.md`), y verificación de que las reglas funcionen y de que nada se rompa entre entregas. |
| Adrián Rodríguez | Frontend | Estructura semántica del HTML, diseño responsive y cumplimiento de validadores y linters. Lidera las entregas de HTML y CSS. |
| Jordan Obando Brenes | Frontend | Maquetación de la pantalla de resultados. |

## 5. Tecnologías

- **Lenguaje:** TypeScript en el cliente y en el servidor.
- **Servidor:** Node.js con Express y Socket.IO.
- **Cliente:** Canvas 2D en el navegador, armado con Vite.
- **Lógica compartida:** el motor del juego (`docs/src/core`) es el mismo en el cliente y en el servidor.
- **Calidad:** pruebas con `node:test`, ESLint y Stylelint.
- **Integración:** Git, GitHub y GitHub Actions, que publica el sitio en GitHub Pages.

---

## 6. Estado del proyecto

El juego se puede jugar en tres modos:

- **Práctica:** un jugador solo para probar las armas, los objetos y la zona.
- **Local:** dos jugadores en el mismo teclado, con la pantalla dividida.
- **En línea:** de 2 a 8 jugadores en salas con código. El servidor lleva la
  partida, y los jugadores pueden reconectarse si se les cae la conexión.

Los modos Práctica y Local funcionan en el sitio publicado. El modo en línea
necesita el servidor corriendo (ver la sección 9).

---

## 7. Originalidad

El proyecto parte del género *battle royale* en dos dimensiones e introduce las adaptaciones descritas en las reglas 6, 7 y 8. Todo el arte, mapa, armas, interfaz y nomenclatura son originales. No se reutilizará código fuente de implementaciones existentes del género.

---

## 8. Sitio publicado

A partir de la Entrega 2, cada entrega se revisa sobre la versión publicada en GitHub Pages.

- **URL:** https://jomosa27.github.io/proyecto-B70134-C39321-C4H757-C4I578/

Ver [`CONTRIBUTING.md`](./CONTRIBUTING.md) para las convenciones de maquetado de esta entrega.

---

## 9. Cómo correr el juego en línea

### Instalación

Se necesita Node.js 22.18 o más nuevo. En la carpeta del proyecto:

```bash
npm install
```

### Levantar el servidor

```bash
npm run server
```

El servidor queda en el puerto 3000. Cada jugador abre una ventana en
http://localhost:3000, crea una sala o se une con su código.

Al arrancar, el servidor muestra las direcciones para entrar, por ejemplo:

```text
Servidor listo.
En esta computadora: http://localhost:3000
Desde otra computadora de la red: http://192.168.1.20:3000
```

Las otras computadoras de la misma red usan la segunda dirección.

### Varias ventanas en la misma computadora

Cada pestaña o ventana es un jugador distinto. Para probar solo, abra dos
ventanas en http://localhost:3000, cree la sala en una y únase con el
código desde la otra.

### Jugadores de prueba (bots)

Con el servidor corriendo y una sala creada:

```bash
npm run bots -- --code ABCDE --n 7
```

Se unen 7 bots que se mueven y disparan al azar. Sirve para probar una
sala de 8 sin juntar a 8 personas. Para otra computadora se agrega
`--url http://IP:3000`. Al terminar la partida muestra los resultados y si
hubo pausas largas entre fotos del servidor.

### Pruebas

```bash
npm test
```

Corre las pruebas del motor y las del servidor. Las del servidor lo
levantan solas en un puerto libre, así que no hace falta tenerlo abierto.

Antes de un PR conviene correr todo junto:

```bash
npm run check
```
