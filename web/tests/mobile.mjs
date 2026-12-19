import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright-core';

const sizes = [
  [320, 640],
  [390, 844],
  [640, 320],
  [844, 390],
  [768, 1024],
  [1024, 768],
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
      '#map-tools button,#layer,#head button,#sheet-toggle,#panel nav button,.line-item button',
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
    const options = { viewport: viewport(sizes[0]), isMobile: true, hasTouch: true, reducedMotion: 'reduce' };
    const reader = await browser.newPage({ ...options, javaScriptEnabled: false });
    await reader.goto(url + 'guide/');
    await reader.locator('a[href="/actions/close/"]').first().tap();
    await reader.locator('article h1').getByText('Close').waitFor();
    assert.equal(await reader.locator('#search').isVisible(), false);
    assert(await reader.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await reader.close();
    const page = await browser.newPage(options);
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
      if (size[0] === 640 || size[0] === 844) {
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
    const detail = await page.locator('.preview').innerText();
    await page.locator('#sheet-body').evaluate((el) => (el.scrollTop = 115));
    const scroll = () => page.locator('#sheet-body').evaluate((el) => el.scrollTop);
    await action(page, 'explain').scrollIntoViewIfNeeded();
    const prior = await scroll();
    assert(prior > 0);
    await action(page, 'explain').tap();
    await page.setViewportSize(viewport(sizes[2]));
    await action(page, 'dismiss').tap();
    await page.setViewportSize(viewport(sizes[1]));
    await page.waitForFunction(
      (initial) => document.querySelector('#world').getAttribute('style') === initial,
      before,
    );
    assert(await action(page, 'explain').evaluate((el) => el === document.activeElement));
    assert(Math.abs((await scroll()) - prior) < 3);
    assert.equal(await stage.inputValue(), '83');
    assert.equal(await page.locator('.preview').innerText(), detail);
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
    assert.equal(orders[0], orders[1]);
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
