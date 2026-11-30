# Antigravity 2.36: qué ha cambiado y qué es viable llevar a Opengravity

**Fecha:** 2026-11-30 · **Objetivo:** Antigravity 2.36.0 instalado en
`%LOCALAPPDATA%\Programs\antigravity` · **Comparación:** 2.33.0 (asar que ya
teníamos extraído) y el baseline documentado en `docs/analysis/`.

**Método:** diff de los dos `app.asar` (inventario de ficheros y `git diff
--no-index`), escaneo dirigido del `language_server.exe` de 214 MB (cadenas
ASCII/UTF-16, rutas de código, 168 feature flags) y observación en vivo de la UI
con CDP en el puerto 9223 (textos, `data-testid`, `aria-label` y
`getBoundingClientRect`). Todo lo que sigue distingue **observado** (está en el
código, en el binario o en el DOM) de **inferido** (deducido de nombres o
mensajes). No se ha ejecutado un turno del agente: swarm, teamwork y Battle Mode
son estáticos, no vistos funcionando.

---

## Resumen en una página

La actualización no es una capa de ajustes: es un giro hacia **orquestación
multiagente** (Swarm, Teamwork, Battle Mode), **ecosistema de plugins** con
compatibilidad Claude Code/Gemini CLI, **hooks de ciclo de vida**, **artefactos
persistentes** y **control remoto** del navegador/escritorio. La UI también
cambia, pero menos de lo que sugiere el número de versión: barra de menús en la
ventana, tres pastillas nuevas en el composer (ubicación, rama, permisos) y
pantallas de permisos por herramienta y por red.

Para Opengravity, aproximadamente un tercio es adoptable ya con coste bajo
(shell, ajustes de permisos, hooks, plugins, artefactos, herramientas de
estado), otro tercio es trabajo medio (Teamwork, tipos de subagente, roles de
modelo, scopes de permisos, MCP apps) y el resto **no debe copiarse**: depende
de la nube de Google, de macOS o de un backend que este proyecto no tiene.

**Los cinco movimientos con mejor relación valor/esfuerzo:**

1. Barra de menús en la ventana + renombrar «Extensions» a «Plugins».
2. Las tres pastillas del composer y las pantallas de permisos, apoyadas en el
   motor de permisos que ya existe.
3. Hooks de ciclo de vida (sesión, turno, herramienta, compactación, parada).
4. Plugins como bundles (`plugin.json` + skills + rules + hooks + MCP) con
   importación de `.claude-plugin` y `gemini-extension.json`.
5. Artefactos persistentes (`artifacts/` por conversación) y las herramientas de
   estado `update_focus` / `update_steps`.

---

## 1. Qué hay nuevo en la interfaz (observado en vivo)

La UI no está en el asar: la sirve el hub **local** de `language_server.exe` en
`https://127.0.0.1:<puerto>/` y el token de arranque viaja en `#t=…`. Se midió
con CDP sobre la ventana real.

| Elemento / texto | Dónde | ¿Nuevo frente al baseline? | Notas |
|---|---|---|---|
| `Antigravity` `Workspace` `View` `Window` | barra de título de 30 px; desplegables de 225 px, filas de 32, ítems a 24 px | **Sí** | El baseline solo describía los iconos laterales. Incluye «Version 2.36.0 / Check for Updates», «New Conversation Ctrl+N», «Create Project», «Command Palette Ctrl+Shift+P», zoom y botones de ventana. |
| Selector de ubicación: «This Computer» / «SSH Host» (`location-selector-trigger`) | composer, y≈757 | **Sí** | «Where the agent runs, current: This Computer». |
| Pastilla de rama `main` → «Work in a New Worktree» (`branch-pill-trigger`) | composer | **Sí** | Flujo de worktree desde el propio composer. |
| Selector de permisos `Turbo` (`permissions-selector-trigger`): `Request Review`, `Default`, `Auto`, `Turbo Default` | composer, y≈835 | **Sí / reescrito** | Con descripción por preset; el baseline solo citaba «Turbo». |
| Ajustes → General: `Global Permissions`, `Permission preset`, `Tool permissions 8`, `Network access rules` | Ajustes | **Sí** | Antes no había pantalla propia de permisos. |
| `Tool Permissions`: `File access rules 8`, `Terminal commands`, `MCP tools`, `Plugin permissions` | Ajustes → General | **Sí** | Filas con `settings-row-badge` y contador. |
| `Network Permissions` / `Read URLs` | Ajustes → General | **Sí** | Permite listas de dominios de lectura. |
| Panel lateral: `Open File` `Terminal` `Browser` `Plugins` | pestaña nueva | **Sí** | «Extensions» pasa a **Plugins**; Browser es tarjeta propia con «Search or enter a URL». |
| `Plugins` → `Swarm` (`plugin://swarm--swarm_board-…`) | panel lateral | **Sí** | Es un **plugin** instalado (tablero), no UI base. |
| `Start Voice mode` / `voice-live-pill` | composer | **Sí como control** | Gemini Live sigue fuera de alcance (coste/modelo). |
| Saludo «Welcome back, Dario. Where should we pick up?» | estado vacío | Reformulado | Variante A/B inferida por `agy.homeGreeting.next`. |
| `Remote Control` — «Work with local agents from another device» | Ajustes → Application | No documentado | Depende del ActuatorService/hub. |
| Insignias `New`, `Leaving Soon`, `Notice` y «Available on paid plans» | selector de modelo | **Sí** | Cuentas/planes: excluido por regla. |

Lo no observado: computer use no muestra controles en Windows; browser
viewer/stream no apareció porque no se lanzó un turno; el estado con hilo
abierto (Overview/Review) no se provocó.

---

## 2. Qué hay nuevo en el motor (observado en el binario)

El binario Go conserva rutas de fuente (`third_party/jetski/cortex/...`) y un
bloque JSON de **168 feature flags**. «Nuevo» aquí significa **ausente en el
baseline documentado**, no necesariamente introducido en 2.36: no hay binario
2.33 para comparar.

| Capacidad | Evidencia | Qué es | Dependencia |
|---|---|---|---|
| **Feature flags** | JSON literal con `enable-native-swarm`, `enable-teamwork-subagent`, `enable-battle-mode-custom-agents`, `enable-subagent-hub`, `enable-plugins`, `enable-mcp-apps`, `enable-sidecars`, `enable-ssh-remote`, `enable-conversation-scoped-permissions`, `enable-voice-relay`, `enable-update-focus-tool`, `enable-update-steps-tool`, `enable-run-workflow-tool` | 168 claves; `true` es el default del build, no prueba de activación | Ninguna (referencia) |
| **Swarm nativo** | `cortex/core/native_swarm/board/channels.go`, `wake.go`; plugin `swarm_board`; «no swarm yet; add a worker to start one» | Tablero multiagente con canales, @menciones, workers con brief y despertar del coordinador | Local; el wake consume turnos |
| **Teamwork** | «You are the PIPELINE SENTINEL», `teamwork_conductor`, `teamwork_orchestrator`, ficheros `.pipeline_blackboard_<task>.md`, plantillas por tarea | Pipeline con centinela, conductor, orquestador y blackboards en disco | Local; prompts + ficheros + subagentes |
| **Battle Mode** | `battlemode/`, `git_forker.go`, «no arms provided», «battle %q winner %q» | Misma tarea lanzada por varias «arms» (modelos/ramas) en clones; se elige ganador y se aplican sus cambios | Local; multiplica el coste de API por N |
| **Workflows dinámicos** | skill `run-workflow`; `agent`, `parallel`, `pipeline`, `phase`; `finish` con JSON Schema, `call_tool`, `await trajectory`; tiers `inherit/flash_lite/flash/pro` | Script Python que orquesta agentes, no un JSON de pasos | Intérprete Python local |
| **Plugins como bundles** | «Plugins are namespaced, shareable bundles that package Skills, Rules, Hooks, and MCP Server Configurations»; `plugins/<n>/{plugin.json, mcp_config.json, hooks.json, rules/AGENTS.md, skills/*/SKILL.md}`; importa `.claude-plugin/plugin.json` y `gemini-extension.json` | Ecosistema de plugins compatible con Claude Code/Gemini CLI | Local |
| **Hooks de ciclo de vida** | `LIFECYCLE_HOOK_ON_SESSION_START/_END/_PRE_TURN/_POST_TURN/_ON_COMPACTION/_PRE_TOOL/_POST_TOOL/_ON_TOOL_ERROR/_IDLE/_STOP`; `HOOK_TYPE_PRE_TOOL_USE`/`POST_TOOL_USE` | Automatización en eventos, además de los hooks de argumentos/resultados | Local |
| **Tools nuevas** | `finish`, `ask_permission`, `ask_custom_permission`, `skill_search`, `wait`, `task_boundary`, `workspace_api`, `trajectory_search`, `browser_subagent`, `notebook_edit`, `read_url_content`, `write_to_file`, `mquery`, `memory`; ficheros `list_permissions`, `manage_inbox`, `sed` | Contratos nuevos de herramienta | Local |
| **Progreso del agente** | `update_focus.go`, `update_steps.go`; «use update_focus for that» | El modelo declara paso/actividad y la UI los pinta sin depender del razonamiento | Local |
| **Artefactos «brain»** | `<appDataDir>/brain/<conversation-id>/`; `ArtifactMetadata` (`UserFacing`, `Summary`); `CORTEX_STEP_TYPE_BRAIN_UPDATE` | Documentos persistentes por conversación, no solo tarjetas en el hilo | Local |
| **Subagentes con tipo y workspace** | `invoke_subagent` acepta `TypeName` y `Workspace` (`inherit`/`branch`/`share`); `enable-subagent-user-messaging` | Agentes personalizados y aislamiento de workspace | Local |
| **MCP apps y tool search** | `enable-mcp-apps`, `MCP_TOOL_BACKGROUND_MODE_*`, visibilidad `model`/`app`, `CORTEX_STEP_TYPE_MCP_TOOL`/`_TOOL_SEARCH` | Herramientas MCP con UI propia y carga diferida | Protocolo MCP Apps + webview |
| **Permisos por ámbito** | `PERMISSION_SCOPE_CONVERSATION/PROJECT/GLOBAL/ONCE`; «Proctor» junto a PolicyGuardian | Permisos con ámbito y un segundo evaluador | Scopes locales; el Proctor cuesta tokens |
| **Roles de modelo** | `orchestrator-model-roles`: `gemini-4-neon/carbon/argon`, `claude-opus-5-5`; ejecutores `gemini-4-hydrogen`, `claude-sonnet-5-5`; proveedores `GOOGLE, ANTHROPIC, OPENAI, XAI, DEEPSEEK, GLM, KIMI`; `MODEL_PRICING_TYPE_BYOK` | Enrutado por rol y proveedores BYOK | Local (los `gemini-4-*` son códigos internos, no modelos públicos) |
| **Computer use** | `COMPUTER_ACTION_TYPE_{CLICK,DRAG,KEY,TYPE,SCROLL,SCREENSHOT,BIND_APP,FOCUS_APP,AX_PRESS,AX_SCROLL,AX_SELECT,WAIT}`; coordenadas 0-1000; helper de escritorio | Control de escritorio por accesibilidad | **macOS 14+**, helper firmado, TCC |
| **Hub, sidecars, voz** | `agy_hub_web_bundle`, `remotecontrol/`, `sidecars/`, `voice/`; «GetHubOAuthAccessToken is only available on local Antigravity Desktop Hub» | Hub web, procesos sidecar y voz | **Cuenta y backend de Google** |

---

## 3. Qué hay nuevo en la capa Electron (observado en el asar)

| Módulo | Qué hace | Viabilidad |
|---|---|---|
| `browserStream/*` + `proto/browser_viewer_pb.js` | Actuator `browser_viewer`: listar pestañas de una conversación, abrir sesión WebRTC o de frames, renovar/cerrar, leer frame, tomar/liberar control, enviar ratón/teclado/navegación. Máx. 4 sesiones, lease de 30 s, token de control de 16 bytes en tiempo constante. | **Baja**: atado al ActuatorService y a un cliente remoto; Opengravity no tiene backend ni `WebContentsView` |
| `captureWindow/capturePage/capturePreload` | Ventana oculta con `sandbox:true`, partición propia y esquema `agy-browser-stream://`; captura **una pestaña** con `getUserMedia` y la sirve por WebRTC; un DataChannel lleva input y metadatos | **Media** solo si algún día hay streaming local |
| `browserViewerUrlPolicy` | Valida URL (solo http/https, sin credenciales, bloquea `metadata`/`instance-data`), SDP/ICE y eventos de entrada; traduce a CDP | **Alta** como hardening copiable |
| `customWindowControls` + `appChannel` | La página pinta sus propios botones de ventana (Windows/Linux; macOS nunca): Insiders, `--custom-window-controls` o `AGY_CUSTOM_WINDOW_CONTROLS=1`; `--native-window-controls` lo anula. Avisa del estado maximizado por ventana. | **Alta** (paridad visual opcional; el stable usa overlay nativo) |
| `authBootstrap` | Mintea un token de un solo uso contra `POST /auth/mint` del LS local, lo inyecta como `#t=…`, lo redacta en logs y lo reemite tras reiniciar el LS; también en WSL | **Baja** (exige su LS), pero la redacción de secretos sí se copia |
| `computer/*` | HUD eliminado; Stop all/Stop agent pasan al panel (`computer-preview:stop-*`); sonda idle, bloqueo de pantalla y guía de permisos TCC en macOS | **Baja** (macOS + helper propietario) |
| `languageServer`/`updater` | CSRF y token por entorno/stdin, no por argv; cierre del LS antes del instalador, sin descarga diferencial y `autoInstallOnAppQuit`; código 42 = autoreinicio | **Alta** como patrón; Opengravity ya tiene `autoInstallOnAppQuit = false` |
| `main.js` | `requestSingleInstanceLock`, guardas `isQuitting`, recarga de ventanas al cambiar el puerto del LS, registro del viewer por flag | **Alta** en ideas (el lock, sobre todo) |

No hay dependencias nuevas: `chrome-devtools-mcp@1.12.0`, `@connectrpc/*` y
`@bufbuild/protobuf` ya estaban en 2.33.0. Electron pasa a **44.9.1** (CDP lo
confirma) frente al 33.4.11 que usa Opengravity.

---

## 4. Viabilidad para Opengravity

Criterios: coste cero (solo API del usuario), sin backend propio, Windows
primero, y no fingir una función que no se puede aplicar.

### Adoptar ya (valor alto, esfuerzo bajo-medio)

| Novedad | Por qué encaja | Trabajo |
|---|---|---|
| Barra de menús de la ventana | Es el hueco de paridad más visible; ya hay medidas (30 px, desplegable 225, filas 32) | Renderer: componente + atajos; medir DOM antes de dar por bueno |
| Renombrar Extensions → Plugins y tarjeta Browser con barra de URL | Cambio de copy y de panel; el navegador ya existe | `renderer/` |
| Composer: permisos, rama/worktree, ubicación | El motor de permisos, `worktree.cjs` y SSH ya existen; es exponerlos donde Antigravity los pone | `renderer/app.js` + IPC; ubicación real solo si hay workspace remoto |
| Ajustes: Global/Tool/Network Permissions | `permissionPreset`, `toolPermissions` y `networkRules` ya son datos reales del motor | `renderer/settings.js`; no mostrar lo que no se aplique |
| `requestSingleInstanceLock` | Evita dos instancias sobre el mismo perfil | `electron/main.cjs` |
| Redacción de secretos en logs y argv | Ya se redactan resultados; faltan trazas y argumentos | `main.cjs`, `hooks.cjs` |
| Artefactos persistentes | El prompt ya habla de artefactos, pero no hay almacén ni tarjeta persistente | `artifacts/<sesión>/`, IPC y renderer |
| `update_focus`/`update_steps`, `task_boundary`, `workspace_api`, `skill_search`, `list_permissions` | Son contratos locales; el despacho por nombre ya existe | `tools-extra.cjs`/`src/tools` + prompt |
| Hooks de ciclo de vida | Extiende `hooks.cjs`, que ya envuelve herramientas; sin backend | Sesión/turno/compactación/parada en `main.cjs` |
| Plugins como bundles | Skills, rules, hooks y MCP ya existen por separado; falta el formato y la importación | `electron/skills.cjs`, `main.cjs`, Ajustes |

### Siguiente (valor alto, esfuerzo medio)

| Novedad | Nota |
|---|---|
| Teamwork (conductor/orquestador/blackboards) | Prompts + ficheros + subagentes; encaja con el planificador y la trayectoria. Empezar con una plantilla, no con todas. |
| `TypeName` + `Workspace` en subagentes | Generaliza `define_subagent`; los modos `inherit`/`share` ya existen en worktrees. |
| Roles de modelo (orquestador/ejecutor) | Enrutado local por rol; útil con varios proveedores. No hardcodear `gemini-4-*`. |
| Permisos por ámbito (conversación/proyecto/global/una vez) | Los datos ya están; falta la semántica y la UI. |
| MCP apps y tool search | Requiere protocolo MCP Apps y webview; el MCP básico ya está. |
| Swarm (tablero, canales, @menciones) | La parte de UI y el «wake» son el coste; puede quedar como plugin experimental. |

### Experimental o más adelante

- **Battle Mode**: técnicamente posible con worktrees y diffs, pero multiplica el
  coste de API por cada «arm». Debe ir detrás de un flag y con aviso de coste.
- **Workflows dinámicos con agentes dentro de Python**: exige intérprete y puente
  script→runtime; el `run_workflow` actual no llega a eso.
- **Electron 44**: mejora de seguridad y de Chromium, pero toca módulos nativos y
  el empaquetado; evaluar aparte, no dentro del mismo cambio.

### No copiar

- **Hub, cuentas, planes, cuotas, insignias `New`/`Leaving Soon`/`Notice`**:
  violan la regla de coste cero y la exclusión de cuentas/facturación.
- **Remote Control / browser viewer / browser stream**: necesitan ActuatorService,
  flags Mendel y un cliente remoto; además abren control remoto del navegador,
  que es superficie de seguridad que este proyecto no necesita.
- **Computer use**: macOS + helper firmado + TCC; Opengravity es Windows y ya
  cubre el navegador, no el escritorio.
- **Voice mode (Gemini Live)**: es otra integración de audio bidireccional, no un
  ajuste; un botón muerto no es paridad.
- **Sidecars, hub OAuth y marketplace**.

---

## 5. Plan propuesto

**Fase 1 — paridad de shell y higiene (1-2 días).** Barra de menús, renombrar
Plugins, tres pastillas del composer, pantallas de permisos, instancia única,
redacción en logs/argv. Antes de implementar, medir el DOM de 2.36 (ya hay
medidas de partida) y añadir pruebas donde se pueda.

**Fase 2 — automatización y ecosistema (3-5 días).** Hooks de ciclo de vida,
artefactos persistentes, plugins como bundles con importación Claude/Gemini,
herramientas de estado y `TypeName`/`Workspace` en subagentes.

**Fase 3 — orquestación (1-2 semanas).** Teamwork con una plantilla, roles de
modelo, scopes de permisos; swarm y Battle Mode como experimentos con flag y
aviso de coste. MCP apps después.

**Fase 4 — plataforma.** Evaluar Electron 44 y, si se hace, actualizar nativos y
remedir la UI.

Cada fase debe cerrar con `npm test` en verde y una medición DOM contra
Antigravity 2.36; el informe de paridad actual no cubre el estado con hilo
abierto.

---

## 6. Incógnitas y límites

- No hay binario 2.33 ni DOM de 2.33: «nuevo» significa **fuera del baseline
  documentado**, no introducido en 2.36.
- No se ejecutó un turno del agente: Swarm, Teamwork, Battle Mode y el browser
  viewer son estáticos (cadenas, módulos, flags), no comportamiento observado.
- La UI se midió con la app abierta, pero sin conversación: Overview/Review y
  estados con hilo no se comprobaron.
- Los nombres `gemini-4-*` y `claude-*-5-5` son códigos internos; no se deben
  añadir al catálogo como modelos públicos.
- `enable-*` en el JSON de flags es el default del build, no prueba de que la
  función esté activa para este usuario.

---

## 7. Evidencia

- Asar actual: `%TEMP%\agy-236` (2.36.0) y anterior `%TEMP%\agy-asar` (2.33.0);
  diffs por `git diff --no-index` y `Compare-Object`.
- Informes de apoyo: `%TEMP%\ag236\informe-2.36.md` (motor) y
  `%TEMP%\informe-antigravity-2.36.md` (UI).
- Log de la app: `%APPDATA%\Antigravity\logs\main.log` (actualización 2.33.0 →
  2.36.0, `[AuthBootstrap] … #t=REDACTED`, arranque del LS).
- Baseline: `docs/analysis/paridad-funcional.md`, `paridad-en-vivo.md`,
  `clonacion.md`, `agente-cascade.md` y `docs/orquestacion.md`.

---

## 8. Fase 1 implementada (2026-11-30)

Lo aplicado en Opengravity, medido en vivo con CDP sobre la app instalada:

- **Barra de título**: 30 px, `padding: 0 6px 0 11px`, `gap: 2px`; botones de
  24 px, padding 8, radio 6, 14/20 peso 350. Coincide con la medición.
- **Menús**: panel de 225 px en y=31, padding 4/0, radio 4, z-index 8000, filas
  de 32 px con padding 12 y atajo a 12 px al 50 %. Contenido alineado:
  `Version` + `Check for Updates`; `New Conversation`/`Create Project`/
  `Command Palette`; `Zoom In`/`Zoom Out`/`Reset Zoom`;
  `Minimize`/`Maximize`/`Close`.
- **Composer**: pastillas de ubicación, proyecto y rama (14/20). Ubicación
  150,2×28 frente a 144 del original y rama 74,4 frente a 71,2: la diferencia es
  de métricas de fuente (Google Sans Flex no se distribuye). El menú de
  ubicación mide 260×93,1 frente a 94,1.
- **Work in a New Worktree**: crea un worktree con prefijo `worktree-`, cambia
  el workspace y no toca el checkout. El handler no se ha ejecutado en vivo para
  no crear un worktree en el repositorio del usuario; la creación de worktrees
  sí tiene pruebas unitarias.
- **Plugins** sustituye a Extensions; instancia única por perfil; los mensajes
  de error de proveedor se redactan antes de llegar a la UI.

Pendiente de esta fase o de la siguiente:

- Presets `Turbo Default` y `Auto`: la semántica del motor sigue siendo la
  actual; no se renombran hasta implementar la diferencia real.
- Menú de modelo y sustitución voz/envío del composer: no replicados; Voice mode
  (Gemini Live) queda fuera de alcance.
- El menú Workspace mide 230,8 px frente a 225 por el ancho de la fuente.
- El worktree del usuario no se probó de extremo a extremo en vivo.

