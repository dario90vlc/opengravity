# Antigravity 2.43.1: qué ha cambiado y qué es viable llevar a Opengravity

**Fecha:** 2027-01-01 · **Objetivo:** Antigravity 2.43.1 instalado en
`%LOCALAPPDATA%\Programs\antigravity` · **Baseline:** 2.36.0
(`docs/analysis/antigravity-2.36.md`, 2026-11-30). El log del actualizador
registra el salto 2.36 → 2.38 → 2.39 → 2.42 → 2.43.1; el asar 2.36 extraído en
`%TEMP%\agy-236` ya no existe.

**Método:** extracción de `app.asar` (8,3 MB, 212 módulos en `dist/`), escaneo
estático del `language_server.exe` (256 MB: regex sobre literales ASCII/UTF-16,
JSON de feature flags, rutas de fuente y descriptores), y observación en vivo de
la UI con CDP en el puerto 9223 (ventana real, UI en español, tema Nord,
viewport 1920×1016). Todo lo que sigue distingue **observado** (literal en el
binario/asar o media en el DOM) de **inferido**. No se ejecutó ningún turno del
agente ni se cambió ningún ajuste de Antigravity.

Límite del baseline: el documento 2.36 no publica el inventario completo de sus
168 claves de flags ni la lista completa de herramientas. «No listado en el
baseline» significa diferencia frente a lo documentado, no necesariamente
introducido en 2.43.

---

## Resumen en una página

En un mes Antigravity ha pasado de 2.36 a 2.43.1. El motor mantiene lo
documentado y añade, sobre todo, **planificación en dos modelos** (`enter_plan_mode`,
revisión de plan), **sandbox nativo de Windows** (`exebox`, Job Objects/PSEC/ACL)
para workflows, **computer use y viewer también en Windows/Hub** (flags oscuros,
helpers `agy-desktop-helper.exe` / `agy-desktop-rtc.exe`), **navegador webview**
con herramientas de red, **agentes remotos / host bridge**, más agentes
integrados de Teamwork/Swarm, **tareas programadas v2**, generación de
audio/video y un catálogo de flags de UI crecido (forks, navegador de
conversaciones, split view, búsqueda en ajustes, temas).

En la capa Electron, el shell gana **multi-ventana** (`New Window`,
`Ctrl+Shift+N`), **importador de cookies de Chrome**, vistas para **MCP Apps**
(iframe aislado por origen), **remote SSH** y un asistente de instalación de
«Antigravity IDE». El host de escritorio (preview por MessagePort + WebCodecs en
Windows) y el `scriptJail` del renderer existen pero están detrás de flags
apagados/oscuros en Windows.

La UI cambia de forma visible: cabecera de **46 px** con menú de aplicación
compacto (submenús Archivo/Zoom), la pastilla de rama pasa a ser **Entorno**
(«Copia local» / «Nuevo árbol de trabajo»), el selector de ubicación añade
**Remoto**, el menú de permisos se llama **Permisos locales** (Solicitar
revisión / Automático / Turbo «De los ajustes»), el de modelo estrena
**Gemini Helium** y bloqueos por plan (excluidos), los Ajustes se rediseñan con
buscador y secciones nuevas (**Aspecto** con editor de tema, **Navegador**,
**Entornos** con WSL y secretos de red, **Permisos** con ámbitos local/remoto,
**Uso**), y el kebab de conversación añade **Bifurcar / Dividir / Archivar**.

Para Opengravity, lo adoptable ya (coste bajo, sin backend) es: paridad de shell
y ajustes 2.43, hooks de ciclo de vida extendidos + importación de hooks de
Claude, herramientas de red del navegador, plan en dos fases, más herramientas
de estado/plan (`schedule`, `enter_plan_mode`, `update_focus`, `update_steps`…),
MCP Apps (iframe sandbox), `utils` de conversación (bifurcar/dividir/archivar) y
copiar el patrón `exebox` para el sandbox de workflows. Queda para después:
Teamwork/Swarm nuevos, roles de modelo, scopes `WORKSPACE`, WSL/SSH remoto y
computer use Windows. **No copiar**: hub/cuentas/planes/marketplace/auth de
plugins, generación de medios dependiente de la nube, voice mode, sidecars
gateway, remote control/desktop host.

---

## 1. Capa Electron (`app.asar`)

- Versión 2.43.1; **Electron 44.9.1** y Chromium 152 (ya documentado en 2.36).
  Dependencias: las mismas del baseline más `js-yaml ^4.3.2`.
- `dist/`: 212 módulos. Además de los módulos del baseline (`browserStream/*`,
  `authBootstrap.js`, `customWindowControls.js`, `computer/*`, `updater.js`…),
  aparecen estos grupos:

| Grupo | Módulos observados | Qué es |
|---|---|---|
| **computerActuator/** | `computerActuatorHandler`, `computerOps`, `intentFacade/Mediator/Policy`, `scriptMediator`, `scriptJailRunner`, `axDiff`, `parkedOps`, `appAdmission`, `occludedFreezePolicy`, `driver/backgroundDriver`, `fakeComputerDriver` | Actuador de computer use con intérprete de intenciones, jail de scripts y política de primer plano |
| **desktopHost/** | `host`, `previewManager`, `rtcSender`, `takeovers`, `pairing`, `appLock`, `finalScreenshots`, `frames`, `protocol` | Host de escritorio remoto (vista previa, streaming WebRTC/MessagePort, emparejamiento) |
| **remote/** | `remoteManager`, `sshConnection/Bridge/Args/Askpass`, `remoteSidecars`, `signInCallback`, `serverArtifacts`, `windowBackends` | Conexión a hosts por **SSH**, gestor remoto, ventanas remotas |
| **guest*/wcv*/webview*** | `guestAgentControl`, `guestDialogController`, `guestNetworkController/Sanitizer`, `guestPermissionPolicy`, `guestFileChooserController`, `guestWebMcpController`, `wcvBrowserRegistry`, `wcvZOrderController`, `wcvIpcHandlers`, `webviewDownloadRouting`, `webviewPopupSecurity`, `webviewUploadValidation` | Navegador WebContentsView con endurecimiento (permisos, descargas, diálogos, WebMCP) |
| **chromeCookie*** | `chromeCookieImporter`, `chromeCookieSqlite`, `chromeCookieDecrypt`, `chromeCookieCdp`, `chromeProfileGate`, `chromePaths` | **Importar cookies de Chrome** (perfiles, descifrado, CDP) para el navegador integrado |
| **ideInstall/** | `wizard`, `wizardHtml`, `service`, `constants` | Asistente que descarga e instala **Antigravity IDE** (`Antigravity IDE.exe`) |
| **mcpAppViews.js + mcpAppViewPreload.js** | vistas `agy-mcp-app` sobre `persist:agy-mcp-app-…` | **MCP Apps**: UI de servidores MCP en vistas aisladas (prefijo de partición = hash de la URL) |
| **scriptJail*.js** | `scriptJail`, `scriptJailLockdown`, `scriptJailPreload` | Jaula para scripts del renderer (el hash `scriptJail` se usa desde `ipcHandlers.js`) |
| **wsl.js + menu.js** | `wslConnectMenuTemplate`, `wslReopenLocallyTemplate` | Conectar la app a una distro WSL y «Reopen Locally» |
| **servicios sueltos** | `hostBridgeServer`, `hubWindows`, `hubZoom`, `tray`, `deviceChooser`, `qrEncoder`, `services/settingsService`, `mendelFlagSync`, `cablev2`, `vendor/actuator/*` | Puente host (actuator), ventanas hub, zoom, bandeja, selector de dispositivo, QR, ajustes nativos, sincronización de flags |

- **`menu.js`**: añade `New Window` (`CmdOrCtrl+Shift+N`) al menú File, `Docs` en
  Help y los ítems de WSL. **`keybindings.js`**: `Ctrl+Shift+N` nueva ventana,
  `Ctrl+Q` salir, recarga de desarrollo.
- **`services/settingsService.js`**: ajustes nativos nuevos `runInBackground`
  (por defecto solo macOS), `keepComputerAwake` y `autoCheckForUpdates`
  (true). En Ajustes de la UI aparecen como «Mantener en la barra de menús»,
  «Evitar la suspensión» y «Búsqueda automática de actualizaciones».
- **Computer use Windows**: `computer/index.js` tiene `windowsHostAdapter`
  (helper `agy-desktop-helper.exe`, preview local por MessagePort + WebCodecs sin
  abrir firewall; vista remota, `scriptPath`, políticas de app y `bgPermissive`
  siguen siendo solo macOS; `scriptJail` oscuro hasta que un flag L1 active
  `supportsScript`). En `resources/bin` están `agy-desktop-helper.exe` (3,2 MB)
  y `agy-desktop-rtc.exe` (15,3 MB).
- **Updater**: comprobación de actualizaciones automática y menú «Check for
  Updates» (mismo patrón que 2.36).
- **IPC**: se añaden canales `ssh:*` (`connect`, `list-hosts`, `get-state`,
  `open-local-window`, `stop-server`, `choose-config-file`, `forget-recent-host`),
  `wizard:complete`, `window:set-title-bar-overlay`, `storage:get-items-sync`,
  `mic:*`, `notification:*`, `shell:open-external`, etc.

---

## 2. Motor (`language_server.exe`, 256 MB)

### 2.1 Feature flags

- **Observado:** un JSON literal de configuración en el offset `0xcafdc5e` con
  **183 claves** (121 `enable-*` + 62 de configuración). El baseline documenta
  168 →
- 11 de las 13 claves del baseline están en el JSON principal; las otras dos
  (`enable-teamwork-subagent`, `enable-conversation-scoped-permissions`) siguen
  presentes como literales fuera de él. Fuera del bloque también aparecen
  `enable-owl-slash-command`, `enable-url-artifacts`,
  `enable-run-workflow-sandbox`, `enable-subagent-fork`,
  `enable-browser-subagent-webmcp`, `enable-agy-cli/hub-cua-windows/macos`,
  `enable-auto-permission-preset`, `enable-google-verification-protocol`.
- Claves de configuración destacadas: `scheduled-tasks-v2 = true`,
  `consolidate-permission-presets = true`, `auto-mode-permission-preset = "auto"`,
  `enroll-new-users-in-auto-mode = true`, `generic-system-prompt = true`,
  `deprecate-workflows = true`, `sidecar-gateway = true`,
  `computer-subagent-default-model = "inherit"`, `orchestrator-model-roles`.
- En conjunto hay ~110 `enable-*` no listadas en el baseline 2.36; destacan por
  área: permisos (`enable-permissions-selector`), plugins
  (`enable-plugin-auth`, `enable-plugin-context-providers`,
  `enable-agent-plugins-spec`, `enable-mcp-plugin-auth`), navegador
  (`enable-hub-builtin-browser`, `enable-browser-subagent-v2/-webview/-webmcp`,
  `enable-browser-element-picker`, `enable-browser-site-data-controls`),
  conversación (`enable-conversation-forking`, `-navigator`,
  `enable-split-view`, `enable-conversation-search-v2`,
  `enable-move-conversation-to-project`, `enable-resume-conversations-from-restart`),
  UI ( `enable-sidebar-redesign`, `enable-settings-search`, `enable-pdf-viewer`,
  `enable-notebook-rendering`, `enable-new-themes`, `enable-custom-window-controls`,
  `enable-aux-pane-redesign`, `enable-keybinding-customization`,
  `enable-notifications-settings`, `enable-holiday-frost`), planificación
  (`enable-orchestrator-model-selection`), swarm (`enable-swarm-graph-tab`,
  `-monitor`, `-overview`), remoto (`enable-remote-conversation-{live-browser,
  sidecars,terminal}`, `enable-remote-agent-model-fallback`,
  `enable-ssh-remote`), CUA (`enable-agy-*-cua-windows`), y seguridad
  (`enable-scoped-csrf-tokens`, `enable-authenticated-ui-bootstrap`,
  `enable-vscode-injection-removal`).

### 2.2 Herramientas

35 convertidores `New*ToolConverter` observados en
`third_party/jetski/cortex/tools/*_tool_converter.go`. Siguen todas las del
baseline. No listadas en el baseline 2.36:

`enter_plan_mode` (y `contrib:enter_plan_mode`), `webview_browser`,
`browser_get_network_request`, `browser_list_network_requests`, `schedule`,
`send_command_input`, `notebook_execution` / `read_notebook` /
`execute_notebook`, `generate_audio`, `generate_music`, `generate_speech`,
`generate_video`, `knowledge_base_search`, `read_knowledge_base_item`,
`cluster_query`, `inspect_cluster`, `search_marketplace`,
`list_plugin_accounts`, `wait_5_seconds`, `ask_question`,
`replace_file_content` / `multi_replace_file_content` (nombres alternativos),
`call_mcp_tool`, `mcp_app_tool`.

Cambios de contrato observados: `ask_permission` rechaza comandos peligrosos
(«use run_command directly instead»); `run_workflow` tiene sandbox de Python
(`runworkflow/sandbox*.go`, `probeSandboxedPython`); `browser_subagent` v2 con
webview y webmcp; `notebook_edit` ampliado a ejecución.

### 2.3 Hooks

Los 10 `LIFECYCLE_HOOK_*` del baseline siguen igual. Se añaden tipos de hook
**`STOP`, `PRE_INVOCATION`, `POST_INVOCATION`** (`HOOK_TYPE_*`), con argumentos
`PreInvocationHookArgs`, `PostInvocationHookArgs`, `StopHookArgs`,
`SessionStartHookArgs`; importador de hooks de Claude
(`convertClaudeHooks`, `PreToolUse`/`PostToolUse`/`UserPromptSubmit`/
`SessionStart`), `enable-hook-status` y estados `HOOK_STATE_ENABLED/DISABLED`.

### 2.4 Permisos, roles y proveedores

- Scope nuevo **`PERMISSION_SCOPE_WORKSPACE`** (además de CONVERSATION, PROJECT,
  GLOBAL, ONCE). Presets nuevos **`AGENT_PERMISSION_PRESET_VETTED`** y
  **`_NONE`**; `auto-mode-permission-preset = "auto"`,
  `consolidate-permission-presets = true`.
- `orchestrator-model-roles`:
  `{"orchestrators":["gemini-4-neon","gemini-4-carbon","gemini-4-argon","claude-opus-5-5"],
  "executors":["gemini-helium","gemini-4-hydrogen","gemini-4-neon","claude-sonnet-5-5"]}`
  (ejecutores nuevos frente al baseline: `gemini-helium`, `gemini-4-neon`).
  Tiers: `INHERIT/FLASH/FLASH_LITE/PRO`.
- Proveedores: `MODEL_PROVIDER_ANTIGRAVITY` nuevo; pricing `STATIC_CREDIT`
  nuevo. Nombres internos de modelos (`gemini-4-*`, `claude-opus-5-5-*`,
  `lyria-3`, `gemini-nano-banana-3`…): códigos internos, no van al catálogo.

### 2.5 Otras capacidades observadas

| Capacidad | Evidencia | Nota |
|---|---|---|
| **Plan en dos fases/modelos** | `enter_plan_mode`, `plan_mode_review`, prompts «you are the execution model», «the planning model that wrote the plan», `[plan review due]`, `use-slash-plan` | [OBSERVADO] contratos; [INFERIDO] orquestación planificador→ejecutor |
| **Sandbox `exebox` Windows** | `devtools/ai/sandbox/exebox/**` (`exebox_windows.go`, `exebox_psec_windows.go`, `exebox_escape_windows.go`, `CreateJobObjectW`, `grantSessionDesktop`), flag `enable-run-workflow-sandbox` | [OBSERVADO] |
| **Computer use/Windows+Hub+viewer** | flags `enable-agy-cli/hub-cua-windows`, `enable-agy-hub-cua-ax-diff/bg-input/bg-passthrough/script-mode/tray`; `computer/actuatorhost`, `viewerhost`, `computer_viewer.proto`, `computerActuatorBackends`, agente `computer.go` | [OBSERVADO] |
| **Navegador webview** | `cortex/ext/plugins/browser/webview_browser*.go` (consent, download, form fill, url safety, script), `viewerhost`; flags `enable-hub-builtin-browser`, `enable-browser-subagent-*` | [OBSERVADO] |
| **Agentes remotos / host bridge** | protos `host_bridge.proto`, `remote_agent_proxy.proto`; `remote_agent*.go`, `host_bridge.go`, `remotecontrol/remote_control_v2.go`; RPC `SetLocalMachineBridgeConnected` | [OBSERVADO] |
| **Teamwork/Swarm ampliados** | `customizations/builtin/teamwork/{pipeline_sentinel_agent,pipeline_conductor,duo_discover_*,document_review/*,swe_team/*,swe_light/*,colosseum_simplify/*,lemma_*,swarm_orchestrator,swarm_follower}`, `builtin/owl/{deepcoder,deepinvestigator}`, `builtin/agents/{audio_generator,browser,browser_eval,computer,image_generator,research}.go` | [OBSERVADO] nombres; [INFERIDO] plantillas |
| **Sidecars SDK/gateway** | `enable-sidecar-sdk`, `enable-ui-sidecars`, `sidecar-gateway=true`, RPCs `SubscribeToSidecars`, `ListConversationSidecars` | [OBSERVADO] |
| **Tareas programadas v2** | `scheduled-tasks-v2=true`, `ScheduleToolConfig`, `NewScheduleToolConverter` | [OBSERVADO]; [INFERIDO] |
| **Medios** | `generate_audio.go`, `GenerateVideoToolConfig`, `GenerateImageToolConfig`, `generate_music/speech`, `enable-audio-transcription`, agentes `audio_generator`/`image_generator` | [OBSERVADO] |
| **Fork/navegación de conversaciones** | flags `enable-conversation-forking`, `-fork-at-historical-step`, `-fork-in-new-worktree`, `-fork-provenance`, `-fork-with-subagents`, `-conversation-navigator`, `-conversation-only-revert`, `-selection-quoting` | [OBSERVADO] flags |
| **Generative UI / URL artifacts** | prompts `jetski-generative-ui` (`<agent-embed src="file:///…">`), `enable-url-artifacts` (`.url.json` + `ArtifactMetadata.UserFacing`), `artifacts.tmpl` | [OBSERVADO] |
| **Hardening** | `enable-scoped-csrf-tokens`, `enable-authenticated-ui-bootstrap`, `enable-vscode-injection-removal`, `url_safety` | [OBSERVADO] flags |
| **Prompts nuevos** | `system_prompts/work_efficiently` (batching de herramientas), `work_efficiently`, plantillas de voz (12) | [OBSERVADO] |

Sin coincidencias de `desktopHost` ni `scriptJail` en el binario: esos nombres
son de la capa Electron.

---

## 3. UI medida en vivo (2.43.1, 1920×1016, español, tema Nord)

Las medidas en píxeles no son directamente comparables con el baseline 2.36
(que se midió a 1440×900); las alturas y estilos de componente sí.

### 3.1 Shell

- **Cabecera de 46 px** (contenido 42 desde y=4) frente a 30 px en 2.36. **Ya no
  hay barra «Antigravity/Workspace/View/Window»**: hay un menú de aplicación
  compacto (logo+chevron, `app-logo-menu-trigger`, 42×28, aria «Menú de la
  aplicación») con popover de **161,7×122,7** (radio 12, padding 4, filas
  26,6, texto 13/18,57 w350) y submenús **Archivo** (281×91,7: *Nueva
  conversación* `Ctrl+N`, *Crear proyecto*, *Abrir paleta de comandos*
  `Ctrl+Mayús+P`) y **Zoom** (160×91,7: *Ampliar*, *Reducir*, *Restablecer*),
  más *Versión 2.43.1* y *Buscar actualizaciones*.
- Botones de título: 28×28, radio píldora, icono 18×18 (logo con radio 8);
  `sidebar-toggle`, «Ir atrás», «Ir adelante», «Buscar conversaciones»
  (`sidebar-search-button`), ranura de anuncios, toolbar del panel
  (`pane-titlebar-toolbar`, 28 px de alto), **«Más acciones»**
  (`titlebar-more-actions`, menú 180×36,6 con *Complementos → Swarm*),
  **«Alternar panel lateral»** (`toggle-aux-sidebar`) que cambia a
  **«Maximizar panel»** (`toggle-maximize-pane`) con el panel abierto, y
  controles de ventana propios (`custom-window-controls`, 96×46, 3 botones de
  28×28) y reserva de 104 px.

### 3.2 Composer y estado vacío

- Caja `agent-input-box` **768×118**; tarjeta visual radio **21 px** (exterior) y
  **20 px** (interior, padding 4); barra inferior 766×36, padding 4/8/4/4.
- Saludo con dos variantes observadas («Te damos la bienvenida de nuevo, …
  ¿Por dónde seguimos?» / «Nos alegra verte, … ¿Qué es lo siguiente?»), h1
  24/32 w350, marca SVG 112×112 al 15 % de opacidad.
- Pastillas: **Ubicación** «Este ordenador» (148×28; aria «Dónde se ejecuta el
  agente, actual: Este ordenador»), **Proyecto** «test» (74,8×28), **Entorno**
  «Copia local» (110,4×28; `environment-selector-trigger`, sustituye a la
  pastilla de rama de 2.36; menú 320×100 con *Copia local* y *Nuevo árbol de
  trabajo* + nota «Los árboles de trabajo están disponibles para repositorios de
  Git»), **Añadir contexto** (28×28; menú 160×195 con Archivos, Carpeta,
  Menciones, Acciones, Navegador, Drive «Configurar»), **Modelo** (184,7×28,
  «Gemini Hydrogen» + «Medio»), **Permisos** (78,7×28, «Turbo»), grabar nota de
  voz y modo de voz (28×28, fuera de alcance). **Sin botón Enviar visible en
  estado vacío.** Placeholder: «Pregunta lo que quieras, @ para mencionar, /
  para acciones».
- **Menú de ubicación** (260×141,7): **Este ordenador** («Se ejecuta en este
  ordenador»), **Remoto** («Se ejecuta en un entorno en la nube»), **Host SSH**.
  Lo remoto en la nube está fuera de alcance (cuentas/backend); Host SSH encaja
  con nuestro `ssh.cjs`.
- **Menú de permisos** (`permissions-menu`, 588,3×172,7, cabecera «Permisos
  locales»): **Solicitar revisión** («Ejecutar comandos en el entorno aislado;
  preguntar antes de realizar operaciones sensibles»), **Automático** («Decidir
  automáticamente si se ejecutan los comandos»), **Turbo** con etiqueta «De los
  ajustes» («Ejecutar todos los comandos sin restricciones»). **Ya no existe
  «Default».**
- **Menú de modelo** (344×307,8): Gemini Helium · Medio · **Nuevo** (actual:
  Hydrogen), cabecera de bloqueo «Available on paid plans…», bloqueados Gemini
  Carbon / Gemini Neon / Claude Opus 5.5 / Claude Sonnet 5.5 con «Plan de pago»,
  «Ver uso» y pie «Starter Quota / Límites más altos con AI Pro / Mejorar».
  Todo lo de planes/cuotas se excluye; sirve la estructura (cabecera con
  refresco, filas con esfuerzo e insignia «Nuevo»).
- **Kebab de conversación** (180×249,5): Cambiar nombre, Anclar, Marcar como
  leído, Copiar (submenú: Nombre/ID/Proyecto), **Bifurcar**, **Dividir**
  (submenú: a la derecha / hacia abajo), Archivar, Eliminar.
- **Toques de temporada**: overlays `holiday-snow-overlay`,
  `holiday-snow-ridge-hit`, `holiday-frost-overlay` y botón «Ocultar toques de
  temporada» (20×20, opacidad 0 en reposo); ajuste «Toques de temporada» en
  Aspecto («Pequeños detalles festivos hasta el 1 de enero»). Se puede omitir sin
  romper paridad estructural (es temporal).

### 3.3 Barra lateral

- Ancho **256** (nav `role=navigation` aria «Barra lateral», bg #383D49);
  Nueva conversación / Automatizaciones / Complementos (32 px de alto, radio 8,
  icono 16, atajo `Ctrl+N` en `kbd` solo visible en hover); secciones **Sin
  leer** (3 filas) e **Inactivo** (5 filas) con `section-header` 12/16 w450 y
  botones en hover **Crear nuevo proyecto** y **Personalizar barra lateral**
  (20×20); filas 240×32, título 14/20 w450, kbd `Ctrl+1…8` en hover
  (40,3×18), punto de no leído 16×16, tiempo relativo 12/16 opacidad 0.6;
  «Mostrar 17 más»; Ajustes abajo (240×32).
- **Personalizar barra lateral** (240×156,8): Agrupar por (Proyecto / Repositorio
  / Entorno / Estado / Ninguno; actual Estado), Ordenar por (Última
  actualización), Filtros (Última actividad, Entorno, Mostrar automatizaciones,
  Mostrar complementos), Solo archivadas, Avanzado.
- **Buscador «fastpick»** (640×547): prefijo «Conversaciones», input «Buscar
  conversaciones…», filtro y lista de opciones 630×32.
- Páginas: **Automatizaciones** (`/sidecars`, «Crear con una petición» + insignia
  «Nuevo», vacío «Aún no hay automatizaciones…»); **Complementos**
  (`/customizations`, pestañas **Marketplace** / **Instalado**; aviso «Los
  complementos añadidos se sincronizan con Antigravity remoto»; Instalado 1
  Swarm «Integrado», contadores Habilidades y reglas 33, Agentes personalizados
  0, Servidores MCP 0).

### 3.4 Ajustes (modal 1024×812,8, radio 24)

- Barra lateral de 224 con buscador «Buscar ajustes» (206×30) y 16 entradas:
  **Preferencias** (General, Aspecto, Voz, Combinaciones de teclas,
  Notificaciones), **Agente** (Modelos, Uso, Permisos, Navegador), **Sistema**
  (Entornos), proyectos, **Sin proyecto** (Conversaciones, Enviar comentarios) y
  cuenta. Ítems 208×28, radio 8, 14/20 w350; activo rgba(255,255,255,.133).
- **General**: Diseño de la interfaz (**Trabajo del conocimiento** / **Ingeniería
  de software**, tarjetas 306×112 radio 12), Cuadro de entrada (Mensajes en cola:
  Poner en cola / Enviar inmediatamente; Enviar mensaje: Intro / Ctrl+Intro),
  Aplicación (**Evitar la suspensión**, **Mantener en la barra de menús**,
  **Búsqueda automática de actualizaciones**, switches 44×24) y Versión de la
  aplicación `2.43.1`.
- **Aspecto** (título «Apariencia»): Pasos de la conversación (Predeterminado /
  Detallado), Idioma (combobox 211×28), Tema (Sistema/Claro/Oscuro), Contraste
  (Predeterminado/Alto), Fuente, Tamaño, **Toques de temporada**; bloque **Tema
  oscuro** con Preajuste (**Nord**), Fondo `2E3440`, Primer plano `D8DEE9`,
  Énfasis `88C0D0`, vista previa de código y **Ajustes avanzados** (Ancho de la
  conversación Estrecho/Predeterminado/Ancho/Rellenar; Indicador de contexto y
  cuota; Entrada de chat flotante; Modo de lector de pantalla).
- **Voz** (voz, micrófono, volumen) y **Notificaciones** (agente, sonido,
  volumen, abrir preferencias del sistema).
- **Combinaciones de teclas**: página con 3 secciones (Navegación, Conversación,
  Controles de diseño) y muchos atajos nuevos (`Ctrl+K` selector de
  conversaciones, `Ctrl+P` búsqueda de archivos, `Ctrl+T`/`Ctrl+W` pestañas,
  `Ctrl+,` ajustes, `Ctrl+Alt+,` buscar en Ajustes, `Ctrl+B` barra lateral,
  `Ctrl+Mayús+B`/`Ctrl+Alt+B` panel lateral, `Ctrl+Mayús+M` maximizar panel,
  `Ctrl+J`/`Ctrl+\`` terminal, `Ctrl+F` buscar, `Ctrl+D` cancelar generación,
  `Ctrl+/` modelos, `Ctrl+;` proyecto, `Ctrl+.` entorno, `Ctrl+E` pregunta
  paralela, `Ctrl+D`/`Ctrl+Mayús+D` dividir conversación, `Alt+Mayús+P` fijar,
  `Ctrl+Alt+A` archivar…).
- **Modelos**: bloque «Claves de API» (solo clave de Gemini AI Studio visible;
  NO hay sección de enrutamiento de orquestador en esta cuenta).
- **Uso**: plan Starter Quota, cuota semanal 100 %, «Mejorar» (excluido).
- **Permisos**: «Este ordenador» (Turbo) y «Remoto» (Turbo) + **Avanzado**
  (Permisos de herramientas badge **8** → file access rules 8, Terminal commands,
  MCP tools, Plugin permissions; Reglas de acceso a la red → Read URLs), con
  subvistas y pestañas Este ordenador / Remoto; «Permisos de archivos»
  (Lectura/Escritura + Añadir; reglas con combo Permitir + ruta + Editar/Quitar)
  y «Permisos de red» (Lectura de URL).
- **Navegador**: qué abre los enlaces (Navegador externo / integrado), Ubicación
  de descargas (`C:\Users\Usuario\Downloads`, botón Cambiar…), Datos de
  navegación (Gestionar / Borrar), Reglas de actuación del subagente (Editar).
- **Entornos** (`settings-nav-item-Credentials`): **Control remoto** (switch),
  **Secretos de red** (0, «Nunca se exponen… El proxy los inyecta…»),
  **Variables de entorno** (0), **WSL** (Ubuntu + Conectar).
- **Proyectos/Conversaciones**: Carpetas, **presupuesto de personalizaciones**
  («3695 / 20.000 tókenes (18.5 %)»; habilidades 33; complementos 1; servidores
  MCP 0), Zona de peligro (Eliminar proyecto).
- **Cuenta**: telemetría, marketing, ocultar identidad, plan, cerrar sesión,
  eliminar datos de Agentes remotos (excluido).
- **Enviar comentarios**: categorías (incluye «Problema con Remote Control»),
  descripción, pasos, adjuntar captura/logs (excluido como función).

### 3.5 Panel lateral

- Al abrir (`toggle-aux-sidebar`) aparece `side-panel-new-tab-view`
  (619,8×962, padding 40/24/32), «Más acciones» se desplaza y aparece
  **«Maximizar panel»** (`toggle-maximize-pane`). Vista «Nueva pestaña»:
  buscador 571,8×32 placeholder «Buscar o introducir una URL» + tarjetas de
  571,8×32: **Abrir archivo**, **Terminal**, **Navegador**, **Complementos**
  (menú 200×63 con Swarm).

---

## 4. Viabilidad para Opengravity

Criterios: coste cero (solo API del usuario), sin backend propio, Windows
primero, y no fingir una función que no se pueda aplicar.

### Adoptar ya (valor alto, esfuerzo bajo-medio)

| Novedad 2.43 | Por qué encaja | Trabajo |
|---|---|---|
| **Cabecera 46 px y menú de aplicación compacto** (Archivo/Zoom) + «Más acciones» + «Maximizar panel» | Paridad visual medible; sustituye la barra 2.36 | `renderer/app.js`, `styles.css`; medir con CDP |
| **Entorno en el composer** («Copia local» / «Nuevo árbol de trabajo») en lugar de la pastilla de rama | El worktree ya existe (`worktree.cjs`); es la forma 2.43 de exponerlo | renderer + IPC |
| **Ubicación**: dejar «Este ordenador» y **Host SSH** (nuestro `ssh.cjs`), omitir «Remoto» nube | No fingir backend | renderer + IPC ssh |
| **Menú de permisos «Permisos locales»**: Solicitar revisión / Automático / Turbo «De los ajustes» (sin Default) | Nombres semántica 2.43; el motor de permisos ya existe | renderer + i18n |
| **Ajustes rediseñados** con **buscador** y secciones nuevas: Aspecto (tema Norte/claro/oscuro, contraste, fuente, tamaño, idioma, pasos), Navegador (enlaces, descargas, datos), Permisos (local/remoto + Avanzado: archivos/terminal/MCP/complementos/red), Entornos (secretos, variables, WSL), Conversaciones | La mayor parte son datos y pantallas que ya existen en el motor; el rediseño es el hueco visible | `renderer/settings.js`, `index.html`, `styles.css` |
| **Kebab de conversación**: Copiar, **Bifurcar**, **Dividir**, Archivar | Fork/archivar ya hay base de sesiones; split view es UI | renderer + `persistence` |
| **Barra lateral**: Personalizar barra lateral (agrupar por estado/proyecto/repo/entorno, filtros, solo archivadas), atajos `Ctrl+1…8`, secciones Sin leer/Inactivo | Muy visible, sin backend | renderer + estado |
| **Hooks extendidos** (`STOP`, `PRE_INVOCATION`, `POST_INVOCATION`), estado de hooks e importación de hooks de Claude | `hooks.cjs` ya envuelve herramientas; es ampliar el enum de eventos | `electron/hooks.cjs` + pruebas |
| **Herramientas de navegador de red** (`browser_get_network_request`, `browser_list_network_requests`) | La familia de navegador ya tiene 14 herramientas | `electron/browser-*.cjs` |
| **`enter_plan_mode` en dos fases/modelos** + revisión de plan | `plan-mode.cjs` y roles de modelo locales encajan | `electron/plan-mode.cjs`, prompt |
| **Herramientas de estado/plan**: `update_focus`, `update_steps`, `task_boundary`, `workspace_api`, `skill_search`, `schedule`, `send_command_input` | Contratos locales; el despacho por nombre ya existe; `schedule` se apoya en `cron.cjs` | `electron/tools-extra.cjs`/`src/tools` |
| **MCP Apps** | iframes aislados por origen y partición derivada del hash (patrón observado); el MCP básico ya está | `electron/` + renderer |
| **Copiar el patrón `exebox`** para el sandbox de `run_workflow` (Job Objects/ACL, ya tenemos lanzador C#) | Refuerza lo que ya hicimos en `sandbox.cjs` | `electron/sandbox*.cjs` |
| **Búsqueda en ajustes + página de atajos** (lista de 2.43) | Paridad y accesibilidad | renderer |
| **Navegador**: abrir enlaces en interno/externo, carpeta de descargas, datos de navegación | El navegador integrado ya existe | `electron/browser-proxy.cjs`, renderer |
| **`services/settingsService`**: runInBackground / keepComputerAwake / autoCheckForUpdates (bandeja opcional) | Ajustes nativos, sin coste | `electron/main.cjs` |

### Siguiente (valor alto, esfuerzo medio)

- **Teamwork/agentes integrados nuevos** (duo_discover, document_review,
  swe_team, colosseum_simplify, owl deepcoder/deepinvestigator): plantillas y
  prompts sobre el planificador actual; empezar por 1-2.
- **Roles de modelo orquestador/ejecutor** (`enable-orchestrator-model-selection`).
- **Scopes de permisos** `WORKSPACE`, presets `VETTED`/`NONE`, modo automático.
- **Fork de conversación**: al paso histórico, en worktree, con subagentes,
  provenance.
- **Navegador webview** con consentimiento, descargas, formularios y `script
  guard`; `webview_browser` como herramienta.
- **Remote SSH** (nuestro `ssh.cjs` + `remote-project.cjs` → gestor de hosts y
  ventanas remotas).
- **WSL**: conectar la app a una distro («Conectar» en Entornos, «Reopen
  Locally»).
- **Generative UI / URL artifacts** (`.url.json` + `ArtifactMetadata.UserFacing`).
- **Generación de audio/música/speech/video**: solo con proveedor real
  configurado; no botones muertos.
- **Notebooks**: leer/ejecutar además de editar.
- **Marketplace de plugins**: **excluido** por regla; el formato de bundles y la
  importación local sí.

### Experimental o más adelante

- **Computer use Windows/Hub** (flags apagados en Windows; helper firmado,
  preview por MessagePort/WebCodecs). Es plataforma, no paridad de UI.
- **Swarm nativo** (tablero, canales, monitores, grafo) y **Battle Mode**:
  posible con worktrees y flags, con aviso de coste.
- **Workflows en Python con sandbox**; `run_workflow` actual no llega a eso.
- **Electron 44** (evaluar aparte: nativos y empaquetado).
- **Sidecars SDK/gateway**, **harness oneharness**, **base de conocimiento /
  cluster query**: dependen de backend/cuenta.

### No copiar

- Hub, cuentas, planes, cuotas, insignias de plan, marketplace/plugin accounts,
  auth de plugins, telemetría, «Eliminar todos los datos de Agentes remotos».
- **Remoto** (entorno en la nube), **Remote Control / desktopHost / browser
  stream / viewer** (ActuatorService + WebRTC + backend), **Voice mode** (Gemini
  Live), **computer use** como función de paridad, **sidecars**, **ideInstall**
  de Antigravity IDE, **modelos propietarios internos** (`gemini-4-*`,
  `claude-*-5-5` como nombres internos), **prompts/código de terceros**.

---

## 5. Plan propuesto por fases

**Fase 1 — Paridad de shell y ajustes 2.43 (1-2 días).** Cabecera 46 px y menú
de aplicación compacto (Archivo/Zoom), «Más acciones», «Maximizar panel»;
Entorno («Copia local» / «Nuevo árbol de trabajo») y ubicación (Este ordenador /
Host SSH); menú Permisos locales; Ajustes rediseñados con buscador y las
secciones nuevas (Aspecto con temas, Navegador, Permisos, Entornos,
Conversaciones); barra lateral (Personalizar, atajos, secciones); kebab de
conversación (Copiar/Bifurcar/Dividir/Archivar); nuevo panel lateral (tarjetas +
buscador); páginas Automatizaciones/Complementos locales; atajos documentados
en una página. Medir contra 2.43.1 con CDP; `npm test` en verde.

**Fase 2 — Herramientas, hooks y automatización (3-5 días).** Hooks de ciclo de
vida extendidos (STOP/PRE_INVOCATION/POST_INVOCATION + importación Claude + estado),
herramientas de navegador de red, `enter_plan_mode` en dos fases, herramientas de
estado/plan (`update_focus`, `update_steps`, `task_boundary`, `workspace_api`,
`skill_search`, `schedule`, `send_command_input`), MCP Apps, `exebox` para
workflows, URL artifacts/generative UI, más tipos de subagente y `Workspace`.

**Fase 3 — Orquestación y ecosistema (1-2 semanas).** Teamwork con plantillas
nuevas, roles de modelo, permisos por ámbito (`WORKSPACE`, presets `VETTED`/`NONE`),
fork de conversación (paso histórico/worktree/subagentes), navegador webview
con `webview_browser` y guard, SSH remoto y WSL, notebooks de ejecución;
Swarm/Battle Mode tras flag y aviso de coste.

**Fase 4 — Plataforma.** Evaluar Electron 44 y computer use Windows solo si hay
necesidad real; remedir la UI y el empaquetado.

---

## 6. Incógnitas y límites

- No hay asar 2.36 para diff por ficheros: la comparación es contra lo
  documentado en `antigravity-2.36.md`, no contra el árbol 2.36.
- El escaneo del binario es estático: los flags `enable-*` son defaults de
  compilación, no prueba de activación para este usuario. No se ejecutó ningún
  turno del agente (Swarm, Teamwork, Battle Mode, webview_browser, computer use
  y agentes remotos son estáticos, no vistos funcionando).
- La UI se midió en vivo a 1920×1016 y en español; no a 1440×900. No se abrió
  conversación (Overview/Review), ni terminal/navegador/archivo del panel
  lateral, ni el submenú «Avanzado» de la barra lateral, ni el menú de esfuerzo
  del modelo, ni las subvistas de permisos de terminal/MCP/complementos.
- Las medidas de componentes de 2.36 se tomaron en inglés y a 1440×900: la
  comparación exacta requiere remedir 2.43.1 y Opengravity a la misma ventana e
  idioma.
- Evidencia cruda: `%TEMP%\agy243\asar` (asar extraído),
  `%TEMP%\agy243\informe-motor-243.md` (escaneo del binario) y
  `%TEMP%\agy243\informe-ui-243.md` (medición CDP, con JSON y capturas). El
  asar 2.36 en `%TEMP%\agy-236` ya no existe.


---

## 7. Fase 1 implementada (2027-01-01, parcial)

Aplicado y medido en vivo con CDP (Opengravity 0.3.1 + cambios, ventana
1440×900):

- **Cabecera 46 px** (`.titlebar`; `titleBarOverlay` 46). Sustituye la barra de
  cuatro menús de 2.36 por el **menú de aplicación compacto**: disparador
  `app-logo-menu-trigger` 42×28 (logo 22, chevron 14) en x=12, con submenús
  **Archivo** (Nueva conversación `Ctrl+N`, Crear proyecto, Abrir paleta de
  comandos `Ctrl+Mayús+P`; panel 281 px) y **Zoom** (Ampliar/Reducir/Restablecer;
  160 px), más versión y Buscar actualizaciones.
- **Menú de app**: 167×121, radio 12, filas de 27 px (2.43: 161,7×122,7,
  filas 26,6). Nace a 42 px del borde superior.
- **Maximizar panel** (`btn-maximize-pane`): botón nuevo en la barra del panel;
  visible solo con un panel lateral abierto; alterna `is-aux-maximized` y se
  sincroniza al cerrar el panel.
- **Entorno en el composer**: la pastilla de rama pasa a
  `environment-selector-trigger` («Copia local», 115,4×28; 2.43: 110,4×28) con
  el menú de 320×101,1: **Copia local** / **Nuevo árbol de trabajo** y la nota
  «Los árboles de trabajo están disponibles para repositorios de Git» (2.43:
  320×100,1). La rama ya no se pinta en el composer.
- **Permisos locales**: `btn-turbo` abre el menú de 588×175,7 (2.43: 588,3×172,7)
  con la cabecera «Permisos locales» y las tres filas descritas
  (`permissions-preset-option-default/auto/turbo`): Solicitar revisión /
  Automático / Turbo; la opción activa lleva la etiqueta «De los ajustes».
  El motor conserva sus valores (`Request Review`, `Auto (Preview)`, `Turbo`).
- **Ajustes**: buscador «Buscar ajustes» (206×30) que filtra la navegación;
  barra lateral de 224 px; modal `min(812.8px, 80vh)`; grupos Preferencias /
  Agente / Sistema / Proyectos / Fuera de proyecto; nueva sección **Permisos**
  (Este ordenador + Permisos de herramientas 8 + Reglas de acceso a la red; los
  subpaneles pasan a colgar de ella) y el bloque de permisos sale de General.
- **Menú de conversación** (kebab): Abrir, Renombrar, Copiar nombre, Copiar ID,
  Exportar como Markdown, Borrar.
- **Personalizar barra lateral** (`btn-display-options`): Agrupar por
  Proyecto/Ninguno y Ordenar por Última actualización/Más antiguas primero;
  persiste en `sidebarGroupBy` / `sidebarSort` y re-renderiza la lista.
- **Atajos reales de 2.43.1**: `Ctrl+B` (barra lateral), `Ctrl+Shift+B` (panel
  lateral), `Ctrl+J`/`Ctrl+\`` (terminal), `Ctrl+,` (ajustes),
  `Ctrl+Alt+,` (buscar en Ajustes), `Ctrl+/` (selector de modelos) y `Ctrl+;`
  (selector de proyectos); la página «Combinaciones de teclas» lista los
  atajos por secciones (Navegación / Conversación).
- **Panel lateral**: buscador 543×32 con «Buscar o introducir una URL» y cuatro
  tarjetas de 543×32: Abrir fichero / Terminal / Navegador / Complementos
  (2.43: 571,8×32 con el panel de 590 px; la medida depende del ancho del panel).
  «Más acciones» abre Complementos; la entrada de la barra lateral pasa a
  llamarse Complementos (antes Personalizaciones).
- **Preset «Automático» con semántica real** (`electron/permisos-auto.cjs` +
  `guardTool`): decide sin diálogo lo rutinario y pide revisión para comandos
  destructivos (`rm`, `del`, `format`, `kill`, `git push --force`,
  `git reset --hard`, `iex`/`curl | bash`, `reg add`…), rutas fuera del
  workspace (en la escritura, en `cwd` o en la línea de comandos) y
  herramientas MCP. Turbo sigue sin preguntar; Solicitar revisión pregunta por
  toda escritura/comando/red. 6 pruebas nuevas (`test/permisos-auto.test.mjs`).
- **Ajustes › Entornos** (`data-section="environments"`): variables de entorno
  del usuario (`prefs.envVars`, «CLAVE=valor» por línea) que `run_command`
  añade al entorno —las claves con KEY/TOKEN/SECRET/PASSWORD/CREDENTIAL/AUTH se
  descartan— y acceso directo a «Reglas de acceso a la red». Medido en vivo:
  la sección abre con el textarea y «Abrir» navega a la sección de red
  («Reglas de acceso a la red»). 2 pruebas nuevas (`test/entorno-vars.test.mjs`).
- **Projects «+»**: menú «Nuevo proyecto / Host SSH…» (antes abría el diálogo
  de carpeta directamente); Host SSH… abre Ajustes › General › SSH Remote.
- **WSL (backend real)**: IPC `wsl:list` (`wsl.exe -l -q`), prefs
  `wslEnabled`/`wslDistro` y en `run_command` el comando se lanza con
  `wsl.exe -d <distro> --cd /mnt/<letra>/... -- bash -lc "<comando>"` cuando
  está activado. En esta máquina detecta la distro «Ubuntu» (la sección la
  muestra en vivo), pero el arranque falla con
  `HCS_E_HYPERV_NOT_INSTALLED`: la virtualización está desactivada en el
  firmware, así que WSL no se pudo probar en ejecución (el test se salta en
  ese caso).
- **Atajos nuevos**: `Ctrl+T` (nueva conversación), `Ctrl+W` (cierra pestaña
  activa, si no panel de editor, si no panel lateral), `Ctrl+L` (foco al cuadro
  de mensaje), `Ctrl+F` (busca conversaciones y enfoca el buscador) y `Ctrl+D`
  (cancela el turno en curso). Medidos con CDP: `Ctrl+L` enfoca
  `composer-input`, `Ctrl+F` abre la búsqueda con foco en `search-input`.
- **Barra lateral**: contadores en las cabeceras de Projects / Conversations /
  Inactive y sección plegable **Inactive** para conversaciones con más de 7
  días sin cambios (se excluyen de Conversations). «Sin leer» no se pinta: la
  UI es de un solo hilo activo y no hay eventos de hilos en segundo plano que
  marquen no leídos.

Sin medir en vivo (requieren más datos o backend): variante de saludo A/B,
modelo Helium, etiqueta de cuenta, Voz, Uso/planes, Marketplace/Complementos,
estado con conversación abierta, ventana 1440×900 contra 2.43.1 (las medidas
del laboratorio 2.43.1 son a 1920×1016).

Pendiente de la Fase 1:

- Menú «Más acciones»: fila única Complementos (2.43 la abre como submenú con
  los plugins instalados; no hay lista de plugins instalados que mostrar).
- Mover a la cabecera el conmutador de barra lateral, atrás/adelante y buscador
  (2.43 los tiene en la cabecera del panel, no en la barra lateral), y controles
  de ventana propios.
- Página de **Combinaciones de teclas**: lista ya los atajos implementados;
  faltan los de pestañas/foco/selección de 2.43 (`Ctrl+T/W`, `Ctrl+L`,
  `Ctrl+F`, `Ctrl+D` cancelar, `Ctrl+E` pregunta paralela, `Alt+↑/↓`…).
- Ajustes → **Navegador**: tiene «Browser Actuation Rules» que abre las reglas
  de red (no es una tabla propia dentro de Navegador).
- Ajustes → **Entornos**: WSL hecho (ver arriba, no ejecutable en esta máquina
  por virtualización desactivada); **Control remoto** sin backend: no se pinta.
- Barra lateral: «Sin leer» sin backend de hilos en segundo plano.
- Controles de ventana: se mantienen los nativos del sistema
  (`titleBarOverlay`, 46 px); no se añadieron botones propios para no duplicar
  los del sistema ni perder el redimensionado nativo.
- Fase 2 parcial: `update_steps` / `update_focus` implementados (checklist del
  turno visible sobre el composer, `#task-steps`, 760×106 medido con CDP; se
  limpia al abrir conversación nueva). Ver §8.
- Fase 2+ restante (hooks de ciclo de vida, herramientas de plan/estado
  restantes, orquestación, plataforma): ver §5.


---

## 8. Fase 2 — primer bloque (2027-01-01)

- **`update_steps`** (`tools-extra.cjs`): publica/actualiza la checklist del
  turno; estados `pending` / `in_progress` / `completed` / `skipped` (cualquier
  otro cae a `pending`), máximo 40 pasos de 200 caracteres. Devuelve
  «Tareas actualizadas (hechas/total)».
- **`update_focus`**: declara en una frase el foco actual; se muestra en la
  cabecera de la checklist.
- **Cableado**: ambas se registran en los dos catálogos de herramientas del
  proceso principal y emiten `chat:event` `task_steps` / `task_focus`; el
  renderer pinta `#task-steps` (cabecera «foco (hechas/total)», filas con
  estado; completadas tachadas, en curso en negrita) y lo limpia al crear una
  conversación nueva. Medido con CDP: 760×106, tres filas con clase
  `is-completed` / `is-in_progress` / `is-pending`; tras `limpiarTaskSteps()`
  queda oculto.
- Pruebas: `test/tareas-herramientas.test.mjs` (3).

- **`skill_search`** (`skills.cjs`): busca skills por palabras en nombre (+5),
  descripción (+3) y cuerpo (+1), top 10, devuelve ruta y descripción.
- **`task_boundary`** (`tools-extra.cjs`): marca el paso de fase
  (`title`, `summary`), emite `chat:event` `task_boundary` y el renderer lo
  muestra como aviso «Fase: …».
- **Hooks de ciclo de vida** (`electron/hooks-ciclo.cjs`): lee
  `.opengravity/hooks.json` y `.claude/settings.json` (formato Claude Code,
  `{hooks:{PreToolUse|PostToolUse|Stop:[{matcher?,hooks:[{type:'command',command}]}]}}`,
  también la forma simple `{command,matcher?}`). `conHooks` ejecuta
  **PreToolUse** antes de la herramienta (bloquea con salida 2 o
  `{"decision":"block"|"permissionDecision":"deny"}`) y **PostToolUse**
  después (sus avisos se añaden al resultado). **Stop** se ejecuta al acabar el
  turno y su aviso se envía como evento `hook_stop` (el renderer lo muestra con
  `addNotice`); no reabre el turno. Timeout de 15 s por comando, stdin JSON con
  el payload, `OG_HOOK_EVENT` / `OG_HOOK_TOOL` en el entorno. Pruebas:
  `test/hooks-ciclo.test.mjs` (6) y `test/herramientas-fase2.test.mjs` (5).

- **Hooks globales**: `leerHooks` lee también `~/.claude/settings.json` y
  `~/.opengravity/hooks.json` (antes de los del proyecto, que se suman).
- **Stop bloqueante encadena otro turno**: el handler `chat:send` pasó a
  `manejarChatSend`; si un hook Stop devuelve bloqueo, tras 300 ms se lanza un
  segundo turno con el motivo (`__stopHookContinuation: true`, una sola vez).
- **`workspace_api`** (`electron/workspace-api.cjs`): `info` (ruta, rama git,
  nº de cambios), `changed_files` (git status --porcelain) y `outline`
  (declaraciones de nivel superior en TS/JS/Python/C-family/Ruby por
  heurística; rechaza rutas fuera del workspace). Registrado en los dos
  catálogos; pruebas en `test/workspace-api.test.mjs` (3).

- **URL artifacts / generative UI** (parcial): herramienta `render_ui`
  (`title`, `html` ≤ 50 KB) que emite `chat:event` `ui_artifact`; el renderer
  añade una tarjeta `.ui-artifact` al hilo con iframe `sandbox="allow-scripts"`
  (sin same-origin) y `srcdoc`. Medido con CDP: tarjeta 760×355, título, sandbox
  y srcdoc correctos. Pruebas en `test/herramientas-fase2.test.mjs` (+2).

- **Artifacts por URL**: `render_ui` acepta `url` (http(s) pública; rechaza
  localhost/red local/file:) y el iframe carga `src` en vez de `srcdoc`, con el
  mismo `sandbox="allow-scripts"`. Pruebas en `test/herramientas-fase2.test.mjs`
  (+1).

- **MCP Apps** (`electron/mcp-apps.cjs` + cableado en el registro de tools
  MCP): `extraerAppMcp(resultado)` busca HTML `text/html` en `content`/`resources`
  (máx. 50 KB) o un `resourceUri` http(s) público en `_meta` y lo emite como
  `chat:event` `ui_artifact`, que el renderer pinta en la tarjeta sandbox ya
  existente. Rechaza `ui://`/esquemas raros y red local; título desde
  `_meta.title`/`title`/`<title>`. Pruebas: `test/mcp-apps.test.mjs` (14).
  `webview_browser` equivale aquí a las herramientas `browser_*` existentes
  sobre el navegador integrado (`<webview>`), no se añade una segunda capa.

---

## 9. Fase 3 — primer bloque (2027-01-01)

- **Fork de conversación** (`electron/fork-conversation.cjs` + IPC `sessions:fork`
  + preload `forkSession` + entrada «Bifurcar conversación» en el kebab):
  `crearSesionBifurcada` clona el historial hasta el índice indicado (por
  defecto, todo), título `«… (fork)»`, `parentSessionId`; el handler crea una
  sesión nueva en el almacén, la rellena y la renombra. Pruebas:
  `test/fork-conversation.test.mjs` (12).
- **Teamwork y roles de modelo** (`electron/teamwork.cjs`): 3 plantillas
  (`revision-paralela`, `implementar-y-verificar`, `investigar`) con roles y
  prompts que llevan la tarea incrustada; `rolesDeModelo(prefs)` resuelve
  `modelRoles.principal/rapido/razonamiento` con fallback a `prefs.model`.
  Herramienta `teamwork` (`list` / `create`) registrada en el bucle principal,
  que muestra plantillas y modelo por rol. Pruebas: `test/teamwork.test.mjs`
  (18).
- **Permisos por ámbito y presets 2.43** (`electron/permisos-auto.cjs` + puerta
  `guardTool` en `main.cjs`): `normalizarPreset` acepta `VETTED`/`AUTO`/`NONE`
  (y los nombres de la UI «Request Review»/«Auto (Preview)»/«Turbo» como
  alias); el ámbito `WORKSPACE` lee `prefs.workspacePermissions[cwd][tool]`
  (ruta normalizada, sin separador final y en minúsculas en Windows) con
  precedencia workspace > permiso global por herramienta > preset; un `deny`
  global no se levanta desde el workspace. Un preset desconocido cierra en
  fallo (`VETTED`): no degrada a Turbo. `tools:list` devuelve `permission` (el
  permiso global que edita Ajustes) y `effectivePermission` (con el ámbito del
  proyecto abierto); el catálogo se relee al abrir Tool Permissions. Pruebas:
  `test/permisos-puerta.test.mjs` (14), `test/permisos-auto.test.mjs` (8).

- **Teamwork editable desde Ajustes** (`renderer/settings.js` subpanel
  `teamwork` dentro de Complementos; IPC `teamwork:templates` en `main.cjs` +
  preload; `electron/teamwork.cjs`): modelos por rol (`prefs.modelRoles`,
  vacío = modelo actual), lista de plantillas con origen Integrada / Modificada
  / Personalizada, editor de nombre, descripción y prompt por miembro,
  «Restablecer» en las modificadas, «Eliminar» en las propias y «Nueva» (dos
  roles). `normalizarPlantilla` sanea las de `prefs.teamworkTemplates` (id,
  rol, longitudes, deduplicación, máximo 8 miembros) y la herramienta
  `teamwork list` ya incluye las personalizadas. Medido en vivo con CDP:
  lista las 3 integradas, editar guarda el override, aparece «Modificada» +
  «Restablecer» y restablecer lo borra. Pruebas: `test/teamwork.test.mjs` (18).
- **Ejecución de notebooks** (`electron/notebook.cjs` acción `execute` de
  `edit_notebook`): corre las celdas elegidas (`cellIndex` opcional; `null` =
  todas) en **un mismo proceso** por lenguaje (`python`, `javascript` con
  contexto `vm` compartido, `bash`), en un directorio temporal que se borra al
  terminar; cada celda guarda su salida en `outputs` y su `execution_count`
  (errores como `output_type: error`), y el resumen vuelve al agente. El guion
  se ejecuta en la carpeta del cuaderno, espera hasta terminar
  (`__esperarHastaTerminar` en `run_command`, sin pasarlo a segundo plano ni
  despertar al agente), el diálogo de permiso muestra las celdas, el comando
  interno pasa por el monitor de seguridad y los hooks de `run_command` (con
  `__codigoCuaderno`), y `guardTool` registra snapshot para «deshacer». En la
  puerta, `execute` cuenta como comando (VETTED/AUTO preguntan), nunca como
  escritura; en el CLI solo lo autorizan reglas `command`. Pruebas:
  `test/notebook.test.mjs` (38; python real si está instalado, bash simulado).
- **Swarm y Battle Mode** (`electron/swarm.cjs` + herramienta `swarm` en
  `main.cjs`): `action=list` muestra roles y estado; `create` devuelve
  orquestador + seguidores (1-8, por defecto 3) con la tarea incrustada;
  `battle` crea un worktree por candidato (2-4, por defecto 2; 1-50 turnos,
  por defecto 12) con `worktree.cjs` y devuelve prompt por candidato + juez +
  aviso de coste (el coste de API se multiplica por N). Si falla un candidato,
  cierra los worktrees ya creados (`limpiado`). Tras el flag `swarmEnabled`
  (Ajustes › Complementos › Swarm, con aviso de coste) y clasificada como
  comando en la puerta (VETTED/AUTO preguntan; `list` es lectura). Pruebas:
  `test/swarm.test.mjs` (11).
- **WSL y SSH**: botón **Conectar** en Ajustes › Entornos › WSL (`wsl:test` →
  `electron/wsl.cjs` `probarDistro`, `wsl.exe -d <distro> -- echo ok`): si
  responde, selecciona la distro y activa `wslEnabled`; si no, muestra el
  error real (en esta máquina «WSL2 no se puede iniciar porque la
  virtualización no está habilitada», verificado en vivo). SSH: hosts
  guardados (`prefs.sshHosts`) con Guardar host / Usar / Quitar junto a la
  configuración de host, prueba, terminal, proyecto espejo y montaje directo.
  Pruebas: `test/wsl.test.mjs` (9).
- **Cierre de los dos defectos de la revisión QA**:
  - **Ámbito WORKSPACE desde Ajustes** (`renderer/settings.js` `renderTools`,
    IPC `tools:set-permission` en `main.cjs` + `preload.setToolPermission`):
    cada herramienta tiene dos selectores (global y proyecto abierto) y la
    descripción muestra el permiso efectivo y su origen («Efectivo: allow
    (proyecto)»). El canal valida el ámbito con `normalizarScope` (solo GLOBAL
    y WORKSPACE se fijan aquí), escribe `toolPermissions` o
    `workspacePermissions[clave]` reutilizando la clave existente, persiste y
    devuelve los tres permisos; `tools:list` añade `workspacePermission`.
    `normalizarWorkspace` resuelve enlaces con `realpathSync.native` (junctions,
    accesos directos y nombres 8.3 de Windows caen en la misma clave). Pruebas:
    `test/permisos-puerta.test.mjs` (14).
  - **Error de WSL legible**: `decodificarWsl` (`electron/wsl.cjs`) lee la
    salida de `wsl.exe` como UTF-16LE (con o sin BOM) o UTF-8; se usa en
    `probarDistro` (con `encoding: 'buffer'`) y en `wsl:list`. En `run_command`
    con WSL activo se lanza `wsl.exe` con `WSL_UTF8=1` para que sus diagnósticos
    salgan en UTF-8 (si no, `chunk.toString()` los volvía ilegibles y el test de
    `test/entorno-vars.test.mjs` fallaba en un entorno sin `WSL_UTF8`). Pruebas:
    `test/wsl.test.mjs` (9).
  - **Tracebacks sin rutas temporales**: `ocultarCarpetaTemporal` sustituye la
    carpeta `og-nb-*` por `<temporal>` en las salidas guardadas de las celdas.
    Pruebas: `test/notebook.test.mjs` (38).
  - Etiqueta «Connection» traducida (`renderer/i18n-strings.js`).
  - **Iconos válidos**: `terminal` y `addProject` tenían un `|` entre subrutas
    (`Z|M`), origen de los 4 errores de consola `<path> attribute d`; se
    sustituye por un espacio y `test/icons.test.mjs` valida todas las rutas con
    un analizador de comandos SVG.

Pendiente de Fase 3: verificar SSH contra un host real (no hay ninguno en esta
máquina; el flujo sigue siendo el de §7/§9) y WSL en ejecución (bloqueado por
virtualización desactivada).

## 10. Fase 4 — Electron 44 (2027-01-01)

Adoptada: `package.json` pasa de `electron ^33.2.0` (33.4.11) a **44.13.4**
(Chromium 152.0.7977.169, misma familia que el Electron 44.9.1 de 2.43.1). No
hay cambios de código de la app: `@lydell/node-pty` es N-API y sigue cargando
sin reconstruir (`@electron/rebuild` solo pasa por `cpu-features`).

Verificado en esta máquina:

- `npm run typecheck` y `npm test` sin `WSL_UTF8` en el entorno: **752
  pruebas, 751 pasan, 0 fallan, 1 skip (WSL)**.
- Icono `edit` añadido (faltaba para `data-icon="edit"` del buscador);
  `test/icons.test.mjs` cruza los `data-icon` de `index.html` y los
  `Icon('…')` literales contra el set y valida las rutas SVG inline.
- En vivo con Electron 44 aislado + CDP: la app abre (`Chrome/152`), 0 errores
  ni avisos de consola (los 4 `<path> attribute d` desaparecen con los iconos
  corregidos), Ajustes (Permisos con 53 filas × 2 selectores), Complementos ›
  Teamwork/Swarm, Aplicación › SSH y Entornos › WSL cargan; **PTY real**:
  `terminalStartPty` + `Write-Output PTY_OK_44` devuelve la salida por
  `terminal:data` y `terminalPtyKill` la cierra.
- `npm run dist`: `Opengravity-Setup-0.4.0.exe` y `Opengravity-0.4.0.exe` con
  Electron 44.13.4 (sin firma Authenticode, como hasta ahora).
- `npm run verify:installer`: entrega «14 bien, 2 avisos, 0 problemas»,
  instalación NSIS silenciosa, arranque con CDP, selector «No Project»,
  terminal con proceso hijo, cierre sin huérfanos y desinstalación limpia.
- `Opengravity.exe` desempaquetado: arranca desde `release/win-unpacked` con
  PTY disponible y sin errores de consola.

No se ha probado: macOS/Linux, firma Authenticode, actualización desde una
instalación 0.3.1 existente (el feed `latest.yml` va con la release) y la LAN
de pruebas. WSL real y SSH real siguen sin poder verificarse aquí.
