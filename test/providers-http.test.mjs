import test from 'node:test';
import assert from 'node:assert/strict';
import { readSSE, garantizarStream } from '../dist/providers/http.js';

test('readSSE cancela el cuerpo al recibir [DONE]', async () => {
  const encoder = new TextEncoder();
  let cancelado = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"ok":true}\n\n'));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      // El servidor no cierra el cuerpo: si readSSE no lo cancela, el
      // consumidor se queda con la conexión ocupada.
    },
    cancel() {
      cancelado = true;
    },
  });

  const eventos = [];
  for await (const evento of readSSE(body, 'test')) eventos.push(evento);

  assert.deepEqual(eventos, ['{"ok":true}']);
  assert.equal(cancelado, true);
});

test('readSSE acepta eventos separados por CRLF', async () => {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"a":1}\r\n\r\ndata: {"a":2}\r\n\r\n'));
      controller.close();
    },
  });

  const eventos = [];
  for await (const evento of readSSE(body, 'test')) eventos.push(evento);

  assert.deepEqual(eventos, ['{"a":1}', '{"a":2}']);
});

test('garantizarStream rechaza un 200 que devuelve JSON en vez de stream', () => {
  const respuesta = new Response('{"error":"sin stream"}', {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
  assert.throws(() => garantizarStream(respuesta, 'openai'), /no es un stream/);
});

test('garantizarStream acepta SSE y text/plain, y no exige el positivo', async () => {
  for (const tipo of ['text/event-stream', 'text/plain']) {
    const respuesta = new Response('data: {}\n\n', { headers: { 'content-type': tipo } });
    assert.doesNotThrow(() => garantizarStream(respuesta, 'x'));
  }
});

test('garantizarStream rechaza HTML y JSON también en NDJSON', () => {
  const html = new Response('<html>error</html>', { headers: { 'content-type': 'text/html' } });
  assert.throws(() => garantizarStream(html, 'x'), /no es un stream/);

  const json = new Response('{"a":1}', { headers: { 'content-type': 'application/json' } });
  assert.throws(() => garantizarStream(json, 'ollama', 'ndjson'), /no es un stream/);

  const ndjson = new Response('{"a":1}\n', { headers: { 'content-type': 'application/x-ndjson' } });
  assert.doesNotThrow(() => garantizarStream(ndjson, 'ollama', 'ndjson'));
});
