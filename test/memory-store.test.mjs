// Almacén de memoria: recuperación de un JSON corrupto y escritura atómica.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { modulo, temporal } from './helpers.mjs';

const { AlmacenDeMemoria } = modulo('memory');

describe('AlmacenDeMemoria', () => {
  test('un JSON corrupto se aparta y la memoria arranca vacía', async () => {
    const { dir, limpiar } = temporal('memoria-corrupta');
    try {
      const archivo = path.join(dir, 'memory.json');
      writeFileSync(archivo, '{ esto no es JSON', 'utf8');

      const almacen = new AlmacenDeMemoria(archivo);
      await almacen.cargar();

      assert.deepEqual(almacen.memorias, []);
      const copias = readdirSync(dir).filter((nombre) => nombre.includes('.corrupt-'));
      assert.equal(copias.length, 1, 'debe quedar una copia del original');
      assert.equal(readFileSync(path.join(dir, copias[0]), 'utf8'), '{ esto no es JSON');
    } finally {
      limpiar();
    }
  });

  test('guardar escribe un JSON válido y no deja temporales', async () => {
    const { dir, limpiar } = temporal('memoria-guardar');
    try {
      const archivo = path.join(dir, 'memory.json');
      const almacen = new AlmacenDeMemoria(archivo);
      await almacen.add({ texto: 'usa pnpm en este proyecto' });

      const datos = JSON.parse(readFileSync(archivo, 'utf8'));
      assert.equal(datos.version, 1);
      assert.equal(datos.memorias.length, 1);
      assert.equal(datos.memorias[0].texto, 'usa pnpm en este proyecto');

      const temporales = readdirSync(dir).filter((nombre) => nombre.includes('.tmp-'));
      assert.deepEqual(temporales, []);
    } finally {
      limpiar();
    }
  });

  test('si el fichero no existe, cargar no crea copias ni falla', async () => {
    const { dir, limpiar } = temporal('memoria-inexistente');
    try {
      const archivo = path.join(dir, 'no-existe.json');
      const almacen = new AlmacenDeMemoria(archivo);
      await almacen.cargar();
      assert.deepEqual(almacen.memorias, []);
      assert.deepEqual(readdirSync(dir), []);
    } finally {
      limpiar();
    }
  });
});
