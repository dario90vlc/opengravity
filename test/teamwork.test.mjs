// Plantillas de equipo multi-agente y roles de modelo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modulo } from './helpers.mjs';

const { PLANTILLAS, listarPlantillas, crearEquipo, rolesDeModelo, modeloParaRol } = modulo('teamwork');

test('cada plantilla tiene id, nombre, descripción y miembros con rol único y prompt no vacío', () => {
  for (const [clave, plantilla] of Object.entries(PLANTILLAS)) {
    assert.equal(plantilla.id, clave);
    assert.ok(plantilla.nombre.length > 0, `${clave} necesita nombre`);
    assert.ok(plantilla.descripcion.length > 0, `${clave} necesita descripción`);
    assert.ok(plantilla.miembros.length >= 2, `${clave} necesita al menos dos miembros`);
    const roles = new Set();
    for (const miembro of plantilla.miembros) {
      assert.match(miembro.rol, /^[a-z0-9]+$/, `rol inválido en ${clave}: ${miembro.rol}`);
      assert.ok(!roles.has(miembro.rol), `rol duplicado ${miembro.rol} en ${clave}`);
      roles.add(miembro.rol);
      assert.ok(miembro.titulo.length > 0, `${miembro.rol} necesita título`);
      assert.ok(miembro.prompt.trim().length > 20, `${miembro.rol} necesita un prompt real`);
    }
  }
});

test('incluye las tres plantillas esperadas con sus roles', () => {
  assert.ok(PLANTILLAS['revision-paralela']);
  assert.deepEqual(PLANTILLAS['revision-paralela'].miembros.map((m) => m.rol), ['revisor', 'seguridad', 'tests']);
  assert.deepEqual(PLANTILLAS['implementar-y-verificar'].miembros.map((m) => m.rol), ['implementador', 'verificador']);
  assert.deepEqual(PLANTILLAS.investigar.miembros.map((m) => m.rol), ['explorador', 'sintetizador']);
});

test('listarPlantillas devuelve id, nombre, descripción y roles', () => {
  const lista = listarPlantillas();
  assert.equal(lista.length, Object.keys(PLANTILLAS).length);
  for (const item of lista) {
    assert.ok(item.id && item.nombre && item.descripcion);
    assert.ok(Array.isArray(item.roles) && item.roles.length >= 2);
    assert.ok(!('miembros' in item));
  }
  assert.deepEqual(lista.find((p) => p.id === 'investigar').roles, ['explorador', 'sintetizador']);
});

test('crearEquipo incrusta la tarea en el prompt de cada miembro', () => {
  const tarea = 'Revisar el módulo de sesiones';
  const equipo = crearEquipo('revision-paralela', tarea);
  assert.equal(equipo.plantillaId, 'revision-paralela');
  assert.equal(equipo.tarea, tarea);
  assert.equal(equipo.miembros.length, 3);
  for (const miembro of equipo.miembros) {
    assert.ok(miembro.prompt.includes(tarea), `${miembro.rol} debe incluir la tarea`);
    assert.ok(miembro.titulo.length > 0);
  }
  assert.deepEqual(equipo.miembros.map((m) => m.rol), ['revisor', 'seguridad', 'tests']);
});

test('plantilla desconocida devuelve null', () => {
  assert.equal(crearEquipo('no-existe', 'Algo'), null);
  assert.equal(crearEquipo(undefined, 'Algo'), null);
});

test('tarea vacía o en blanco devuelve null', () => {
  assert.equal(crearEquipo('investigar', ''), null);
  assert.equal(crearEquipo('investigar', '   '), null);
  assert.equal(crearEquipo('investigar', null), null);
});

test('personalizadas añade y sobrescribe plantillas sin tocar las de fábrica', () => {
  const personalizadas = {
    'mi-equipo': {
      id: 'mi-equipo',
      nombre: 'Mi equipo',
      descripcion: 'Plantilla propia.',
      miembros: [{ rol: 'piloto', titulo: 'Piloto', prompt: 'Haz la tarea.' }],
    },
    investigar: {
      id: 'investigar',
      nombre: 'Investigar (propia)',
      descripcion: 'Sustituye a la de fábrica.',
      miembros: [{ rol: 'buscador', titulo: 'Buscador', prompt: 'Busca en el código.' }],
    },
  };
  const nuevo = crearEquipo('mi-equipo', 'Algo', personalizadas);
  assert.equal(nuevo.miembros[0].rol, 'piloto');
  assert.match(nuevo.miembros[0].prompt, /Algo/);

  const sustituido = crearEquipo('investigar', 'Algo', personalizadas);
  assert.deepEqual(sustituido.miembros.map((m) => m.rol), ['buscador']);
  assert.deepEqual(PLANTILLAS.investigar.miembros.map((m) => m.rol), ['explorador', 'sintetizador']);
});

test('rolesDeModelo resuelve cadenas de modelRoles', () => {
  const roles = rolesDeModelo({
    model: 'base',
    modelRoles: { principal: 'grande', rapido: 'mini', razonamiento: 'pensador' },
  });
  assert.deepEqual(roles, { principal: 'grande', rapido: 'mini', razonamiento: 'pensador' });
});

test('rolesDeModelo usa model cuando falta el rol y respeta objetos {model, effort}', () => {
  assert.deepEqual(rolesDeModelo({ model: 'base' }), { principal: 'base', rapido: 'base', razonamiento: 'base' });
  const roles = rolesDeModelo({
    model: 'base',
    modelRoles: {
      principal: { model: 'grande', effort: 'high' },
      rapido: '   ',
      razonamiento: { model: '', effort: 'low' },
    },
  });
  assert.deepEqual(roles, { principal: 'grande', rapido: 'base', razonamiento: 'base' });
});

test('rolesDeModelo sin preferencias devuelve cadenas vacías', () => {
  assert.deepEqual(rolesDeModelo(), { principal: '', rapido: '', razonamiento: '' });
  assert.deepEqual(rolesDeModelo({}), { principal: '', rapido: '', razonamiento: '' });
  assert.deepEqual(rolesDeModelo({ modelRoles: null }), { principal: '', rapido: '', razonamiento: '' });
});

test('modeloParaRol devuelve el modelo del rol o cae al principal', () => {
  const prefs = { model: 'base', modelRoles: { principal: 'grande', rapido: { model: 'mini', effort: 'low' } } };
  assert.equal(modeloParaRol(prefs, 'rapido'), 'mini');
  assert.equal(modeloParaRol(prefs, 'principal'), 'grande');
  assert.equal(modeloParaRol(prefs, 'razonamiento'), 'base');
  assert.equal(modeloParaRol(prefs, 'desconocido'), 'grande');
  assert.equal(modeloParaRol({ model: 'base' }, 'rapido'), 'base');
  assert.equal(modeloParaRol(undefined, 'rapido'), '');
});
