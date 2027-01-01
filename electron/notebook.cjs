'use strict';

/**
 * `edit_notebook`: operaciones sobre las celdas de un `.ipynb`.
 *
 * Igual que en Antigravity, con las mismas acciones: `list`, `get`, `add`,
 * `update`, `delete`, `create` y `execute` (2.43 amplió la edición a la
 * ejecución: corre las celdas de código, guarda sus salidas y devuelve el
 * resultado al agente). El fichero es JSON con `cells[]`, cada una con
 * `cell_type` (`code` o `markdown`), `source` (lista de líneas) y, si es código,
 * `outputs` y `execution_count`.
 *
 * Se trabaja sobre el objeto y se escribe al final, así que una acción inválida
 * no deja el cuaderno a medias.
 *
 * La ejecución corre TODAS las celdas elegidas en un mismo proceso (un guion
 * temporal por lenguaje): el estado de una celda (variables, imports, `cd`)
 * llega a la siguiente, como en un kernel de Jupyter. Cada celda deja su
 * salida y su estado en un fichero temporal que se lee al terminar.
 */

const os = require('node:os');
const path = require('node:path');
const fsp = require('node:fs/promises');

const ACCIONES_CELDA = new Set(['list', 'get', 'add', 'update', 'delete', 'create']);
const ACCIONES = new Set([...ACCIONES_CELDA, 'execute']);

/** Alias de lenguaje admitidos por `normalizarLenguaje`. */
const LENGUAJES = {
  python: new Set(['python', 'python3', 'py']),
  javascript: new Set(['javascript', 'js', 'node']),
  bash: new Set(['bash', 'sh', 'shell']),
};

/** Cuaderno vacío con la forma que espera Jupyter. */
function cuadernoVacio() {
  return {
    cells: [],
    metadata: {},
    nbformat: 4,
    nbformat_minor: 5,
  };
}

/** Texto de una celda, uniendo su `source`. */
function textoDeCelda(celda) {
  const fuente = celda?.source ?? celda?.input ?? '';
  return Array.isArray(fuente) ? fuente.join('') : String(fuente);
}

/** Convierte texto en el `source` que usa el formato. */
function fuenteDesde(texto) {
  const lineas = String(texto ?? '').split('\n');
  return lineas.map((linea, i) => (i < lineas.length - 1 ? `${linea}\n` : linea));
}

/** Resumen corto de una celda, para `list`. */
function resumenDeCelda(celda, indice) {
  const texto = textoDeCelda(celda).replace(/\s+/g, ' ').trim();
  const recorte = texto.length > 70 ? `${texto.slice(0, 70)}…` : texto;
  return `${indice} [${celda?.cell_type ?? 'code'}] ${recorte}`;
}

/** Lenguaje del cuaderno (kernelspec o language_info); python por defecto. */
function lenguajeDe(cuaderno) {
  const meta = cuaderno && typeof cuaderno === 'object' ? cuaderno.metadata : null;
  const bruto = meta?.kernelspec?.language ?? meta?.language_info?.name ?? 'python';
  return String(bruto).trim().toLowerCase();
}

/** Normaliza el lenguaje a python | javascript | bash; null si no se soporta. */
function normalizarLenguaje(lenguaje) {
  const valor = String(lenguaje ?? 'python').trim().toLowerCase();
  for (const [nombre, alias] of Object.entries(LENGUAJES)) {
    if (alias.has(valor)) return nombre;
  }
  return null;
}

function comillasPosix(ruta) {
  return `'${String(ruta).replace(/'/g, "'\\''")}'`;
}

/** Guion Python: corre las celdas en un solo proceso con su espacio de nombres. */
function guionPython(celdas, rutaResultado) {
  const carga = Buffer.from(JSON.stringify(celdas), 'utf8').toString('base64');
  return [
    'import base64, contextlib, io, json, traceback',
    '',
    `RESULTADO = ${JSON.stringify(rutaResultado)}`,
    `CELDAS = json.loads(base64.b64decode(${JSON.stringify(carga)}).decode('utf-8'))`,
    'resultados = []',
    "espacio = {'__name__': '__main__'}",
    'for celda in CELDAS:',
    '    buffer = io.StringIO()',
    '    error = False',
    '    try:',
    '        with contextlib.redirect_stdout(buffer), contextlib.redirect_stderr(buffer):',
    "            codigo = compile(celda['code'], '<celda %s>' % celda['index'], 'exec')",
    '            exec(codigo, espacio)',
    '    except BaseException:',
    '        error = True',
    '        buffer.write(traceback.format_exc())',
    "    resultados.append({'index': celda['index'], 'output': buffer.getvalue(), 'error': error})",
    "with open(RESULTADO, 'w', encoding='utf-8') as fichero:",
    '    json.dump(resultados, fichero)',
    '',
  ].join('\n');
}

/** Guion Node: corre las celdas en un solo contexto `vm` compartido. */
function guionJavaScript(celdas, rutaResultado, dirCuaderno) {
  const carga = Buffer.from(JSON.stringify(celdas), 'utf8').toString('base64');
  const literal = (valor) => JSON.stringify(valor);
  return `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const util = require('node:util');
const vm = require('node:vm');
const { createRequire } = require('node:module');

const RESULTADO = ${literal(rutaResultado)};
const CELDAS = JSON.parse(Buffer.from(${literal(carga)}, 'base64').toString('utf8'));
const requerir = createRequire(path.join(${literal(dirCuaderno)}, 'cuaderno.js'));
const resultados = [];
let salida = [];
const capturar = (...partes) => {
  salida.push(partes.map((p) => (typeof p === 'string' ? p : util.inspect(p))).join(' '));
};
const consola = {
  log: capturar, info: capturar, warn: capturar, error: capturar, debug: capturar,
};
const espacio = vm.createContext({
  console: consola,
  require: requerir,
  module: { exports: {} },
  exports: {},
  __dirname: ${literal(dirCuaderno)},
  __filename: path.join(${literal(dirCuaderno)}, 'cuaderno.js'),
  Buffer, process, URL, URLSearchParams, TextEncoder, TextDecoder, structuredClone,
  setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, clearImmediate, queueMicrotask,
});
for (const celda of CELDAS) {
  salida = [];
  let error = false;
  try {
    vm.runInContext(celda.code, espacio, { filename: 'celda-' + celda.index + '.js' });
  } catch (fallo) {
    error = true;
    salida.push(String(fallo && fallo.stack ? fallo.stack : fallo));
  }
  resultados.push({
    index: celda.index,
    output: salida.length > 0 ? salida.join('\\n') + '\\n' : '',
    error,
  });
}
fs.writeFileSync(RESULTADO, JSON.stringify(resultados));
`;
}

/** Guion Bash: las celdas comparten shell; cada una deja salida y código. */
function guionBash(celdas, dirTrabajo) {
  const posix = (valor) => String(valor).replace(/\\/g, '/');
  const lineas = ['#!/usr/bin/env bash'];
  for (const celda of celdas) {
    const salida = posix(path.join(dirTrabajo, `celda-${celda.index}.out`));
    const codigo = posix(path.join(dirTrabajo, `celda-${celda.index}.code`));
    lineas.push('{');
    lineas.push(celda.code);
    lineas.push(`} > ${comillasPosix(salida)} 2>&1`);
    lineas.push(`printf '%s' "$?" > ${comillasPosix(codigo)}`);
  }
  return `${lineas.join('\n')}\n`;
}

/**
 * Oculta la carpeta temporal del guion dentro de las salidas: los tracebacks
 * de python y node citan rutas absolutas del equipo (ruido y dato local).
 */
function ocultarCarpetaTemporal(texto, carpeta) {
  let salida = String(texto ?? '');
  if (!carpeta || salida.length === 0) return salida;
  const variantes = new Set([
    carpeta,
    carpeta.replace(/\\/g, '/'),
    carpeta.replace(/\//g, '\\'),
    JSON.stringify(carpeta).slice(1, -1),
    JSON.stringify(carpeta.replace(/\\/g, '/')).slice(1, -1),
  ]);
  for (const variante of variantes) {
    if (variante.length > 0) salida = salida.split(variante).join('<temporal>');
  }
  return salida;
}

/** Salida de una celda en el formato de `outputs` de nbformat. */
function salidaDeCelda(resultado) {
  const texto = String(resultado?.content ?? '');
  if (resultado?.isError) {
    return {
      output_type: 'error',
      ename: 'ErrorDeEjecucion',
      evalue: texto.slice(0, 500),
      traceback: fuenteDesde(texto.slice(0, 4000)),
    };
  }
  return {
    output_type: 'stream',
    name: 'stdout',
    text: texto.length > 0 ? fuenteDesde(texto) : [],
  };
}

/**
 * Qué celdas ejecutar: una indicada por `cellIndex` o todas las de código con
 * contenido. Devuelve `{ indices }` o `{ error }`.
 */
function celdasAEjecutar(cuaderno, args) {
  const celdas = Array.isArray(cuaderno?.cells) ? cuaderno.cells : [];
  const indice = args?.cellIndex == null ? null : Number(args.cellIndex);

  if (indice !== null) {
    if (!Number.isInteger(indice) || indice < 0 || indice >= celdas.length) {
      return { error: `cellIndex fuera de rango (0-${Math.max(0, celdas.length - 1)}).` };
    }
    if ((celdas[indice]?.cell_type ?? 'code') !== 'code') {
      return { error: `La celda ${indice} es markdown: no se puede ejecutar.` };
    }
    return { indices: [indice] };
  }

  const indices = [];
  celdas.forEach((celda, i) => {
    if ((celda?.cell_type ?? 'code') === 'code' && textoDeCelda(celda).trim().length > 0) {
      indices.push(i);
    }
  });
  return { indices };
}

/** Texto de las celdas que se van a ejecutar, para el diálogo de permiso. */
function detalleDeEjecucion(cuaderno, args) {
  const plan = celdasAEjecutar(cuaderno, args);
  if (plan.error) return plan.error;
  if (plan.indices.length === 0) return '(sin celdas de código que ejecutar)';
  const codigo = plan.indices
    .map((i) => `# Celda ${i}\n${textoDeCelda(cuaderno.cells[i])}`)
    .join('\n\n');
  return codigo.length > 1500 ? `${codigo.slice(0, 1500)}\n…` : codigo;
}

/**
 * Prepara los ficheros de una ejecución en un directorio temporal: guion,
 * comando y (para python/javascript) ruta del JSON de resultados.
 */
async function prepararGuion({ celdas, tipo, dir, dirCuaderno }) {
  if (tipo === 'python') {
    const resultado = path.join(dir, 'resultado.json');
    const guion = path.join(dir, 'guion.py');
    await fsp.writeFile(guion, guionPython(celdas, resultado), 'utf8');
    return { comando: `python "${guion}"`, resultado };
  }
  if (tipo === 'javascript') {
    const resultado = path.join(dir, 'resultado.json');
    const guion = path.join(dir, 'guion.js');
    await fsp.writeFile(guion, guionJavaScript(celdas, resultado, dirCuaderno), 'utf8');
    return { comando: `node "${guion}"`, resultado };
  }
  const guion = path.join(dir, 'guion.sh');
  await fsp.writeFile(guion, guionBash(celdas, dir), 'utf8');
  return { comando: `bash "${String(guion).replace(/\\/g, '/')}"`, resultado: null };
}

/** Lee la salida y el estado de cada celda ejecutada. */
async function leerSalidas({ tipo, dir, resultado, indices, salidaRunner }) {
  const textoRunner = String(salidaRunner?.content ?? '');
  const salidas = new Map();

  if (tipo === 'bash') {
    for (const indice of indices) {
      let output = '';
      let codigo = null;
      try {
        output = await fsp.readFile(path.join(dir, `celda-${indice}.out`), 'utf8');
      } catch {
        // La celda no llegó a ejecutarse (un `exit` anterior o el shell no arrancó).
      }
      try {
        codigo = (await fsp.readFile(path.join(dir, `celda-${indice}.code`), 'utf8')).trim();
      } catch {
        // sin fichero de código
      }
      if (codigo === null) {
        salidas.set(indice, {
          content: textoRunner || 'La celda no llegó a ejecutarse.',
          isError: true,
        });
      } else {
        salidas.set(indice, { content: output, isError: Number(codigo) !== 0 });
      }
    }
    return salidas;
  }

  try {
    const lista = JSON.parse(await fsp.readFile(resultado, 'utf8'));
    if (Array.isArray(lista)) {
      for (const item of lista) {
        salidas.set(Number(item.index), {
          content: String(item.output ?? ''),
          isError: item.error === true,
        });
      }
      if (indices.every((indice) => salidas.has(indice))) return salidas;
    }
  } catch {
    // El guion no llegó a escribir el resultado (intérprete ausente, error propio…).
  }

  const motivo = textoRunner || 'No se pudo ejecutar el guion del cuaderno.';
  for (const indice of indices) {
    if (!salidas.has(indice)) salidas.set(indice, { content: motivo, isError: true });
  }
  return salidas;
}

/**
 * Aplica una acción al cuaderno. Devuelve `{ cuaderno, mensaje, salida }` o
 * `{ error }` sin tocar nada.
 */
function aplicarAccion(cuaderno, args) {
  const accion = String(args?.action ?? '').toLowerCase();
  if (!ACCIONES.has(accion)) {
    return { error: `Acción desconocida: «${accion}». Usa ${[...ACCIONES].join(', ')}.` };
  }
  if (accion === 'execute') {
    // Ejecutar celdas necesita el runner de comandos: lo resuelve la herramienta.
    return { error: 'La acción execute se ejecuta desde la herramienta, no con aplicarAccion.' };
  }

  const celda = cuaderno.cells ?? [];
  const indice = args?.cellIndex == null ? null : Number(args.cellIndex);

  switch (accion) {
    case 'list': {
      if (celda.length === 0) return { mensaje: 'El cuaderno no tiene celdas.', salida: [] };
      return {
        mensaje: `${celda.length} celdas:`,
        salida: celda.map((c, i) => resumenDeCelda(c, i)),
      };
    }

    case 'get': {
      if (indice === null || !Number.isInteger(indice) || indice < 0 || indice >= celda.length) {
        return { error: `cellIndex fuera de rango (0-${Math.max(0, celda.length - 1)}).` };
      }
      return {
        mensaje: `Celda ${indice} (${celda[indice].cell_type}):`,
        salida: [textoDeCelda(celda[indice])],
      };
    }

    case 'add': {
      const tipo = String(args?.cellType ?? 'code') === 'markdown' ? 'markdown' : 'code';
      const nueva = {
        cell_type: tipo,
        metadata: {},
        source: fuenteDesde(args?.cellContent ?? ''),
      };
      if (tipo === 'code') {
        nueva.execution_count = null;
        nueva.outputs = [];
      }

      const posicion =
        indice === null || !Number.isInteger(indice) || indice < 0 || indice > celda.length
          ? celda.length
          : indice;

      celda.splice(posicion, 0, nueva);
      return { mensaje: `Celda ${tipo} añadida en la posición ${posicion}.` };
    }

    case 'update': {
      if (indice === null || !Number.isInteger(indice) || indice < 0 || indice >= celda.length) {
        return { error: `cellIndex fuera de rango (0-${Math.max(0, celda.length - 1)}).` };
      }
      if (args?.cellType) {
        const tipo = String(args.cellType) === 'markdown' ? 'markdown' : 'code';
        celda[indice].cell_type = tipo;
        // nbformat exige outputs/execution_count en celdas code y prohíbe
        // salidas en markdown; al cambiar de tipo hay que normalizar.
        if (tipo === 'markdown') {
          delete celda[indice].outputs;
          delete celda[indice].execution_count;
        } else {
          celda[indice].outputs ??= [];
          celda[indice].execution_count ??= null;
        }
      }
      if (args?.cellContent !== undefined) {
        celda[indice].source = fuenteDesde(args.cellContent);
        // Al cambiar el código, la salida anterior deja de valer.
        if (celda[indice].cell_type === 'code') {
          celda[indice].outputs = [];
          celda[indice].execution_count = null;
        }
      }
      return { mensaje: `Celda ${indice} actualizada.` };
    }

    case 'delete': {
      if (indice === null || !Number.isInteger(indice) || indice < 0 || indice >= celda.length) {
        return { error: `cellIndex fuera de rango (0-${Math.max(0, celda.length - 1)}).` };
      }
      celda.splice(indice, 1);
      return { mensaje: `Celda ${indice} borrada. Quedan ${celda.length}.` };
    }

    case 'create': {
      if (celda.length > 0) {
        return { error: 'El cuaderno ya tiene celdas. Usa `add` para añadir más.' };
      }
      celda.push({
        cell_type: 'code',
        metadata: {},
        source: fuenteDesde(args?.cellContent ?? ''),
        execution_count: null,
        outputs: [],
      });
      return { mensaje: 'Cuaderno creado con una celda de código.' };
    }

    default:
      return { error: 'Acción no soportada.' };
  }
}

/**
 * Herramienta: operar sobre las celdas de un cuaderno de Jupyter.
 *
 * `opciones.ejecutar(comando, ctx, { cwd, lenguaje, codigo })` es el runner de
 * comandos del proyecto (run_command con sus preferencias); `codigo` lleva el
 * texto de las celdas para que el monitor de seguridad y los hooks lo vean.
 * Si falta el runner, las acciones de edición siguen funcionando y `execute`
 * avisa de que no está disponible.
 */
function makeEditNotebookTool(getCwd, opciones = {}) {
  const ejecutarCodigo = typeof opciones?.ejecutar === 'function' ? opciones.ejecutar : null;

  return {
    name: 'edit_notebook',
    description:
      'Lee, edita y ejecuta las celdas de un cuaderno de Jupyter (.ipynb) sin reescribir el ' +
      'fichero entero. Acciones: `list` (índice, tipo y resumen de cada celda), `get` ' +
      '(texto de una celda), `add` (insertar una celda), `update` (cambiar tipo o ' +
      'contenido), `delete` (borrar una), `create` (cuaderno nuevo vacío) y `execute` ' +
      '(ejecutar una celda o todas las de código en un mismo proceso y guardar sus salidas; ' +
      'admite `cellIndex` y `language`).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Ruta del .ipynb.' },
        action: {
          type: 'string',
          enum: [...ACCIONES],
          description: 'Qué hacer con el cuaderno.',
        },
        cellIndex: {
          type: 'number',
          description:
            'Índice de la celda (0-based). Obligatorio para get, update y delete; opcional para execute.',
        },
        cellType: {
          type: 'string',
          enum: ['code', 'markdown'],
          description: 'Tipo de celda, para add y update.',
        },
        cellContent: {
          type: 'string',
          description: 'Contenido de la celda, para add, update y create.',
        },
        language: {
          type: 'string',
          description:
            'Lenguaje para execute (python, javascript o bash). Por defecto, el del cuaderno (kernelspec) o python.',
        },
      },
      required: ['path', 'action'],
    },
    async execute(args, ctx) {
      const relativa = String(args?.path ?? '');
      if (relativa.length === 0) return { content: 'Falta el parámetro `path`.', isError: true };

      const absoluta = path.resolve(ctx?.cwd ?? getCwd(), relativa);
      const accion = String(args?.action ?? '').toLowerCase();

      /*
       * `create` parte de un cuaderno vacío y escribe: sin esta comprobación
       * sobrescribe una libreta existente y borra celdas y salidas, sin
       * checkpoint que lo deshaga.
       */
      if (accion === 'create' && (await fsp.access(absoluta).then(() => true, () => false))) {
        return {
          content: `${relativa} ya existe. Usa \`add\` para añadir celdas o \`update\` para editarlas.`,
          isError: true,
        };
      }

      let cuaderno = cuadernoVacio();

      if (accion !== 'create') {
        let crudo;
        try {
          crudo = await fsp.readFile(absoluta, 'utf8');
        } catch (error) {
          return { content: `No se pudo leer ${relativa}: ${error.message}`, isError: true };
        }

        try {
          cuaderno = JSON.parse(crudo);
        } catch (error) {
          return { content: `${relativa} no es un .ipynb válido: ${error.message}`, isError: true };
        }

        if (!Array.isArray(cuaderno.cells)) cuaderno.cells = [];
      }

      if (accion === 'execute') {
        if (!ejecutarCodigo) {
          return {
            content: 'La ejecución de cuadernos no está disponible en este entorno.',
            isError: true,
          };
        }

        const plan = celdasAEjecutar(cuaderno, args);
        if (plan.error) return { content: plan.error, isError: true };
        if (plan.indices.length === 0) {
          return { content: 'No hay celdas de código que ejecutar.' };
        }

        const lenguaje = args?.language ? String(args.language) : lenguajeDe(cuaderno);
        const tipo = normalizarLenguaje(lenguaje);
        if (!tipo) {
          return { content: `Lenguaje no soportado para ejecutar: «${lenguaje}».`, isError: true };
        }

        const celdas = plan.indices.map((indice) => ({
          index: indice,
          code: textoDeCelda(cuaderno.cells[indice]),
        }));
        const codigoFuente = celdas.map((celda) => celda.code).join('\n\n');
        const dirTrabajo = await fsp.mkdtemp(path.join(os.tmpdir(), 'og-nb-'));
        const dirCuaderno = path.dirname(absoluta);
        let comando;
        let rutaResultado = null;
        let salidaRunner;

        try {
          const preparado = await prepararGuion({ celdas, tipo, dir: dirTrabajo, dirCuaderno });
          comando = preparado.comando;
          rutaResultado = preparado.resultado;
          try {
            salidaRunner = await ejecutarCodigo(comando, ctx, {
              cwd: dirCuaderno,
              lenguaje: tipo,
              codigo: codigoFuente,
            });
          } catch (error) {
            salidaRunner = {
              content: `No se pudo ejecutar el cuaderno: ${error?.message ?? error}`,
              isError: true,
            };
          }

          const salidas = await leerSalidas({
            tipo,
            dir: dirTrabajo,
            resultado: rutaResultado,
            indices: plan.indices,
            salidaRunner,
          });

          const maximo = cuaderno.cells.reduce(
            (mayor, celda) => Math.max(mayor, Number(celda?.execution_count) || 0),
            0,
          );
          let contador = maximo;
          const resumen = [];

          for (const indice of plan.indices) {
            const celda = cuaderno.cells[indice];
            const cruda = salidas.get(indice) ?? {
              content: 'La celda no dejó salida.',
              isError: true,
            };
            const salida = {
              ...cruda,
              content: ocultarCarpetaTemporal(cruda?.content, dirTrabajo),
            };
            contador += 1;
            celda.execution_count = contador;
            celda.outputs = [salidaDeCelda(salida)];
            const texto = String(salida?.content ?? '').trim();
            resumen.push(
              `Celda ${indice} (ejecución ${contador}${salida?.isError ? ', error' : ''}): ` +
                (texto.length > 0 ? texto.slice(0, 800) : '(sin salida)'),
            );
          }

          try {
            await fsp.writeFile(absoluta, `${JSON.stringify(cuaderno, null, 1)}\n`, 'utf8');
          } catch (error) {
            return { content: `No se pudo escribir ${relativa}: ${error.message}`, isError: true };
          }

          return { content: `Ejecutadas ${plan.indices.length} celda(s):\n${resumen.join('\n')}` };
        } finally {
          await fsp.rm(dirTrabajo, { recursive: true, force: true }).catch(() => {});
        }
      }

      const resultado = aplicarAccion(cuaderno, args);
      if (resultado.error) return { content: resultado.error, isError: true };

      // Solo se escribe si hubo cambio real en el cuaderno.
      if (['add', 'update', 'delete', 'create'].includes(accion)) {
        try {
          await fsp.writeFile(absoluta, `${JSON.stringify(cuaderno, null, 1)}\n`, 'utf8');
        } catch (error) {
          return { content: `No se pudo escribir ${relativa}: ${error.message}`, isError: true };
        }
      }

      const detalle = Array.isArray(resultado.salida) && resultado.salida.length > 0
        ? `\n${resultado.salida.join('\n')}`
        : '';

      return { content: `${resultado.mensaje}${detalle}` };
    },
  };
}

module.exports = {
  makeEditNotebookTool,
  aplicarAccion,
  textoDeCelda,
  fuenteDesde,
  celdasAEjecutar,
  detalleDeEjecucion,
  normalizarLenguaje,
  guionPython,
  guionJavaScript,
  guionBash,
  lenguajeDe,
  ocultarCarpetaTemporal,
};
