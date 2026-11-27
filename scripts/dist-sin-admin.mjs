#!/usr/bin/env node
/**
 * Empaqueta los ejecutables de Windows en una máquina sin administrador.
 *
 * Por qué existe: con instalador asistido, electron-builder compila un stub de
 * NSIS y lo ejecuta para que escriba el desinstalador. Ese stub exige elevación
 * (UAC). En una sesión no administrativa y no interactiva, el proceso sale con
 * código 2 y `npm run dist` falla, aunque el resto del empaquetado esté bien.
 *
 * NSIS ya lleva el desinstalador incrustado en el stub, y electron-builder sabe
 * extraerlo de forma estática (lo hace en macOS). Este lanzador activa esa vía
 * solo durante el empaquetado y restaura el módulo al terminar, pase lo que
 * pase. El instalador resultante es el mismo; CI no necesita este script y usa
 * `npm run dist` directamente.
 *
 * Uso: npm run dist:sin-admin
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modulo = path.join(
  raiz,
  'node_modules',
  'app-builder-lib',
  'out',
  'targets',
  'nsis',
  'NsisTarget.js',
);

const marca = 'if ((0, macosVersion_1.isMacOsCatalina)()) {';
const parche = 'if (true) { // dist:sin-admin: extrae el desinstalador sin ejecutarlo';

let original;
try {
  original = readFileSync(modulo, 'utf8');
} catch (error) {
  console.error(`No encuentro electron-builder (${modulo}). Ejecuta npm ci primero.`);
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

if (!original.includes(marca)) {
  console.error(
    'electron-builder cambió la generación del desinstalador: este script ya no ' +
      'puede aplicar su ajuste. Revisa ' +
      modulo,
  );
  process.exit(1);
}

console.log('→ empaquetando con extracción estática del desinstalador (sin UAC)');
writeFileSync(modulo, original.replace(marca, parche), 'utf8');

let estado = 1;
try {
  const resultado = spawnSync('npm', ['run', 'dist'], {
    cwd: raiz,
    stdio: 'inherit',
    shell: true,
  });
  estado = resultado.status ?? 1;
} finally {
  writeFileSync(modulo, original, 'utf8');
  console.log('→ electron-builder restaurado');
}

process.exit(estado);
