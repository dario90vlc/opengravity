// workspace_api (2.43.1): info, changed_files y outline sin salir a shell.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { modulo, temporal } from './helpers.mjs';

const { makeWorkspaceApiTool, esbozo } = modulo('workspace-api');

describe('workspace_api', () => {
  test('outline reconoce declaraciones TS/JS y Python', () => {
    const ts = esbozo(
      ['export interface Foo {', 'export async function hacerAlgo() {', 'const x = 1;', 'export const correr = () => 1;', 'class Bar {}', 'type T = number;'].join('\n'),
      '.ts',
    );
    assert.deepEqual(ts.map((x) => x.name), ['Foo', 'hacerAlgo', 'correr', 'Bar', 'T']);
    const py = esbozo(['import os', 'def saludar():', 'class Perro:', '  def ladrar(self):'].join('\n'), '.py');
    assert.deepEqual(py.map((x) => x.name), ['saludar', 'Perro']);
  });

  test('outline lee del workspace y rechaza rutas fuera', async () => {
    const t = temporal('og-ws');
    try {
      fs.writeFileSync(path.join(t.dir, 'a.ts'), 'export function hola() {}\n', 'utf8');
      const tool = makeWorkspaceApiTool(() => t.dir);
      const ok = await tool.execute({ action: 'outline', path: 'a.ts' });
      assert.match(ok.content, /hola \(línea 1\)/);
      const fuera = await tool.execute({ action: 'outline', path: '../fuera.ts' });
      assert.equal(fuera.isError, true);
    } finally {
      t.limpiar();
    }
  });

  test('info no rompe sin git y changed_files lo dice', async () => {
    const t = temporal('og-ws');
    try {
      const tool = makeWorkspaceApiTool(() => t.dir);
      const info = await tool.execute({ action: 'info' });
      assert.match(info.content, /Workspace:/);
      const cambios = await tool.execute({ action: 'changed_files' });
      assert.match(cambios.content, /no es un repositorio git/);
    } finally {
      t.limpiar();
    }
  });
});
