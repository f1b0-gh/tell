import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { loadSite } from '@astrokjs/okf/site';
import { createFrontend } from '../frontend.mjs';
import { loadDeployment } from '@astrokjs/astro/deployment';

test('the client ships search workers without test drivers or exploration code', async () => {
  const { routes } = await loadDeployment('dist');
  let workers = 0;
  for (const { file, body } of routes.values()) {
    assert.doesNotMatch(file.path, /tree-sitter|wasm-rust|outline\.worker/);
    if (file.mime !== 'text/javascript') continue;
    if (file.path.includes('search.worker')) workers++;
    assert.doesNotMatch(
      body.toString(),
      /Violated property |@astrokjs\/testing|fast-check|axe-core|playwright-core|bombadil|web-tree-sitter|locateRustFunction/,
    );
  }
  assert.equal(workers, 1);
});

test('the build publishes only the reviewed manual, with matching raw sources', async () => {
  const {
    documents,
    bundle: { assets, warnings },
  } = await loadSite({ strictLinks: true });
  assert.equal(assets.size, 0);
  assert.deepEqual(warnings, []);
  const ids = documents.map((d) => d.id);
  const manifest = JSON.parse(await readFile('dist/okf/manifest.json', 'utf8'));
  assert.deepEqual(manifest.documents.map((doc) => doc.id).sort(), ids.sort());
  for (const doc of documents) {
    assert.equal(await readFile('dist' + doc.sourceUrl, 'utf8'), doc.source);
    assert.ok((await readFile('dist' + doc.url + 'index.html', 'utf8')).includes(doc.title));
  }
});

test('static origin exposes no repository files and rejects foreign and oversized requests', async (t) => {
  const app = await createFrontend(1);
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const base = 'http://127.0.0.1:' + app.address().port;
  const page = await fetch(base + '/');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(await page.text(), /astro-island/);
  for (const path of ['/guide/', '/actions/close/', '/okf/manifest.json', '/okf/actions/close.md']) {
    assert.equal((await fetch(base + path)).status, 200);
  }
  for (const path of [
    '/local/roadmap.md',
    '/.tell/rooms.sqlite',
    '/server.mjs',
    '/src/pages/index.astro',
    '/%2f..%2flocal/astrok.md',
    '/app.js',
    '/style.css',
    '/api',
  ]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  const headers = { 'Content-Type': 'application/json' };
  const post = (body, extra = {}) =>
    fetch(base + '/api', {
      method: 'POST',
      headers: { ...headers, ...extra },
      body,
    });
  assert.equal((await post('{}', { Origin: 'https://example.invalid' })).status, 403);
  assert.equal((await post('{}', { 'Content-Type': 'text/plain' })).status, 400);
  assert.equal((await post('x'.repeat(16385))).status, 413);
  assert.equal((await post('{}')).status, 503);
});

test('the proxy preserves request bytes, response status and the single attempt', async (t) => {
  const calls = [];
  const api = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    calls.push([req.method, req.url, Buffer.concat(chunks).toString()]);
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end('{"error":"retry"}');
  });
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  t.after(() => api.close());
  const app = await createFrontend(api.address().port);
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const body = '{"op":"start","seed":18446744073709551615, "seed":4}';
  const response = await fetch('http://127.0.0.1:' + app.address().port + '/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'retry' });
  assert.deepEqual(calls, [['POST', '/api', body]]);
});

test('review rejects private sources, assets and mismatched commands with a source path', async () => {
  const { review } = await import('../src/publication.mjs');
  const { bundle } = await loadSite({ strictLinks: true });
  review(bundle);
  assert.throws(
    () =>
      review({
        ...bundle,
        documents: [...bundle.documents, { id: 'draft', path: 'draft.md' }],
      }),
    /draft.md/,
  );
  assert.throws(() => review({ ...bundle, assets: new Map([['grant.txt', new Uint8Array()]]) }), /grant.txt/);
  const copy = structuredClone(bundle);
  copy.documents.find((d) => d.id === 'actions/close').metadata.command = 'Ranged';
  assert.throws(() => review(copy), /actions\/close.md/);
  assert.throws(
    () =>
      review({
        ...bundle,
        documents: bundle.documents.filter((d) => d.id !== 'guide'),
      }),
    /guide.md/,
  );
  const evidence = await readFile('dist/evidence/index.html', 'utf8');
  const { metadata } = bundle.documents.find((doc) => doc.id === 'evidence');
  for (const { sourceId } of metadata.evidence) {
    assert.ok(
      evidence.includes('https://github.com/f1b0-gh/tell/blob/' + metadata.source_revision + '/' + sourceId),
    );
    assert.ok((await readFile('../' + sourceId)).length);
  }
  metadata.source_revision = 'main';
  assert.throws(() => review(bundle), /evidence.md.*source revision/);
  for (const label of ['Direct proof', 'Replay comparison', 'Empirical study', 'Stale for rules v4'])
    assert.ok(evidence.includes(label));
});
