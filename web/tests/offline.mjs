import assert from 'node:assert/strict';
import { mkdtemp, cp, rm, writeFile, readFile, symlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';
import { createFrontend } from '../frontend.mjs';

const dir = await mkdtemp(join(tmpdir(), 'tell-offline-'));
console.log('Temporary offline build', dir);
const base = '/training/';
let browser,
  server,
  port = 0;
async function serve() {
  await promisify(execFile)(
    process.execPath,
    [resolve('node_modules/astro/bin/astro.mjs'), 'build', '--base', base],
    { cwd: dir },
  );
  if (server) {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
  server = await createFrontend(1, join(dir, 'dist'));
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  port = server.address().port;
}
try {
  for (const name of ['src', 'knowledge', 'package.json', 'astro.config.mjs'])
    await cp(name, join(dir, name), { recursive: true });
  await symlink(resolve('node_modules'), join(dir, 'node_modules'), 'dir');
  const policy = join(dir, 'src/publication.mjs');
  const approved = await readFile(policy, 'utf8');
  const extra = join(dir, 'knowledge/retired.md');
  await writeFile(policy, approved.replace("'guide',", "'guide','retired',"));
  await writeFile(
    extra,
    '---\ntype: Guide\nlocale: en\nrules_versions: [4]\ntitle: Retired entry\ndescription: An older rule.\n---\n# Retired entry\n\nObsolete example.\n',
  );
  await serve();
  const origin = 'http://127.0.0.1:' + port,
    root = origin + base;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  const commands = [];
  context.on('request', (req) => {
    if (req.method() !== 'GET' || req.url() === origin + '/api') commands.push(req.url());
  });
  let page = await context.newPage();
  await page.goto(root + 'guide/');
  const manifest = await page.evaluate(
    async () => await (await fetch(document.querySelector('[rel=manifest]').href)).json(),
  );
  assert.equal(manifest.scope, base);
  assert.equal(manifest.start_url, base + 'guide/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.icons.length, 2);
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  await page.locator('#offline').tap();
  await page.getByText('Guide saved', { exact: false }).waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const cachePaths = () =>
    page.evaluate(async () => {
      const names = (await caches.keys()).filter((name) => name.startsWith('tell-guide:'));
      const urls = [];
      for (const name of names)
        for (const req of await (await caches.open(name)).keys()) urls.push(new URL(req.url).pathname);
      return { names, urls };
    });
  const first = await cachePaths();
  assert.equal(first.names.length, 1);
  assert(
    first.urls.every(
      (path) => path.startsWith(base) && path !== base + 'index.html' && !path.includes('/api'),
    ),
  );
  assert(first.urls.includes(base + 'okf/retired.md'));
  await context.setOffline(true);
  await page.goto(root + 'actions/close/');
  await page.getByText('Rules v4', { exact: false }).waitFor();
  await page.getByText('Offline. Live play', { exact: false }).waitFor();
  await page.locator('#search').fill('obsolete example');
  await page.locator('nav a[hidden]').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('nav a:visible').innerText(), 'Retired entry');
  await page.goto(root);
  await page.getByText('Live play requires the room host.').waitFor();
  await page.getByText('Read the saved guide').tap();
  await page.locator('article').waitFor();
  await context.setOffline(false);
  await rm(extra);
  await writeFile(policy, approved);
  await serve();
  const installing = context.waitForEvent('serviceworker');
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration()).update();
  });
  const worker = await installing;

  async function until(check, label) {
    const limit = Date.now() + 25000;
    while (!(await check())) {
      if (Date.now() > limit) throw Error('Timed out waiting for ' + label);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  await until(
    () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting),
    'installed worker',
  );
  const waiting = await cachePaths();
  assert(waiting.names.includes(first.names[0]));
  assert.equal(waiting.names.length, 2);
  await page.close();
  await until(
    () => worker.evaluate(async (old) => !(await caches.keys()).includes(old), first.names[0]),
    'retirement of the previous cache',
  );
  page = await context.newPage();
  await page.goto(root + 'guide/');
  const next = await cachePaths();
  assert.equal(next.names.length, 1, JSON.stringify({ first, next }));
  assert(next.urls.every((path) => !path.includes('retired')));
  assert(
    !(await page.evaluate(async () => await (await fetch('/training/okf/search.json')).text())).includes(
      'Obsolete example',
    ),
  );
  assert.deepEqual(commands, []);
  console.log('Offline guide, scoped update, retired article removal and zero room requests verified.');
} finally {
  await browser?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
  await rm(dir, { recursive: true, force: true });
}
