// One loopback origin for Astrok, the browser game and MCP.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { createFrontend } from './frontend.mjs';

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '8859' },
    db: { type: 'string' },
    engine: { type: 'string' },
    pdp: { type: 'boolean' },
    help: { type: 'boolean' },
  },
});
if (values.help) {
  console.log('npm start -- [--port 8859] [--db PATH] [--engine PATH] [--pdp]');
  process.exit(0);
}
const port = Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid port');
const args = ['run', '--locked', 'python', '-B', 'tools/serve.py', '--port', '0'];
for (const name of ['db', 'engine']) if (values[name]) args.push('--' + name, values[name]);
if (values.pdp) args.push('--pdp');
const backend = spawn('uv', args, {
  cwd: new URL('../', import.meta.url),
  stdio: ['ignore', 'pipe', 'inherit'],
});
let app;
let closing = false;
function stop() {
  closing = true;
  app?.close();
  app?.closeAllConnections();
  if (backend.exitCode === null) backend.kill('SIGTERM');
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
backend.once('exit', () => {
  if (!closing) {
    console.error('Tell API stopped.');
    process.exitCode = 1;
    stop();
  }
});
backend.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
try {
  const lines = createInterface({ input: backend.stdout });
  const first = await lines[Symbol.asyncIterator]().next();
  const match = first.value?.match(/^Tell API at http:\/\/127\.0\.0\.1:(\d+)\/api$/);
  if (!match) throw Error('Could not start Tell API');
  app = await createFrontend(Number(match[1]));
  if (!closing) {
    app.listen(port, '127.0.0.1');
    await once(app, 'listening');
    console.log('Tell at http://127.0.0.1:' + app.address().port + app.basePath);
  }
} catch (error) {
  if (!closing) {
    console.error(error.message);
    process.exitCode = 1;
    stop();
  }
}
