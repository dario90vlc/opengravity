// Extracción y normalización de MCP Apps (vistas HTML de herramientas MCP).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { modulo } from './helpers.mjs';

const { extraerAppMcp, normalizarAppMcp } = modulo('mcp-apps');

const MAX_HTML = 50 * 1024;

describe('extraerAppMcp', () => {
  test('extrae HTML de un content resource', () => {
    const html = '<html><body><h1>Hola</h1></body></html>';
    const resultado = {
      _meta: { title: 'Mi vista' },
      content: [
        { type: 'text', text: 'resumen' },
        { type: 'resource', resource: { mimeType: 'text/html', text: html } },
      ],
    };
    assert.deepEqual(extraerAppMcp(resultado), { title: 'Mi vista', html });
  });

  test('extrae HTML de resources y usa título por defecto', () => {
    const html = '<html><body>gráfico</body></html>';
    const resultado = {
      resources: [{ type: 'resource', resource: { mimeType: 'text/html', text: html } }],
    };
    assert.deepEqual(extraerAppMcp(resultado), { title: 'MCP App', html });
  });

  test('prioriza HTML sobre una URL pública', () => {
    const html = '<html><body>inline</body></html>';
    const resultado = {
      title: 'Inline',
      content: [{ type: 'resource', resource: { mimeType: 'text/html', text: html } }],
      resources: [{ type: 'resource', resource: { mimeType: 'text/html', text: '<html>otra</html>' } }],
      _meta: { 'ui/resourceUri': 'https://example.com/app' },
      resourceUri: 'https://example.com/otra',
    };
    assert.deepEqual(extraerAppMcp(resultado), { title: 'Inline', html });
  });

  test('acepta una URL pública desde _meta o resourceUri', () => {
    assert.deepEqual(
      extraerAppMcp({
        title: 'Externa',
        _meta: { 'ui/resourceUri': 'https://example.com/app' },
      }),
      { title: 'Externa', url: 'https://example.com/app' },
    );
    assert.deepEqual(
      extraerAppMcp({
        _meta: { resourceUri: 'http://example.com/app' },
      }),
      { title: 'MCP App', url: 'http://example.com/app' },
    );
    assert.deepEqual(
      extraerAppMcp({ resourceUri: 'https://example.org/vista', _meta: { 'ui/resourceUri': 'ui://recurso' } }),
      { title: 'MCP App', url: 'https://example.org/vista' },
    );
  });

  test('rechaza URLs locales, privadas o con esquemas no http(s)', () => {
    const rechazadas = [
      'http://localhost:3000/app',
      'http://127.0.0.1/app',
      'http://10.0.0.5/app',
      'http://192.168.1.10/app',
      'http://169.254.169.254/latest',
      'http://[::1]:8080/app',
      'http://0.0.0.0/app',
      'file:///C:/tmp/app.html',
      'ftp://example.com/app',
      'javascript:alert(1)',
      'data:text/html,<h1>x</h1>',
    ];
    for (const url of rechazadas) {
      assert.equal(extraerAppMcp({ _meta: { 'ui/resourceUri': url } }), null, url);
      assert.equal(extraerAppMcp({ resourceUri: url, title: 'x' }), null, url);
    }
  });

  test('ignora resourceUri ui:// y mcp:// si no hay HTML', () => {
    assert.equal(extraerAppMcp({ _meta: { 'ui/resourceUri': 'ui://servidor/vista' } }), null);
    assert.equal(extraerAppMcp({ resourceUri: 'mcp://servidor/vista' }), null);
    assert.equal(extraerAppMcp({ _meta: { resourceUri: 'ui://x', 'ui/resourceUri': 'mcp://y' } }), null);
  });

  test('respeta el límite de 50 KB de HTML', () => {
    const justo = 'a'.repeat(MAX_HTML);
    assert.deepEqual(
      extraerAppMcp({ content: [{ type: 'resource', resource: { mimeType: 'text/html', text: justo } }] }),
      { title: 'MCP App', html: justo },
    );
    const excedido = 'a'.repeat(MAX_HTML + 1);
    assert.equal(
      extraerAppMcp({ content: [{ type: 'resource', resource: { mimeType: 'text/html', text: excedido } }] }),
      null,
    );
    // Aunque haya URL pública, un HTML sobredimensionado invalida la app.
    assert.equal(
      extraerAppMcp({
        content: [{ type: 'resource', resource: { mimeType: 'text/html', text: excedido } }],
        _meta: { 'ui/resourceUri': 'https://example.com/app' },
      }),
      null,
    );
  });

  test('toma el título de <title> y prioriza _meta.title > title > <title>', () => {
    const html = '<html><head><title>  Panel de ventas  </title></head><body></body></html>';
    assert.equal(
      extraerAppMcp({ content: [{ type: 'resource', resource: { mimeType: 'text/html', text: html } }] }).title,
      'Panel de ventas',
    );
    assert.equal(
      extraerAppMcp({ title: 'Directo', content: [{ type: 'resource', resource: { mimeType: 'text/html', text: html } }] }).title,
      'Directo',
    );
    const conMeta = extraerAppMcp({
      _meta: { title: 'Desde meta' },
      title: 'Directo',
      content: [{ type: 'resource', resource: { mimeType: 'text/html', text: html } }],
    });
    // _meta.title gana sobre title y <title>.
    assert.equal(conMeta.title, 'Desde meta');
  });

  test('recorta el título a 120 caracteres', () => {
    const largo = 'x'.repeat(200);
    const app = extraerAppMcp({
      title: `  ${largo}  `,
      content: [{ type: 'resource', resource: { mimeType: 'text/html', text: '<html></html>' } }],
    });
    assert.equal(app.title.length, 120);
    assert.equal(app.title, 'x'.repeat(120));
  });

  test('ignora structuredContent', () => {
    assert.equal(extraerAppMcp({ structuredContent: { mimeType: 'text/html', text: '<html>x</html>' } }), null);
    assert.equal(extraerAppMcp({ structuredContent: { html: '<html>x</html>' } }), null);
  });

  test('entradas raras devuelven null sin lanzar', () => {
    const raras = [
      undefined,
      null,
      '',
      'texto',
      42,
      true,
      [],
      {},
      { content: 'no-es-lista', resources: 7, _meta: 'x', title: 9, resourceUri: {} },
      { content: [null, 1, 'x', {}, { type: 'resource' }, { type: 'resource', resource: null }] },
      { content: [{ type: 'resource', resource: { mimeType: 'text/html', text: 123 } }] },
      { content: [{ type: 'resource', resource: { mimeType: 'image/png', text: '<html></html>' } }] },
    ];
    for (const entrada of raras) {
      assert.equal(extraerAppMcp(entrada), null, JSON.stringify(entrada));
    }
    const conTrampa = {
      get content() {
        throw new Error('boom');
      },
    };
    assert.equal(extraerAppMcp(conTrampa), null);
  });
});

describe('normalizarAppMcp', () => {
  test('normaliza title/html y descarta claves extrañas', () => {
    const app = normalizarAppMcp({
      title: `  ${'t'.repeat(150)}  `,
      html: '<html>ok</html>',
      url: 'https://example.com/app',
      extra: 'basura',
    });
    assert.deepEqual(app, { title: 't'.repeat(120), html: '<html>ok</html>' });
    assert.deepEqual(Object.keys(app).sort(), ['html', 'title']);
  });

  test('normaliza title/url y aplica título por defecto', () => {
    assert.deepEqual(
      normalizarAppMcp({ title: '  Mapa  ', url: '  https://example.com/mapa  ', otro: 1 }),
      { title: 'Mapa', url: 'https://example.com/mapa' },
    );
    assert.deepEqual(normalizarAppMcp({ url: 'https://example.com/mapa' }), {
      title: 'MCP App',
      url: 'https://example.com/mapa',
    });
  });

  test('rechaza apps inválidas', () => {
    const invalidas = [
      null,
      undefined,
      'texto',
      42,
      [],
      {},
      { html: '' },
      { html: 123 },
      { title: 'x' },
      { html: 'a'.repeat(MAX_HTML + 1) },
      { url: 'http://localhost/app' },
      { url: 'file:///tmp/app.html' },
      { url: 'ui://servidor/vista' },
      { url: 42 },
    ];
    for (const app of invalidas) {
      assert.equal(normalizarAppMcp(app), null, JSON.stringify(app));
    }
  });
});
