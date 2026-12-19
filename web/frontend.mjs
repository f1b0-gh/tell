// Expose only files from the static build and the same-origin room API.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('./dist/', import.meta.url));
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.md': 'text/markdown',
  '.svg': 'image/svg+xml',
};

function policy(html) {
  // Astro emits a short inline bootstrap for its islands. Authorize only those
  // exact bytes, without allowing arbitrary inline JavaScript.
  const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .filter(([, content]) => content)
    .map(([, content]) => "'sha256-" + createHash('sha256').update(content).digest('base64') + "'");
  return [
    "default-src 'self'",
    ["script-src 'self'", ...hashes].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
}

async function staticFiles() {
  const routes = new Map();
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const file = join(entry.parentPath, entry.name);
    const path = '/' + relative(dist, file).split(sep).join('/');
    const type = types[extname(file)];
    if (!type || !(path.endsWith('/index.html') || path.startsWith('/_astro/') || path.startsWith('/okf/')))
      continue;
    const body = await readFile(file);
    const asset = { body, type, csp: policy(type === 'text/html' ? body.toString() : '') };
    routes.set(path, asset);
    if (path.endsWith('/index.html')) routes.set(path.slice(0, -'index.html'.length), asset);
  }
  if (!routes.has('/') || !routes.has('/okf/manifest.json')) throw Error('Run npm run build first.');
  return routes;
}

export async function createFrontend(apiPort) {
  const routes = await staticFiles();
  const api = 'http://127.0.0.1:' + apiPort + '/api';
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const error = (code, message) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: message }));
    };
    const { host, origin } = req.headers;
    const port = req.socket.localPort;
    if (
      !['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
      (origin !== undefined && origin !== 'http://' + host)
    )
      return error(403, 'Local requests only');
    if (req.method === 'GET' || req.method === 'HEAD') {
      const file = routes.get(req.url.split('?')[0]);
      if (!file) return error(404, 'Unknown page');
      res.writeHead(200, {
        'Content-Type': file.type + '; charset=utf-8',
        'Content-Security-Policy': file.csp,
        'Content-Length': file.body.length,
      });
      return res.end(file.body);
    }
    if (req.method !== 'POST' || req.url !== '/api') return error(404, 'Unknown route');
    if (
      req.headers['transfer-encoding'] ||
      req.headersDistinct['content-type']?.length !== 1 ||
      req.headers['content-type'].split(';')[0].trim().toLowerCase() !== 'application/json'
    ) {
      return error(400, 'Expected a JSON body');
    }
    const size = Number(req.headers['content-length']);
    if (!(size > 0 && size <= 16384)) return error(413, 'Body exceeds limit');
    try {
      // Preserve the original bytes, including duplicate fields for rejection
      // by the API. Only the caller decides when to retry a mutation.
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const response = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: Buffer.concat(chunks),
        signal: AbortSignal.timeout(35000),
        redirect: 'error',
      });
      const reply = Buffer.from(await response.arrayBuffer());
      res.writeHead(response.status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(reply);
    } catch {
      error(503, 'Session unavailable. Retry the same request.');
    }
  });
}
