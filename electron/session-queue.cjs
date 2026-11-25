'use strict';

/**
 * Cola FIFO para las escrituras del almacén de sesiones.
 *
 * El índice JSONL se reescribe y los ficheros de sesión se añaden; dos
 * mutaciones simultáneas pueden pisarse. Serializarlas en el proceso principal
 * evita perder una de las dos. Un fallo no debe romper la cola: la promesa que
 * recibe el llamante rechaza, pero la siguiente tarea se ejecuta igual.
 *
 * Vive en su módulo para poder probarla sin arrancar Electron.
 */

/**
 * Crea una cola de tareas asíncronas.
 *
 * @returns {(tarea: () => Promise<unknown> | unknown) => Promise<unknown>}
 */
function crearCola() {
  let cola = Promise.resolve();

  return function enCola(tarea) {
    const resultado = cola.then(() => tarea());
    cola = resultado.then(
      () => undefined,
      () => undefined,
    );
    return resultado;
  };
}

module.exports = { crearCola };
