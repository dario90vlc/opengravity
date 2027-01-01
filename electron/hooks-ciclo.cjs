'use strict';

/*
 * Hooks de ciclo de vida (Antigravity 2.43.1: STOP / PRE_INVOCATION /
 * POST_INVOCATION), con el formato de Claude Code para poder importar sus
 * hooks tal cual:
 *
 *   .opengravity/hooks.json   o   .claude/settings.json → { "hooks": { ... } }
 *
 *   { "hooks": { "PreToolUse": [ { "matcher": "run_command", "hooks": [
 *       { "type": "command", "command": "node scripts/comprueba.mjs" } ] } ],
 *     "PostToolUse": [...], "Stop": [...] } }
 *
 * El comando recibe por stdin un JSON con el evento y `OG_HOOK_EVENT` /
 * `OG_HOOK_TOOL` en el entorno. Bloquea: código de salida 2, o por stdout
 * `{"decision":"block","reason":"..."}` (también
 * `hookSpecificOutput.permissionDecision:"deny"` en PreToolUse).
 * En PostToolUse y Stop, el texto de stdout (o stderr si bloquea) se devuelve
 * como aviso.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const EVENTOS = ['PreToolUse', 'PostToolUse', 'Stop'];

function normalizarEntrada(entrada) {
  if (!entrada || typeof entrada !== 'object') return [];
  // Formato Claude: [{ matcher?, hooks: [{ type, command }] }]
  if (Array.isArray(entrada) && entrada.some((e) => e && Array.isArray(e.hooks))) {
    const lista = [];
    for (const grupo of entrada) {
      if (!grupo) continue;
      const matcher = String(grupo.matcher ?? '').trim();
      for (const h of grupo.hooks ?? []) {
        if (h && typeof h.command === 'string' && h.command.trim()) {
          lista.push({ matcher, command: h.command.trim() });
        }
      }
    }
    return lista;
  }
  // Formato simple: [{ matcher?, command }]
  if (Array.isArray(entrada)) {
    return entrada
      .filter((h) => h && typeof h.command === 'string' && h.command.trim())
      .map((h) => ({ matcher: String(h.matcher ?? '').trim(), command: h.command.trim() }));
  }
  return [];
}

/** Lee los hooks del proyecto desde .opengravity/hooks.json y .claude/settings.json. */
function leerHooks(cwd) {
  const resultado = {};
  for (const ev of EVENTOS) resultado[ev] = [];
  if (!cwd) return resultado;

  const casa = os.homedir();
  const ficheros = [
    // Usuario ( globales), como Claude Code; luego las del proyecto.
    path.join(casa, '.claude', 'settings.json'),
    path.join(casa, '.opengravity', 'hooks.json'),
    path.join(cwd, '.opengravity', 'hooks.json'),
    path.join(cwd, '.claude', 'settings.json'),
  ];
  for (const fichero of ficheros) {
    let datos = null;
    try {
      datos = JSON.parse(fs.readFileSync(fichero, 'utf8'));
    } catch {
      continue;
    }
    const hooks = datos?.hooks ?? datos;
    if (!hooks || typeof hooks !== 'object') continue;
    for (const ev of EVENTOS) {
      const entradas = normalizarEntrada(hooks[ev]);
      if (entradas.length > 0) resultado[ev].push(...entradas);
    }
  }
  return resultado;
}

/** ¿El comando es el primer patron que casa con `toolName`? (vacío o * = todos) */
function casa(matcher, toolName) {
  if (!matcher || matcher === '*') return true;
  if (matcher === toolName) return true;
  try {
    return new RegExp(`^${matcher}$`).test(String(toolName ?? ''));
  } catch {
    return false;
  }
}

function interpretarSalida(salida, error, evento) {
  const texto = String(salida ?? '').trim();
  const err = String(error ?? '').trim();
  const bloqueo = { bloqueado: false, motivo: '', aviso: '' };

  if (texto.startsWith('{')) {
    try {
      const json = JSON.parse(texto);
      const decision = json.decision ?? json.hookSpecificOutput?.permissionDecision;
      const motivo = json.reason ?? json.hookSpecificOutput?.permissionDecisionReason ?? err;
      if (decision === 'block' || decision === 'deny') {
        bloqueo.bloqueado = true;
        bloqueo.motivo = String(motivo || 'bloqueado por hook').slice(0, 800);
        return bloqueo;
      }
      if (typeof json.systemMessage === 'string' && json.systemMessage.trim()) {
        bloqueo.aviso = json.systemMessage.trim().slice(0, 800);
        return bloqueo;
      }
      if (typeof json.additionalContext === 'string' && json.additionalContext.trim()) {
        bloqueo.aviso = json.additionalContext.trim().slice(0, 800);
        return bloqueo;
      }
      return bloqueo;
    } catch {
      // no era JSON: sigue
    }
  }
  if (texto) bloqueo.aviso = texto.slice(0, 800);
  if (err) bloqueo.aviso = bloqueo.aviso || err.slice(0, 800);
  void evento;
  return bloqueo;
}

/**
 * Ejecuta los hooks de un evento. Síncrono, con timeout de 15 s por comando.
 * Devuelve `{ bloqueado, motivo, avisos: string[], ejecutados: number }`.
 */
function ejecutarEvento(evento, payload, cwd, opciones = {}) {
  const vacio = { bloqueado: false, motivo: '', avisos: [], ejecutados: 0 };
  if (!EVENTOS.includes(evento)) return vacio;
  const config = opciones.config ?? leerHooks(cwd);
  let hooks = config[evento] ?? [];
  if (evento === 'PreToolUse' || evento === 'PostToolUse') {
    hooks = hooks.filter((h) => casa(h.matcher, payload?.tool_name));
  }
  if (hooks.length === 0) return vacio;

  const resultado = { bloqueado: false, motivo: '', avisos: [], ejecutados: 0 };
  const entrada = JSON.stringify(payload ?? {});
  const timeout = Number(opciones.timeoutMs ?? 15000);

  for (const hook of hooks) {
    const ejec = spawnSync(hook.command, {
      cwd,
      shell: true,
      input: entrada,
      encoding: 'utf8',
      timeout,
      windowsHide: true,
      env: {
        ...process.env,
        OG_HOOK_EVENT: evento,
        OG_HOOK_TOOL: String(payload?.tool_name ?? ''),
      },
    });
    resultado.ejecutados += 1;
    if (ejec.error && ejec.error.code === 'ETIMEDOUT') {
      resultado.avisos.push(`hook ${evento} agotó el tiempo (${timeout} ms)`);
      continue;
    }
    const salida = interpretarSalida(ejec.stdout, ejec.stderr, evento);
    if (salida.bloqueado || ejec.status === 2) {
      // En PostToolUse un bloqueo no deshace lo hecho: se informa como aviso.
      if (evento === 'PreToolUse' || evento === 'Stop') {
        resultado.bloqueado = true;
        resultado.motivo = salida.motivo || String(ejec.stderr || ejec.stdout || '').trim().slice(0, 800) || 'bloqueado por hook';
        break;
      }
      resultado.avisos.push(salida.aviso || salida.motivo || 'hook devolvió código 2');
      continue;
    }
    if (salida.aviso) resultado.avisos.push(salida.aviso);
  }
  return resultado;
}

module.exports = { leerHooks, ejecutarEvento, normalizarEntrada, casa, EVENTOS };
