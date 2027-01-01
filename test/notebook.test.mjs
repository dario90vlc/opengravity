import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const {
  aplicarAccion,
  textoDeCelda,
  fuenteDesde,
  celdasAEjecutar,
  detalleDeEjecucion,
  normalizarLenguaje,
  guionPython,
  guionJavaScript,
  guionBash,
  ocultarCarpetaTemporal,
} = require('../electron/notebook.cjs');

const cuaderno = (celdas) => ({ cells: celdas, metadata: {}, nbformat: 4, nbformat_minor: 5 });
const code = (texto) => ({ cell_type: 'code', metadata: {}, source: fuenteDesde(texto), outputs: [], execution_count: null });
const markdown = (texto) => ({ cell_type: 'markdown', metadata: {}, source: fuenteDesde(texto) });

test('fuenteDesde: una línea sin salto final', () => {
  assert.deepEqual(fuenteDesde('hola'), ['hola']);
});

test('fuenteDesde: varias líneas con salto salvo la última', () => {
  assert.deepEqual(fuenteDesde('a\nb'), ['a\n', 'b']);
});

test('textoDeCelda: une el source', () => {
  assert.equal(textoDeCelda(code('a\nb')), 'a\nb');
});

test('list: numera las celdas con su tipo', () => {
  const r = aplicarAccion(cuaderno([code('uno'), code('dos')]), { action: 'list' });
  assert.equal(r.salida.length, 2);
  assert.match(r.salida[0], /^0 \[code\] uno/);
  assert.match(r.salida[1], /^1 \[code\] dos/);
});

test('list: cuaderno vacío', () => {
  const r = aplicarAccion(cuaderno([]), { action: 'list' });
  assert.match(r.mensaje, /no tiene celdas/);
});

test('get: devuelve el texto de la celda', () => {
  const r = aplicarAccion(cuaderno([code('uno'), code('dos')]), { action: 'get', cellIndex: 1 });
  assert.equal(r.salida[0], 'dos');
});

test('get: índice fuera de rango es error', () => {
  const r = aplicarAccion(cuaderno([code('uno')]), { action: 'get', cellIndex: 5 });
  assert.ok(r.error);
});

test('get: cellIndex null se trata como ausente, no como celda 0', () => {
  assert.ok(aplicarAccion(cuaderno([code('uno')]), { action: 'get', cellIndex: null }).error);
});

test('add: inserta al final por defecto', () => {
  const c = cuaderno([code('uno')]);
  aplicarAccion(c, { action: 'add', cellContent: 'dos' });
  assert.equal(c.cells.length, 2);
  assert.equal(textoDeCelda(c.cells[1]), 'dos');
});

test('add: inserta en la posición indicada', () => {
  const c = cuaderno([code('uno'), code('tres')]);
  aplicarAccion(c, { action: 'add', cellIndex: 1, cellContent: 'dos' });
  assert.equal(textoDeCelda(c.cells[1]), 'dos');
  assert.equal(textoDeCelda(c.cells[2]), 'tres');
});

test('add: markdown no lleva outputs', () => {
  const c = cuaderno([]);
  aplicarAccion(c, { action: 'add', cellType: 'markdown', cellContent: '# título' });
  assert.equal(c.cells[0].cell_type, 'markdown');
  assert.equal(c.cells[0].outputs, undefined);
});

test('add: una celda de código nace sin salida', () => {
  const c = cuaderno([]);
  aplicarAccion(c, { action: 'add', cellContent: 'print(1)' });
  assert.deepEqual(c.cells[0].outputs, []);
  assert.equal(c.cells[0].execution_count, null);
});

test('update: cambia el contenido y limpia la salida', () => {
  const c = cuaderno([{ ...code('viejo'), outputs: [{ x: 1 }], execution_count: 3 }]);
  aplicarAccion(c, { action: 'update', cellIndex: 0, cellContent: 'nuevo' });
  assert.equal(textoDeCelda(c.cells[0]), 'nuevo');
  assert.deepEqual(c.cells[0].outputs, []);
  assert.equal(c.cells[0].execution_count, null);
});

test('update: cambia el tipo', () => {
  const c = cuaderno([code('x')]);
  aplicarAccion(c, { action: 'update', cellIndex: 0, cellType: 'markdown' });
  assert.equal(c.cells[0].cell_type, 'markdown');
});

test('delete: quita la celda', () => {
  const c = cuaderno([code('uno'), code('dos')]);
  aplicarAccion(c, { action: 'delete', cellIndex: 0 });
  assert.equal(c.cells.length, 1);
  assert.equal(textoDeCelda(c.cells[0]), 'dos');
});

test('create: solo sobre un cuaderno vacío', () => {
  const c = cuaderno([]);
  const r = aplicarAccion(c, { action: 'create', cellContent: 'x' });
  assert.ok(!r.error);
  assert.equal(c.cells.length, 1);

  const lleno = cuaderno([code('x')]);
  assert.ok(aplicarAccion(lleno, { action: 'create' }).error);
});

test('acción desconocida es error', () => {
  assert.ok(aplicarAccion(cuaderno([]), { action: 'borrar-todo' }).error);
});

test('sin acción es error', () => {
  assert.ok(aplicarAccion(cuaderno([]), {}).error);
});

test('create no sobrescribe un cuaderno existente', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');

  const { makeEditNotebookTool } = require('../electron/notebook.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-'));
  const ruta = path.join(dir, 'analisis.ipynb');
  const previo = JSON.stringify(cuaderno([code('celda-importante')]), null, 1);
  fs.writeFileSync(ruta, previo, 'utf8');

  try {
    const tool = makeEditNotebookTool(() => dir);
    const resultado = await tool.execute({ path: 'analisis.ipynb', action: 'create' });

    assert.equal(resultado.isError, true);
    assert.match(resultado.content, /ya existe/);
    assert.equal(fs.readFileSync(ruta, 'utf8'), previo, 'el cuaderno no debe cambiar');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('create escribe cuando el cuaderno no existe', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');

  const { makeEditNotebookTool } = require('../electron/notebook.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-'));
  const ruta = path.join(dir, 'nuevo.ipynb');

  try {
    const tool = makeEditNotebookTool(() => dir);
    const resultado = await tool.execute({ path: 'nuevo.ipynb', action: 'create', content: 'print(1)' });

    assert.equal(resultado.isError, undefined);
    const escrito = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    assert.equal(escribido_cells(escrito), 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function escribido_cells(cuadernoEscrito) {
  return Array.isArray(cuadernoEscrito.cells) ? cuadernoEscrito.cells.length : 0;
}

// --- Ejecución de cuadernos ------------------------------------------------

/** Crea un cuaderno temporal dentro de un directorio propio. */
async function cuadernoTemporal(celdas, metadata = {}, subdir = '') {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { makeEditNotebookTool } = require('../electron/notebook.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-exec-'));
  const carpeta = subdir ? path.join(dir, subdir) : dir;
  fs.mkdirSync(carpeta, { recursive: true });
  const ruta = path.join(carpeta, 'nb.ipynb');
  fs.writeFileSync(ruta, JSON.stringify({ ...cuaderno(celdas), metadata }, null, 1), 'utf8');
  return {
    fs,
    path,
    dir,
    carpeta,
    ruta,
    makeTool: (opciones) => makeEditNotebookTool(() => dir, opciones),
    limpiar: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

/** Runner de prueba que ejecuta de verdad el guion generado con node o python. */
function runnerReal(interprete) {
  const llamadas = [];
  return {
    llamadas,
    ejecutar: async (command, ctx, opciones) => {
      llamadas.push({ command, ctx, opciones });
      const ejecutable = interprete === 'python' ? 'python' : process.execPath;
      const guion = /^(?:python|node) "(.+)"$/.exec(command)?.[1];
      if (!guion) return { content: `comando inesperado: ${command}`, isError: true };
      const r = spawnSync(ejecutable, [guion], { cwd: opciones?.cwd, encoding: 'utf8' });
      if (r.error) return { content: String(r.error.message), isError: true };
      return { content: `${r.stdout ?? ''}${r.stderr ?? ''}`, isError: r.status !== 0 };
    },
  };
}

function textoDeSalida(celda) {
  const salida = celda.outputs?.[0];
  if (!salida) return '';
  if (Array.isArray(salida.text)) return salida.text.join('').replace(/\r\n/g, '\n');
  return String(salida.text ?? '');
}

test('celdasAEjecutar: omite markdown y celdas vacías; null es «todas»', () => {
  const nb = cuaderno([markdown('# título'), code('uno'), code('   '), code('dos')]);
  assert.deepEqual(celdasAEjecutar(nb, {}).indices, [1, 3]);
  assert.deepEqual(celdasAEjecutar(nb, { cellIndex: null }).indices, [1, 3]);
  assert.deepEqual(celdasAEjecutar(nb, { cellIndex: 1 }).indices, [1]);
  assert.match(celdasAEjecutar(nb, { cellIndex: 0 }).error, /markdown/);
  assert.ok(celdasAEjecutar(nb, { cellIndex: 9 }).error);
});

test('normalizarLenguaje reconoce alias y rechaza el resto', () => {
  assert.equal(normalizarLenguaje('Python3'), 'python');
  assert.equal(normalizarLenguaje('js'), 'javascript');
  assert.equal(normalizarLenguaje('node'), 'javascript');
  assert.equal(normalizarLenguaje('bash'), 'bash');
  assert.equal(normalizarLenguaje('shell'), 'bash');
  assert.equal(normalizarLenguaje('ruby'), null);
});

test('detalleDeEjecucion muestra las celdas elegidas y recorta el exceso', () => {
  const nb = cuaderno([markdown('no'), code('print("hola")'), code('x' .repeat(2000))]);
  const detalle = detalleDeEjecucion(nb, {});
  assert.match(detalle, /# Celda 1\nprint\("hola"\)/);
  assert.ok(detalle.length <= 1502, `detalle demasiado largo: ${detalle.length}`);
  assert.match(detalle, /…$/);
  assert.match(detalleDeEjecucion(nb, { cellIndex: 0 }), /markdown/);
  assert.match(detalleDeEjecucion(cuaderno([markdown('solo')]), {}), /sin celdas/);
});

test('ocultarCarpetaTemporal tapa la carpeta del guion en todas sus grafías', () => {
  const carpeta = 'C:\\Users\\x\\Temp\\og-nb-abc';
  assert.equal(ocultarCarpetaTemporal(`File "${carpeta}\\guion.py", line 3`, carpeta), 'File "<temporal>\\guion.py", line 3');
  assert.equal(
    ocultarCarpetaTemporal('at C:/Users/x/Temp/og-nb-abc/guion.cjs:2', carpeta),
    'at <temporal>/guion.cjs:2',
  );
  assert.equal(
    ocultarCarpetaTemporal('"C:\\\\Users\\\\x\\\\Temp\\\\og-nb-abc\\\\guion.py"', carpeta),
    '"<temporal>\\\\guion.py"',
  );
  assert.equal(ocultarCarpetaTemporal('sin ruta', carpeta), 'sin ruta');
  assert.equal(ocultarCarpetaTemporal('sin carpeta', ''), 'sin carpeta');
});

test('guionPython incrusta las celdas en base64 y guarda el resultado en JSON', () => {
  const codigo = guionPython([{ index: 1, code: 'print("hola")' }], 'C:\\tmp\\r.json');
  const b64 = /base64\.b64decode\("([^"]+)"\)/.exec(codigo)[1];
  assert.deepEqual(JSON.parse(Buffer.from(b64, 'base64').toString('utf8')), [
    { index: 1, code: 'print("hola")' },
  ]);
  assert.match(codigo, /RESULTADO = "C:\\\\tmp\\\\r\.json"/);
  assert.match(codigo, /exec\(codigo, espacio\)/);
  assert.match(codigo, /json\.dump\(resultados, fichero\)/);
});

test('guionJavaScript incrusta las celdas y usa un contexto vm compartido', () => {
  const codigo = guionJavaScript([{ index: 2, code: 'let x = 1;' }], '/tmp/r.json', '/proyecto/notas');
  const b64 = /Buffer\.from\("([^"]+)", 'base64'\)/.exec(codigo)[1];
  assert.deepEqual(JSON.parse(Buffer.from(b64, 'base64').toString('utf8')), [
    { index: 2, code: 'let x = 1;' },
  ]);
  assert.match(codigo, /const espacio = vm\.createContext\(/);
  assert.match(codigo, /vm\.runInContext\(celda\.code, espacio/);
  assert.match(codigo, /createRequire\(path\.join\("\/proyecto\/notas", 'cuaderno\.js'\)\)/);
});

test('guionBash agrupa cada celda con su fichero de salida y de código', () => {
  const codigo = guionBash(
    [
      { index: 0, code: 'echo uno' },
      { index: 2, code: 'cd /tmp' },
    ],
    'C:\\Users\\x\\tmp',
  );
  assert.match(codigo, /\{\necho uno\n\} > 'C:\/Users\/x\/tmp\/celda-0\.out' 2>&1/);
  assert.match(codigo, /printf '%s' "\$\?" > 'C:\/Users\/x\/tmp\/celda-0\.code'/);
  assert.match(codigo, /cd \/tmp/);
  assert.match(codigo, /celda-2\.out/);
});

test('execute: sin runner lo dice y no toca el fichero', async () => {
  const t = await cuadernoTemporal([code('print(1)')]);
  try {
    const previo = t.fs.readFileSync(t.ruta, 'utf8');
    const r = await t.makeTool().execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.equal(r.isError, true);
    assert.match(r.content, /no está disponible/);
    assert.equal(t.fs.readFileSync(t.ruta, 'utf8'), previo);
  } finally {
    t.limpiar();
  }
});

test('execute: las celdas de JavaScript comparten estado y guardan su salida', async () => {
  const ultima = { ...code('console.log(typeof acumulado)'), execution_count: 4 };
  const t = await cuadernoTemporal(
    [markdown('# título'), code('let acumulado = 40;'), code('console.log(acumulado + 2);'), code('   '), ultima],
    { kernelspec: { language: 'javascript' } },
  );
  const runner = runnerReal('node');
  try {
    const tool = t.makeTool({ ejecutar: runner.ejecutar });
    const r = await tool.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.notEqual(r.isError, true);
    assert.equal(runner.llamadas.length, 1, 'todas las celdas van en un solo proceso');
    assert.match(runner.llamadas[0].command, /^node "/);
    assert.equal(runner.llamadas[0].opciones.cwd, t.dir);
    assert.match(runner.llamadas[0].opciones.codigo, /acumulado/);
    assert.match(r.content, /Ejecutadas 3 celda/);
    assert.match(r.content, /42/);

    const escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(escrito.cells[0].outputs, undefined);
    assert.equal(escrito.cells[1].execution_count, 5);
    assert.equal(escrito.cells[1].outputs[0].output_type, 'stream');
    assert.equal(textoDeSalida(escrito.cells[1]), '');
    assert.equal(escrito.cells[2].execution_count, 6);
    assert.equal(textoDeSalida(escrito.cells[2]), '42\n');
    assert.deepEqual(escrito.cells[3].outputs, []);
    assert.equal(escrito.cells[3].execution_count, null);
    assert.equal(escrito.cells[4].execution_count, 7);
    assert.equal(textoDeSalida(escrito.cells[4]), 'number\n');
  } finally {
    t.limpiar();
  }
});

test('execute: un error en una celda no impide las siguientes', async () => {
  const t = await cuadernoTemporal(
    [code("throw new Error('boom')"), code("console.log('sigo')")],
    { kernelspec: { language: 'javascript' } },
  );
  try {
    const tool = t.makeTool({ ejecutar: runnerReal('node').ejecutar });
    const r = await tool.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.notEqual(r.isError, true);
    assert.match(r.content, /, error/);

    const escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(escrito.cells[0].outputs[0].output_type, 'error');
    const traceback = escrito.cells[0].outputs[0].traceback.join('');
    assert.match(traceback, /boom/);
    assert.ok(!traceback.includes('og-nb-'), 'la salida no debe citar la carpeta temporal');
    assert.match(traceback, /<temporal>/);
    assert.equal(escrito.cells[0].execution_count, 1);
    assert.equal(escrito.cells[1].outputs[0].output_type, 'stream');
    assert.equal(textoDeSalida(escrito.cells[1]), 'sigo\n');
    assert.equal(escrito.cells[1].execution_count, 2);
  } finally {
    t.limpiar();
  }
});

test('execute: el guion corre en la carpeta del cuaderno', async () => {
  const t = await cuadernoTemporal(
    [code("console.log(require('node:fs').existsSync('datos.txt'))")],
    { kernelspec: { language: 'javascript' } },
    'cuadernos',
  );
  t.fs.writeFileSync(t.path.join(t.carpeta, 'datos.txt'), 'hola', 'utf8');
  const runner = runnerReal('node');
  try {
    const tool = t.makeTool({ ejecutar: runner.ejecutar });
    const r = await tool.execute({ path: 'cuadernos/nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.notEqual(r.isError, true);
    assert.equal(runner.llamadas[0].opciones.cwd, t.carpeta);
    const escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(textoDeSalida(escrito.cells[0]), 'true\n');
  } finally {
    t.limpiar();
  }
});

test('execute: cellIndex concreto solo ejecuta esa celda; null ejecuta todas', async () => {
  const t = await cuadernoTemporal(
    [code("console.log('a')"), code("console.log('b')"), code("console.log('c')")],
    { kernelspec: { language: 'javascript' } },
  );
  try {
    const tool = t.makeTool({ ejecutar: runnerReal('node').ejecutar });
    const r1 = await tool.execute({ path: 'nb.ipynb', action: 'execute', cellIndex: 1 }, { cwd: t.dir });
    assert.notEqual(r1.isError, true);
    let escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(escrito.cells[0].execution_count, null);
    assert.equal(escrito.cells[1].execution_count, 1);
    assert.equal(textoDeSalida(escrito.cells[1]), 'b\n');
    assert.equal(escrito.cells[2].execution_count, null);

    const r2 = await tool.execute({ path: 'nb.ipynb', action: 'execute', cellIndex: null }, { cwd: t.dir });
    assert.notEqual(r2.isError, true);
    escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(textoDeSalida(escrito.cells[0]), 'a\n');
    assert.equal(textoDeSalida(escrito.cells[1]), 'b\n');
    assert.equal(textoDeSalida(escrito.cells[2]), 'c\n');
    assert.equal(escrito.cells[0].execution_count, 2);
    assert.equal(escrito.cells[2].execution_count, 4);
  } finally {
    t.limpiar();
  }
});

test('execute: índice inválido, markdown o lenguaje no soportado no escriben ni llaman al runner', async () => {
  const t = await cuadernoTemporal(
    [markdown('texto'), code('print(1)')],
    { kernelspec: { language: 'ruby' } },
  );
  let llamadas = 0;
  try {
    const previo = t.fs.readFileSync(t.ruta, 'utf8');
    const tool = t.makeTool({
      ejecutar: async () => {
        llamadas += 1;
        return { content: 'ok' };
      },
    });
    const rango = await tool.execute({ path: 'nb.ipynb', action: 'execute', cellIndex: 9 }, { cwd: t.dir });
    assert.equal(rango.isError, true);
    const md = await tool.execute({ path: 'nb.ipynb', action: 'execute', cellIndex: 0 }, { cwd: t.dir });
    assert.equal(md.isError, true);
    const idioma = await tool.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.equal(idioma.isError, true);
    assert.match(idioma.content, /no soportado/);
    assert.equal(llamadas, 0);
    assert.equal(t.fs.readFileSync(t.ruta, 'utf8'), previo);
  } finally {
    t.limpiar();
  }
});

test('execute: language explícito sobreescribe el del cuaderno', async () => {
  const t = await cuadernoTemporal(
    [code("console.log('ok')")],
    { kernelspec: { language: 'ruby' } },
  );
  try {
    const tool = t.makeTool({ ejecutar: runnerReal('node').ejecutar });
    const r = await tool.execute(
      { path: 'nb.ipynb', action: 'execute', language: 'javascript' },
      { cwd: t.dir },
    );
    assert.notEqual(r.isError, true);
    const escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(textoDeSalida(escrito.cells[0]), 'ok\n');
  } finally {
    t.limpiar();
  }
});

test('execute: cuaderno sin celdas de código con contenido no llama al runner', async () => {
  const t = await cuadernoTemporal([markdown('solo texto')]);
  let llamadas = 0;
  try {
    const tool = t.makeTool({
      ejecutar: async () => {
        llamadas += 1;
        return { content: '' };
      },
    });
    const r = await tool.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.match(r.content, /No hay celdas de código/);
    assert.equal(llamadas, 0);
  } finally {
    t.limpiar();
  }
});

test('execute: si el runner lanza o falta el intérprete, la celda queda como error', async () => {
  const t = await cuadernoTemporal([code('print(1)')], { kernelspec: { language: 'python' } });
  try {
    const tool = t.makeTool({
      ejecutar: async () => {
        throw new Error('sin python');
      },
    });
    const r = await tool.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.match(r.content, /sin python/);
    let escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(escrito.cells[0].outputs[0].output_type, 'error');
    assert.match(escrito.cells[0].outputs[0].evalue, /sin python/);

    const sinInterprete = t.makeTool({
      ejecutar: async () => ({ content: 'python no encontrado', isError: true }),
    });
    await sinInterprete.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(escrito.cells[0].outputs[0].output_type, 'error');
    assert.match(escrito.cells[0].outputs[0].evalue, /python no encontrado/);
  } finally {
    t.limpiar();
  }
});

test('execute: python comparte estado entre celdas', async (t) => {
  const comprobacion = spawnSync('python', ['--version'], { encoding: 'utf8' });
  if (comprobacion.error || comprobacion.status !== 0) {
    t.skip('python no está instalado en esta máquina');
    return;
  }
  const temporal = await cuadernoTemporal(
    [code('x = 41'), code('print(x + 1)')],
    { kernelspec: { language: 'python' } },
  );
  try {
    const tool = temporal.makeTool({ ejecutar: runnerReal('python').ejecutar });
    const r = await tool.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: temporal.dir });
    assert.notEqual(r.isError, true);
    const escrito = JSON.parse(temporal.fs.readFileSync(temporal.ruta, 'utf8'));
    assert.equal(escrito.cells[0].outputs[0].output_type, 'stream');
    assert.equal(escrito.cells[1].outputs[0].output_type, 'stream');
    assert.match(textoDeSalida(escrito.cells[1]), /42/);
    assert.equal(escrito.cells[1].execution_count, 2);
  } finally {
    temporal.limpiar();
  }
});

test('execute: bash lee la salida y el código de cada celda', async () => {
  const t = await cuadernoTemporal(
    [code('echo uno'), code('exit 3')],
    { kernelspec: { language: 'bash' } },
  );
  const scripts = [];
  try {
    const tool = t.makeTool({
      ejecutar: async (command, ctx, opciones) => {
        assert.equal(opciones.cwd, t.dir);
        const guion = /^bash "(.+)"$/.exec(command)[1];
        const dirGuion = t.path.dirname(guion);
        scripts.push(t.fs.readFileSync(guion, 'utf8'));
        t.fs.writeFileSync(t.path.join(dirGuion, 'celda-0.out'), 'uno\n');
        t.fs.writeFileSync(t.path.join(dirGuion, 'celda-0.code'), '0');
        t.fs.writeFileSync(t.path.join(dirGuion, 'celda-1.out'), '');
        t.fs.writeFileSync(t.path.join(dirGuion, 'celda-1.code'), '3');
        return { content: '[bash] exit code: 3', isError: true };
      },
    });
    const r = await tool.execute({ path: 'nb.ipynb', action: 'execute' }, { cwd: t.dir });
    assert.notEqual(r.isError, true);
    assert.equal(scripts.length, 1);
    assert.match(scripts[0], /echo uno/);
    assert.match(scripts[0], /celda-1\.out/);

    const escrito = JSON.parse(t.fs.readFileSync(t.ruta, 'utf8'));
    assert.equal(escrito.cells[0].outputs[0].output_type, 'stream');
    assert.equal(textoDeSalida(escrito.cells[0]), 'uno\n');
    assert.equal(escrito.cells[1].outputs[0].output_type, 'error');
    assert.match(r.content, /Celda 1 .*error/);
  } finally {
    t.limpiar();
  }
});
