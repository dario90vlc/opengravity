// Puerta de permisos (2.43.1): presets VETTED/AUTO/NONE con los nombres
// históricos como alias, y ámbito WORKSPACE con precedencia sobre el permiso
// global por herramienta.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { modulo } from './helpers.mjs';

const {
  normalizarPreset,
  normalizarScope,
  normalizarWorkspace,
  permisoPorWorkspace,
  permisoExplicito,
  evaluarPuerta,
  PERMISSION_SCOPES,
} = modulo('permisos-auto');

const cwd = path.resolve('/tmp/opengravity-ws');
const otroCwd = path.resolve('/tmp/opengravity-otro');

const puerta = (extra = {}) =>
  evaluarPuerta({
    preset: 'VETTED',
    prefs: {},
    tool: { name: 'read_file' },
    args: {},
    cwd,
    ...extra,
  });

describe('nombres de preset y ámbito', () => {
  test('VETTED/AUTO/NONE aceptan los nombres 2.43, el enum y los de la UI', () => {
    for (const valor of ['VETTED', 'vetted', 'Request Review', 'Default', 'AGENT_PERMISSION_PRESET_VETTED']) {
      assert.equal(normalizarPreset(valor), 'VETTED', String(valor));
    }
    for (const valor of ['AUTO', 'auto', 'Auto (Preview)', 'AGENT_PERMISSION_PRESET_AUTO']) {
      assert.equal(normalizarPreset(valor), 'AUTO', String(valor));
    }
    for (const valor of ['NONE', 'none', 'Turbo', 'AGENT_PERMISSION_PRESET_NONE']) {
      assert.equal(normalizarPreset(valor), 'NONE', String(valor));
    }
    // Un valor desconocido no puede degradar a Turbo: la puerta cierra en fallo.
    assert.equal(normalizarPreset(undefined), 'VETTED');
    assert.equal(normalizarPreset('desconocido'), 'VETTED');
    assert.equal(normalizarPreset('Automatic'), 'VETTED');
    assert.equal(
      evaluarPuerta({ preset: 'desconocido', prefs: {}, tool: { name: 'run_command' }, args: { command: 'npm test' }, cwd })
        .needsAsk,
      true,
    );
  });

  test('los ámbitos incluyen WORKSPACE y aceptan el prefijo del enum', () => {
    assert.ok(PERMISSION_SCOPES.includes('WORKSPACE'));
    assert.equal(normalizarScope('WORKSPACE'), 'WORKSPACE');
    assert.equal(normalizarScope('PERMISSION_SCOPE_WORKSPACE'), 'WORKSPACE');
    assert.equal(normalizarScope('workspace'), 'WORKSPACE');
    assert.equal(normalizarScope('otro'), 'ONCE');
    assert.equal(normalizarScope(undefined), 'ONCE');
  });

  test('la clave de workspace ignora el separador final', () => {
    assert.equal(normalizarWorkspace(cwd + path.sep), normalizarWorkspace(cwd));
    assert.equal(normalizarWorkspace(''), '');
  });

  test('normalizarWorkspace resuelve enlaces al workspace real (realpath)', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perm-'));
    const real = path.join(dir, 'real');
    const enlace = path.join(dir, 'enlace');
    fs.mkdirSync(real);
    try {
      fs.symlinkSync(real, enlace, process.platform === 'win32' ? 'junction' : 'dir');
    } catch {
      // Sin permiso para crear enlaces en este equipo: la prueba no aplica.
      fs.rmSync(dir, { recursive: true, force: true });
      return;
    }
    try {
      assert.equal(normalizarWorkspace(enlace), normalizarWorkspace(real));
      const prefs = { workspacePermissions: { [real]: { write_file: 'allow' } } };
      assert.equal(permisoPorWorkspace(prefs, 'write_file', enlace), 'allow');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('presets en la puerta', () => {
  test('VETTED pide revisión en escrituras, comandos, programación y MCP; no en lecturas', () => {
    assert.equal(puerta({ tool: { name: 'write_file' }, args: { path: 'a.ts' } }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'edit_file' }, args: { path: 'a.ts' } }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'multi_replace' }, args: { path: 'a.ts' } }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'run_command' }, args: { command: 'npm test' } }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'run_workflow' }, args: {} }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'generate_image' }, args: {} }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'notify_user' }, args: {} }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'schedule' }, args: {} }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'mcp__x', mcp: true }, args: {} }).needsAsk, true);
    assert.equal(puerta({ tool: { name: 'read_file' }, args: { path: 'a.ts' } }).needsAsk, false);
    assert.equal(puerta({ tool: { name: 'search_files' }, args: {} }).needsAsk, false);
  });

  test('Request Review y Default se comportan igual que VETTED', () => {
    for (const preset of ['Request Review', 'Default', 'VETTED']) {
      assert.equal(puerta({ preset, tool: { name: 'write_file' } }).needsAsk, true, preset);
      assert.equal(puerta({ preset, tool: { name: 'read_file' } }).needsAsk, false, preset);
    }
  });

  test('NONE y Turbo no preguntan por el preset; allow/ask explícitos siguen mandando', () => {
    for (const preset of ['Turbo', 'NONE']) {
      assert.equal(puerta({ preset, tool: { name: 'run_command' }, args: { command: 'rm -rf /' } }).needsAsk, false);
      assert.equal(puerta({ preset, tool: { name: 'write_file' }, args: { path: 'C:/fuera.txt' } }).needsAsk, false);
    }
    assert.equal(
      puerta({ preset: 'NONE', prefs: { toolPermissions: { run_command: 'ask' } }, tool: { name: 'run_command' } }).needsAsk,
      true,
    );
    assert.equal(
      puerta({ preset: 'VETTED', prefs: { toolPermissions: { write_file: 'allow' } }, tool: { name: 'write_file' } }).needsAsk,
      false,
    );
  });

  test('AUTO decide por riesgo igual que Auto (Preview)', () => {
    for (const preset of ['AUTO', 'Auto (Preview)']) {
      assert.equal(
        puerta({ preset, tool: { name: 'write_file' }, args: { path: 'src/a.ts' } }).needsAsk,
        false,
        preset,
      );
      assert.equal(
        puerta({ preset, tool: { name: 'write_file' }, args: { path: '../fuera.ts' } }).needsAsk,
        true,
        preset,
      );
      assert.equal(
        puerta({ preset, tool: { name: 'run_command' }, args: { command: 'rm -rf dist' } }).needsAsk,
        true,
        preset,
      );
      assert.equal(
        puerta({ preset, tool: { name: 'run_command' }, args: { command: 'npm test' } }).needsAsk,
        false,
        preset,
      );
      assert.equal(puerta({ preset, tool: { name: 'mcp__x', mcp: true } }).needsAsk, true, preset);
    }
  });
});

describe('ámbito WORKSPACE', () => {
  const prefsCon = (workspacePermissions, toolPermissions) => ({
    toolPermissions,
    workspacePermissions,
  });

  test('allow de workspace quita la revisión del preset solo en ese workspace', () => {
    const prefs = prefsCon({ [cwd]: { write_file: 'allow' } });
    assert.equal(permisoExplicito(prefs, 'write_file', cwd), 'allow');
    assert.equal(puerta({ prefs, tool: { name: 'write_file' }, args: { path: 'a.ts' } }).needsAsk, false);
    assert.equal(permisoExplicito(prefs, 'write_file', otroCwd), 'inherit');
    assert.equal(
      puerta({ prefs, tool: { name: 'write_file' }, args: { path: 'a.ts' }, cwd: otroCwd }).needsAsk,
      true,
    );
    // Otra herramienta del mismo workspace no hereda el permiso.
    assert.equal(puerta({ prefs, tool: { name: 'run_command' }, args: { command: 'ls' } }).needsAsk, true);
  });

  test('ask de workspace obliga a preguntar aunque el preset sea NONE', () => {
    const prefs = prefsCon({ [cwd]: { run_command: 'ask' } });
    assert.equal(puerta({ prefs, preset: 'NONE', tool: { name: 'run_command' } }).needsAsk, true);
    assert.equal(puerta({ prefs, preset: 'NONE', tool: { name: 'run_command' }, cwd: otroCwd }).needsAsk, false);
  });

  test('la clave de workspace casa con separador final y mayúsculas en Windows', () => {
    const conFinal = cwd + path.sep;
    assert.equal(permisoExplicito(prefsCon({ [conFinal]: { write_file: 'allow' } }), 'write_file', cwd), 'allow');
    if (process.platform === 'win32') {
      assert.equal(
        permisoExplicito(prefsCon({ [cwd.toUpperCase()]: { write_file: 'allow' } }), 'write_file', cwd),
        'allow',
      );
    }
    assert.equal(permisoPorWorkspace(prefsCon({ [cwd]: { write_file: 'inherit' } }), 'write_file', cwd), 'inherit');
  });

  test('deny de workspace bloquea aunque el permiso global permita', () => {
    const prefs = prefsCon({ [cwd]: { run_command: 'deny' } }, { run_command: 'allow' });
    const r = puerta({ prefs, tool: { name: 'run_command' } });
    assert.equal(r.explicit, 'deny');
    assert.equal(permisoExplicito(prefs, 'run_command', cwd), 'deny');
  });

  test('un deny global no se levanta desde el workspace; allow de workspace gana al global', () => {
    const denyGlobal = prefsCon({ [cwd]: { run_command: 'allow' } }, { run_command: 'deny' });
    assert.equal(permisoExplicito(denyGlobal, 'run_command', cwd), 'deny');

    const allowWorkspace = prefsCon({ [cwd]: { write_file: 'allow' } }, { write_file: 'ask' });
    assert.equal(permisoExplicito(allowWorkspace, 'write_file', cwd), 'allow');
    assert.equal(puerta({ prefs: allowWorkspace, tool: { name: 'write_file' } }).needsAsk, false);
  });

  test('edit_notebook solo es mutación en add/update/delete/create', () => {
    for (const action of ['add', 'update', 'delete', 'create', 'ADD']) {
      assert.equal(puerta({ tool: { name: 'edit_notebook' }, args: { action } }).writes, true, action);
    }
    for (const action of ['list', 'get', 'read', '']) {
      assert.equal(puerta({ tool: { name: 'edit_notebook' }, args: { action } }).writes, false, action);
    }
  });
});
