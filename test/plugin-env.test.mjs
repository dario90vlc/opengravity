// Entorno de los plugins MCP: lo que puede viajar y lo que no.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { modulo } from './helpers.mjs';

const { entornoDePlugin } = modulo('plugin-env');

describe('entornoDePlugin', () => {
  test('conserva las variables normales del plugin', () => {
    assert.deepEqual(
      entornoDePlugin({ env: { MI_CLAVE: 'abc', RUTA_DATOS: 'C:/datos' } }),
      { MI_CLAVE: 'abc', RUTA_DATOS: 'C:/datos' },
    );
  });

  test('descarta claves que cargan código o cambian los binarios', () => {
    const limpio = entornoDePlugin({
      env: {
        NODE_OPTIONS: '--require ./malo.js',
        NODE_PATH: 'C:/malo',
        PATH: 'C:/malo',
        PATHEXT: '.EVIL',
        LD_PRELOAD: 'malo.so',
        PYTHONPATH: 'C:/malo',
        OK: 'si',
      },
    });
    assert.deepEqual(limpio, { OK: 'si' });
  });

  test('un env ausente o inválido devuelve vacío, sin lanzar', () => {
    assert.deepEqual(entornoDePlugin(null), {});
    assert.deepEqual(entornoDePlugin(undefined), {});
    assert.deepEqual(entornoDePlugin({}), {});
    assert.deepEqual(entornoDePlugin({ env: ['no', 'es', 'objeto'] }), {});
    assert.deepEqual(entornoDePlugin({ env: { NUMERO: 1, NULO: null } }), {});
  });
});
