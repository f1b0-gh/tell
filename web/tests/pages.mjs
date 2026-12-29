import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { loadDeployment } from '@astrokjs/astro/deployment';
import { chromium } from 'playwright-core';

test('a static project site opens the solo watch and works from the saved guide', async (t) => {
  const { base, routes } = await loadDeployment('dist');
  // Serve files and directory indexes only. No fallback, API or live room host.
  const missing = [];
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const asset = routes.get(path);
    const file = path.endsWith('/') ? path + 'index.html' : path;
    if (req.method !== 'GET' || !asset || base + asset.file.path !== file) {
      missing.push(req.method + ' ' + path);
      return res.writeHead(404).end();
    }
    res.writeHead(200, { 'Content-Type': asset.file.mime }).end(asset.body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const root = 'http://127.0.0.1:' + server.address().port + base;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(root);
  assert.equal(await page.title(), 'Offline solo · Tell');
  await page.locator('#head[data-step="8"]').waitFor();
  assert.match(await page.locator('.map-brief').innerText(), /One order left/);
  await page.locator('#head [data-do=setup]').click();
  await page.locator('#modal[open]').waitFor();
  assert.equal(await page.getByText('open the live watch').count(), 0);
  await page.goto(root + 'actions/close/');
  const source = await page.getByText('Original Markdown').getAttribute('href');
  assert.equal(source, base + 'okf/actions/close.md');
  assert.deepEqual(await (await page.request.get(new URL(source, root).href)).body(),
    await readFile('knowledge/actions/close.md'));
  await page.goto(root + 'guide/');
  await page.getByText(/Kessel Glen · Checked with Atka/).waitFor();
  await page.locator('#offline').click();
  await page.getByText(/Guide saved/).waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.goto(root + 'solo/#example=courier');
  await page.locator('#head[data-step="6"]').waitFor();
  assert.equal(await page.evaluate(async () => (await fetch('../semantic.wasm')).ok), true);
  await page.goto(root);
  await page.locator('#head[data-step="6"]').waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(missing, []);
});
