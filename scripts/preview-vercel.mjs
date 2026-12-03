// Serve the actual Vercel build locally, including its static assets and fetch handler.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, sep, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const host = arg('--host', '127.0.0.1'),
  port = Number(arg('--port', '4322'));
if (
  !['127.0.0.1', 'localhost'].includes(host) ||
  !Number.isInteger(port) ||
  port < 1024 ||
  port > 65535
)
  throw new Error('Preview requires localhost/127.0.0.1 and a port from 1024 to 65535.');
const root = resolve('.vercel/output'),
  functions = resolve(root, 'functions/_render.func'),
  staticRoot = resolve(root, 'static');
let handler;
try {
  const config = JSON.parse(await readFile(resolve(functions, '.vc-config.json'), 'utf8'));
  const entry = resolve(functions, config.handler);
  if (!entry.startsWith(functions + sep)) throw new Error('Unexpected handler path');
  handler = (await import(pathToFileURL(entry).href)).default;
} catch {
  throw new Error('Vercel build not found. Run pnpm build before pnpm preview.');
}
if (typeof handler?.fetch !== 'function')
  throw new Error('The generated adapter must export a fetch handler.');
const mime = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || `${host}:${port}`}`);
    const file = resolve(staticRoot, `.${decodeURIComponent(url.pathname)}`);
    if (!file.startsWith(staticRoot + sep) && file !== staticRoot) {
      res.writeHead(400);
      res.end();
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      const info = await stat(file).catch(() => null);
      if (info?.isFile()) {
        res.writeHead(200, {
          'Content-Type': mime[extname(file)] || 'application/octet-stream',
          'Content-Length': info.size,
          'X-Content-Type-Options': 'nosniff',
        });
        if (req.method === 'HEAD') res.end();
        else await pipeline(createReadStream(file), res);
        return;
      }
    }
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
      else if (value !== undefined) headers.set(key, value);
    }
    const request = new Request(url, {
      method: req.method,
      headers,
      ...(!['GET', 'HEAD'].includes(req.method)
        ? { body: Readable.toWeb(req), duplex: 'half' }
        : {}),
    });
    const response = await handler.fetch(request);
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key !== 'set-cookie') res.setHeader(key, value);
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) res.setHeader('set-cookie', cookies);
    if (req.method === 'HEAD' || !response.body) res.end();
    else await pipeline(Readable.fromWeb(response.body), res);
  } catch (error) {
    console.error('Preview request failed:', error instanceof Error ? error.name : 'unknown');
    if (!res.headersSent) res.writeHead(500);
    res.end('Preview could not complete this request.');
  }
});
server.listen(port, host, () =>
  console.log(`Vercel production build preview: http://${host}:${port}`),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => server.close(() => process.exit(0)));
