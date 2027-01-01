import test from 'node:test';
import assert from 'node:assert/strict';
import { modulo } from './helpers.mjs';

const {
  bifurcarMensajes,
  tituloBifurcado,
  crearSesionBifurcada,
  indicesDeUsuario,
} = modulo('fork-conversation');

const mensajesBase = () => [
  { role: 'user', content: 'uno' },
  { role: 'assistant', content: [{ type: 'text', text: 'dos' }] },
  { role: 'user', content: 'tres' },
  { role: 'assistant', content: 'cuatro' },
];

test('bifurcarMensajes corta hasta el índice incluido', () => {
  const mensajes = mensajesBase();
  const rama = bifurcarMensajes(mensajes, 1);
  assert.deepEqual(rama, mensajes.slice(0, 2));
  assert.deepEqual(bifurcarMensajes(mensajes, 0), [mensajes[0]]);
});

test('bifurcarMensajes sin índice devuelve todos los mensajes', () => {
  const mensajes = mensajesBase();
  assert.deepEqual(bifurcarMensajes(mensajes), mensajes);
  assert.deepEqual(bifurcarMensajes(mensajes, undefined), mensajes);
  assert.deepEqual(bifurcarMensajes(mensajes, null), mensajes);
  assert.deepEqual(bifurcarMensajes(mensajes, 99), mensajes);
});

test('bifurcarMensajes con índice negativo o entrada no-array devuelve []', () => {
  assert.deepEqual(bifurcarMensajes(mensajesBase(), -1), []);
  assert.deepEqual(bifurcarMensajes(mensajesBase(), -5), []);
  assert.deepEqual(bifurcarMensajes(null, 0), []);
  assert.deepEqual(bifurcarMensajes({}, 0), []);
  assert.deepEqual(bifurcarMensajes(undefined), []);
});

test('bifurcarMensajes no muta la entrada', () => {
  const mensajes = mensajesBase();
  const copia = structuredClone(mensajes);
  bifurcarMensajes(mensajes, 1);
  bifurcarMensajes(mensajes);
  assert.deepEqual(mensajes, copia);
});

test('bifurcarMensajes devuelve copia profunda', () => {
  const mensajes = mensajesBase();
  const rama = bifurcarMensajes(mensajes, 1);
  rama[1].content[0].text = 'mutado';
  rama.push({ role: 'user', content: 'extra' });
  assert.equal(mensajes[1].content[0].text, 'dos');
  assert.equal(mensajes.length, 4);

  const toda = bifurcarMensajes(mensajes);
  toda[0].content = 'mutado también';
  assert.equal(mensajes[0].content, 'uno');
});

test('bifurcarMensajes usa JSON como respaldo si no hay structuredClone', () => {
  const original = globalThis.structuredClone;
  globalThis.structuredClone = undefined;
  try {
    const mensajes = mensajesBase();
    const rama = bifurcarMensajes(mensajes, 1);
    assert.deepEqual(rama, mensajes.slice(0, 2));
    rama[1].content[0].text = 'mutado';
    assert.equal(mensajes[1].content[0].text, 'dos');
  } finally {
    globalThis.structuredClone = original;
  }
});

test('tituloBifurcado añade el sufijo sin duplicarlo', () => {
  assert.equal(tituloBifurcado('Conversación uno'), 'Conversación uno (fork)');
  assert.equal(tituloBifurcado('Conversación uno (fork)'), 'Conversación uno (fork)');
  assert.equal(tituloBifurcado('  Conversación uno  '), 'Conversación uno (fork)');
});

test('tituloBifurcado usa el título por defecto si está vacío', () => {
  assert.equal(tituloBifurcado(''), 'Conversación (fork)');
  assert.equal(tituloBifurcado('   '), 'Conversación (fork)');
  assert.equal(tituloBifurcado(undefined), 'Conversación (fork)');
  assert.equal(tituloBifurcado(null), 'Conversación (fork)');
});

test('tituloBifurcado recorta la base a 80 caracteres', () => {
  const largo = 'a'.repeat(100);
  const resultado = tituloBifurcado(largo);
  assert.equal(resultado, `${'a'.repeat(80)} (fork)`);
  assert.equal(resultado.length, 87);
});

test('indicesDeUsuario devuelve los índices de los mensajes del usuario', () => {
  assert.deepEqual(indicesDeUsuario(mensajesBase()), [0, 2]);
  assert.deepEqual(indicesDeUsuario([{ role: 'assistant', content: 'x' }]), []);
  assert.deepEqual(indicesDeUsuario([]), []);
  assert.deepEqual(indicesDeUsuario(null), []);
  assert.deepEqual(
    indicesDeUsuario([null, { role: 'user', content: 'a' }, { role: 'user', content: 'b' }]),
    [1, 2],
  );
});

test('crearSesionBifurcada construye la sesión bifurcada con las claves esperadas', () => {
  const mensajes = mensajesBase();
  const original = structuredClone(mensajes);
  const sesion = crearSesionBifurcada({
    id: 'sesion-1',
    titulo: 'Charla',
    mensajes,
    indice: 1,
    provider: 'openai',
    model: 'gpt-5',
    cwd: 'C:/proyecto',
    project: 'opengravity',
  });

  assert.deepEqual(Object.keys(sesion).sort(), [
    'createdAt',
    'cwd',
    'forkedAt',
    'messages',
    'model',
    'parentSessionId',
    'project',
    'provider',
    'title',
  ]);
  assert.equal(sesion.parentSessionId, 'sesion-1');
  assert.equal(sesion.title, 'Charla (fork)');
  assert.deepEqual(sesion.messages, mensajes.slice(0, 2));
  assert.equal(sesion.provider, 'openai');
  assert.equal(sesion.model, 'gpt-5');
  assert.equal(sesion.cwd, 'C:/proyecto');
  assert.equal(sesion.project, 'opengravity');
  assert.ok(!Number.isNaN(Date.parse(sesion.createdAt)));
  assert.ok(!Number.isNaN(Date.parse(sesion.forkedAt)));
  assert.deepEqual(mensajes, original);

  sesion.messages[0].content = 'mutado';
  assert.equal(mensajes[0].content, 'uno');
});

test('crearSesionBifurcada ignora claves undefined y respeta createdAt', () => {
  const sesion = crearSesionBifurcada({
    id: 'sesion-2',
    titulo: '',
    mensajes: mensajesBase(),
    createdAt: '2026-01-01T00:00:00.000Z',
  });

  assert.deepEqual(Object.keys(sesion).sort(), [
    'createdAt',
    'forkedAt',
    'messages',
    'parentSessionId',
    'title',
  ]);
  assert.equal(sesion.createdAt, '2026-01-01T00:00:00.000Z');
  assert.equal(sesion.title, 'Conversación (fork)');
  assert.deepEqual(sesion.messages, mensajesBase());
  for (const clave of ['provider', 'model', 'cwd', 'project']) {
    assert.equal(clave in sesion, false);
  }
});
