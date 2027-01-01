// WSL: rutas a la distro y prueba de conexión (Ajustes › Entornos › WSL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modulo } from './helpers.mjs';

const { rutaWsl, probarDistro, decodificarWsl } = modulo('wsl');

test('decodificarWsl lee UTF-16LE con y sin BOM y deja pasar UTF-8', () => {
  const texto = 'No se pudo detectar la virtualización anidada';
  const sinBom = Buffer.from(texto, 'utf16le');
  assert.equal(decodificarWsl(sinBom), texto);
  assert.equal(decodificarWsl(Buffer.concat([Buffer.from([0xff, 0xfe]), sinBom])), texto);
  assert.equal(decodificarWsl(Buffer.from(texto, 'utf8')), texto);
  assert.equal(decodificarWsl(Buffer.from('ok\r\n', 'utf8')), 'ok\r\n');
  // Cadenas ya decodificadas: solo se quitan los NUL.
  assert.equal(decodificarWsl('ok\u0000\r\n'), 'ok\r\n');
});

test('probarDistro acepta la salida UTF-16LE de wsl.exe en verde', async () => {
  const r = await probarDistro('Ubuntu', {
    exec: async () => ({ stdout: Buffer.from('ok\r\n', 'utf16le'), stderr: Buffer.alloc(0) }),
  });
  assert.equal(r.ok, true);
});

test('probarDistro da un error legible cuando wsl.exe escribe UTF-16LE', async () => {
  const mensaje = 'HCS_E_HYPERV_NOT_INSTALLED: la virtualización anidada está desactivada';
  const r = await probarDistro('Ubuntu', {
    exec: async () => ({
      error: new Error('Command failed'),
      stdout: Buffer.alloc(0),
      stderr: Buffer.from(mensaje, 'utf16le'),
    }),
  });
  assert.equal(r.ok, false);
  assert.match(r.error, /virtualización anidada/);
  assert.ok(!r.error.includes('\u0000'), 'sin NUL intercalados');
});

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
