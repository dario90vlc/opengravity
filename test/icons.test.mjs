// Set de iconos de la interfaz: cada ruta SVG debe ser válida y no colar
// separadores de pegado (un `|` deja el icono vacío y llena la consola de
// «Expected path command»).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const fuente = fs.readFileSync(new URL('../renderer/icons.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../renderer/index.html', import.meta.url), 'utf8');
const rendererDir = new URL('../renderer/', import.meta.url);
const scripts = fs
  .readdirSync(rendererDir)
  .filter((n) => n.endsWith('.js') && n !== 'icons.js')
  .map((n) => fs.readFileSync(new URL(n, rendererDir), 'utf8'));

function cargarIconos() {
  const contexto = { window: {} };
  vm.createContext(contexto);
  vm.runInContext(fuente, contexto);
  return contexto.window;
}

const ARIDAD = {
  M: 2, m: 2, L: 2, l: 2, H: 1, h: 1, V: 1, v: 1,
  C: 6, c: 6, S: 4, s: 4, Q: 4, q: 4, T: 2, t: 2,
  A: 7, a: 7, Z: 0, z: 0,
};
const NUMERO = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/;

/** Devuelve el primer error de sintaxis de una ruta SVG, o null si es válida. */
function validarRuta(d) {
  let i = 0;
  let comando = null;
  const saltar = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i += 1;
  };
  for (;;) {
    saltar();
    if (i >= d.length) return null;
    const caracter = d[i];
    if (/[A-Za-z]/.test(caracter)) {
      if (!(caracter in ARIDAD)) return `comando ${caracter} en la posición ${i}`;
      comando = caracter;
      i += 1;
    } else if (!comando) {
      return `número sin comando en la posición ${i}`;
    }
    if (comando === 'Z' || comando === 'z') {
      comando = null;
      continue;
    }
    for (let k = 0; k < ARIDAD[comando]; k += 1) {
      saltar();
      const numero = d.slice(i).match(NUMERO);
      if (!numero) return `falta un número de ${comando} en la posición ${i}`;
      i += numero[0].length;
    }
  }
}

test('todos los iconos tienen una ruta SVG válida', () => {
  const win = cargarIconos();
  assert.ok(win.ICON_NAMES.length > 30, 'se esperaban los iconos del set');
  for (const nombre of win.ICON_NAMES) {
    const svg = win.Icon(nombre, 16);
    assert.match(svg, /^<svg [^>]*viewBox="[^"]+"[^>]*><path d="[^"]+" \/><\/svg>$/, `${nombre}: SVG mal formado`);
    const ruta = svg.match(/ d="([^"]*)"/)[1];
    assert.ok(ruta.length > 0, `${nombre}: ruta vacía`);
    assert.ok(!ruta.includes('|'), `${nombre}: contiene un separador |`);
    assert.equal(validarRuta(ruta), null, `${nombre}: ruta SVG inválida`);
  }
});

test('Icon devuelve cadena vacía para un icono desconocido', () => {
  const win = cargarIconos();
  assert.equal(win.Icon('no-existe'), '');
  assert.match(win.Icon('terminal'), /width="16"/);
});

test('cada data-icon de index.html y cada Icon(...) literal existe en el set', () => {
  const win = cargarIconos();
  const set = new Set(win.ICON_NAMES);
  const usadosHtml = [...new Set([...html.matchAll(/data-icon="([^"]+)"/g)].map((m) => m[1]))];
  assert.ok(usadosHtml.length > 20, 'se esperaban los data-icon de la interfaz');
  for (const nombre of usadosHtml) {
    assert.ok(set.has(nombre), `data-icon="${nombre}" no está en ICON_NAMES`);
    assert.match(win.Icon(nombre, 16), /<path d="[^"]+" \/>/, `data-icon="${nombre}" pinta vacío`);
  }
  const usadosJs = new Set();
  for (const js of scripts) {
    for (const m of js.matchAll(/Icon\(\s*'([^']+)'/g)) usadosJs.add(m[1]);
  }
  for (const nombre of usadosJs) {
    assert.ok(set.has(nombre), `Icon('${nombre}') no está en ICON_NAMES`);
  }
});

test('las rutas SVG inline de index.html y app.js son válidas', () => {
  const rutas = [...html.matchAll(/<path\b[^>]*\bd="([^"]+)"/g)].map((m) => m[1]);
  for (const js of scripts) {
    for (const m of js.matchAll(/<path d="([^"]+)"/g)) rutas.push(m[1]);
  }
  assert.ok(rutas.length >= 12, `se esperaban las rutas inline (hay ${rutas.length})`);
  for (const ruta of rutas) {
    assert.ok(!ruta.includes('|'), `ruta inline con |: ${ruta.slice(0, 40)}`);
    assert.equal(validarRuta(ruta), null, `ruta inline inválida: ${ruta.slice(0, 60)}`);
  }
});
