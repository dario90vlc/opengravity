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

test('con WSL activado, run_command lanza el comando dentro de la distro', async (t) => {
  const tool = herramientas.makeRunCommandTool(
    () => process.cwd(),
    () => ({ wslEnabled: true, wslDistro: 'Ubuntu', envVars: 'OG_WSL=hola-wsl' }),
  );
  try {
    const r = await tool.execute(
      { command: 'echo "$OG_WSL"', waitDurationSeconds: 8000, taskName: 'wsl check' },
      { cwd: process.cwd() },
    );
    if (/HCS_E_HYPERV|no se puede iniciar|not installed|cannot be started/i.test(r.content)) {
      t.skip('WSL registrado pero la virtualización está desactivada en esta máquina');
      return;
    }
    assert.match(r.content, /hola-wsl/);
  } finally {
    await herramientas.matarTodasLasTareas();
  }
});
