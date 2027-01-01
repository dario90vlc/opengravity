'use strict';

/*
 * Política del preset «Auto (Preview)» (2.43.1: «Decide automatically whether
 * commands run»). Decide sin diálogo lo rutinario y pide revisión solo cuando
 * la acción es destructiva, sale del workspace o es opaca (MCP).
 */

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

module.exports = { decideAuto, dentroDelWorkspace, COMANDOS_PELIGROSOS };
