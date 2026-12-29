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
let context,
  server,
  port = 0;
async function serve() {
  await promisify(execFile)(
    process.execPath,
    [resolve('node_modules/astro/bin/astro.mjs'), 'build', '--base', base],
    { cwd: dir, env: { ...process.env, TELL_ROOT: resolve('..') } },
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
  // Chrome disables installation in an incognito context.
  context = await chromium.launchPersistentContext(join(dir, 'profile'), {
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    isMobile: true,
  });
  const commands = [];
  const engineAssets = [];
  context.on('request', (req) => {
    if (req.method() !== 'GET' || req.url() === origin + '/api') commands.push(req.url());
    if (/(table|semantic)\.wasm|solo\.worker-/.test(req.url())) engineAssets.push(req.url());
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
  assert.deepEqual(engineAssets, []);
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  await page.locator('#offline').tap();
  await page.getByText('Guide saved', { exact: false }).waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installabilityErrors, []);
  await cdp.detach();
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
  assert(first.urls.includes(base + 'solo'));
  assert(first.urls.includes(base + 'table.wasm'));
  assert(first.urls.includes(base + 'semantic.wasm'));
  const workerURL = first.urls.find((path) => path.includes('/solo.worker-'));
  assert.ok(workerURL);
  await context.setOffline(true);
  await page.goto(root + 'practice/');
  await page.getByText('Compare injury risks · Checked with Atka').tap();
  assert.deepEqual(await page.locator('article details td').allTextContents(), ['10%', '10%', '30%', '30%']);
  assert.equal(
    await page.locator('article details a[href$="/evidence/"]').getAttribute('href'),
    base + 'evidence/',
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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
  await page.evaluate(() => sessionStorage.setItem('tell-seat', 'live-seat-untouched'));
  // Lose the first response after IndexedDB has committed. The UI must retry
  // with the same bytes and find its receipt even in a replacement worker.
  const dropOnce = (revision) => {
    window.dropReply = revision;
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', (event) => {
          if (!window.dropReply || !event.data.ok || JSON.parse(event.data.body)?.value?.revision !== window.dropReply)
            return;
          window.dropReply = false;
          event.stopImmediatePropagation();
          this.dispatchEvent(new ErrorEvent('error', { cancelable: true }));
        });
      }
    };
  };
  await page.addInitScript(dropOnce, null);
  const step = (p, n) => p.locator('#head[data-step="' + n + '"]').waitFor({ timeout: 10000 });
  await page.goto(root + 'solo/#example=valley-opening');
  await step(page, 0);
  await page.getByText('Offline solo', { exact: false }).first().waitFor();
  await page.locator('#head [data-do=setup]').tap();
  assert.equal(await page.locator('#mode, #join').count(), 0);
  await page.locator('[data-do=dismiss]').tap();
  const other = await context.newPage();
  await other.goto(root + 'solo/');
  await step(other, 0);
  await page.locator('#sheet-toggle').tap();
  await page.locator('[data-kind=Close]').tap();
  await page.selectOption('#stage', '72');
  assert.match(await page.locator('.preview').innerText(), /10% injury risk/);
  await page.evaluate(() => {
    window.dropReply = 1;
  });
  await page.locator('[data-do=commit]').tap();
  await page.locator('[data-do=retry]').tap({ timeout: 10000 });
  await step(page, 1);
  await other.locator('[data-do=end]').tap();
  await other.getByText('This game changed in another tab.', { exact: false }).waitFor({ timeout: 10000 });
  await other.reload();
  await step(other, 1);
  await other.close();
  await page.reload();
  await step(page, 1);
  await page.locator('[data-do=journal]').tap();
  await page.getByLabel('Previous decision').tap();
  await step(page, 0);
  await page.locator('[data-do=branch]').tap();
  await page.locator('[data-do=branch]').waitFor({ state: 'hidden' });
  await page.locator('#head [data-do=setup]').tap();
  assert.equal(await page.locator('[data-do=resume]').count(), 2);
  await page.locator('[data-do=resume]').nth(1).tap();
  await step(page, 1);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('tell-seat')), 'live-seat-untouched');
  const denied = await page.evaluate(async (url) => {
    const worker = new Worker(url);
    const answers = [];
    for (const payload of [
      { op: 'join' },
      { op: 'start', mode: 'coop', seed: 4 },
      { op: 'start', mode: 'campaign', seed: 4 },
      { op: 'start', mode: 'solo', pack: 'glen', scenario: 'trail', seed: 1, opening: 'watchtower' },
      { op: 'start', mode: 'solo', pack: 'glen', scenario: 'trail', seed: 6, opening: 'unknown' },
      { op: 'start', mode: 'solo', pack: 'glen', scenario: 'trail', seed: 1, opening: 'last-order' },
      { op: 'relief', token: sessionStorage.getItem('tell-solo-seat'), revision: 1 },
      { op: 'delegate' },
      { op: 'view', token: 'live-seat-untouched' },
    ]) {
      const body = JSON.stringify(JSON.stringify({ ...payload, requestId: crypto.randomUUID() }));
      answers.push(
        await new Promise((resolve, reject) => {
          worker.onerror = () => reject(new Error('Solo worker unavailable'));
          worker.onmessage = ({ data }) => resolve(JSON.parse(data.body).status);
          worker.postMessage({ id: 1, revision: 0, priority: 'interactive', task: 'tell.solo', body });
        }),
      );
    }
    worker.terminate();
    return answers;
  }, workerURL);
  assert.deepEqual(denied, Array(9).fill('rejected'));
  // Interrupt delivery after the whole opening was saved. Retrying must read
  // its single receipt, leaving no partial days or duplicate orders.
  const investigation = await context.newPage();
  await investigation.addInitScript(dropOnce, 3);
  await investigation.goto(root + 'solo/#example=investigate');
  await investigation.locator('[data-do=retry]').tap({ timeout: 10000 });
  await step(investigation, 3);
  await investigation.locator('#head [data-do=setup]').tap();
  assert.equal(await investigation.locator('[data-do=resume]').count(), 3);
  await investigation.close();
  await page.reload();
  await step(page, 1);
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
  await context.setOffline(true);
  await page.getByText('Play solo offline').tap();
  // A new tab after the upgrade opens the most recent game on this device.
  await step(page, 3);
  await page.locator('#head [data-do=setup]').tap();
  await page.locator('[data-do=resume]').nth(1).tap();
  await step(page, 1);
  await page.locator('#head [data-do=setup]').tap();
  await page.locator('.experiments > summary').tap();
  await page.selectOption('[name=pack]', 'climate');
  await page.locator('#new button').tap();
  await step(page, 0);
  assert.equal(await page.locator('#head .subtitle strong').innerText(), 'Climate');
  await page.locator('#sheet-toggle').tap();
  await page.locator('[data-tab=agent]').tap();
  assert.equal(await page.locator('[data-do=delegate]').count(), 0);
  await page.locator('[data-do=auto]').tap();
  await step(page, 1);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('tell-seat')), null);
  const courier = await context.newPage();
  await courier.goto(root + 'solo/#example=courier');
  await step(courier, 6);
  await courier.locator('[data-do=journal]').first().tap();
  await courier.locator('.inspector > summary').tap();
  assert.match(await courier.locator('.inspector').innerText(), /Break-even cost · 2/);
  await courier.locator('[data-do=dismiss]').first().tap();
  await courier.locator('[data-do=map-follow]').first().tap();
  await courier.locator('[data-do=commit]').first().tap();
  await step(courier, 7);
  await courier.reload();
  await step(courier, 7);
  await courier.close();

  // Drop the reply after the whole handover commits. A retry in a fresh
  // worker must return that ballot without playing another move or voting.
  const practice = await context.newPage();
  await practice.addInitScript(dropOnce, null);
  await practice.goto(root + 'solo/#example=last-order');
  await step(practice, 8);
  await practice.locator('.village-pin[data-do=register]').tap();
  await practice.locator('[data-do=commit]').first().tap();
  await step(practice, 9);
  await practice.evaluate(() => { window.dropReply = 32; });
  await practice.locator('[data-do=relief]').tap();
  await practice.locator('[data-do=retry]').tap({ timeout: 15000 });
  await step(practice, 32);
  assert.equal(await practice.locator('[name=verdict]:checked').count(), 0);
  await practice.reload();
  await step(practice, 32);
  assert.match(await practice.locator('#panel').innerText(), /decisions 10–32/);
  assert.doesNotMatch(await practice.locator('#ballot').innerText(), /estimate|%|cite a witness/i);
  await practice.close();
  const demo = await context.newPage();
  await demo.goto(root + 'solo/#how-it-works');
  await step(demo, 8);
  await demo.locator('.demo-nav').getByText('Lost reply').tap();
  await demo.getByText('Recorded run', { exact: true }).tap();
  await demo.getByRole('button', { name: 'Grant access', exact: true }).tap();
  await demo.getByRole('button', { name: 'Drop the reply' }).tap();
  await demo.locator('.demo-observation h4').filter({ hasText: 'lost' }).waitFor();
  const views = demo.locator('#modal .record-nav');
  await views.getByRole('button', { name: 'Journal', exact: true }).tap();
  await demo.locator('#modal .casebook').waitFor();
  await views.getByRole('button', { name: 'How Tell works', exact: true }).tap();
  await demo.locator('.demo-observation h4').filter({ hasText: 'lost' }).waitFor();
  await demo.locator('.demo-nav').getByText('Replay', { exact: true }).tap();
  await demo.getByRole('button', { name: 'Replay and compare' }).tap();
  await demo.getByText(/Match ·/).waitFor();
  await demo.close();
  assert.deepEqual(commands, []);
  console.log(
    'Offline guide, courier, handover, How Tell works, solo, lost reply, competing tabs, branch, upgrade and zero room requests verified.',
  );
} finally {
  await context?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
  await rm(dir, { recursive: true, force: true });
}
