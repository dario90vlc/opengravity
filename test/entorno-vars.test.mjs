// Variables de entorno del usuario (Ajustes › Entornos): llegan a run_command,
// pero las claves con pinta de secreto nunca se pasan.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { modulo } from './helpers.mjs';

const herramientas = modulo('tools-extra');

const eco = (nombre) =>
  process.platform === 'win32' ? `Write-Output "$env:${nombre}"` : `echo "$${nombre}"`;

test('run_command recibe las variables de entorno del usuario', async () => {
  const tool = herramientas.makeRunCommandTool(
    () => process.cwd(),
    () => ({ envVars: 'OG_PRUEBA=hola-mundo\n# comentario\nlinea-sin-igual' }),
  );
  try {
    const r = await tool.execute(
      { command: eco('OG_PRUEBA'), waitDurationSeconds: 5000, taskName: 'env check' },
      { cwd: process.cwd() },
    );
    assert.match(r.content, /hola-mundo/);
  } finally {
    await herramientas.matarTodasLasTareas();
  }
});

test('las variables con pinta de secreto no se pasan al comando', async () => {
  const tool = herramientas.makeRunCommandTool(
    () => process.cwd(),
    () => ({ envVars: 'OG_SECRET_TOKEN=no-debe-salir' }),
  );
  try {
    const r = await tool.execute(
      { command: eco('OG_SECRET_TOKEN'), waitDurationSeconds: 5000, taskName: 'secret check' },
      { cwd: process.cwd() },
    );
    assert.doesNotMatch(r.content, /no-debe-salir/);
  } finally {
    await herramientas.matarTodasLasTareas();
  }
});
