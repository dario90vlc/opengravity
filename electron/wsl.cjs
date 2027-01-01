'use strict';

/**
 * WSL (Windows Subsystem for Linux): conversión de rutas y prueba de conexión
 * con una distro. La ejecución de comandos vive en `tools-extra.cjs`.
 */

const { execFile } = require('node:child_process');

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
            execFile('wsl.exe', args, opts, (error, stdout, stderr) => {
              resolve({ error, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
            });
          });

  return Promise.resolve(
    ejecutar(['-d', nombre, '--', 'echo', 'ok'], { windowsHide: true, timeout: 15000 }),
  ).then((res) => {
    if (res?.error) {
      const detalle = [
        String(res.stderr ?? ''),
        String(res.stdout ?? ''),
        String(res.error?.message ?? res.error ?? ''),
      ]
        .join('\n')
        .replace(/\u0000/g, '')
        .trim();
      return {
        ok: false,
        distro: nombre,
        error: detalle.slice(0, 400) || 'wsl.exe no respondió',
      };
    }
    const salida = String(res?.stdout ?? '').replace(/\u0000/g, '').trim();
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

module.exports = { rutaWsl, probarDistro };
