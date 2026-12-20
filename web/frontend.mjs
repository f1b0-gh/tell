// Expose only files from the static build and the same-origin room API.
import { loadDeployment } from '@astrokjs/astro/deployment';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
const dist = fileURLToPath(new URL('./dist/', import.meta.url));
function policy({ scripts, path }) {
  const hashes = scripts.map((hash) => "'" + hash + "'");
  if (path.startsWith('_astro/solo.worker-') && path.endsWith('.js')) hashes.unshift("'wasm-unsafe-eval'");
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

// A local story preview can serve the same checked solo assets without a room API.
export async function loadSite(directory = dist) {
  const { base, routes } = await loadDeployment(directory);
  if (!routes.has(base) || !routes.has(base + 'okf/manifest.json')) throw Error('Run npm run build first.');
  return {
    base,
    get(path) {
      const asset = routes.get(path);
      if (!asset) return;
      return {
        body: asset.body,
        headers: {
          'Content-Type':
            asset.file.mime + (/^(text\/|application\/json)/.test(asset.file.mime) ? '; charset=utf-8' : ''),
          'Content-Security-Policy': policy(asset.file),
        },
      };
    },
  };
}

export async function createFrontend(apiPort, directory = dist, experiment = null) {
  const site = await loadSite(directory);
  const api = 'http://127.0.0.1:' + apiPort + '/api';
  let running = false;
  const server = createServer(async (req, res) => {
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
      const asset = site.get(req.url.split('?')[0]);
      if (!asset) return error(404, 'Unknown page');
      res.writeHead(200, { ...asset.headers, 'Content-Length': asset.body.length });
      return res.end(asset.body);
    }
    // The opt-in experiment accepts no game data and never reaches the room API.
    if (experiment && req.method === 'POST' && req.url === site.base + 'demo-run') {
      if (origin !== 'http://' + host || req.headers['x-tell-experiment'] !== 'investigator')
        return error(403, 'Use the local demonstrator');
      if (req.headers['transfer-encoding'] || req.headers['content-length'] !== '0')
        return error(400, 'No payload accepted');
      if (running) return error(409, 'Experiment already running');
      running = true;
      try {
        const trace = await experiment();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(trace));
      } catch {
        error(503, 'Experiment unavailable');
      } finally {
        running = false;
      }
      return;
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
  return Object.assign(server, { basePath: site.base });
}
