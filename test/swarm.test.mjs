// Swarm y Battle Mode: planes de orquestación, worktrees y aviso de coste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modulo } from './helpers.mjs';

const {
  listarRolesSwarm,
  construirSwarm,
  construirBatalla,
  avisoDeCoste,
  prepararBatalla,
  DEFAULT_MAX_TURNOS,
} = modulo('swarm');

test('listarRolesSwarm incluye orquestador, seguidores y juez con roles únicos', () => {
  const roles = listarRolesSwarm();
  const claves = roles.map((r) => r.rol);
  assert.equal(new Set(claves).size, claves.length, 'no puede haber roles duplicados');
  assert.ok(claves.includes('orquestador'));
  assert.ok(claves.includes('juez'));
  assert.ok(claves.length >= 4);
  for (const r of roles) {
    assert.match(r.rol, /^[a-z0-9]+$/);
    assert.ok(r.titulo.length > 0);
    assert.ok(r.descripcion.length > 0);
  }
});

test('construirSwarm devuelve valores por defecto y la tarea en cada prompt', () => {
  const tarea = 'Revisar el módulo de sesiones';
  const plan = construirSwarm(tarea);
  assert.equal(plan.tarea, tarea);
  assert.equal(plan.orquestador.rol, 'orquestador');
  assert.ok(plan.orquestador.prompt.includes(tarea));
  assert.equal(plan.seguidores.length, 3);
  const roles = plan.seguidores.map((s) => s.rol);
  assert.equal(new Set(roles).size, roles.length);
  for (const seguidor of plan.seguidores) {
    assert.ok(seguidor.prompt.includes(tarea), `${seguidor.rol} debe incluir la tarea`);
  }
  assert.match(plan.avisoCoste, /3/);
});

test('construirSwarm recorta seguidores al rango 1..8 y rechaza tareas vacías', () => {
  assert.equal(construirSwarm('', {}), null);
  assert.equal(construirSwarm('   ', {}), null);
  assert.equal(construirSwarm(null, {}), null);
  assert.equal(construirSwarm(undefined), null);
  assert.equal(construirSwarm('Tarea', { seguidores: 0 }).seguidores.length, 1);
  assert.equal(construirSwarm('Tarea', { seguidores: 99 }).seguidores.length, 8);
  assert.equal(construirSwarm('Tarea', { seguidores: 'muchos' }).seguidores.length, 3);
  assert.equal(construirSwarm('Tarea', { seguidores: 5 }).seguidores.length, 5);
  assert.equal(construirSwarm('Tarea', { seguidores: 2.9 }).seguidores.length, 2);
});

test('construirSwarm recorta tareas gigantes a 4000 caracteres', () => {
  const plan = construirSwarm('x'.repeat(9000));
  assert.equal(plan.tarea.length, 4000);
  assert.ok(plan.seguidores[0].prompt.includes('x'.repeat(100)));
});

test('construirBatalla: 2 candidatos y 12 turnos por defecto, con juez y ramas', () => {
  const plan = construirBatalla('Arreglar el login');
  assert.equal(plan.maxTurnos, DEFAULT_MAX_TURNOS);
  assert.equal(plan.candidatos.length, 2);
  assert.equal(plan.candidatos[0].id, 'candidato-1');
  assert.equal(plan.candidatos[1].id, 'candidato-2');
  assert.equal(plan.candidatos[0].ramaSugerida, 'batalla-candidato-1');
  assert.equal(plan.candidatos[1].ramaSugerida, 'batalla-candidato-2');
  for (const candidato of plan.candidatos) {
    assert.ok(candidato.prompt.includes('Arreglar el login'));
    assert.match(candidato.prompt, /12 turnos/);
    assert.match(candidato.prompt, /worktree/);
  }
  assert.equal(plan.juez.rol, 'juez');
  assert.ok(plan.juez.prompt.includes('Arreglar el login'));
  assert.match(plan.avisoCoste, /multiplica por 2/);
});

test('construirBatalla recorta candidatos 2..4 y turnos 1..50', () => {
  assert.equal(construirBatalla('T', { candidatos: 1 }).candidatos.length, 2);
  assert.equal(construirBatalla('T', { candidatos: 20 }).candidatos.length, 4);
  assert.equal(construirBatalla('T', { maxTurnos: 0 }).maxTurnos, 1);
  assert.equal(construirBatalla('T', { maxTurnos: 200 }).maxTurnos, 50);
  assert.equal(construirBatalla('T', { maxTurnos: 'muchos' }).maxTurnos, DEFAULT_MAX_TURNOS);
  assert.equal(construirBatalla('T', { candidatos: 3, maxTurnos: 7 }).candidatos.length, 3);
  assert.equal(construirBatalla('', {}), null);
  assert.equal(construirBatalla('  '), null);
});

test('avisoDeCoste avisa de la multiplicación por candidatos y de los turnos', () => {
  assert.match(avisoDeCoste(4, 20), /4 candidatos/);
  assert.match(avisoDeCoste(4, 20), /20 turnos/);
  assert.match(avisoDeCoste(4), /multiplica por 4/);
});

test('prepararBatalla crea un worktree por candidato con la dependencia inyectada', async () => {
  const llamadas = [];
  const crearWorktree = async (cwd, nombre, opciones) => {
    llamadas.push({ cwd, nombre, opciones });
    return { ok: true, ruta: `${cwd}/.worktrees/${opciones.prefijo}-${nombre}`, rama: `${opciones.prefijo}-${nombre}` };
  };

  const plan = await prepararBatalla({
    cwd: '/repo',
    tarea: 'Migrar el módulo',
    candidatos: 3,
    maxTurnos: 7,
    crearWorktree,
  });

  assert.equal(plan.ok, true);
  assert.equal(plan.candidatos.length, 3);
  assert.equal(llamadas.length, 3);
  assert.deepEqual(
    llamadas.map((l) => l.nombre),
    ['candidato-1', 'candidato-2', 'candidato-3'],
  );
  for (const llamada of llamadas) assert.equal(llamada.opciones.prefijo, 'batalla');

  assert.equal(plan.candidatos[0].worktree, '/repo/.worktrees/batalla-candidato-1');
  assert.equal(plan.candidatos[0].rama, 'batalla-candidato-1');
  assert.ok(plan.candidatos[0].prompt.includes('/repo/.worktrees/batalla-candidato-1'));
  assert.equal(plan.maxTurnos, 7);
  assert.match(plan.avisoCoste, /multiplica por 3/);
});

test('prepararBatalla cierra los worktrees creados si falla un candidato', async () => {
  const cerrados = [];
  let n = 0;
  const plan = await prepararBatalla({
    cwd: '/repo',
    tarea: 'Algo',
    candidatos: 3,
    crearWorktree: async () => {
      n += 1;
      if (n === 3) return { ok: false, motivo: 'sin rama' };
      return { ok: true, ruta: `/repo/.worktrees/b-${n}`, rama: `b-${n}` };
    },
    cerrarWorktree: async (cwd, info) => {
      cerrados.push({ cwd, ...info });
    },
  });

  assert.equal(plan.ok, false);
  assert.equal(plan.limpiado, true);
  assert.deepEqual(cerrados.map((c) => c.rama), ['b-1', 'b-2']);
  assert.ok(cerrados.every((c) => c.cwd === '/repo'));
  assert.equal(plan.creados.length, 0);
  assert.match(plan.motivo, /Se cerraron/);
});

test('prepararBatalla informa del fallo parcial y conserva los worktrees creados', async () => {
  let n = 0;
  const crearWorktree = async () => {
    n += 1;
    if (n === 2) return { ok: false, motivo: 'git worktree add falló' };
    return { ok: true, ruta: `/repo/.worktrees/batalla-${n}`, rama: `batalla-${n}` };
  };

  const plan = await prepararBatalla({
    cwd: '/repo',
    tarea: 'Algo',
    candidatos: 3,
    crearWorktree,
  });

  assert.equal(plan.ok, false);
  assert.match(plan.motivo, /candidato-2/);
  assert.equal(plan.limpiado, false);
  assert.equal(plan.creados.length, 1);
  assert.equal(plan.creados[0].rama, 'batalla-1');
});

test('prepararBatalla detecta excepciones del creador y tareas vacías', async () => {
  const roto = await prepararBatalla({
    cwd: '/repo',
    tarea: 'Algo',
    crearWorktree: async () => {
      throw new Error('sin git');
    },
  });
  assert.equal(roto.ok, false);
  assert.match(roto.motivo, /sin git/);

  const vacia = await prepararBatalla({ cwd: '/repo', tarea: '  ', crearWorktree: async () => ({ ok: true }) });
  assert.equal(vacia.ok, false);
  assert.match(vacia.motivo, /vacía/);

  const sinCwd = await prepararBatalla({ tarea: 'Algo', crearWorktree: async () => ({ ok: true }) });
  assert.equal(sinCwd.ok, false);
});
