'use strict';

/*
 * `workspace_api` (2.43.1): consulta el estado del workspace del proyecto sin
 * salir a herramientas de shell. Acciones:
 *   - info: ruta, rama, cambios sin commitear y nº de ficheros del proyecto.
 *   - changed_files: ficheros modificados/añadidos/borrados según git.
 *   - outline: declaraciones de nivel superior de un fichero de código.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function git(cwd, args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 4000, windowsHide: true }).trim();
  } catch {
    return null;
  }
}

function estadoGit(cwd) {
  const rama = git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (rama === null) return { esRepo: false };
  const crudo = git(cwd, ['status', '--porcelain']) ?? '';
  const cambios = crudo
    .split(/\r?\n/)
    .filter(Boolean)
    .map((linea) => ({ estado: linea.slice(0, 2).trim(), ruta: linea.slice(3).trim() }));
  return { esRepo: true, rama: rama || '(detached)', cambios };
}

/** Declaraciones de nivel superior (heurística por lenguaje, sin parsear entero). */
function esbozo(codigo, extension) {
  const ext = String(extension ?? '').toLowerCase();
  const lineas = codigo.split(/\r?\n/);
  const patrones = [];
  if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'].includes(ext)) {
    patrones.push(/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/);
    patrones.push(/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);
    patrones.push(/^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\(|function|[A-Za-z_$][\w$]*\s*=>)/);
    patrones.push(/^\s*(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/);
  } else if (ext === '.py') {
    patrones.push(/^(?:async\s+)?def\s+([A-Za-z_]\w*)/);
    patrones.push(/^class\s+([A-Za-z_]\w*)/);
  } else if (['.c', '.h', '.cpp', '.hpp', '.cc', '.java', '.kt', '.cs', '.go', '.rs', '.swift'].includes(ext)) {
    patrones.push(/^\s*(?:pub\s+)?(?:export\s+)?(?:public|private|protected|static|final|abstract|async|\s)*?(?:class|struct|interface|enum|func|fn|void|int|char|bool|float|double)\s+([A-Za-z_]\w*)\s*[(<{]/);
  } else if (ext === '.rb') {
    patrones.push(/^\s*(?:def|class|module)\s+([A-Za-z_]\w*[?!]?)/);
  }
  const salida = [];
  for (let i = 0; i < lineas.length && salida.length < 200; i += 1) {
    for (const re of patrones) {
      const m = re.exec(lineas[i]);
      if (m) {
        salida.push({ name: m[1], line: i + 1, kind: lineas[i].trim().split(/\s+/)[0].replace(/^export$/, 'export') });
        break;
      }
    }
  }
  return salida;
}

function makeWorkspaceApiTool(getCwd) {
  return {
    name: 'workspace_api',
    description:
      'Consulta el estado del workspace: info (ruta, rama, cambios), changed_files ' +
      '(ficheros cambiados según git) u outline (declaraciones de nivel superior de un fichero).',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['info', 'changed_files', 'outline'], description: 'Consulta a realizar.' },
        path: { type: 'string', description: 'Fichero (relativo al workspace) para outline.' },
      },
      required: ['action'],
    },
    async execute(args) {
      const cwd = getCwd();
      const accion = String(args?.action ?? 'info');

      if (accion === 'changed_files') {
        const estado = estadoGit(cwd);
        if (!estado.esRepo) return { content: 'El workspace no es un repositorio git.' };
        if (estado.cambios.length === 0) return { content: 'Sin cambios sin commitear.' };
        const lineas = estado.cambios.map((c) => `- [${c.estado || '?'}] ${c.ruta}`);
        return { content: `${estado.cambios.length} ficheros cambiados:\n${lineas.join('\n')}` };
      }

      if (accion === 'outline') {
        if (!args?.path) return { content: 'Falta path para outline.', isError: true };
        const ruta = path.resolve(cwd, String(args.path));
        const rel = path.relative(cwd, ruta);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
          return { content: `La ruta ${args.path} está fuera del workspace.`, isError: true };
        }
        let codigo = '';
        try {
          codigo = fs.readFileSync(ruta, 'utf8');
        } catch {
          return { content: `No se pudo leer ${args.path}.`, isError: true };
        }
        const items = esbozo(codigo, path.extname(ruta));
        if (items.length === 0) return { content: `Sin declaraciones de nivel superior reconocidas en ${args.path}.` };
        const lineas = items.map((it) => `- ${it.name} (línea ${it.line})`);
        return { content: `Declaraciones en ${args.path} (${items.length}):\n${lineas.join('\n')}` };
      }

      // info
      const estado = estadoGit(cwd);
      const partes = [`Workspace: ${cwd}`];
      if (estado.esRepo) {
        partes.push(`Git: rama ${estado.rama}, ${estado.cambios.length} fichero(s) cambiado(s)`);
      } else {
        partes.push('Git: no es un repositorio');
      }
      return { content: partes.join('\n') };
    },
  };
}

module.exports = { makeWorkspaceApiTool, esbozo, estadoGit };
