'use strict';

/**
 * Plantillas de equipo para trabajo multi-agente (estilo Teamwork de Antigravity
 * 2.43): cada plantilla define roles con un encargo corto y autocontenido, y
 * `crearEquipo` les incrusta la tarea del usuario. También resuelve qué modelo
 * usar por rol según las preferencias.
 */

const PLANTILLAS = {
  'revision-paralela': {
    id: 'revision-paralela',
    nombre: 'Revisión paralela',
    descripcion: 'Tres revisores independientes examinan el mismo cambio a la vez.',
    miembros: [
      {
        rol: 'revisor',
        titulo: 'Revisor de calidad',
        prompt: 'Revisa el diff del cambio y señala bugs, regresiones y problemas de legibilidad con rutas y líneas concretas.',
      },
      {
        rol: 'seguridad',
        titulo: 'Auditor de seguridad',
        prompt: 'Audita el cambio en busca de riesgos de seguridad: inyección, permisos, secretos expuestos y validación en los límites de confianza.',
      },
      {
        rol: 'tests',
        titulo: 'Ingeniero de pruebas',
        prompt: 'Comprueba qué cubren las pruebas actuales del cambio y propone los casos que falten, priorizando bordes que rompan comportamiento visible.',
      },
    ],
  },
  'implementar-y-verificar': {
    id: 'implementar-y-verificar',
    nombre: 'Implementar y verificar',
    descripcion: 'Un agente aplica el cambio y otro lo comprueba de forma independiente.',
    miembros: [
      {
        rol: 'implementador',
        titulo: 'Implementador',
        prompt: 'Aplica el cambio mínimo completo, incluidos sus llamadores y pruebas, siguiendo las convenciones del proyecto.',
      },
      {
        rol: 'verificador',
        titulo: 'Verificador',
        prompt: 'Ejecuta la comprobación más pequeña que cubra el cambio y revisa el resultado; si falla, identifica la causa raíz antes de corregir.',
      },
    ],
  },
  investigar: {
    id: 'investigar',
    nombre: 'Investigar',
    descripcion: 'Un agente reúne evidencia y otro la resume en una conclusión breve.',
    miembros: [
      {
        rol: 'explorador',
        titulo: 'Explorador',
        prompt: 'Localiza en el código los ficheros, símbolos y llamadores relevantes para la pregunta y devuelve rutas con evidencia.',
      },
      {
        rol: 'sintetizador',
        titulo: 'Sintetizador',
        prompt: 'Resume los hallazgos del explorador en una respuesta corta con la conclusión y las rutas que la respaldan.',
      },
    ],
  },
};

const ID_PLANTILLA = /^[a-z0-9][a-z0-9_-]{0,40}$/;
const ROL_VALIDO = /^[a-z0-9]+$/;
const MAX_MIEMBROS = 8;

function recortar(valor, max) {
  return String(valor ?? '').trim().slice(0, max);
}

/**
 * Sanea una plantilla que llega de las preferencias (Ajustes › Teamwork).
 * Devuelve `{ id, nombre, descripcion, miembros }` o null si no sirve.
 */
function normalizarPlantilla(id, entrada) {
  const clave = typeof id === 'string' ? id.trim() : '';
  if (!ID_PLANTILLA.test(clave) || !entrada || typeof entrada !== 'object') return null;

  const miembros = [];
  const vistos = new Set();
  for (const m of Array.isArray(entrada.miembros) ? entrada.miembros : []) {
    if (miembros.length >= MAX_MIEMBROS) break;
    const rol = recortar(m?.rol, 30).toLowerCase();
    const prompt = recortar(m?.prompt, 4000);
    if (!ROL_VALIDO.test(rol) || vistos.has(rol) || prompt.length === 0) continue;
    vistos.add(rol);
    miembros.push({ rol, titulo: recortar(m?.titulo, 80) || rol, prompt });
  }
  if (miembros.length === 0) return null;

  return {
    id: clave,
    nombre: recortar(entrada.nombre, 80) || clave,
    descripcion: recortar(entrada.descripcion, 240),
    miembros,
  };
}

/** Catálogo efectivo: plantillas de fábrica más las personalizadas saneadas. */
function catalogoEfectivo(personalizadas = {}) {
  const catalogo = { ...PLANTILLAS };
  if (!personalizadas || typeof personalizadas !== 'object') return catalogo;
  for (const [id, entrada] of Object.entries(personalizadas)) {
    const limpia = normalizarPlantilla(id, entrada);
    if (limpia) catalogo[id] = limpia;
  }
  return catalogo;
}

function listarPlantillas(personalizadas = {}) {
  return Object.values(catalogoEfectivo(personalizadas)).map((p) => ({
    id: p.id,
    nombre: p.nombre,
    descripcion: p.descripcion,
    roles: p.miembros.map((m) => m.rol),
  }));
}

/** Definiciones completas para el editor de Ajustes, con su origen. */
function listarPlantillasCompletas(personalizadas = {}) {
  const entradas = personalizadas && typeof personalizadas === 'object' ? personalizadas : {};
  return Object.values(catalogoEfectivo(personalizadas)).map((p) => {
    const integrada = Object.prototype.hasOwnProperty.call(PLANTILLAS, p.id);
    const modificada = integrada && normalizarPlantilla(p.id, entradas[p.id]) !== null;
    return {
      id: p.id,
      nombre: p.nombre,
      descripcion: p.descripcion,
      miembros: p.miembros.map((m) => ({ ...m })),
      origen: !integrada ? 'personalizada' : modificada ? 'modificada' : 'integrada',
    };
  });
}

function crearEquipo(plantillaId, tarea, personalizadas = {}) {
  const encargo = typeof tarea === 'string' ? tarea.trim() : '';
  if (!encargo) return null;

  const catalogo = catalogoEfectivo(personalizadas);
  const plantilla = Object.prototype.hasOwnProperty.call(catalogo, plantillaId) ? catalogo[plantillaId] : null;
  if (!plantilla || !Array.isArray(plantilla.miembros) || plantilla.miembros.length === 0) return null;

  return {
    plantillaId,
    tarea: encargo,
    miembros: plantilla.miembros.map((m) => ({
      rol: m.rol,
      titulo: m.titulo,
      prompt: `${m.prompt} Tarea: ${encargo}`,
    })),
  };
}

function textoModelo(valor) {
  if (typeof valor === 'string') return valor.trim();
  if (valor && typeof valor === 'object') return textoModelo(valor.model);
  return '';
}

function rolesDeModelo(prefs) {
  const p = prefs && typeof prefs === 'object' ? prefs : {};
  const definidos = p.modelRoles && typeof p.modelRoles === 'object' ? p.modelRoles : {};
  const base = textoModelo(p.model);
  const resolver = (rol) => textoModelo(definidos[rol]) || base;
  return {
    principal: resolver('principal'),
    rapido: resolver('rapido'),
    razonamiento: resolver('razonamiento'),
  };
}

function modeloParaRol(prefs, rol) {
  const roles = rolesDeModelo(prefs);
  if (typeof rol === 'string' && Object.prototype.hasOwnProperty.call(roles, rol)) return roles[rol];
  return roles.principal;
}

module.exports = {
  PLANTILLAS,
  listarPlantillas,
  listarPlantillasCompletas,
  normalizarPlantilla,
  crearEquipo,
  rolesDeModelo,
  modeloParaRol,
};
