// Servidor para la prueba local: hace lo que en producción hace Netlify.
import './build.js';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { startLocalBlobs } from './local-blobs.js';

await startLocalBlobs();

const port = Number(process.env.PORT ?? 3000);
const publicDir = new URL('../public/', import.meta.url);
const functionsDir = new URL('../netlify/functions/', import.meta.url);
const functions = await Promise.all((await readdir(functionsDir)).map((name) => import(new URL(name, functionsDir))));
const routes = functions.flatMap((fn) => [fn.config.path].flat().map((path) => ({
  pattern: new RegExp(`^${path.replace(/:\w+/g, '[^/]+')}$`), methods: [fn.config.method].flat(), run: fn.default,
})));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    const match = routes.find((route) => route.pattern.test(url.pathname) && route.methods.includes(req.method));
    if (match) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const response = await match.run(new Request(url, {
        method: req.method,
        headers: Object.entries(req.headers).map(([key, value]) => [key, String(value)]),
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    // new URL ya resolvió los "..", así que no se puede salir de public/.
    const file = new URL(url.pathname === '/' ? 'index.html' : `.${url.pathname}`, publicDir);
    const body = await readFile(file).catch(() => null);
    res.writeHead(body ? 200 : 404, { 'Content-Type': types[extname(file.pathname)] ?? 'text/plain' });
    res.end(body ?? 'No encontrado');
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Abrí http://localhost:${port}`));
