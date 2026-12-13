#!/usr/bin/env node
/**
 * Локальный dev-сервер, который повторяет поведение Vercel по vercel.json:
 * cleanUrls, trailingSlash, redirects и rewrites. Нужен потому что обычный
 * `python3 -m http.server` не понимает чистые URL (/de, /manifesto/ru и т.п.)
 * и отдаёт на них 404 — а на проде Vercel их переписывает на реальные файлы.
 *
 * Запуск:  node dev-server.js  (по умолчанию порт 8090)
 *          node dev-server.js 3000
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const ROOT = __dirname;
const PORT = process.argv[2] || 8090;
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf-8'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};

// Превращает path-to-regexp вида "/contributors/:lang(a|b|c)" в реальный RegExp
function compile(source) {
  const names = [];
  const pattern = source.replace(/:[A-Za-z0-9_]+(\([^)]*\))?/g, (m, group) => {
    names.push(m.slice(1, group ? m.indexOf('(') : undefined));
    return group ? '(' + group.slice(1, -1) + ')' : '([^/]+)';
  });
  return { re: new RegExp('^' + pattern + '$'), names };
}

function match(source, pathname) {
  const { re, names } = compile(source);
  const m = pathname.match(re);
  if (!m) return null;
  const params = {};
  names.forEach((n, i) => { params[n] = m[i + 1]; });
  return params;
}

function fill(dest, params) {
  return dest.replace(/:[A-Za-z0-9_]+/g, (m) => params[m.slice(1)] ?? m);
}

// условия has/missing (куки и заголовки), как у Vercel: value — регулярка
function cond(req, c) {
  let v;
  if (c.type === 'header') v = req.headers[c.key.toLowerCase()];
  else if (c.type === 'cookie') {
    const kv = (req.headers.cookie || '').split(/;\s*/).map((x) => x.split('='));
    const hit = kv.find(([k]) => k === c.key);
    v = hit ? decodeURIComponent(hit.slice(1).join('=')) : undefined;
  } else return false;
  if (v === undefined) return false;
  return c.value === undefined || new RegExp(c.value).test(v);
}

function applies(req, r) {
  return (r.has || []).every((c) => cond(req, c)) &&
         (r.missing || []).every((c) => !cond(req, c));
}

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(url.parse(req.url).pathname);

  // 1. redirects
  for (const r of cfg.redirects || []) {
    const p = match(r.source, pathname);
    if (p && applies(req, r)) {
      res.writeHead(r.permanent ? 308 : 307, { Location: fill(r.destination, p) });
      return res.end();
    }
  }

  // 2. rewrites (внутренняя подмена пути, URL в адресной строке не меняется)
  let servePath = pathname;
  for (const r of cfg.rewrites || []) {
    const p = match(r.source, pathname);
    if (p) { servePath = fill(r.destination, p); break; }
  }

  // 3. отдача файла с учётом cleanUrls (/foo -> foo.html, / -> index.html)
  const candidates = [];
  if (servePath === '/') candidates.push(path.join(ROOT, 'index.html'));
  const base = path.join(ROOT, servePath);
  candidates.push(base);
  if (!path.extname(base)) {
    candidates.push(base + '.html');
    candidates.push(path.join(base, 'index.html'));
  }

  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(c)] || 'application/octet-stream' });
      return fs.createReadStream(c).pipe(res);
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404 Not Found: ' + pathname);
});

server.listen(PORT, () => {
  console.log(`Noosphere dev-server (эмуляция Vercel) → http://localhost:${PORT}`);
});
