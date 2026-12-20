import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { approvedHits, identicalRetry, preserved, restored, revoked, singleEffect } from '@astrokjs/testing';
import { createRequire } from 'node:module';
import { createFrontend } from '../frontend.mjs';

async function largeGuide(browser, url, options, blocked) {
  const page = await browser.newPage(options);
  try {
    const workers = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    if (blocked)
      await page.addInitScript(() => {
        window.Worker = class {
          constructor() {
            throw Error('Disabled by test');
          }
        };
      });
    const response = await page.request.get(url + 'okf/search.json');
    const index = await response.json();
    const approved = index.map((entry) => entry.url);
    // Keep the published IDs and URLs. Only the size and searchable words change.
    index[0].text += ' padding'.repeat(8000);
    await page.route('**/okf/search.json', (route) => route.fulfill({ json: index }));
    await page.goto(url + 'guide/');
    assert.equal(workers.length, 0);
    const search = page.locator('#search');
    const started = !blocked && page.waitForEvent('worker');
    await search.fill('padding');
    if (blocked) {
      await page.getByText('Search unavailable.', { exact: false }).waitFor();
      assert.equal(await page.locator('nav [data-id]:visible').count(), approved.length);
    } else {
      await started;
      await search.fill('definitely absent');
      await search.fill('examine a handled case');
      await page.locator('nav [data-id][hidden]').first().waitFor({ state: 'attached' });
      await page.waitForFunction(() => {
        const links = document.querySelectorAll('nav [data-id]:not([hidden])');
        return links.length === 1 && links[0].textContent.includes('Investigate');
      });
      approvedHits(
        url,
        approved,
        await page.locator('nav [data-id]:visible').evaluateAll((links) => links.map((link) => link.href)),
      );
      await search.fill('');
      assert.equal(await page.locator('nav [data-id]:visible').count(), approved.length);
    }
    await page.locator('nav a[href="/actions/close/"]').tap();
    await page.locator('article h1').getByText('Close').waitFor();
  } finally {
    await page.close();
  }
}

const sizes = [
  [320, 640],
  [390, 844],
  [640, 320],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [560, 320],
];
const viewport = ([width, height]) => ({ width, height });
const action = (p, name) => p.locator('[data-do="' + name + '"]');
const step = (p, n) => p.locator('#head[data-step="' + n + '"]').waitFor();
const api = (req) => new URL(req.url()).pathname === '/api';
const resume = (page) =>
  page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });

async function interruptedAccess(page, url) {
  const post = (data) => page.request.post(url + 'api', { data });
  const transition = (type) =>
    page.evaluate((event) => {
      window.dispatchEvent(new PageTransitionEvent(event, { persisted: true }));
    }, type);
  await page.goto(url + '#example=valley-opening');
  await step(page, 0);
  await page.locator('#sheet-toggle').tap();
  await page.locator('[data-kind=Close]').tap();
  await page.selectOption('#stage', '83');
  const token = await page.evaluate(() => sessionStorage.getItem('tell-seat'));
  await transition('pagehide');
  const changed = await post({
    op: 'order',
    token,
    command: 'EndHour',
    requestId: 'other',
    revision: 0,
  });
  assert.equal(changed.status(), 200);
  await transition('pageshow');
  await step(page, 1);
  await page.getByText('The revision or access changed.', { exact: false }).waitFor();
  assert.equal(await action(page, 'commit').count(), 0);
  if (!process.env.TELL_PDP) return;
  await page.locator('[data-tab=agent]').tap();
  await action(page, 'delegate').tap();
  const field = page.getByLabel('Private investigator token');
  const grant = await field.inputValue();
  await transition('pagehide');
  const response = await post({
    op: 'revoke',
    token,
    revision: 1,
    requestId: 'revoke',
  });
  assert.equal(response.status(), 200);
  await transition('pageshow');
  await page.getByText('Investigator access revoked.').waitFor();
  assert.equal(await field.count(), 0);
  const denied = await post({
    op: 'order',
    token: grant,
    revision: 1,
    requestId: 'late',
    command: { Investigate: 0 },
  });
  revoked((await action(page, 'delegate').count()) !== 0, denied.ok());
  assert.equal(denied.status(), 403);
  assert.equal((await (await post({ op: 'view', token })).json()).revision, 1);
}
async function fits(page) {
  const size = page.viewportSize();
  await page.waitForFunction(({ width, height }) => innerWidth === width && innerHeight === height, size);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const problems = await page.evaluate(() => {
    const failures = [];
    if (document.documentElement.scrollWidth > innerWidth) failures.push('page overflow');
    for (const el of document.querySelectorAll(
      '#map-tools button,#layer,#head button,#sheet-toggle,#panel nav button,.line-item button,.first-watch button',
    )) {
      if (!el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      if (
        r.width < 43.9 ||
        r.height < 43.9 ||
        r.right > innerWidth + 1 ||
        r.left < -1 ||
        r.bottom > innerHeight + 1
      )
        failures.push([el.outerHTML.slice(0, 55), r.toJSON()]);
    }
    return failures;
  });
  assert.deepEqual(problems, [], JSON.stringify({ size, problems }));
}
async function firstWatch(browser, url, options) {
  const page = await browser.newPage(options);
  try {
    await page.goto(url + 'solo/#example=glen');
    await page.locator('.watch-note').waitFor();
    await fits(page);
    await action(page, 'route').first().tap();
    await fits(page);
    for (const [index, command] of ['lesson-order', 'lesson-order', 'task', 'task'].entries()) {
      await page.locator('[data-do="' + command + '"]:enabled').first().tap();
      await step(page, index + 1);
      if (index === 0) {
        await page.locator('.human-trace .trace-label').tap();
        await page.locator('#modal [data-case="0"]:focus').waitFor();
        await page.locator('#modal [data-do=investigate]').tap();
        await step(page, 1);
        await page.locator('[data-do=lesson-order]:focus').waitFor();
      }
      const label = await page.locator('.human-trace .trace-label').boundingBox();
      assert(label && label.width > 60 && label.x >= 0 && label.x + label.width <= options.viewport.width);
      await fits(page);
    }
    await action(page, 'try-again').tap();
    await step(page, 2);
    assert.match(await page.locator('.watch-note').innerText(), /72% natural/);
    await action(page, 'task').first().tap();
    await step(page, 3);
    await action(page, 'task').last().tap();
    await step(page, 4);
    await action(page, 'end').tap();
    await step(page, 5);
    assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'), 'false');
    await fits(page);
    assert(await page.locator('#head [data-do=journal]').isVisible());
    await page.locator('#world .human-trace').tap();
    const journal = page.locator('#modal');
    await journal.locator('[data-case="0"]:focus').waitFor();
    assert.match(await journal.innerText(), /Boot prints.*Weather signs.*71.59%/s);
    assert(await journal.locator('#scrub').isVisible());
    await journal.getByRole('button', { name: /Follow evidence/ }).tap();
    const views = journal.locator('.record-nav');
    await views.getByRole('button', { name: 'Journal', pressed: true }).waitFor();
    assert((await views.boundingBox()).y >= 0);
    await views.getByRole('button', { name: 'Map', exact: true }).tap();
    assert.equal(await page.locator('#sheet-toggle').getAttribute('aria-expanded'), 'false');
    await step(page, 5);
    assert.match(await page.locator('.map-brief').innerText(), /High Fold/);
    await page.locator('#world .village-pin.suggested').tap();
    await step(page, 5);
    assert.match(await action(page, 'commit').innerText(), /Observe/);
    await fits(page);
    await action(page, 'commit').tap();
    await step(page, 6);
    assert.match(await page.locator('.map-brief').innerText(), /North Gate/);
    await page.locator('.map-brief').tap();
    await step(page, 6);
    await action(page, 'full').tap();
    assert.equal(await page.locator('.follow-up').count(), 0);
  } finally {
    await page.close();
  }
}
async function gestures(page, engine) {
  const board = page.locator('#board');
  const box = await board.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  const before = await page.locator('.site.selected').getAttribute('id');
  await board.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const send = (type, id, x, y) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: 'touch',
          pointerId: id,
          clientX: rect.left + x,
          clientY: rect.top + y,
        }),
      );
    send('pointerdown', 1, 100, 100);
    send('pointerdown', 2, 130, 100);
    send('pointermove', 2, 180, 100);
    send('pointerup', 2, 180, 100);
    send('pointerup', 1, 100, 100);
    const ghost = () =>
      el.querySelector('#cell-0').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    ghost();
    send('pointerdown', 3, 150, 100);
    send('pointermove', 3, 90, 120);
    send('pointerup', 3, 90, 120);
    ghost();
    send('pointerdown', 4, 20, 20);
    send('pointercancel', 4, 20, 20);
    ghost();
  });
  assert(Number(await board.getAttribute('data-zoom')) > 2);
  assert.equal(await page.locator('.site.selected').getAttribute('id'), before);
  await action(page, 'zoom-reset').tap();
  if (engine === chromium) {
    const session = await page.context().newCDPSession(page);
    const touch = (type, xs) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: xs.map((dx, id) => ({ x: x + dx, y, id })),
      });
    await touch('touchStart', [-20, 20]);
    await touch('touchMove', [-65, 65]);
    await touch('touchEnd', []);
    await page.waitForFunction(() => Number(document.querySelector('#board').dataset.zoom) > 1);
    await touch('touchStart', [0]);
    await touch('touchMove', [55]);
    await touch('touchEnd', []);
    assert.equal(await page.locator('.site.selected').getAttribute('id'), before);
    await session.detach();
    await action(page, 'zoom-reset').tap();
  }
}
async function run(engine, url) {
  const browser = await engine.launch(
    engine === chromium ? { executablePath: process.env.CHROME || '/usr/bin/google-chrome' } : {},
  );
  const errors = [];
  try {
    const options = {
      viewport: viewport(sizes[0]),
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    };
    await firstWatch(browser, url, options);
    const investigation = await browser.newPage(options);
    try {
      await investigation.goto(url + 'solo/#example=investigate');
      await step(investigation, 3);
      await fits(investigation);
      for (const n of [4, 5]) {
        await investigation.locator('.map-brief').tap();
        await action(investigation, 'commit').tap();
        await step(investigation, n);
        await fits(investigation);
      }
      await investigation.locator('#world .human-trace').tap();
      const entry = investigation.locator('#modal [data-case="1"]:focus');
      await entry.waitFor();
      assert.match(await entry.innerText(), /Watchtower.*Weather signs.*Boot prints.*80.96%/s);
    } finally {
      await investigation.close();
    }
    await largeGuide(browser, url, options, false);
    await largeGuide(browser, url, options, true);
    const solo = await browser.newPage(options);
    const live = [];
    solo.on('request', (req) => {
      if (api(req)) live.push(req.url());
    });
    // WebKit can block service worker navigation under context.setOffline(true).
    // Close the origin so only the saved app can answer.
    const origin = await createFrontend(1);
    await new Promise((done) => origin.listen(0, '127.0.0.1', done));
    const root = 'http://127.0.0.1:' + origin.address().port + '/';
    try {
      await solo.goto(root + 'guide/');
      await solo.locator('#offline').tap();
      await solo.getByText('Guide saved.', { exact: false }).waitFor();
      await solo.waitForFunction(() => navigator.serviceWorker.controller);
    } finally {
      origin.closeAllConnections();
      await new Promise((done) => origin.close(done));
    }
    await solo.goto(root + 'solo/#example=valley-opening');
    await step(solo, 0);
    await solo.locator('#sheet-toggle').tap();
    await solo.locator('[data-kind=Close]').tap();
    await solo.selectOption('#stage', '72');
    await action(solo, 'commit').tap();
    await step(solo, 1);
    await solo.reload();
    await step(solo, 1);
    await fits(solo);
    assert.deepEqual(live, []);
    await solo.close();
    console.log(engine.name(), 'solo order and reload passed with the server stopped');
    const interrupted = await browser.newPage(options);
    await interruptedAccess(interrupted, url);
    await interrupted.close();
    const reader = await browser.newPage({
      ...options,
      javaScriptEnabled: false,
    });
    await reader.goto(url + 'guide/');
    await reader.locator('a[href="/actions/close/"]').first().tap();
    await reader.locator('article h1').getByText('Close').waitFor();
    assert.equal(await reader.locator('#search').isVisible(), false);
    assert(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await reader.close();
    const page = await browser.newPage(options);
    await page.addInitScript({
      path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
    });
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errors.push(e.message));
    const orders = [];
    page.on('request', (req) => {
      if (api(req) && req.postDataJSON().op === 'order') orders.push(req.postData());
    });
    await page.goto(url + '#example=valley-opening');
    await step(page, 0);
    for (const size of sizes) {
      await page.setViewportSize(viewport(size));
      await fits(page);
      if (size[0] === 560 || size[0] === 640 || size[0] === 844) {
        const board = await page.locator('#board').boundingBox();
        const panel = await page.locator('#panel').boundingBox();
        assert(board.x + board.width <= panel.x);
      }
    }
    await page.setViewportSize(viewport(sizes[1]));
    for (const id of [0, 126, 84]) {
      await page.locator('#cell-' + id).tap();
      assert.equal(await page.locator('.selected.site').getAttribute('id'), 'cell-' + id);
    }
    console.log(engine.name(), 'sizes and edge taps verified');
    await gestures(page, engine);
    await action(page, 'zoom-in').tap();
    const transform = () => page.locator('#world').getAttribute('style');
    const before = await transform();
    const toggle = page.locator('#sheet-toggle');
    await toggle.tap();
    await page.locator('[data-kind=Close]').tap();
    const stage = page.locator('#stage');
    for (const [site, risk] of [
      ['72', '10%'],
      ['83', '30%'],
    ]) {
      await stage.selectOption(site);
      assert((await page.locator('.preview').innerText()).includes(risk + ' injury risk'));
    }
    await fits(page);
    const observe = async () => ({
      draft: await stage.inputValue(),
      preview: await page.locator('.preview').innerText(),
      revision: Number(await page.locator('#head').getAttribute('data-step')),
      writes: orders.length,
    });
    const initial = await observe();
    await page.locator('#sheet-body').evaluate((el) => (el.scrollTop = 115));
    const scroll = () => page.locator('#sheet-body').evaluate((el) => el.scrollTop);
    await action(page, 'explain').scrollIntoViewIfNeeded();
    const prior = await scroll();
    assert(prior > 0);
    await action(page, 'explain').tap();
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document.querySelector('dialog'));
      return result.violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)]);
    });
    assert.deepEqual(violations, []);
    await page.setViewportSize(viewport(sizes[2]));
    await action(page, 'dismiss').tap();
    await page.setViewportSize(viewport(sizes[1]));
    await page.waitForFunction(
      (initial) => document.querySelector('#world').getAttribute('style') === initial,
      before,
    );
    restored('explain', await page.evaluate(() => document.activeElement.dataset.do));
    assert(Math.abs((await scroll()) - prior) < 3);
    preserved(initial, await observe());
    if (engine === chromium) {
      await page.context().setOffline(true);
      await page.locator('#error').getByText('Offline.', { exact: false }).waitFor();
      await action(page, 'commit').tap();
      assert.equal(orders.length, 0);
      const refreshed = page.waitForResponse(
        (r) => api(r.request()) && r.request().postDataJSON().op === 'view',
      );
      await page.context().setOffline(false);
      await refreshed;
      await page.waitForFunction(() => !document.querySelector('#error').textContent.trim());
      assert.equal(await stage.inputValue(), '83');
      // The next deliberate confirmation must be outside the offline tap's double-tap window.
      await page.waitForTimeout(600);
    }
    assert.equal(orders.length, 0);
    await page.route(
      '**/api',
      async (route) => {
        if (route.request().postDataJSON().op !== 'order') return route.continue();
        const receipt = await route.fetch();
        assert.equal((await receipt.json()).revision, 1);
        await route.abort();
      },
      { times: 1 },
    );
    await action(page, 'commit').tap();
    await action(page, 'retry').waitFor();
    await resume(page);
    assert.equal(orders.length, 1);
    await action(page, 'retry').tap();
    await step(page, 1);
    assert.equal(orders.length, 2);
    identicalRetry(Buffer.from(orders[0]), Buffer.from(orders[1]));
    const receipt = await page.evaluate(async () => {
      const r = await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          op: 'view',
          token: sessionStorage.getItem('tell-seat'),
        }),
      });
      return r.json();
    });
    singleEffect(initial.revision, receipt.revision, receipt.events.length);
    await page.locator('[data-kind=Close]').tap();
    await action(page, 'commit').tap();
    await step(page, 2);
    await toggle.tap();
    for (let n = 3; n <= 14; n++) {
      // Separate intentional hour advances from the double-tap guard.
      await page.waitForTimeout(600);
      await action(page, 'end').tap();
      await step(page, n);
    }
    await page.getByText('At dusk', { exact: true }).waitFor();
    await page
      .locator('label')
      .filter({ has: page.locator('[name=present][value=no]') })
      .tap();
    await page.locator('#ballot button').tap();
    await step(page, 15);
    await page.getByText('What happened', { exact: false }).first().waitFor();
    assert.equal(orders.length, 16);
    console.log(engine.name(), 'touch watch completed at hour 12, including receipt recovery');
    await page.locator('#head [data-do=setup]').tap();
    assert.equal(await page.locator('#new').isVisible(), false);
    await page.locator('.experiments > summary').tap();
    await page.locator('#new summary').tap();
    await page.locator('[name=seed]').fill('1234');
    await page.setViewportSize({ width: 320, height: 345 });
    await page.locator('[name=seed]').scrollIntoViewIfNeeded();
    assert.equal(await page.locator('[name=seed]').inputValue(), '1234');
    await action(page, 'dismiss').tap();
    await page.setViewportSize(viewport(sizes[0]));
    await page.addStyleTag({ content: 'html {font-size: 24px}' });
    await fits(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
const engines = [chromium, webkit].filter(
  (engine) => !process.env.TELL_BROWSER || process.env.TELL_BROWSER === engine.name(),
);
assert(engines.length, 'TELL_BROWSER must be chromium or webkit');
const temp = await mkdtemp(join(tmpdir(), 'tell-mobile-ui-'));
console.log('Temporary browser database in', temp);
const server = spawn(
  process.execPath,
  [
    'server.mjs',
    '--port',
    '0',
    '--db',
    join(temp, 'test.sqlite'),
    '--engine',
    process.env.TELL_ENGINE || resolve('../target/release/table'),
    ...(process.env.TELL_PDP ? ['--pdp'] : []),
  ],
  { stdio: ['ignore', 'pipe', 'inherit'] },
);
try {
  const [line] = await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Server exited');
    }),
  ]);
  for (const engine of engines) await run(engine, String(line).trim().split(' ').at(-1));
} finally {
  if (server.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  await rm(temp, { recursive: true, force: true });
}
