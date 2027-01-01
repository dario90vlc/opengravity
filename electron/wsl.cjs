'use strict';

/**
 * WSL (Windows Subsystem for Linux): conversión de rutas y prueba de conexión
 * con una distro. La ejecución de comandos vive en `tools-extra.cjs`.
 */

const { execFile } = require('node:child_process');

/**
 * Texto legible de la salida de `wsl.exe`: escribe UTF-16LE (con BOM o sin él)
 * aunque el comando vaya bien; sin esto, los mensajes de error de WSL salen
 * con caracteres corruptos. Acepta también cadenas ya decodificadas.
 */
function decodificarWsl(salida) {
  if (typeof salida === 'string') return salida.replace(/\u0000/g, '');
  const buffer = Buffer.isBuffer(salida) ? salida : Buffer.from(salida ?? []);
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString('utf16le').replace(/\u0000/g, '');
  }
  if (buffer.length >= 4) {
    // Sin BOM: en UTF-16LE la mitad de los bytes (los pares) son 0.
    let nulos = 0;
    const pares = Math.floor(buffer.length / 2);
    for (let i = 1; i < pares * 2; i += 2) if (buffer[i] === 0) nulos += 1;
    if (nulos >= pares / 2) return buffer.toString('utf16le').replace(/\u0000/g, '');
  }
  return buffer.toString('utf8').replace(/\u0000/g, '');
}

/** Ruta de Windows a ruta de la distro (`C:\proyecto` -> `/mnt/c/proyecto`). */
function rutaWsl(ruta) {
  return String(ruta ?? '')
    .replace(/\\/g, '/')
    .replace(/^([A-Za-z]):/, (_, letra) => `/mnt/${letra.toLowerCase()}`);
}

/**
 * Comprueba que la distro responde ejecutando `echo ok` dentro de ella.
 * Devuelve `{ ok, distro, salida }` o `{ ok: false, distro, error }`.
 */
function probarDistro(distro, opciones = {}) {
  const nombre = String(distro ?? '').trim();
  if (!nombre) {
    return Promise.resolve({
      ok: false,
      distro: '',
      error: 'no hay ninguna distro WSL seleccionada',
    });
  }

  const ejecutar =
    typeof opciones.exec === 'function'
      ? opciones.exec
      : (args, opts) =>
          new Promise((resolve) => {
            // Buffer: la salida de wsl.exe es UTF-16LE y execFile la rompería como UTF-8.
            execFile('wsl.exe', args, { ...opts, encoding: 'buffer' }, (error, stdout, stderr) => {
              resolve({ error, stdout, stderr });
            });
          });

  return Promise.resolve(
    ejecutar(['-d', nombre, '--', 'echo', 'ok'], { windowsHide: true, timeout: 15000 }),
  ).then((res) => {
    const stderr = decodificarWsl(res?.stderr);
    const stdout = decodificarWsl(res?.stdout);
    if (res?.error) {
      const detalle = [stderr, stdout, String(res.error?.message ?? res.error ?? '')]
        .join('\n')
        .trim();
      return {
        ok: false,
        distro: nombre,
        error: detalle.slice(0, 400) || 'wsl.exe no respondió',
      };
    }
    const salida = stdout.trim();
    if (!/^ok$/m.test(salida)) {
      return {
        ok: false,
        distro: nombre,
        error: `respuesta inesperada de la distro: ${salida.slice(0, 200)}`,
      };
    }
    return { ok: true, distro: nombre, salida };
  });
}

module.exports = { rutaWsl, probarDistro, decodificarWsl };
