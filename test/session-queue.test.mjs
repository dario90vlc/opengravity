// Cola de escrituras del almacén de sesiones: orden y aislamiento de fallos.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { modulo } from './helpers.mjs';

const { crearCola } = modulo('session-queue');

describe('crearCola', () => {
  test('ejecuta las tareas en orden, aunque la primera tarde', async () => {
    const enCola = crearCola();
    const orden = [];

    const primera = enCola(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      orden.push('primera');
      return 1;
    });
    const segunda = enCola(() => {
      orden.push('segunda');
      return 2;
    });

    assert.deepEqual(await Promise.all([primera, segunda]), [1, 2]);
    assert.deepEqual(orden, ['primera', 'segunda'], 'no debe solaparse');
  });

  test('un fallo rechaza al llamante pero no rompe la cola', async () => {
    const enCola = crearCola();

    await assert.rejects(
      enCola(() => {
        throw new Error('fallo de la primera');
      }),
      /fallo de la primera/,
    );

    assert.equal(await enCola(() => 'siguiente'), 'siguiente');
  });

  test('las tareas síncronas también se serializan', async () => {
    const enCola = crearCola();
    const orden = [];
    await Promise.all([
      enCola(() => orden.push(1)),
      enCola(() => orden.push(2)),
      enCola(() => orden.push(3)),
    ]);
    assert.deepEqual(orden, [1, 2, 3]);
  });
});
