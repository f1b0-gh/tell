import { campaign } from '@astrokjs/testing/campaign';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const digest = async (path) =>
  createHash('sha256')
    .update(await readFile('dist/' + path))
    .digest('hex');
const build = await digest('astrok-deployment.json');
const practice = JSON.parse(await readFile('dist/okf/manifest.json', 'utf8')).documents.find(
  (doc) => doc.id === 'practice',
);
await campaign({
  claims: {
    article: { ...practice.metadata, path: practice.path, sourceRevision: await digest('okf/practice.md') },
    registered: ['publicPreview', 'isolatedPractice', 'oneOrder', 'noResurrection'],
    scope: 'Solo Valley Trail seed 4, local room and practice room with PDP',
  },
  required: ['watch("practice")', 'watch("submit")', 'watch("explain")'],
  fixture: (dir, port) => [
    'server.mjs',
    '--port',
    port,
    '--db',
    join(dir, 'practice.sqlite'),
    '--pdp',
    '--engine',
    process.env.TELL_ENGINE || resolve('../target/release/table'),
  ],
  spec: 'tests/tell.bombadil.ts',
  origin:
    'http://127.0.0.1:4394/' + (process.env.INJECT_FAULT ? '?duplicate=1' : '') + '#example=valley-opening',
  output: '../local/exploration',
  build,
});
