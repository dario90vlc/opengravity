// Herramientas update_steps / update_focus (2.43.1): checklist del turno.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { modulo } from './helpers.mjs';

const herramientas = modulo('tools-extra');

describe('update_steps / update_focus', () => {
  test('update_steps normaliza estados y emite los pasos', async () => {
    let emitidos = null;
    const tool = herramientas.makeUpdateStepsTool((pasos) => {
      emitidos = pasos;
    });
    const r = await tool.execute({
      steps: [
        { step: 'Leer el código', status: 'completed' },
        { step: 'Escribir el fix', status: 'in_progress' },
        { step: 'Probar', status: 'raro' },
      ],
    });
    assert.deepEqual(emitidos, [
      { step: 'Leer el código', status: 'completed' },
      { step: 'Escribir el fix', status: 'in_progress' },
      { step: 'Probar', status: 'pending' },
    ]);
    assert.match(r.content, /1\/3/);
  });

  test('update_steps tolera listas vacías o basura', async () => {
    const tool = herramientas.makeUpdateStepsTool(() => {});
    const r = await tool.execute({ steps: 'no-es-una-lista' });
    assert.match(r.content, /0\/0/);
  });

  test('update_focus devuelve el foco declarado y lo emite', async () => {
    let foco = null;
    const tool = herramientas.makeUpdateFocusTool((valor) => {
      foco = valor;
    });
    const r = await tool.execute({ focus: 'Arreglar el composer' });
    assert.equal(foco, 'Arreglar el composer');
    assert.equal(r.content, 'Foco: Arreglar el composer');
  });
});
