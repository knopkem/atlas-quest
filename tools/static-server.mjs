#!/usr/bin/env node
/**
 * Offline static HTTP server that can mount a directory under an arbitrary nested base path
 * (e.g. /nested/atlas/) and never serves directory listings or source outside the root.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pack': 'application/octet-stream',
  '.lmr': 'application/octet-stream',
  '.bin': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

export function startStaticServer({ root, mount = '/', port = 0, host = '127.0.0.1' }) {
  const absRoot = resolve(root);
  const prefix = mount === '/' ? '' : `/${mount.replace(/^\/+|\/+$/g, '')}`;
  const server = createServer((req, res) => {
    try {
      const rawUrl = new URL(req.url ?? '/', `http://${host}`);
      let pathname = decodeURIComponent(rawUrl.pathname);
      if (prefix && pathname !== prefix && !pathname.startsWith(`${prefix}/`)) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('Not under server mount prefix');
        return;
      }
      const relPath = prefix ? pathname.slice(prefix.length) : pathname;
      if (!relPath || relPath.endsWith('/')) {
        const dirPath = join(absRoot, relPath);
        const indexPath = join(dirPath, 'index.html');
        if (req.method === 'GET' && existsSync(indexPath)) {
          if (prefix && pathname === prefix) {
            res.writeHead(301, { location: `${prefix}/` });
            res.end();
            return;
          }
          res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
          createReadStream(indexPath).pipe(res);
          return;
        }
        if (!relPath && existsSync(join(absRoot, 'index.html'))) {
          res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
          createReadStream(join(absRoot, 'index.html')).pipe(res);
          return;
        }
      }
      const safeRel = normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const filePath = resolve(absRoot, safeRel.replace(/^[/\\]+/, ''));
      if (filePath !== absRoot && !filePath.startsWith(absRoot + sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!existsSync(filePath) || !statSync(filePath).isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('Not found');
        return;
      }
      const stat = statSync(filePath);
      res.writeHead(200, {
        'content-type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'content-length': stat.size,
        'cache-control': 'no-store',
      });
      if (req.method === 'HEAD') res.end();
      else createReadStream(filePath).pipe(res);
    } catch {
      res.writeHead(500);
      res.end('Internal error');
    }
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      resolvePromise({
        url: `http://${host}:${actualPort}${prefix || ''}/`,
        baseUrl: `http://${host}:${actualPort}${prefix || ''}/`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const get = (flag, def) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : def;
  };
  startStaticServer({
    root: get('--root', 'dist'),
    mount: get('--mount', '/'),
    port: Number(get('--port', '4173')),
  })
    .then((s) => console.log(`Static server listening at ${s.baseUrl}`))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
