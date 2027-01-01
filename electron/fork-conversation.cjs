'use strict';

const SUFIJO_FORK = ' (fork)';
const MAX_TITULO = 80;

function copiaProfunda(valor) {
  return typeof structuredClone === 'function'
    ? structuredClone(valor)
    : JSON.parse(JSON.stringify(valor));
}

/** Copia los mensajes hasta `indice` (incluido); sin índice, todos. */
function bifurcarMensajes(mensajes, indice) {
  if (!Array.isArray(mensajes)) return [];
  if (indice == null) return copiaProfunda(mensajes);
  if (indice < 0) return [];
  return copiaProfunda(mensajes.slice(0, indice + 1));
}

/** Título de la rama a partir del original, sin duplicar el sufijo de fork. */
function tituloBifurcado(titulo) {
  const base = typeof titulo === 'string' ? titulo.trim() : '';
  if (!base) return `Conversación${SUFIJO_FORK}`;
  if (base.endsWith(SUFIJO_FORK)) return base;
  const recortado = base.slice(0, MAX_TITULO).trimEnd();
  if (recortado.endsWith(SUFIJO_FORK)) return recortado;
  return `${recortado}${SUFIJO_FORK}`;
}

/** Construye la sesión bifurcada sin claves undefined ni mutar la entrada. */
function crearSesionBifurcada({ id, titulo, mensajes, createdAt, indice, provider, model, cwd, project }) {
  const sesion = {
    parentSessionId: id,
    title: tituloBifurcado(titulo),
    messages: bifurcarMensajes(mensajes, indice),
    createdAt: createdAt ?? new Date().toISOString(),
    forkedAt: new Date().toISOString(),
    provider,
    model,
    cwd,
    project,
  };
  for (const clave of Object.keys(sesion)) {
    if (sesion[clave] === undefined) delete sesion[clave];
  }
  return sesion;
}

/** Índices 0-based de los mensajes del usuario, para ofrecer puntos de bifurcación. */
function indicesDeUsuario(mensajes) {
  if (!Array.isArray(mensajes)) return [];
  const indices = [];
  for (let i = 0; i < mensajes.length; i++) {
    if (mensajes[i] && mensajes[i].role === 'user') indices.push(i);
  }
  return indices;
}

module.exports = { bifurcarMensajes, tituloBifurcado, crearSesionBifurcada, indicesDeUsuario };
