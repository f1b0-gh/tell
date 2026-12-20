// Opt-in end-to-end check of the real --demo server, including both endings.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { savedGame } from './lesson/preview.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'tell-demo-host-'));
console.log('Temporary demo server', dir);
const path = join(dir, 'watch.sqlite');
const server = spawn(process.execPath, [
  'web/server.mjs', '--demo', '--port', '0', '--db', path,
  ...(process.env.TELL_ENGINE ? ['--engine', resolve(process.env.TELL_ENGINE)] : []),
], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, TMPDIR: dir } });
let browser;
try {
  const [ready] = await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw Error('Could not start the demo host'); }),
  ]);
  const base = String(ready).trim().split(' ').at(-1);
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  const page = await browser.newPage({ viewport: { width: 390, height: 744 } });
  const failures = [], writes = [];
  page.on('pageerror', (e) => failures.push(e.message));
  page.on('request', (req) => {
    if (req.method() !== 'GET') writes.push([new URL(req.url()).pathname, req.postData()]);
  });
  const el = (selector) => page.locator(selector);
  const at = (n) => el('#head[data-step="' + n + '"]').waitFor();
  const act = (op) => el('[data-do="' + op + '"]').first().click();
  const tab = (name) => el('.demo-nav').getByText(name, { exact: true }).click();
  async function verify() {
    await tab('Replay');
    await page.getByText('Replay and compare', { exact: true }).click();
    await el('.demo-panel [role=status]').filter({ hasText: 'Match ·' }).waitFor();
  }

  await page.goto(base + 'guide/#watch-checks');
  const target = await el('article').getByRole('link', { name: /How Tell works/ }).getAttribute('href');
  assert.equal(target, '/solo/#how-it-works');
  await page.goto(new URL(target, base).href);
  await at(8);
  const opening = await savedGame(page);
  await tab('Lost reply');
  await el('.demo-run button').click();
  await el('.demo-run').filter({ hasText: 'Local run · verified' }).waitFor();
  await tab('Permissions');
  await el('.demo-steps').getByText('Investigate', { exact: true }).click();
  await el('.demo-observation').filter({ hasText: 'HTTP 200' }).waitFor();
  await verify();
  assert.deepEqual(await savedGame(page), opening);

  await tab('Orders');
  for (const register of [true, false]) {
    if (register) await el('.demo-pair [data-do=register]').click();
    else await act('demo-barrier');
    await act('commit');
    await at(9);
    await act('relief');
    await el('#ballot').waitFor();
    await el('#ballot [value=Clear]').check();
    await el('#ballot [value=elsi]').check();
    if (register) await el('#ballot [value=register]').check();
    await el('#ballot [name=present][value=yes]').check();
    await el('#ballot .primary').click();
    await el('.council-result').waitFor();
    if (register) {
      await act('try-order');
      await at(8);
      await act('demo');
      await el('.demo-pair').waitFor();
    }
  }
  await act('demo');
  assert.match(await el('.branch-comparison').innerText(), /First difference · Decision 9/);
  await verify();
  assert.deepEqual(writes, [['/demo-run', null]]);
  assert.deepEqual(failures, []);
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(db.prepare('SELECT count(*) AS total FROM rooms').get().total, 0);
  } finally {
    db.close();
  }
  console.log('Isolated local trace, both endings and terminal replay passed. No live rooms created.');
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  await rm(dir, { recursive: true, force: true });
}
