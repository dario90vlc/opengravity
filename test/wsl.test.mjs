// WSL: rutas a la distro y prueba de conexión (Ajustes › Entornos › WSL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modulo } from './helpers.mjs';

const { rutaWsl, probarDistro } = modulo('wsl');

test('rutaWsl convierte letras de unidad de Windows a /mnt', () => {
  assert.equal(rutaWsl('C:\\Users\\Usuario\\proyecto'), '/mnt/c/Users/Usuario/proyecto');
  assert.equal(rutaWsl('D:/datos/repo'), '/mnt/d/datos/repo');
  assert.equal(rutaWsl('E:\\'), '/mnt/e/');
  assert.equal(rutaWsl('src/relativa'), 'src/relativa');
  assert.equal(rutaWsl(''), '');
  assert.equal(rutaWsl(null), '');
});

test('probarDistro sin distro devuelve error y no llama a exec', async () => {
  let llamadas = 0;
  const r = await probarDistro('   ', {
    exec: async () => {
      llamadas += 1;
      return { stdout: 'ok' };
    },
  });
  assert.equal(r.ok, false);
  assert.match(r.error, /distro WSL/);
  assert.equal(llamadas, 0);
});

test('probarDistro invoca wsl.exe -d <distro> -- echo ok y acepta ok', async () => {
  const llamadas = [];
  const r = await probarDistro('Ubuntu', {
    exec: async (args, opts) => {
      llamadas.push({ args, opts });
      return { stdout: 'ok\u0000\r\n', stderr: '' };
    },
  });
  assert.equal(r.ok, true);
  assert.equal(r.distro, 'Ubuntu');
  assert.deepEqual(llamadas[0].args, ['-d', 'Ubuntu', '--', 'echo', 'ok']);
  assert.equal(llamadas[0].opts.windowsHide, true);
});

test('probarDistro propaga el error de WSL (virtualización desactivada)', async () => {
  const r = await probarDistro('Ubuntu', {
    exec: async () => ({
      error: new Error('Command failed'),
      stdout: '',
      stderr: 'HCS_E_HYPERV_NOT_INSTALLED: la virtualización no está habilitada',
    }),
  });
  assert.equal(r.ok, false);
  assert.match(r.error, /HCS_E_HYPERV_NOT_INSTALLED/);
});

test('probarDistro rechaza una respuesta que no es ok', async () => {
  const r = await probarDistro('Ubuntu', {
    exec: async () => ({ stdout: 'otra cosa', stderr: '' }),
  });
  assert.equal(r.ok, false);
  assert.match(r.error, /respuesta inesperada/);
});

test('probarDistro usa el error si no hay salida ni stderr', async () => {
  const r = await probarDistro('Ubuntu', {
    exec: async () => ({ error: new Error('ENOENT wsl.exe'), stdout: '', stderr: '' }),
  });
  assert.equal(r.ok, false);
  assert.match(r.error, /ENOENT wsl\.exe/);
});
