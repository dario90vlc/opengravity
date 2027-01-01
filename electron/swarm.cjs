'use strict';

/**
 * Swarm y Battle Mode (Antigravity 2.43): orquestación de varios subagentes.
 *
 * - Swarm: un orquestador reparte la tarea entre seguidores con roles distintos.
 * - Battle Mode: la misma tarea se lanza en N worktrees aislados («arms») y un
 *   juez compara los diffs y elige ganador. Multiplica el coste de API por N,
 *   así que el aviso viaja en el plan y el uso queda tras `swarmEnabled`.
 */

const { ramaDe } = require('./worktree.cjs');

const MAX_TEXTO_TAREA = 4000;
const DEFAULT_SEGUIDORES = 3;
const MAX_SEGUIDORES = 8;
const MIN_CANDIDATOS = 2;
const MAX_CANDIDATOS = 4;
const DEFAULT_CANDIDATOS = 2;
const DEFAULT_MAX_TURNOS = 12;
const MAX_TURNOS = 50;

/** Roles disponibles para los seguidores de un Swarm (se usan en orden). */
const SEGUIDORES = [
  {
    rol: 'explorador',
    titulo: 'Explorador',
    descripcion: 'Localiza los ficheros, símbolos y llamadores relevantes.',
    prompt: 'Localiza en el código los ficheros, símbolos y llamadores relevantes y devuelve rutas con evidencia.',
  },
  {
    rol: 'implementador',
    titulo: 'Implementador',
    descripcion: 'Aplica el cambio mínimo completo.',
    prompt: 'Aplica el cambio mínimo completo, incluidos sus llamadores y pruebas, siguiendo las convenciones del proyecto.',
  },
  {
    rol: 'verificador',
    titulo: 'Verificador',
    descripcion: 'Comprueba el resultado de forma independiente.',
    prompt: 'Ejecuta la comprobación más pequeña que cubra el cambio y revisa el resultado; si falla, identifica la causa raíz.',
  },
  {
    rol: 'pruebas',
    titulo: 'Ingeniero de pruebas',
    descripcion: 'Cubre bordes con pruebas deterministas.',
    prompt: 'Propón y escribe pruebas para los bordes que puedan romper comportamiento visible.',
  },
  {
    rol: 'revisor',
    titulo: 'Revisor',
    descripcion: 'Busca regresiones y problemas de legibilidad.',
    prompt: 'Revisa los cambios en busca de regresiones, fallos de lógica y problemas de legibilidad con rutas y líneas.',
  },
  {
    rol: 'documentador',
    titulo: 'Documentador',
    descripcion: 'Actualiza la documentación afectada.',
    prompt: 'Actualiza solo la documentación que describe el comportamiento cambiado, con el mismo estilo del proyecto.',
  },
  {
    rol: 'investigador',
    titulo: 'Investigador',
    descripcion: 'Reúne evidencia externa o de documentación.',
    prompt: 'Reúne evidencia en la documentación o en el código y resume los hallazgos con fuentes.',
  },
  {
    rol: 'integrador',
    titulo: 'Integrador',
    descripcion: 'Une los resultados de los demás roles.',
    prompt: 'Integra los resultados de los demás roles, resuelve contradicciones y deja el árbol coherente.',
  },
];

function recortar(valor, max) {
  return String(valor ?? '').trim().slice(0, max);
}

/** Entero dentro de [min, max]; NaN, null o ausencia usan el valor por defecto. */
function enteroEnRango(valor, defecto, min, max) {
  if (valor === undefined || valor === null || valor === '') return defecto;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return defecto;
  return Math.min(max, Math.max(min, Math.trunc(numero)));
}

/** Advertencia de coste de Battle Mode: N candidatos = N veces la factura. */
function avisoDeCoste(candidatos, maxTurnos = DEFAULT_MAX_TURNOS) {
  return (
    `Battle Mode lanza ${candidatos} candidatos en paralelo y cada uno gasta hasta ` +
    `${maxTurnos} turnos: el coste de API se multiplica por ${candidatos}.`
  );
}

/** Roles disponibles en Swarm/Battle para `action=list`. */
function listarRolesSwarm() {
  return [
    {
      rol: 'orquestador',
      titulo: 'Orquestador',
      descripcion: 'Reparte la tarea entre los seguidores e integra resultados.',
    },
    ...SEGUIDORES.map((s) => ({ rol: s.rol, titulo: s.titulo, descripcion: s.descripcion })),
    {
      rol: 'juez',
      titulo: 'Juez',
      descripcion: 'Compara los diffs de los candidatos de Battle Mode y elige ganador.',
    },
  ];
}

/** Plan de Swarm: orquestador + seguidores con la tarea incrustada. */
function construirSwarm(tarea, opciones = {}) {
  const encargo = recortar(tarea, MAX_TEXTO_TAREA);
  if (!encargo) return null;

  const seguidores = enteroEnRango(opciones?.seguidores, DEFAULT_SEGUIDORES, 1, MAX_SEGUIDORES);
  const roles = SEGUIDORES.slice(0, seguidores);

  return {
    tarea: encargo,
    orquestador: {
      rol: 'orquestador',
      titulo: 'Orquestador',
      prompt:
        `Coordinas un equipo de ${seguidores} agentes para esta tarea: ${encargo} ` +
        'Reparte el trabajo entre los seguidores según su rol, reúne sus resultados, ' +
        'resuelve contradicciones y verifica el estado final antes de responder.',
    },
    seguidores: roles.map((s) => ({
      rol: s.rol,
      titulo: s.titulo,
      prompt: `${s.prompt} Tarea: ${encargo}`,
    })),
    avisoCoste:
      `Swarm lanza ${seguidores} subagente(s) en paralelo; cada uno consume turnos de API.`,
  };
}

/** Plan de Battle Mode: N candidatos en worktrees aislados + juez. */
function construirBatalla(tarea, opciones = {}) {
  const encargo = recortar(tarea, MAX_TEXTO_TAREA);
  if (!encargo) return null;

  const candidatos = enteroEnRango(
    opciones?.candidatos,
    DEFAULT_CANDIDATOS,
    MIN_CANDIDATOS,
    MAX_CANDIDATOS,
  );
  const maxTurnos = enteroEnRango(opciones?.maxTurnos, DEFAULT_MAX_TURNOS, 1, MAX_TURNOS);

  const brazos = [];
  for (let i = 1; i <= candidatos; i += 1) {
    brazos.push({
      id: `candidato-${i}`,
      rol: `candidato${i}`,
      titulo: `Candidato ${i}`,
      ramaSugerida: ramaDe(`candidato-${i}`, 'batalla'),
      prompt:
        `Resuelve esta tarea en tu worktree aislado, sin tocar el árbol principal: ${encargo} ` +
        `Trabaja como máximo ${maxTurnos} turnos y termina devolviendo un resumen breve y ` +
        'la lista de ficheros que cambiaste.',
    });
  }

  return {
    tarea: encargo,
    maxTurnos,
    candidatos: brazos,
    juez: {
      rol: 'juez',
      titulo: 'Juez',
      prompt:
        `Recibes los diffs de ${candidatos} candidatos que resolvieron la misma tarea: ${encargo} ` +
        'Compara los cambios de cada uno (corrección, alcance y riesgo), elige un ganador ' +
        'y justifica la decisión indicando qué diff conviene aplicar. No apliques cambios.',
    },
    avisoCoste: avisoDeCoste(candidatos, maxTurnos),
  };
}

/**
 * Crea un worktree por candidato y devuelve el plan con su ruta y rama reales.
 *
 * `crearWorktree(cwd, nombre, opciones)` es inyectable para probar sin git; por
 * defecto usa `worktree.crear`. Si uno falla, cierra los worktrees ya creados
 * (no tienen cambios) con `cerrarWorktree`/`worktree.cerrar` y lo indica en
 * `limpiado`; si no hay `cerrar`, los devuelve en `creados`.
 */
async function prepararBatalla({
  cwd,
  tarea,
  candidatos,
  maxTurnos,
  crearWorktree,
  cerrarWorktree,
} = {}) {
  const plan = construirBatalla(tarea, { candidatos, maxTurnos });
  if (!plan) return { ok: false, motivo: 'La tarea está vacía.', creados: [] };
  if (!cwd) return { ok: false, motivo: 'Falta la carpeta del proyecto.', creados: [] };

  const inyectado = typeof crearWorktree === 'function';
  const crear = inyectado ? crearWorktree : require('./worktree.cjs').crear;
  const cerrar =
    typeof cerrarWorktree === 'function'
      ? cerrarWorktree
      : inyectado
        ? null
        : require('./worktree.cjs').cerrar;

  const creados = [];
  for (const candidato of plan.candidatos) {
    let alta;
    try {
      alta = await crear(cwd, candidato.id, { prefijo: 'batalla' });
    } catch (error) {
      alta = { ok: false, motivo: String(error?.message ?? error) };
    }
    if (!alta || !alta.ok) {
      // Los worktrees recién creados no tienen cambios: se cierran para no
      // dejar ramas ni carpetas huérfanas de una batalla que no llegó a empezar.
      let limpiado = false;
      if (cerrar && creados.length > 0) {
        limpiado = true;
        for (const creado of creados) {
          try {
            await cerrar(cwd, { ruta: creado.ruta, rama: creado.rama });
          } catch {
            limpiado = false;
          }
        }
      }
      return {
        ok: false,
        motivo:
          `No se pudo crear el worktree de ${candidato.id}: ${alta?.motivo ?? 'error desconocido'}` +
          (limpiado ? ' Se cerraron los worktrees ya creados.' : ''),
        creados: limpiado ? [] : creados,
        limpiado,
      };
    }
    creados.push({ id: candidato.id, ruta: alta.ruta, rama: alta.rama });
  }

  return {
    ok: true,
    tarea: plan.tarea,
    maxTurnos: plan.maxTurnos,
    avisoCoste: plan.avisoCoste,
    juez: plan.juez,
    candidatos: plan.candidatos.map((c, i) => ({
      ...c,
      rama: creados[i].rama,
      worktree: creados[i].ruta,
      prompt:
        `${c.prompt} Trabaja solo en el worktree ${creados[i].ruta} ` +
        `(rama ${creados[i].rama}).`,
    })),
  };
}

module.exports = {
  SEGUIDORES,
  MAX_SEGUIDORES,
  MIN_CANDIDATOS,
  MAX_CANDIDATOS,
  DEFAULT_MAX_TURNOS,
  listarRolesSwarm,
  construirSwarm,
  construirBatalla,
  avisoDeCoste,
  prepararBatalla,
};
