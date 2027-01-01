// Fase 2 (2.43.1): skill_search y task_boundary.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { modulo } from './helpers.mjs';

const { makeSkillSearchTool } = modulo('skills');
const { makeTaskBoundaryTool, makeRenderUiTool } = modulo('tools-extra');

const skills = [
  { name: 'deploy-web', description: 'Despliega la web en Cloudflare', cuerpo: 'wrangler deploy', relative: '.agents/skills/deploy-web' },
  { name: 'db-migrate', description: 'Migraciones de base de datos', cuerpo: 'prisma migrate', relative: '.agents/skills/db-migrate' },
];

describe('skill_search', () => {
  test('puntúa nombre, descripción y cuerpo y ordena por relevancia', async () => {
    const tool = makeSkillSearchTool(async () => skills);
    const r = await tool.execute({ query: 'web cloudflare' });
    assert.match(r.content, /deploy-web/);
    assert.doesNotMatch(r.content, /db-migrate/);
    assert.match(r.content, /Skills encontradas \(1\)/);
  });

  test('devuelve coincidencias por cuerpo y avisa si no hay ninguna', async () => {
    const tool = makeSkillSearchTool(async () => skills);
    assert.match((await tool.execute({ query: 'prisma' })).content, /db-migrate/);
    assert.match((await tool.execute({ query: 'inexistente' })).content, /Ninguna skill/);
    assert.match((await tool.execute({ query: 'a' })).content, /al menos una palabra/);
  });

  test('sin skills en el proyecto lo dice', async () => {
    const tool = makeSkillSearchTool(async () => []);
    assert.match((await tool.execute({ query: 'web' })).content, /No hay skills/);
  });
});

describe('task_boundary', () => {
  test('emite la frontera y devuelve el aviso', async () => {
    let visto = null;
    const tool = makeTaskBoundaryTool((b) => {
      visto = b;
    });
    const r = await tool.execute({ title: 'Verificar', summary: 'Fix aplicado' });
    assert.deepEqual(visto, { title: 'Verificar', summary: 'Fix aplicado' });
    assert.equal(r.content, 'Fase: Verificar — Fix aplicado');
  });

  test('sin título da error', async () => {
    const tool = makeTaskBoundaryTool(() => {});
    const r = await tool.execute({});
    assert.equal(r.isError, true);
  });
});

describe('render_ui', () => {
  test('emite la tarjeta y acusa el tamaño', async () => {
    let visto = null;
    const tool = makeRenderUiTool((a) => {
      visto = a;
    });
    const r = await tool.execute({ title: 'Informe', html: '<p>hola</p>' });
    assert.deepEqual(visto, { title: 'Informe', html: '<p>hola</p>' });
    assert.match(r.content, /Tarjeta «Informe» mostrada/);
  });

  test('acepta URL pública y rechaza red local o esquemas raros', async () => {
    let visto = null;
    const tool = makeRenderUiTool((a) => {
      visto = a;
    });
    const ok = await tool.execute({ title: 'Web', url: 'https://example.com/informe' });
    assert.match(ok.content, /mostrada con https:\/\/example\.com/);
    assert.equal(visto.url, 'https://example.com/informe');
    assert.equal((await tool.execute({ title: 'X', url: 'http://127.0.0.1:9224' })).isError, true);
    assert.equal((await tool.execute({ title: 'X', url: 'file:///C:/x' })).isError, true);
  });

  test('rechaza sin título, sin html o por encima de 50 KB', async () => {
    const tool = makeRenderUiTool(() => {});
    assert.equal((await tool.execute({ title: '', html: 'x' })).isError, true);
    assert.equal((await tool.execute({ title: 'T', html: 'x'.repeat(51 * 1024) })).isError, true);
  });
});
