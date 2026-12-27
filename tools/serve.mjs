/* Static file server for the browser tests (and handy locally: node tools/serve.mjs). */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

/** @param {number} port @param {Record<string, unknown>} [overrides] path -> JSON body served instead of the file */
export const serve = (port, overrides = {}) => new Promise(ready => {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)).replace(/\/$/, '/index.html');
    try{
      const body = path in overrides ? JSON.stringify(overrides[path]) : await readFile(join(ROOT, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/plain', 'cache-control': 'no-store' }).end(body);
    }catch{ res.writeHead(404).end(); }
  }).listen(port, '127.0.0.1', () => ready(server));
});

if(import.meta.url === pathToFileURL(process.argv[1] ?? '').href){ const port = Number(process.argv[2] ?? 8152); await serve(port); console.log(`http://127.0.0.1:${port}/`); }
