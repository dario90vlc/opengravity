'use strict';

/**
 * Extracción de MCP Apps: vistas HTML (o URL pública) que un servidor MCP
 * devuelve junto al resultado de una herramienta, para pintarlas como tarjeta
 * aislada en el chat.
 */

const net = require('node:net');
const { esDireccionPrivada } = require('./red-segura.cjs');

const MAX_HTML = 50 * 1024;
const MAX_TITULO = 120;
const TITULO_DEFECTO = 'MCP App';

function recortarTitulo(valor) {
  return typeof valor === 'string' ? valor.trim().slice(0, MAX_TITULO) : '';
}

function esHostPublico(hostname) {
  const host = String(hostname ?? '')
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost')) return false;
  if (/^::ffff:/i.test(host)) return false;
  if (net.isIP(host)) return !esDireccionPrivada(host);
  return true;
}

function esUrlPublica(valor) {
  try {
    const parsed = new URL(valor);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return esHostPublico(parsed.hostname);
  } catch {
    return false;
  }
}

function htmlDeLista(lista) {
  if (!Array.isArray(lista)) return null;
  for (const item of lista) {
    if (!item || typeof item !== 'object') continue;
    const recurso =
      item.resource && typeof item.resource === 'object'
        ? item.resource
        : item.mimeType
          ? item
          : null;
    if (!recurso || typeof recurso !== 'object') continue;
    const mime = String(recurso.mimeType ?? '')
      .toLowerCase()
      .split(';')[0]
      .trim();
    if (mime !== 'text/html') continue;
    if (typeof recurso.text === 'string' && recurso.text.length > 0) return recurso.text;
  }
  return null;
}

function tituloDe(resultado, html) {
  const meta = resultado._meta && typeof resultado._meta === 'object' ? resultado._meta : null;
  const deMeta = recortarTitulo(meta?.title);
  if (deMeta) return deMeta;
  const directo = recortarTitulo(resultado.title);
  if (directo) return directo;
  if (typeof html === 'string') {
    const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const deHtml = recortarTitulo(match?.[1]);
    if (deHtml) return deHtml;
  }
  return TITULO_DEFECTO;
}

/**
 * Extrae la app MCP de un resultado de herramienta.
 * Devuelve `{title, html}`, `{title, url}` o `null`; nunca lanza.
 */
function extraerAppMcp(resultado) {
  try {
    if (!resultado || typeof resultado !== 'object') return null;

    const html = htmlDeLista(resultado.content) ?? htmlDeLista(resultado.resources);
    if (html !== null) {
      if (html.length > MAX_HTML) return null;
      return { title: tituloDe(resultado, html), html };
    }

    const title = tituloDe(resultado, null);
    const meta = resultado._meta && typeof resultado._meta === 'object' ? resultado._meta : {};
    const candidatos = [meta['ui/resourceUri'], meta.resourceUri, resultado.resourceUri];
    for (const candidato of candidatos) {
      if (typeof candidato !== 'string') continue;
      const url = candidato.trim();
      if (esUrlPublica(url)) return { title, url };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Valida y normaliza una app ya extraída. Solo conserva `title` y `html` o `url`.
 */
function normalizarAppMcp(app) {
  try {
    if (!app || typeof app !== 'object' || Array.isArray(app)) return null;
    const title = recortarTitulo(app.title) || TITULO_DEFECTO;
    if (typeof app.html === 'string' && app.html.length > 0) {
      if (app.html.length > MAX_HTML) return null;
      return { title, html: app.html };
    }
    if (typeof app.url === 'string') {
      const url = app.url.trim();
      if (esUrlPublica(url)) return { title, url };
    }
    return null;
  } catch {
    return null;
  }
}

module.exports = { extraerAppMcp, normalizarAppMcp };
