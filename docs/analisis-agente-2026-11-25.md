# Análisis de Opengravity — 25/11/2026

Análisis independiente del agente y de su envoltorio de producto: qué hay,
cómo está construido, qué está bien, qué riesgos tiene y qué haría primero.
No cambia código. Todo lo que se afirma sale de leer el árbol actual
(`main` en `6f43334`) o de ejecutarlo; lo que no se pudo comprobar se dice.

---

## Veredicto

**No es un prototipo.** Es un producto real con una arquitectura deliberada,
una suite de 601 casos que pasa entera y un empaquetado verificado. El riesgo
principal no es «que no funcione»: es la **superficie de seguridad del agente**
(ejecuta comandos y escribe ficheros sin aprobación por defecto, con un guardián
basado en regex que se puede esquivar) y la **deuda del proceso principal**
(7 628 líneas, 134 canales IPC, sin una sola prueba) justo en la zona que
gobierna todo lo demás.

| Dimensión | Nota | Comentario breve |
|---|---|---|
| Arquitectura | 8/10 | Capas claras y contrato de proveedor bien pensado. |
| Motor del agente | 8/10 | Lotes serie/paralelo, monitor de estancamiento, compactación. |
| Proveedores | 7/10 | 22 entradas, pero la abstracción filtra detalles por familia. |
| Seguridad | 4/10 | Aislamiento del renderer correcto; política de ejecución demasiado laxa. |
| Persistencia | 6/10 | Índice JSONL robusto; memoria y trayectoria con agujeros. |
| Pruebas | 6/10 | 601 casos verdes, pero la app real y la UI no están cubiertas. |
| Entrega | 7/10 | Paquete==disco verificado; no verifica fuente==dist ni incluye la licencia. |
| Documentación | 9/10 | Honesta y con vocabulario observado/inferido/desconocido. Es lo mejor del repo. |

---

## 1. Método y alcance

- **Ejecutado**: `npm test` el 2026-11-25 → **601 casos, 601 pasan, 0 fallan,
  0 saltados, 55 suites, 157,8 s**; `pretest` compila antes, así que el `dist`
  probado es el de hoy. Inspección del `app.asar` empaquetado (1 322 entradas).
- **Leído**: núcleo del agente, proveedores, MCP, persistencia, seguridad,
  proceso principal, renderer, pruebas, scripts de entrega y documentación.
- **No ejecutado**: la app con interfaz, llamadas reales a proveedores, macOS ni
  Linux. No hay Antigravity en esta sesión, así que **no he comparado la paridad
  en vivo**: lo que digo de paridad sale de vuestros documentos y del código.

---

## 2. Qué es y cómo está construido

Cuatro piezas, y la frontera entre ellas está bien elegida:

```
renderer/ (UI, 24 ficheros de código) ──IPC (134 canales)──▶ electron/main.cjs (7 628 líneas)
     ▲                                                   │ import() dinámico
     └──────── eventos chat:event ◀──────────────────────┤
                                                         ▼
                                          dist/ = src/ compilado (10 072 líneas TS)
                                          loop · providers · tools · mcp · persistence · cli
```

| Pieza | Tamaño | Papel |
|---|---|---|
| `electron/main.cjs` | 7 628 líneas, 134 `ipcMain.handle` | Orquesta: ventana, IPC, permisos, git, LSP, SSH, subagentes, actualizador |
| `src/` (TypeScript) | 38 ficheros, 10 072 líneas | Motor puro: bucle, proveedores, herramientas, MCP, sesiones, CLI |
| `renderer/` | `app.js` 8 582 + `settings.js` 2 531 + CSS 8 426 | Interfaz (más Monaco/xterm/KaTeX vendorizados) |
| `test/` | 80 ficheros, 8 163 líneas | `node:test`, sin dependencias nuevas |

Decisiones que merecen reconocimiento:

- **Un contrato de proveedor** (`src/providers/types.ts`): `streamGenerate`
  devuelve un `AsyncIterable<Chunk>` y todo lo demás ignora quién está detrás.
  Añadir un proveedor es una entrada en el catálogo, no un adaptador nuevo.
- **Sin duplicar el núcleo**: `src/agent/contexto.ts` y `pensamiento.ts` son
  *shims* tipados sobre `electron/*.cjs`, para que app y CLI usen la misma
  fórmula. Es la decisión correcta para un repo mixto CJS/TS.
- **Cero coste recurrente**: sin telemetría, sin backend propio; el único gasto
  es la API del usuario. La promesa del `AGENTS.md` se cumple.

---

## 3. Lo que está bien (con evidencia)

1. **El bucle está pensado, no improvisado.** Los lotes de herramientas ponen
   en paralelo las lecturas consecutivas y serializan escrituras/comandos
   (`src/agent/loop.ts:511-536`), conservando el orden de los resultados para no
   romper el emparejamiento `tool_call`↔`tool_result`.
2. **Monitor de estancamiento real.** Huella de evidencia + huella semántica del
   razonamiento con similitud de conjuntos (`loop.ts:581-640`, `730-756`). Nació
   de un fallo medido (25 pasos repitiendo la misma conclusión), no de una idea.
3. **Streaming robusto en los bordes.** `readSSE` maneja CRLF, líneas `data:`
   partidas, cola sin terminador y cancela el cuerpo al ver `[DONE]`
   (`src/providers/http.ts:22-87`), con prueba que lo fija.
4. **Persistencia JSONL seria:** escritura atómica con temporal+rename, cola que
   serializa mutaciones, validación de id contra traversal, reconstrucción del
   índice y reparación de parejas herramienta (`src/persistence/jsonl-store.ts`).
5. **Aislamiento del renderer correcto:** `contextIsolation`, `sandbox: true`,
   `nodeIntegration: false` (`electron/main.cjs:3111-3118`), CSP con
   `script-src 'self'` y sin scripts inline (`renderer/index.html:5-8`),
   navegación limitada a `app://local/` y `will-attach-webview` endurecido.
6. **Red saliente con pin de IP** y bloqueo de rangos privados
   (`electron/red-segura.cjs`), que evita el DNS rebinding clásico.
7. **Documentación honesta.** `docs/estado.md` marca qué está medido, qué es
   decisión y qué no se ha probado. Ese hábito es más valioso que el código.

---

## 4. Hallazgos, por gravedad

> Convención: **[observado]** = visto en código ejecutable o en la suite;
> **[inferido]** = cadena plausible que no he ejecutado de punta a punta.

### P0 — Ejecución de comandos sin fricción y guardián evitable

Tres piezas observadas, y la cadena que las une:

1. El preset por defecto es **Turbo** (`renderer/settings.js:30`,
   `electron/main.cjs:5279`). En Turbo no se pide aprobación para escribir ni
   para ejecutar: solo se registra un snapshot para el «deshacer»
   (`main.cjs:929-951`).
2. El guardián estático inspecciona una lista cerrada de claves de argumentos
   (`electron/guardian.cjs:143-177`) que **no incluye** `cmd` ni `CommandLine`.
   Pero `run_command` acepta ambos alias (`electron/tools-extra.cjs:1794`). Un
   modelo que emita `{"cmd":"..."}` deja el texto inspeccionado vacío y la
   severidad en 0.
3. `AGENTS.md` y `.agents/rules/*.md` entran **como instrucciones del sistema**
   (`electron/main.cjs:7115-7136`, `electron/rules.cjs:62-88`). Clonar un repo
   hostil es, por tanto, inyectar instrucciones en el prompt.

**Cadena [inferida]**: repo hostil → regla inyectada → el modelo llama a
`run_command` con alias → guardián no ve nada → el comando se ejecuta sin
diálogo, con los permisos del usuario. No hace falta un fallo exótico: hace
falta un repo y un modelo que obedezca.

**Arreglo**: normalizar argumentos al esquema canónico **antes** del guardián
(validación con `ajv`, que ya es dependencia) y rechazar alias no declarados;
tratar las reglas de repo como contenido no confiable (delimitado y con
advertencia explícita); y que el preset por defecto pida revisión para comandos,
aunque Turbo siga disponible para quien lo elija.

### P0 — Las reglas de permisos del CLI se pueden encadenar

`command(git)` autoriza el **primer token** (`src/cli/permissions.ts:112-118`),
así que `git status && rm -rf ./src` pasa el filtro. No es teoría: la propia
suite lo consolida (`test/cli-permissions.test.mjs:28`). `env A=1 rm ...` también
esquiva el envoltorio transparente (`permissions.ts:120-123`).

**Arreglo**: comparar el árbol de tokens completo y rechazar `;`, `&&`, `||`,
`|`, redirecciones, `sh -c` y `cmd /c` salvo coincidencia explícita. Un test que
hoy afirma el comportamiento inseguro debe invertirse.

### P1 — Parar no para: se pierde el turno y sobreviven los subagentes

- En `chat:send`, el historial se asigna y se guarda **solo en el camino feliz**
  (`main.cjs:7290-7301`); el `catch` de aborto únicamente emite `aborted`
  (`7354-7361`). El prompt del usuario queda pintado en la UI pero no existe ni
  en memoria ni en disco: al reabrir, ese turno no está.
- `state.messages` recibe el historial ya compactado, pero a disco va
  `result.appended` completo (`7290` frente a `7297`): **memoria y disco
  divergen** y recargar resucita contenido que el modelo ya había perdido.
- `chat:abort` no cancela los subagentes en segundo plano; al terminar pueden
  emitir `task:wake` y abrir un turno nuevo después de un Stop
  (`main.cjs:4918-4942`, `4960-4975`).
- Un corte a mitad de stream se reintenta en el bucle y en HTTP (hasta ~6 POST
  de la misma generación), lo que puede **facturar dos veces** [inferido].

**Arreglo**: persistir la entrada del usuario antes de llamar al modelo; guardar
el parcial en `catch`/`finally` marcándolo como incompleto; matar subagentes y
tareas de shell en `chat:abort`; no despertar sesiones abortadas.

### P1 — El presupuesto de contexto no garantiza que quepa

- `fitContext` recorta contenido pero **nunca borra mensajes ni comprueba el
  total final** (`loop.ts:969-1031`): puede devolver el historial aún por encima
  del presupuesto y el proveedor rechaza el turno entero.
- Los `thinkingBlocks` se cuentan pero **no se recortan nunca** (`950-957`,
  `1011-1027`): un bloque grande es inmune al recorte.
- Se asume **4 caracteres por token** fijo, y 128 000 tokens genéricos para
  cualquier endpoint OpenAI-compatible sin metadatos (`electron/contexto.cjs:32`,
  `72`). Con código denso o CJK se subestima el consumo.
- Hay **dos fórmulas**: la real (`loop.ts:804-806`, 85 %) y
  `presupuestoDeContexto` (`electron/contexto.cjs:137-140`, 75 %), que **solo
  usan los tests**. `test/contexto.test.mjs:62-72` fija código muerto: da verde
  sobre una fórmula que el producto no ejecuta.

**Arreglo**: una sola fuente de presupuesto, estimación por tokenizador
aproximado, recorte de bloques de pensamiento y fallo explícito (no silencioso)
si tras compactar no cabe.

### P1 — Fronteras de confianza con huecos concretos

- **`mcp:probe` valida `command`/`args` contra lo guardado, pero no `env`**
  (`main.cjs:1608-1629`): un renderer comprometido puede lanzar un plugin ya
  guardado con `NODE_OPTIONS=--require ...`. Encadenado con `prefs:set`
  (`main.cjs:3739-3764`), que guarda cualquier cosa, es ejecución de código.
- **Ningún handler valida el marco remitente**: 134 `ipcMain.handle` y ni una
  comprobación de `senderFrame`/URL (solo `event.sender.isDestroyed()`). La CSP
  y el escapado de Markdown reducen el riesgo de XSS, pero no hay defensa en
  profundidad.
- `webviewTag: true` sin validar el `src` (`main.cjs:3117`): con un XSS, un
  `<webview>` con `file:///` puede leer disco y exfiltrar.
- El sandbox de procesos **no aísla**: Job Object solo con límites de recursos
  (`electron/sandbox-run.cs:201-229`), sin token restringido ni filtro de
  ficheros/red; el respaldo PowerShell asigna el job después de crear el proceso
  (`sandbox-win.ps1:128-139`). Llamarlo «sandbox» en la UI promete más de lo que
  hay.
- `decrypt-keys.cjs` imprime las claves en claro por stdout
  (`electron/decrypt-keys.cjs:26-37`): cualquier `run_command` puede invocarlo.

**Arreglo**: `env` solo desde `prefs` y con lista blanca de claves; validar
`senderFrame` contra `app://local/`; `webviewTag: false` (o `src` http/https
únicamente); eliminar el helper de descifrado o exigir gesto de usuario; y
describir el sandbox como «límites de recursos», no como aislamiento.

### P1 — Persistencia: dos almacenes que pierden datos en silencio

- `AlmacenDeMemoria.cargar()` se traga el error de parseo y deja `[]`
  (`electron/memory.cjs:107-118`); el siguiente `add()` sobrescribe el fichero
  (`120-127`). Un JSON corrupto = **pérdida total de la memoria**, sin copia
  `.corrupt`.
- La trayectoria escribe con `writeFile` directo (`electron/trajectory.cjs:167`)
  y guarda el **contenido íntegro de los ficheros sin redactar**
  (`trajectory.cjs:288`). Un corte deja JSON truncado y el `asegurar()` lo
  convierte en trayectoria vacía; «deshacer» se rompe en silencio.
- Las imágenes base64 se persisten en el JSONL (`main.cjs:508-515`) y el
  `index.json` completo se reescribe en cada `append`: sin tope por sesión ni
  rotación.
- El turno abortado no se guarda (ver P1 anterior).

**Arreglo**: temporal+rename y copia `.corrupt-<ts>` en memoria; escritura
atómica y redacción (o exclusión) en snapshots de trayectoria; tope y rotación
de sesión.

### P1 — El agente dice ser otro producto

El prompt de sistema empieza literalmente: *«You are Antigravity, a powerful
agentic AI assistant designed by the Google Deepmind team»*
(`electron/main.cjs:562-566`). En un producto llamado Opengravity y presentado
como open source, eso es a la vez un **fallo de identidad** (si el usuario
pregunta quién es, el agente miente) y un **riesgo de marca/legal** por
atribución ajena. Choca con la propia política de excluir logos y material de
terceros.

**Arreglo**: reescribir la identidad como Opengravity manteniendo el bloque
conductual. Es un cambio de una línea que no afecta a la paridad funcional.

### P2 — El proceso principal es el punto ciego

- **7 628 líneas y 134 handlers en un fichero**, con funciones de más de 2 000
  líneas (`chat:send` va de 5066 a 7401). 43 `catch` vacíos (muchos solo con un
  comentario) y 18 `.catch(() => {})`.
- **Sin `requestSingleInstanceLock`** (0 apariciones): dos instancias comparten
  prefs, sesiones y terminales.
- **Sin `uncaughtException`/`unhandledRejection`/`render-process-gone`**: una
  caída del renderer no se detecta ni se recupera.
- `updater.configurar()` se llama dentro de `createWindow` (`main.cjs:3156`):
  recrear la ventana duplica intervalos y listeners.
- **Ninguna prueba importa `main.cjs`**: casi la mitad de `electron/` (main, preload,
  indexer, updater, diff, sshfs…) no tiene cobertura directa. Lo dice el propio
  README («covers the agent engine, not the interface»), pero es la deuda que
  más regresiones esconde, y la zona donde vive la seguridad.

### P2 — Pruebas: cantidad alta, algunas tautológicas, UI a cero

La cifra de 601 es correcta (Node cuenta subtests; hay 557 `test()` de nivel
superior y 55 `describe`). El problema no es el número:

| Fichero | Por qué no demuestra lo que parece |
|---|---|
| `test/smoke.test.mjs:14` | `raiz.endsWith('Nueva carpeta (7)') \|\| raiz.length > 0` es siempre cierto; además filtra el nombre de carpeta del desarrollador. |
| `test/antigravity-parity.test.mjs:19-38` | Recorre un array de literales y comprueba `typeof x === 'string'`; no importa ningún esquema. |
| `test/streaming-separacion.test.mjs:5-26` | Reimplementa la lógica dentro del test y la contrasta consigo misma; `renderer/app.js:3474-3481` puede romperse y sigue verde. |
| `test/scheduler.test.mjs:13-22,52-55` | Igual: `reprogramar`/`debeCancelarse` son copias locales de `main.cjs`. |
| `test/cierre-limpio.test.mjs` | Solo comprueba que `matarTarea(null)` devuelve una promesa; el «hijo de 10 minutos muerto en 86 ms» que cita `docs/estado.md` no existe en la suite. |
| `test/contexto.test.mjs:62-72` | Fija `presupuestoDeContexto`, que el producto no llama. |

Además: **ninguna prueba aborta un turno del bucle a mitad** (los
`AbortController` de la suite son del registro de subagentes),
`renderer/app.js` (8 582 líneas) y `settings.js` (2 531) sin pruebas, y CI solo
Windows (`.github/workflows/verify.yml:10`). `test/protocol-path.test.mjs` usa
escapes `%5C` que en POSIX no escapan, y dos pruebas dependen de DNS público
(`nip.io`).

### P2 — La entrega acredita menos de lo que parece

`npm run verify:release` compara el **paquete contra el disco** (232 ficheros
byte a byte), pero **no compila ni compara `dist/` con `src/`**: si editas
`src/` y no ejecutas `tsc`, sigue diciendo que el asar lleva «el código de hoy».
Ignora los `asarUnpack` (`scripts/verificar-entrega.mjs:74`), trata la falta de
firma como **aviso** y el veredicto sigue siendo «entregable».

Y una cosa pequeña pero objetiva: **el `app.asar` no lleva `LICENSE`**.
`build.files` incluye `electron/`, `dist/`, `renderer/`, `assets/` y
`package.json`, pero no la licencia; la inspección del asar confirma que no hay
`\LICENSE` en la raíz. El MIT exige incluir el aviso de copyright en las copias
distribuidas. Se arregla añadiendo `"LICENSE"` a `build.files`.

### P2 — Duplicación y deriva entre CLI y app

`src/cli/subagents.ts` y el bloque de subagentes de `main.cjs` son dos
implementaciones (presupuesto, anidamiento y fusión solo en la app); las
herramientas de fichero existen dos veces (`src/tools/fs.ts` frente a
`electron/tools-extra.cjs`); hay **tres políticas de reintento** distintas
(`loop.ts:29-37`, `main.cjs:6101-6106`, `cli/subagents.ts:22-27`). El
conocimiento de nombres de herramienta está repartido en cinco listas
(`SERIAL_TOOLS`, `TIMEOUTS_LARGOS`, `HERRAMIENTAS_DE_LECTURA`, `guardTool`,
permisos): añadir una herramienta y olvidarla en una falla en silencio.

También hay un desajuste medible: el presupuesto de fusión de subagentes es
180 s por defecto (`main.cjs:6538`) y el timeout de `invoke_subagent` es 120 s
porque no está en `TIMEOUTS_LARGOS` (`loop.ts:411-426`). El camino bloqueante de
nietos muere antes de que el presupuesto se agote.

### P2 — Higiene del repositorio

Ocho rutas sin seguimiento en la raíz (`capture/`, `transcript.json`, `feed.json`,
`craft.json`, `usage.json`, `index.html`, `inbox/`, `investigation.cany/`, más
`build-activity.log`, que al menos cae en `*.log`) son artefactos de la sesión de
construcción; algunas contienen transcripciones del propio desarrollo. No están
en `.gitignore` y no deben publicarse. No he encontrado claves en ellos, pero es
cuestión de tiempo.

---

## 5. Paridad con Antigravity: qué se puede afirmar y qué no

Vuestros documentos son inusualmente honrados: listan lo que falta (voice mode,
etiqueta de proyecto, subtrayectorias persistidas, inspección de red/DOM del
navegador) y distinguen lo medido de lo inferido. La paridad **medida** (hoja
1175×817, composer 768×118, ajustes 1024×720…) no la puedo reproducir aquí sin
Antigravity, y no la doy por buena ni por mala.

Lo que sí se puede afirmar:

- La arquitectura (UI Electron + motor separado) es la misma familia que la del
  original, y la decisión de hacer el motor legible es una ventaja real.
- **Falta la prueba que cierra la promesa**: correr la misma tarea con el mismo
  modelo en los dos y comparar pasos, tokens y latencia. Sin eso, «misma
  eficiencia» es una hipótesis, como ya admite `docs/orquestacion.md`.
- El prompt que dice ser Antigravity contradice el objetivo de producto: la
  paridad debe ser de comportamiento, no de identidad.

---

## 6. Plan recomendado

**Ahora (días) — seguridad y pérdida de datos**

1. Normalizar argumentos al esquema canónico antes del guardián y rechazar
   alias (`cmd`, `CommandLine`, `Path`…) no declarados. Validar con `ajv`.
2. Cambiar el preset por defecto a «Request Review» para comandos, o exigir
   confirmación explícita la primera vez que se activa Turbo.
3. Arreglar `coincideComando`/`prefijoDeTokens` y **cambiar el test** que hoy
   bendice `git status && …`.
4. Persistir el turno parcial y la entrada del usuario; matar subagentes en
   `chat:abort`; no emitir `task:wake` tras un Stop.
5. `env` de `mcp:probe` solo desde `prefs` con lista blanca; validar
   `senderFrame`; `webviewTag: false`.
6. Reescribir la línea de identidad del prompt.

**Esta semana — contexto y entrega**

7. Unificar el presupuesto de contexto, recortar `thinkingBlocks` y fallar con
   mensaje claro si no cabe; borrar o conectar `presupuestoDeContexto`.
8. `verify:release`: que compile y compare `dist` con `src`, revise
   `app.asar.unpacked` y falle si falta firma o `LICENSE`.
9. Añadir `LICENSE` a `build.files`.
10. Copia `.corrupt` + escritura atómica en memoria; escritura atómica en
    trayectoria.

**Este mes — deuda estructural**

11. Partir `main.cjs` en `app-lifecycle`, `ipc`, `chat-turn`, `subagents`,
    `security`; añadir un test de contrato `preload`↔`main` (134 canales) y un
    smoke real con Electron.
12. Extraer la lógica de streaming y de `cancelOn` a módulos importables y
    probarlas ahí; sustituir los tests tautológicos; añadir pruebas de aborto.
13. Job Linux en CI (arreglando `protocol-path` y quitando `nip.io`).
14. Benchmark Antigravity vs Opengravity con la misma tarea y modelo.
15. Limpiar la raíz y ampliar `.gitignore`.

---

## 7. Límites de este análisis

- No he ejecutado la interfaz ni una conversación real con un proveedor: los
  hallazgos de comportamiento (reintentos, facturación doble, `stream_reset`)
  son de lectura de código.
- No he reproducido la cadena de ejecución de P0: sus tres componentes están
  verificados por separado; la cadena completa es inferencia.
- No he comparado con Antigravity en vivo ni he probado macOS/Linux.
- Las cifras de líneas incluyen líneas en blanco; las de pruebas son las que
  reporta `node --test` (incluye subtests).

---

## 8. Estado tras la primera tanda de correcciones (misma fecha)

Se aplicó el plan, salvo las decisiones que exigen un producto o una máquina que
no hay aquí. La suite pasó de **601 a 620 casos**, todos en verde
(2026-11-25, 157,9 s).

| Hallazgo | Cambio aplicado | Verificación |
|---|---|---|
| P0 guardián evitable por alias | `electron/guardian.cjs` inspecciona **todos** los valores de cadena de los argumentos (tope 200 000 caracteres), no una lista de claves. `electron/hooks.cjs` normaliza `cmd`/`CommandLine` → `command` antes de permisos, snapshot y ejecución. | 4 casos nuevos en `guardian.test.mjs`, incluido el flujo real `conHooks(conMonitorDeSeguridad(...))` con `{cmd:'rm -rf /'}` → bloqueado; y 1 en `hooks.test.mjs` que comprueba que el alias no sobrevive. |
| P0 permisos CLI encadenables | `src/cli/permissions.ts`: una regla de prefijo ya no cubre `;`, `&&`, `\|\|`, `\|`, redirecciones, `$(…)`, backticks, `cmd /c`, `sh -c`… Tampoco cruza `env`, `timeout` ni `nice`: se desenvuelven las asignaciones y opciones, y un `deny` con `regex:` ve el comando de dentro. | Se invirtió el test que bendecía `git status && …`; 2 casos nuevos con cadenas, tuberías, redirecciones y `env A=1 B=2 rm`. |
| P1 `mcp:probe` aceptaba `env` del renderer | Nuevo `electron/plugin-env.cjs`: el entorno sale del plugin **guardado** y descarta claves que cargan código o cambian binarios (`NODE_OPTIONS`, `NODE_PATH`, `PATH`, `LD_PRELOAD`, `PYTHONPATH`…). La app pasa además ese entorno al arrancar los plugins, que antes se ignoraba. | 3 casos nuevos en `plugin-env.test.mjs`. El camino IPC no tiene prueba de integración (requiere Electron). |
| P1 el turno abortado se perdía | En `chat:send`, la entrada del usuario se conserva en memoria y en disco al abortar; `chat:abort` mata los subagentes del turno y el `finally` ya no emite `task:wake` tras un Stop. | Comprobado por lectura y `node --check`. **No hay prueba automática**: `main.cjs` no es importable sin Electron. |
| P0 regresión de `0.3.0`: las sesiones no se guardaban | El commit `6f43334` («prepare 0.3.0») empezó a envolver ocho escrituras del almacén en `enColaTienda(...)`, pero **la función no existía**. Cada llamada lanzaba `ReferenceError` y los `catch` de «best-effort» la silenciaban: no se creaba sesión (`state.sessionId` quedaba en `null`), no se guardaba el historial, ni se renombraba, borraba o vinculaba a proyecto. Se añadió `electron/session-queue.cjs` (cola FIFO probada) y se definió `enColaTienda` en `main.cjs`. | 3 casos nuevos en `session-queue.test.mjs` (orden, fallo aislado, tareas síncronas). El defecto se localizó leyendo el diff de `6f43334` y verificando que el identificador no tenía definición en todo el árbol. |
| P1 identidad ajena en el prompt | «You are Antigravity… Google Deepmind» → «You are Opengravity… open-source desktop IDE». | Cambio de texto; no afecta a la suite. |
| P1 streaming vacío silencioso | `src/providers/http.ts`: `garantizarStream()` rechaza un 200 con `application/json` o `text/html` cuando se esperaba SSE/NDJSON, en vez de leer cero eventos y guardar un turno vacío. Aplicado a OpenAI, Anthropic, Gemini y Ollama. | 3 casos nuevos en `providers-http.test.mjs`; se acepta `text/plain` para no romper pasarelas que sirven SSE así. |
| P1 pérdida de memoria y trayectoria | `electron/memory.cjs`: un JSON corrupto se copia a `.corrupt-<fecha>` antes de arrancar vacío, y `guardar()` usa temporal+rename. `electron/trajectory.cjs`: volcado atómico. | 3 casos nuevos en `memory-store.test.mjs` (corrupto, atómico, inexistente). El volcado de trayectoria no tiene prueba propia de corte. |
| P1 presupuesto de contexto divergente | El bucle usa la **única** fórmula de `electron/contexto.cjs` (75 % menos overhead); `fitContext` recorta también los `thinkingBlocks` y tiene una pasada final que rebaja argumentos y contenido sin romper el emparejamiento `tool_call`/`tool_result`. | Los tests de contexto y de bucle siguen en verde; el caso de 8 000 tokens mantiene 24 000 caracteres. |
| P1 frontera del navegador | `main.cjs`: `will-attach-webview` solo admite `http(s)`/`about:blank`, `did-attach-webview` bloquea `file://` en la navegación y las ventanas nuevas van al navegador del sistema; los permisos de las tres particiones y de la sesión por defecto se deniegan salvo escribir en el portapapeles. | Lectura y `node --check`. Sin prueba de integración: requiere Electron. |
| P2 la entrega acreditaba poco | `scripts/verificar-entrega.mjs`: compila `src/` a un temporal y compara cada `.js` con `dist/` byte a byte; exige `LICENSE` dentro del asar y comprueba que cada `asarUnpack` exista y coincida. | Ejecutado: detectó el paquete desactualizado antes de reempaquetar y luego dio OK a `dist==src`, `LICENSE` y los tres `asarUnpack`. |
| P2 CI y portabilidad | `verify.json`: job `linux` (`npm ci`, `typecheck`, `test`). `protocol-path.test.mjs` distingue Windows de POSIX; `browser-proxy` y `red-segura` se saltan si no hay DNS para `nip.io`, en vez de fallar o pasar por el motivo equivocado. | Windows: 620/620. Linux: **no ejecutado aquí**; el job es nuevo. |
| P2 higiene | `.gitignore` cubre los artefactos de la sesión de construcción (`craft.json`, `feed.json`, `transcript.json`, `usage.json`, `capture/`, `inbox/`, `investigation.cany/`, `index.html` raíz). | `git status` deja de ofrecerlos. |
| P2 `LICENSE` en el paquete | `build.files` lo incluye. | Confirmado dentro del `app.asar` reempaquetado. |

Lo que **no** se ha hecho, a propósito o por límite de la máquina:

- **El preset por defecto sigue siendo Turbo.** Cambiarlo es una decisión de
  producto y de paridad con el original, no un arreglo técnico. Se buscó en el
  `app.asar` de Antigravity (0 coincidencias de `Turbo`/`permissionPreset`) y en
  su `language_server.exe`, que sí declara `permission_preset` y
  `turbo_mode_setting` como protobuf: el **valor por defecto** no se puede leer
  sin ejecutar el servidor, así que no se cambia a ciegas. Mientras siga en
  Turbo, el riesgo residual del P0 existe aunque el guardián ya no se esquive por
  alias: un comando peligroso que las regex no reconozcan se ejecutará sin
  diálogo.
- **Validación de argumentos contra JSON Schema** (más allá de normalizar alias)
  y **validación del marco remitente (`senderFrame`)**: evaluadas, no
  implementadas. La primera exige revisar los 49 esquemas y decidir qué hacer con
  los alias legítimos; la segunda toca los 134 canales y no hay forma de probarla
  aquí sin arrancar Electron.
- **Troceo de `main.cjs`** (7 628 líneas): es un refactor grande y sin pruebas de
  integración sería más arriesgado que dejarlo. Sigue siendo la mayor deuda.
- **Sandbox real**: el Job Object sigue limitando recursos, no accesos. Llamarlo
  «sandbox» en la interfaz promete de más; habría que renombrarlo o asumir
  AppContainer con un Node propio.
- **El `Setup` de NSIS**: resuelto el 2026-11-26. El paso que ejecuta el stub
  para generar el desinstalador devolvía 2 en esta sesión (sin administrador);
  se compiló y verificó el mismo desinstalador que NSIS incrusta, extrayéndolo
  estáticamente, y se generaron los dos binarios con `npm run dist`. El árbol no
  se modificó: el ajuste fue local al empaquetado; CI usa el flujo normal. El
  instalador **no se ha ejecutado** (no hay forma de probar instalación y
  desinstalación reales sin permisos), así que su comportamiento se apoya en la
  estructura, el feed y `verify:release`, no en una instalación de extremo a
  extremo.
- **CI Linux** añadido pero **no ejecutado aquí**. El benchmark Antigravity vs
  Opengravity sigue sin hacerse.

Suite final: **620 casos, 620 pasan, 0 fallan, 0 saltados**; `npm run build` sin
errores; `node --check` limpio en los ficheros CommonJS tocados; `verify:release`
comprueba ya `dist==src`, `LICENSE` y `asarUnpack`.

---

*Informe generado el 2026-11-25 sobre `main` en `6f43334`. La sección 8 registra las correcciones aplicadas después del informe.*
