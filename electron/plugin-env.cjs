'use strict';

/**
 * Entorno que un plugin MCP puede aportar a su propio proceso.
 *
 * El proceso padre ya entrega un entorno saneado (sin credenciales). Lo que el
 * usuario declare por plugin son variables para el servidor —una clave de API,
 * una ruta de datos—, no una forma de cargar código en el intérprete de Node ni
 * de cambiar qué binario se resuelve. Esas claves se descartan aquí, en un solo
 * sitio, para que la sonda de Ajustes y el arranque real usen el mismo criterio.
 */

/** Claves que permiten cargar código o alterar la resolución de binarios. */
const CLAVES_PELIGROSAS = [
  /^NODE_OPTIONS$/i,
  /^NODE_PATH$/i,
  /^NODE_EXTRA_CA_CERTS$/i,
  /^PATH$/i,
  /^PATHEXT$/i,
  /^COMSPEC$/i,
  /^LD_PRELOAD$/i,
  /^LD_LIBRARY_PATH$/i,
  /^DYLD_/i,
  /^PYTHON(STARTUP|PATH|HOME)$/i,
  /^RUBYOPT$/i,
  /^PERL5OPT$/i,
  /^BASH_ENV$/i,
  /^ENV$/i,
];

/**
 * Devuelve las variables del plugin que se pueden pasar al servidor.
 *
 * @param {{ env?: unknown } | null | undefined} plugin
 * @returns {Record<string, string>}
 */
function entornoDePlugin(plugin) {
  const env = plugin && typeof plugin === 'object' ? plugin.env : null;
  if (!env || typeof env !== 'object' || Array.isArray(env)) return {};

  const limpio = {};
  for (const [clave, valor] of Object.entries(env)) {
    if (typeof clave !== 'string' || clave.length === 0) continue;
    if (typeof valor !== 'string') continue;
    if (CLAVES_PELIGROSAS.some((patron) => patron.test(clave))) continue;
    limpio[clave] = valor;
  }
  return limpio;
}

module.exports = { entornoDePlugin, CLAVES_PELIGROSAS };
