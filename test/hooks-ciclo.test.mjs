// Hooks de ciclo de vida (2.43.1): PreToolUse / PostToolUse / Stop y formato Claude.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { modulo, temporal } from './helpers.mjs';

const { leerHooks, ejecutarEvento } = modulo('hooks-ciclo');

const script = (dir, nombre, codigo) => {
  const ruta = path.join(dir, nombre);
  fs.writeFileSync(ruta, codigo, 'utf8');
  return `node "${ruta}"`;
};

describe('hooks de ciclo de vida', () => {
  test('lee .claude/settings.json (formato Claude) y .opengravity/hooks.json (simple)', () => {
    const t = temporal('og-hooks');
    try {
      fs.mkdirSync(path.join(t.dir, '.claude'), { recursive: true });
      fs.mkdirSync(path.join(t.dir, '.opengravity'), { recursive: true });
      fs.writeFileSync(
        path.join(t.dir, '.claude', 'settings.json'),
        JSON.stringify({
          hooks: {
            PreToolUse: [{ matcher: 'run_command', hooks: [{ type: 'command', command: 'echo pre' }] }],
          },
        }),
      );
      fs.writeFileSync(
        path.join(t.dir, '.opengravity', 'hooks.json'),
        JSON.stringify({ hooks: { Stop: [{ command: 'echo stop' }] } }),
      );
      const config = leerHooks(t.dir);
      assert.equal(config.PreToolUse.length, 1);
      assert.equal(config.PreToolUse[0].matcher, 'run_command');
      assert.equal(config.Stop.length, 1);
      assert.equal(config.PostToolUse.length, 0);
    } finally {
      t.limpiar();
    }
  });

  test('PreToolUse bloquea con {decision:block} y respeta el matcher', () => {
    const t = temporal('og-hooks');
    try {
      const command = script(t.dir, 'bloquea.js', 'process.stdin.resume();process.stdin.on("end",()=>console.log(JSON.stringify({decision:"block",reason:"prohibido"})));');
      const config = { PreToolUse: [{ matcher: 'run_command', command }], PostToolUse: [], Stop: [] };
      const r = ejecutarEvento('PreToolUse', { tool_name: 'run_command', tool_input: {} }, t.dir, { config });
      assert.equal(r.bloqueado, true);
      assert.equal(r.motivo, 'prohibido');

      const noCasa = ejecutarEvento('PreToolUse', { tool_name: 'read_file', tool_input: {} }, t.dir, { config });
      assert.equal(noCasa.bloqueado, false);
      assert.equal(noCasa.ejecutados, 0);
    } finally {
      t.limpiar();
    }
  });

  test('PreToolUse bloquea con código de salida 2', () => {
    const t = temporal('og-hooks');
    try {
      const command = script(t.dir, 'dos.js', 'process.stderr.write("no permitido");process.exit(2);');
      const config = { PreToolUse: [{ matcher: '', command }], PostToolUse: [], Stop: [] };
      const r = ejecutarEvento('PreToolUse', { tool_name: 'write_file', tool_input: {} }, t.dir, { config });
      assert.equal(r.bloqueado, true);
      assert.match(r.motivo, /no permitido/);
    } finally {
      t.limpiar();
    }
  });

  test('PostToolUse añade el stdout como aviso sin bloquear', () => {
    const t = temporal('og-hooks');
    try {
      const command = script(t.dir, 'post.js', 'process.stdin.resume();process.stdin.on("end",()=>{console.log("revisado");});');
      const config = { PreToolUse: [], PostToolUse: [{ matcher: '*', command }], Stop: [] };
      const r = ejecutarEvento('PostToolUse', { tool_name: 'edit_file', tool_input: {} }, t.dir, { config });
      assert.equal(r.bloqueado, false);
      assert.deepEqual(r.avisos, ['revisado']);
    } finally {
      t.limpiar();
    }
  });

  test('Stop bloquea con decisión block y recibe OG_HOOK_EVENT', () => {
    const t = temporal('og-hooks');
    try {
      const command = script(
        t.dir,
        'stop.js',
        'process.stdin.resume();process.stdin.on("end",()=>{console.log(JSON.stringify({decision:"block",reason:"evento="+process.env.OG_HOOK_EVENT}));});',
      );
      const config = { PreToolUse: [], PostToolUse: [], Stop: [{ matcher: '', command }] };
      const r = ejecutarEvento('Stop', { hook_event_name: 'Stop' }, t.dir, { config });
      assert.equal(r.bloqueado, true);
      assert.equal(r.motivo, 'evento=Stop');
    } finally {
      t.limpiar();
    }
  });

  test('sin ficheros de hooks no ejecuta nada', () => {
    const t = temporal('og-hooks');
    try {
      const r = ejecutarEvento('PreToolUse', { tool_name: 'run_command' }, t.dir, {
        config: { PreToolUse: [], PostToolUse: [], Stop: [] },
      });
      assert.equal(r.ejecutados, 0);
      assert.equal(r.bloqueado, false);
    } finally {
      t.limpiar();
    }
  });
});
