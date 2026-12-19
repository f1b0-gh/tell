import { createWorkerPool } from '@astrokjs/worker';
import SoloWorker from './solo.worker.js?worker';
import { soloTask } from './solo-task.js';

export function soloTransport(signal) {
  const pool = createWorkerPool(soloTask, {
    spawn: () => new SoloWorker(),
    timeoutMs: 18000,
    idleMs: 60000,
    maxBytes: 8 * 1024 * 1024,
  });
  signal.addEventListener('abort', () => pool.dispose(), { once: true });
  // Each delivery owns its lifetime. A newer read must never supersede a write.
  return async (bytes, owner) => {
    const raw = typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes);
    const reply = await pool.request(raw, { scope: {}, revision: 0, signal: owner });
    if (reply.status === 'accepted') return reply;
    return { status: reply.status, error: new Error(reply.message) };
  };
}
