'use strict';

/*
 * Política del preset «Auto (Preview)» (2.43.1: «Decide automatically whether
 * commands run»). Decide sin diálogo lo rutinario y pide revisión solo cuando
 * la acción es destructiva, sale del workspace o es opaca (MCP).
 */

const fs = require('node:fs');
const path = require('node:path');

/** Comandos que nunca se ejecutan en automático sin preguntar. */
const COMANDOS_PELIGROSOS = [
  /\b(rm|del|erase|rd|rmdir|remove-item)\b/i,
  /\bformat(-volume)?\b/i,
  /\b(shutdown|restart-computer|stop-computer)\b/i,
  /\b(taskkill|kill|pkill|killall|stop-process)\b/i,
  /\bdiskpart\b/i,
  /\b(clear-disk|remove-partition|format-volume)\b/i,
  /\bdd\b[^|;&]*\bof=/i,
  /\bgit\s+push\b[^|;&]*(--force\b|\s-f\b|--force-with-lease\b)/i,
  /\bgit\s+reset\s+--hard\b/i,
  /\bgit\s+clean\b[^|;&]*\s-[a-z]*f/i,
  /\bgit\s+checkout\s+--\s/i,
  /\bgit\s+branch\s+-D\b/i,
  /\bgit\s+restore\b/i,
  /\b(iex|invoke-expression)\b/i,
  /\b(irm|iwr|invoke-webrequest|invoke-restmethod|curl|wget)\b[^|;&]*\|[^|;&]*\b(iex|invoke-expression|sh|bash|zsh|pwsh|powershell|cmd|node|python|python3|perl)\b/i,
  /\b(reg\s+(add|delete)|set-itemproperty|new-itemproperty|takeown|icacls|sc\s+(delete|stop|config))\b/i,
  /-encodedcommand\b/i,
  /\b(remove-itemproperty|clear-item|rename-item)\b/i,
];

/*
 * Presets y ámbitos de la puerta de permisos (Antigravity 2.43.1).
 *
 * La UI guarda los presets con sus nombres históricos («Request Review»,
 * «Auto (Preview)», «Turbo»); el motor 2.43 los nombra VETTED, AUTO y NONE.
 * `normalizarPreset` acepta ambas formas para que la puerta no dependa de cuál
 * llegue. El ámbito WORKSPACE permite reglas por herramienta válidas solo en
 * el workspace abierto, sin tocar el permiso global de Ajustes.
 */
const PERMISSION_SCOPES = ['ONCE', 'CONVERSATION', 'WORKSPACE', 'PROJECT', 'GLOBAL'];

function normalizarPreset(preset) {
  let valor = String(preset ?? '').trim();
  const prefijo = 'AGENT_PERMISSION_PRESET_';
  if (valor.toUpperCase().startsWith(prefijo)) valor = valor.slice(prefijo.length);
  const minusculas = valor.toLowerCase();
  if (minusculas === 'vetted' || minusculas === 'request review' || minusculas === 'default') {
    return 'VETTED';
  }
  if (minusculas === 'auto' || minusculas.startsWith('auto ')) return 'AUTO';
  if (minusculas === 'none' || minusculas === 'turbo') return 'NONE';
  // Un valor desconocido (ajuste heredado, errata, «Automatic»…) no puede
  // degradar a Turbo: cierra en fallo y pide revisión como VETTED.
  return 'VETTED';
}

function normalizarScope(scope) {
  let valor = String(scope ?? '').trim().toUpperCase();
  const prefijo = 'PERMISSION_SCOPE_';
  if (valor.startsWith(prefijo)) valor = valor.slice(prefijo.length);
  return PERMISSION_SCOPES.includes(valor) ? valor : 'ONCE';
}

/**
 * Clave canónica de workspace: ruta absoluta, sin separador final, minúsculas
 * en Windows. Si la carpeta existe se resuelve con realpath (enlaces, accesos
 * directos y nombres 8.3 de Windows caen en la misma clave que la real).
 */
function normalizarWorkspace(cwd) {
  if (!cwd) return '';
  let absoluta = path.resolve(String(cwd));
  try {
    absoluta = fs.realpathSync.native(absoluta);
  } catch {
    // Ruta aún inexistente (o sin permiso para leerla): queda la resolución léxica.
  }
  const sinFinal = absoluta.replace(/[\\/]+$/, '') || absoluta;
  return process.platform === 'win32' ? sinFinal.toLowerCase() : sinFinal;
}

const DECISIONES_PERMISO = ['allow', 'ask', 'deny'];

/** Permiso explícito de un ámbito WORKSPACE para esta herramienta. */
function permisoPorWorkspace(prefs, toolName, cwd) {
  const tabla = prefs && typeof prefs === 'object' ? prefs.workspacePermissions : null;
  if (!tabla || typeof tabla !== 'object' || !cwd) return 'inherit';
  const objetivo = normalizarWorkspace(cwd);
  let entrada = null;
  for (const [clave, valor] of Object.entries(tabla)) {
    if (normalizarWorkspace(clave) === objetivo) {
      entrada = valor;
      break;
    }
  }
  const decision = entrada && typeof entrada === 'object' ? entrada[toolName] : undefined;
  return DECISIONES_PERMISO.includes(decision) ? decision : 'inherit';
}

/**
 * Precedencia de permisos explícitos: workspace > global por herramienta.
 * Un `deny` global no se puede levantar desde un workspace; el resto del
 * permiso de workspace sí gana sobre el global.
 */
function permisoExplicito(prefs, toolName, cwd) {
  const global = DECISIONES_PERMISO.includes(prefs?.toolPermissions?.[toolName])
    ? prefs.toolPermissions[toolName]
    : 'inherit';
  const workspace = permisoPorWorkspace(prefs, toolName, cwd);
  if (global === 'deny' || workspace === 'deny') return 'deny';
  if (workspace === 'allow' || workspace === 'ask') return workspace;
  return global;
}

function esMutacionDe(toolName, args) {
  if (toolName === 'edit_notebook') {
    return ['add', 'update', 'delete', 'create'].includes(String(args?.action ?? '').toLowerCase());
  }
  return toolName === 'write_file' || toolName === 'edit_file' || toolName === 'multi_replace';
}

function esComandoDe(toolName, args) {
  return (
    toolName === 'run_command' ||
    toolName === 'run_workflow' ||
    toolName === 'run_extension_code' ||
    toolName === 'run_tests' ||
    toolName === 'generate_image' ||
    // Ejecutar celdas de un cuaderno corre código: se trata como comando.
    (toolName === 'edit_notebook' &&
      String(args?.action ?? '').toLowerCase() === 'execute') ||
    // Swarm/Battle crea worktrees y lanza subagentes: como un comando.
    (toolName === 'swarm' && String(args?.action ?? 'list').toLowerCase() !== 'list')
  );
}

function esProgramacionDe(toolName) {
  return toolName === 'notify_user' || toolName === 'schedule';
}

/**
 * Decide la puerta de permisos completa: permiso explícito (workspace/global) y,
 * si queda en `inherit`, el preset normalizado.
 * Devuelve `{ explicit, preset, writes, needsAsk }`.
 */
function evaluarPuerta({ preset, prefs, tool, args, cwd }) {
  const nombre = typeof tool === 'string' ? tool : tool?.name;
  const mcp = typeof tool === 'object' && tool?.mcp === true;
  const explicit = permisoExplicito(prefs, nombre, cwd);
  const norm = normalizarPreset(preset);
  const writes = esMutacionDe(nombre, args);
  const comando = esComandoDe(nombre, args);
  const programacion = esProgramacionDe(nombre);
  const presetAsks =
    norm === 'VETTED' && (writes || comando || programacion || mcp);
  const autoAsks =
    norm === 'AUTO' &&
    !decideAuto({ tool: { name: nombre, mcp }, args, cwd }).allow;
  const needsAsk =
    explicit === 'ask' ||
    (explicit === 'inherit' && (presetAsks || autoAsks));
  return { explicit, preset: norm, writes, needsAsk };
}

/** ¿La ruta cae dentro del workspace? (true si está dentro o no se puede saber). */
function dentroDelWorkspace(ruta, cwd) {
  if (!ruta || !cwd) return true;
  const absoluta = path.resolve(cwd, ruta);
  const raiz = path.resolve(cwd);
  const rel = path.relative(raiz, absoluta);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** Rutas absolutas o con «..» mencionadas en la línea de comandos. */
function rutasDelComando(comando) {
  const rutas = [];
  const re = /(?:^|[\s"'=])((?:[A-Za-z]:[\\/]|\\\\|\/|\.\.?[\\/])[^\s"']*)/g;
  let m;
  while ((m = re.exec(comando))) {
    const token = m[1];
    // Un `../` suelto o rutas de un solo separador no son destino real.
    if (token === '/' || token === '\\' || token === './' || token === '.\\') continue;
    rutas.push(token);
  }
  return rutas;
}

/**
 * Decide si una herramienta necesita revisión en el preset automático.
 * Devuelve `{ allow: boolean, reason: string }`.
 */
function decideAuto({ tool, args, cwd }) {
  const nombre = typeof tool === 'string' ? tool : tool?.name;
  const mcp = typeof tool === 'object' && tool?.mcp === true;
  if (mcp) return { allow: false, reason: 'herramienta MCP opaca' };

  // Swarm/Battle lanza varios subagentes y worktrees: el preset automático pregunta.
  if (nombre === 'swarm' && String(args?.action ?? 'list').toLowerCase() !== 'list') {
    return { allow: false, reason: 'orquestación multi-agente (Swarm/Battle)' };
  }

  // Ejecutar celdas corre código que el preset no puede leer aquí: mejor preguntar.
  if (nombre === 'edit_notebook' && String(args?.action ?? '').toLowerCase() === 'execute') {
    return { allow: false, reason: 'ejecución de código de un cuaderno' };
  }

  // Escrituras: dentro del workspace sí (con snapshot); fuera, no.
  if (nombre === 'write_file' || nombre === 'edit_file' || nombre === 'multi_replace' || nombre === 'edit_notebook') {
    const ruta = args?.path ?? args?.notebook_path ?? args?.file_path;
    if (!ruta) {
      // Sin ruta legible no se puede comprobar el destino.
      return { allow: false, reason: 'escritura sin ruta comprobable' };
    }
    if (!dentroDelWorkspace(String(ruta), cwd)) {
      return { allow: false, reason: `escritura fuera del workspace: ${ruta}` };
    }
    return { allow: true, reason: 'escritura dentro del workspace' };
  }

  // Comandos y ejecución de código.
  const esComando =
    nombre === 'run_command' ||
    nombre === 'run_workflow' ||
    nombre === 'run_extension_code' ||
    nombre === 'run_tests';
  if (esComando) {
    const comando = String(args?.command ?? args?.code ?? '');
    if (args?.cwd && !dentroDelWorkspace(String(args.cwd), cwd)) {
      return { allow: false, reason: `directorio de trabajo fuera del workspace: ${args.cwd}` };
    }
    for (const re of COMANDOS_PELIGROSOS) {
      if (re.test(comando)) {
        return { allow: false, reason: `comando destructivo o invasivo (${re.source})` };
      }
    }
    for (const ruta of rutasDelComando(comando)) {
      if (!dentroDelWorkspace(ruta, cwd)) {
        return { allow: false, reason: `ruta fuera del workspace en el comando: ${ruta}` };
      }
    }
    return { allow: true, reason: 'comando rutinario dentro del workspace' };
  }

  // Resto de herramientas (lecturas, red, imagen, programación): el preset decide que sí.
  return { allow: true, reason: 'herramienta no destructiva' };
}

module.exports = {
  decideAuto,
  dentroDelWorkspace,
  COMANDOS_PELIGROSOS,
  PERMISSION_SCOPES,
  normalizarPreset,
  normalizarScope,
  normalizarWorkspace,
  permisoPorWorkspace,
  permisoExplicito,
  esMutacionDe,
  esComandoDe,
  esProgramacionDe,
  evaluarPuerta,
};
