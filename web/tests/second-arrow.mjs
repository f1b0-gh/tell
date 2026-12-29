import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { savedGame } from './lesson/preview.mjs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { createFrontend } from '../frontend.mjs';

let browser, server, origin;
before(async () => {
  server = await createFrontend(1);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port + '/solo/';
  browser = process.env.TELL_BROWSER === 'webkit'
    ? await webkit.launch()
    : await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
});
after(async () => {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
});

async function watch(t, width = 1280) {
  const page = await browser.newPage({ viewport: { width, height: width < 400 ? 640 : 800 } });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  const el = (selector) => page.locator(selector);
  const act = (cmd) => el('[data-do="' + cmd + '"]').first().click();
  const at = (n) => el('#head[data-step="' + n + '"]').waitFor();
  const start = async (id) => {
    await page.goto(origin + '#example=' + id);
    await el('#head[data-step]').waitFor();
  };
  const revision = async () => Number(await el('#head').getAttribute('data-step'));
  const spend = async (cmd) => {
    const n = await revision();
    await act(cmd);
    await at(n + 1);
  };
  const seek = async (n) => {
    await el('#scrub').evaluate((slider, value) => {
      slider.value = value;
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    }, n);
    await at(n);
  };
  const ballot = async () => {
    for (let i = 0; i < 12 && !(await el('#ballot').count()); i++) await spend('end');
    await el('#ballot').waitFor();
  };
  const submit = async (choice) => {
    const n = await revision();
    await el('[name=present][value=' + choice + ']').check();
    if (await el('[name=verdict]').count() && !await el('[name=verdict]:checked').count())
      await el('[name=verdict][value=Inquire]').check();
    await el('#ballot .primary').click();
    await at(n + 1);
    return el('.panel-body').innerText();
  };
  const contain = async () => {
    await start('glen');
    await act('route');
    await spend('lesson-order');
    await spend('lesson-order');
  };
  const morning = async () => {
    await contain();
    for (const n of [3, 4]) {
      await el('[data-do=task]:enabled').first().click();
      await at(n);
    }
    await spend('end');
  };
  return { page, el, act, at, start, spend, seek, ballot, revision, submit, contain, morning };
}

test('a first solo visit opens One order left and later visits resume the saved watch', async (t) => {
  const { page, el, act, at } = await watch(t, 320);
  await page.goto(origin);
  await at(8);
  assert.match(await el('.map-brief').innerText(), /One order left.*Pine End/s);
  const first = await savedGame(page);
  await page.reload();
  await at(8);
  assert.deepEqual(await savedGame(page), first);
  assert.equal(await el('body').getAttribute('data-pack'), 'glen');
  assert.equal(await el('#world .site').count(), 19);
  assert.match(await el('#head').textContent(), /Trail/);
  const menu = async () => {
    await act('setup');
    await el('#modal[open]').waitFor();
    assert.deepEqual(await el('.training a').evaluateAll((links) => links.map((a) => a.hash)),
      ['#example=glen', '#example=investigate', '#example=play']);
    assert.match(await el('.training').innerText(), /The Second Arrow/);
    assert.equal(await el('#modal a[href="/solo/#example=last-order"]').innerText(), 'One order left ↗');
    const walkthrough = el('#modal').getByRole('link', { name: /How Tell works/ });
    assert.equal(await walkthrough.getAttribute('href'), '/solo/#how-it-works');
    assert.match(await walkthrough.innerText(), /Play “One order left” with explanations/);
    assert.equal(await el('#new').isVisible(), false);
    assert.equal(await el('#modal').evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth), true);
  };
  await menu();
  await el('.experiments > summary').click();
  assert.equal(await el('#new').isVisible(), true);
  assert.equal(await el('#mode, #join').count(), 0);
  await page.selectOption('[name=pack]', 'ridge');
  await page.selectOption('#scenario', 'quiet');
  await el('#new button').click();
  await el('body[data-pack=ridge] #head').waitFor();
  await page.reload();
  await el('body[data-pack=ridge] #head').waitFor();
  assert.match(await el('#head').textContent(), /Quiet/);
  await menu();
  assert.ok(await el('[data-do=resume]').count() >= 2);
  await el('[data-do=resume]').filter({ hasText: 'Kessel Glen' }).click();
  await at(8);
  assert.match(await el('.map-brief').innerText(), /One order left/);
});

test('the saved investigation is exactly the native replay of the outgoing watch', async (t) => {
  const { start, page } = await watch(t);
  await start('investigate');
  const actual = await page.evaluate(async () => {
    const read = (request) => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open('tell-solo:/'));
    try {
      const records = await read(db.transaction('games').objectStore('games').getAll());
      return records.filter((s) => s.room).map((s) => s.room);
    } finally { db.close(); }
  });
  const engine = process.env.TELL_ENGINE || resolve(process.env.CARGO_TARGET_DIR || '../target', 'release/table');
  const native = (request) => JSON.parse(execFileSync(engine, { input: JSON.stringify(request) }));
  let state = native({ op: 'start', pack: 'glen', mode: 'solo', scenario: 'trail', seed: 6 });
  const { cells } = state.public;
  const site = (name) => cells.findIndex((c) => c.label === name);
  const close = { Close: [site('D3'), 0, site('C3')] };
  const patrol = { Patrol: cells[site('E2')].zone };
  for (const command of [close, patrol, 'EndHour'])
    state = native({ op: 'order', room: state.room, command });
  assert.equal(state.public.view.orders, 2);
  assert.deepEqual(actual, [state.room]);
  const branch = native({ op: 'branch', room: actual[0], at: 2 });
  assert.equal(branch.public.view.cases.length, 1);
  assert.deepEqual(native({ op: 'order', room: branch.room, command: 'EndHour' }), state);
});

test('Play draws a fresh day once, then reload keeps that day', async (t) => {
  const { page, start, ballot, submit, el, at } = await watch(t);
  // Only control the source of the seed. Compare the actual Rust debriefs.
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (out) => {
      if (!(out instanceof Uint32Array) || out.length !== 1) return random(out);
      const n = Number(sessionStorage.draws || 0);
      sessionStorage.draws = n + 1;
      out[0] = [1, 4, 6][n];
      return out;
    };
  });
  for (const [i, report] of [/no opponent was present/i, /never struck/, /Struck C3/].entries()) {
    await page.goto('about:blank');
    await start('play');
    assert.equal(await el('#world .site').count(), 19);
    await page.reload();
    await at(0);
    assert.equal(await page.evaluate(() => Number(sessionStorage.draws)), i + 1);
    await ballot();
    assert.match(await submit(i ? 'yes' : 'no'), report);
  }
});

for (const width of [1280, 320]) {
  test('Investigate starts from a replayable signal and a separate fire at ' + width + 'px', async (t) => {
    const { page, el, act, at, start, spend, seek, ballot, submit, revision } = await watch(t, width);
    await start('investigate');
    assert.equal(await revision(), 3);
    await page.reload();
    await at(3);
    await act('journal');
    assert.match(await el('.case-note').first().innerText(), /Watchtower.*58.28%/s);
    assert.match(await el('.dispute').innerText(), /Watchtower/);
    assert.match(await el('.watch-report').innerText(), /Hour 1 · Signal/);
    assert.doesNotMatch(await el('.records').innerText(), /Infiltrated|confirmed cause|Struck C3/);
    await seek(2);
    assert.equal(await el('[data-case="1"]').count(), 0);
    assert.doesNotMatch(await el('.dispute').innerText(), /Watchtower/);
    await seek(3);
    await act('dismiss');
    const preview = async () => {
      if (width < 400) await act('map-follow');
      else await act('follow');
      await spend('commit');
    };
    await preview();
    assert.match(await el('.follow-up').innerText(), /Weather|weather/);
    await preview();
    if (width < 400 && await el('#sheet-toggle').getAttribute('aria-expanded') === 'true')
      await el('#sheet-toggle').click();
    assert.equal(await el('#world .human-trace[data-id="1"]').count(), 1);
    await el('#world .human-trace[data-id="1"]').click();
    assert.match(await el('[data-case="1"]').innerText(), /Weather signs.*Boot prints.*37.78%.*80.96%/s);
    assert.equal(await el('.records').evaluate((x) => x.scrollWidth <= x.clientWidth), true);
    await act('dismiss');
    await ballot();
    const result = await submit('yes');
    assert.match(result, /Hour 1 · C3 · Hostile/);
    assert.match(result, /presence call was correct/);
    await act('journal');
    assert.match(await el('.records').innerText(), /confirmed cause · Hostile/);
    assert.doesNotMatch(await el('.records').innerText(), /Estimated next decision|Contain a front/);
  });
}

test('Journal location and committed barrier agree, including the cost', async (t) => {
  const { contain, act, el, spend } = await watch(t);
  await contain();
  await act('full');
  await el('#site').selectOption({ value: '14' });
  assert.match(await el('#site option:checked').innerText(), /Pine Wood/);
  await act('journal');
  await el('.flare-report [data-do=story-cell]').click();
  assert.match(await el('#site option:checked').innerText(), /Millford/);
  assert.match(await el('[data-do=commit]').innerText(), /A4/);
  await spend('commit');
  assert.match(await el('#cell-1').getAttribute('aria-label'), /A4.*Barrier/);
  assert.doesNotMatch(await el('#cell-14').getAttribute('aria-label'), /Barrier/);
  assert.equal(await el('.pips .left').count(), 1);
});

test('a branch into the first hour has the same guide before and after reload', async (t) => {
  const { morning, act, seek, el, page, at } = await watch(t);
  await morning();
  assert.equal(await el('[data-do=advance]').count(), 0);
  await act('journal');
  await seek(2);
  await act('branch');
  await el('#modal').waitFor({ state: 'hidden' });
  assert.equal(await el('[data-do=task]').count(), 3);
  await page.reload();
  await at(2);
  assert.equal(await el('[data-do=task]').count(), 3);
});

test('a draft survives checking evidence but does not follow a branch', async (t) => {
  const { morning, act, el, ballot, seek, revision, submit } = await watch(t);
  await morning();
  await ballot();
  const n = await revision();
  await el('[name=present][value=no]').check();
  await el('[name=calls]').first().selectOption('Natural');
  const choices = () => el('#ballot').evaluate((form) => [...new FormData(form)]);
  const filled = await choices();
  await act('journal');
  await seek(n - 1);
  await seek(n);
  await act('dismiss');
  assert.deepEqual(await choices(), filled);
  await el('.site').first().click();
  await act('help');
  await el('dialog .aids').uncheck();
  await act('dismiss');
  assert.deepEqual(await choices(), filled);
  await act('journal');
  await seek(n - 1);
  await act('branch');
  await el('#modal').waitFor({ state: 'hidden' });
  await ballot();
  assert.deepEqual(await choices(), [['calls', ''], ['calls', ''], ['calls', '']]);
  assert.match(await submit('no'), /no opponent was present/i);
  await act('journal');
  assert.doesNotMatch(await el('.records').innerText(), /Contain a front|Your last two orders in hour one/);
});

test('at dusk the watch is above older cases and estimates wait until the vote is locked', async (t) => {
  const { morning, act, el, ballot, submit, seek, revision } = await watch(t, 320);
  await morning();
  await ballot();
  const end = await revision();
  assert.doesNotMatch(await el('#ballot').innerText(), /estimate|%/i);
  await act('journal');
  assert.doesNotMatch(await el('.records').innerText(), /Opponent estimate|Origin estimate/);
  assert.ok((await el('.watch-report').boundingBox()).y < 520);
  await seek(end - 1);
  assert.match(await el('.record-time').innerText(), /Hour 12/);
  assert.match(await el('.case-note[data-case="0"]').innerText(), /Weather signs/);
  assert.doesNotMatch(await el('.records').textContent(), /Opponent estimate|Origin estimate/);
  assert.equal(await el('#layer option[value=risk]').count(), 0);
  await seek(2);
  assert.doesNotMatch(await el('.records').textContent(), /Opponent estimate|Origin estimate/);
  assert.equal(await el('.watch-note span').count(), 0);
  await seek(end);
  await act('dismiss');
  await submit('no');
  assert.match(await el('.panel-body').innerText(), /Estimated presence before the vote.*%/);
  assert.match(await el('.panel-body').innerText(), /Estimated cause.*%/);
  await act('journal');
  assert.match(await el('.watch-report').innerText(), /No opponent/);
  assert.doesNotMatch(await el('.records').innerText(), /Estimated next decision|Contain a front/);
  await seek(end - 1);
  assert.match(await el('.records').innerText(), /Opponent estimate/);
  assert.match(await el('.records').innerText(), /Origin estimate/);
  assert.equal(await el('#layer option[value=risk]').count(), 1);
});

test('rewinding a pending vote keeps the register model hidden in both reading views', async (t) => {
  const { page, el, at, act, spend, seek, revision, submit } = await watch(t);
  await page.goto(origin + '#how-it-works');
  await at(8);
  await el('.info-choice').waitFor();
  await act('demo-barrier');
  await spend('commit');
  await act('relief');
  await el('#ballot').waitFor();
  const end = await revision();
  await page.reload();
  await at(end);
  await act('demo');
  await seek(8);
  await el('.demo-panel').waitFor();
  assert.equal(await el('.demo-panel .info-choice').count(), 0);
  await el('#modal [data-do=journal]').click();
  await el('.inspector > summary').click();
  assert.equal(await el('.inspector .info-choice').count(), 0);
  await seek(end);
  await act('dismiss');
  await submit('yes');
  await act('journal');
  await seek(8);
  assert.equal(await el('.inspector .info-choice').count(), 1);
});

test('the collapsed phone sheet identifies the selected panel', async (t) => {
  const { el, start } = await watch(t, 390);
  await start('investigate');
  await el('#sheet-toggle').click();
  await el('[data-tab=agent]').click();
  await el('#sheet-toggle').click();
  assert.match(await el('#sheet-toggle').innerText(), /Agent/);
  await el('#sheet-toggle').click();
  assert.equal(await el('[data-tab=agent]').getAttribute('aria-pressed'), 'true');
});

test('reviewing a linked decision keeps the evidence log open and focused', async (t) => {
  const { contain, act, at, el } = await watch(t, 390);
  await contain();
  await act('journal');
  await el('[data-case="0"] .follow-evidence').click();
  await el('.decision-log [data-do=seek][data-id="1"]').click();
  await at(1);
  assert.equal(await el('.decision-log[open] [data-node]:focus').count(), 1);
  assert.equal(await el('[data-node="cause-0"]').count(), 0);
});
for (const width of [1280, 320]) {
  test('Millford testimony costs one order, cites disclosed accounts and rewinds at ' + width + 'px', async (t) => {
    const { el, act, at, start, spend, seek, ballot, submit, page, revision } = await watch(t, width);
    await start('investigate');
    const follow = async () => {
      await act(width < 400 ? 'map-follow' : 'follow');
      await spend('commit');
    };
    await follow();
    await follow();
    await spend('end');
    await at(6);
    await act('journal');
    const notes = el('.dispute');
    assert.match(await notes.innerText(), /Marta.*Konrad.*Elsi.*North Gate/s);
    assert.equal(await notes.locator('input').count(), 2);
    await notes.locator('[value=elsi]').check();
    await act('dismiss');
    await el('#world [aria-label*="register" i][data-id="13"]').click();
    assert.match(await el('.preview').innerText(), /1 order|Last order/);
    assert.equal(await revision(), 6);
    await spend('commit');
    await act('journal');
    assert.match(await notes.innerText(), /signed tally/);
    assert.equal(await notes.locator('[value=elsi]').isChecked(), true);
    await notes.locator('[value=register]').check();
    await seek(6);
    assert.doesNotMatch(await notes.innerText(), /signed tally/);
    await seek(7);
    await act('dismiss');
    await ballot();
    const vote = el('#ballot');
    assert.equal(await vote.locator('[value=register]').isChecked(), true);
    assert.equal(await vote.locator('[value=elsi]').isChecked(), true);
    await vote.locator('[value=Clear]').check();
    await act('journal');
    await act('dismiss');
    assert.equal(await vote.locator('[value=Clear]').isChecked(), true);
    const result = await submit('yes');
    assert.match(result, /drops the charge.*Marta.*supported/s);
    assert.doesNotMatch(result, /On another day/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.reload();
    await el('.council-result').waitFor();
    await el('.council-result [data-do=replay]').click();
    await at(6);
    await act('branch');
    await el('#modal').waitFor({ state: 'hidden' });
    await spend('end');
    await ballot();
    assert.equal(await vote.locator('[value=register]').count(), 0);
    assert.equal(await vote.locator('[value=elsi]').isChecked(), false);
    await vote.locator('[value=Charge]').check();
    assert.match(await submit('yes'), /tribunal.*unsupported/s);
  });
}

test('the courier Inspector compares the same verdict with and without the register', async (t) => {
  const { page, el, start, at, act, spend, ballot, seek, submit } = await watch(t, 320);
  const fixture = async (name) => JSON.parse(await readFile('../fixtures/replay/' + name + '.json', 'utf8'));
  const engines = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('/semantic.wasm')) engines.push(request.url());
  });
  const original = await fixture('v5');
  const inspect = async () => {
    await act('journal');
    await el('.inspector > summary').click();
    await el('.inspector[open]').waitFor();
  };
  await start('courier');
  await at(6);
  const prior = await savedGame(page);
  assert.deepEqual(prior.journal.entries, original.entries.slice(0, 6));
  await inspect();
  const panel = el('.inspector');
  const comparison = el('.branch-comparison');
  assert.match(await panel.innerText(), /Break-even cost · 2/);
  assert.equal(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth), true);
  assert.equal(await comparison.count(), 0);
  assert.doesNotMatch(await panel.textContent(), /signed tally|home to Millford/);
  const prices = el('.info-settings select').last();
  await prices.selectOption('1');
  await el('.info-result').getByText(/Read the register/).waitFor();
  const probabilities = await el('.info-readings').innerText();
  await prices.selectOption('3');
  await el('.info-result').getByText(/Keep the order/).waitFor();
  assert.equal(await el('.info-readings').innerText(), probabilities);
  await el('.info-settings select').first().selectOption('1');
  await el('.info-result').getByText(/Break-even cost · 0/).waitFor();
  assert.deepEqual(await savedGame(page), prior);
  await act('dismiss');
  await act('map-follow');
  await el('.preview').waitFor();
  assert.deepEqual(await savedGame(page), prior);
  await spend('commit');
  await inspect();
  assert.match(await panel.innerText(), /Orders remaining · 3 → 2/);
  assert.match(await panel.innerText(), /corroborates Elsi/);
  await seek(6);
  await el('.inspector[open] .info-settings').waitFor();
  assert.doesNotMatch(await panel.textContent(), /signed tally/);
  await seek(7);
  await act('dismiss');
  const clear = async (check) => {
    await ballot();
    await el('#ballot [value=Clear]').check();
    await el('#ballot [value=elsi]').check();
    if (check) await el('#ballot [value=register]').check();
    return submit('yes');
  };
  assert.match(await clear(true), /Evidence supported/);
  assert.deepEqual((await savedGame(page)).journal, original);
  await el('.council-result [data-do=replay]').click();
  await at(6);
  await act('branch');
  await el('#modal').waitFor({ state: 'hidden' });
  await spend('end');
  await inspect();
  assert.doesNotMatch(await panel.textContent(), /signed tally|First difference|Released/);
  await act('dismiss');
  assert.deepEqual(engines, []);
  assert.match(await clear(false), /unsupported/);
  assert.deepEqual((await savedJournals(page)).find((j) => j.entries.length === 17), await fixture('v5-missed'));
  await page.reload();
  await at(17);
  await inspect();
  assert.match(await comparison.innerText(), /First difference · Decision 7/);
  assert.match(await comparison.innerText(), /Clear · accurate · supported[\s\S]*Clear · accurate · unsupported/);
  assert.ok(engines.length);
  assert.match(await comparison.innerText(), /Lost on this branch[\s\S]*signed tally[\s\S]*corroborates Elsi/);
  assert.equal(await comparison.evaluate((node) => node.scrollWidth <= node.clientWidth), true);

  const saved = await savedJournals(page);
  await page.route('**/semantic.wasm', (route) => route.abort());
  await page.reload();
  await at(17);
  await inspect();
  assert.match(await comparison.innerText(), /unsupported[\s\S]*Evidence comparison unavailable/);
  assert.doesNotMatch(await comparison.innerText(), /signed tally/);
  assert.deepEqual(await savedJournals(page), saved);
  await seek(6);
  assert.equal(await comparison.count(), 0);
  assert.doesNotMatch(await panel.textContent(), /signed tally|lost on this branch/i);
});

test('the Inspector distinguishes stale and missing evidence from checked claims', async (t) => {
  const { el, start, at, act } = await watch(t, 390);
  await start('courier');
  await at(6);
  for (const [status, message] of [['stale', /recorded checks are stale/], ['unverified', /unavailable for this build/]]) {
    await el('#watch-verification').evaluate((node, value) => { node.dataset.status = value; }, status);
    await act('journal');
    await el('.inspector > summary').click();
    await el('.inspector').getByText('What was verified?').click();
    const text = await el('.inspector').innerText();
    assert.match(text, message);
    assert.doesNotMatch(text, /Checked examples/);
    assert.match(text, /Three Lean theorems/);
    await act('dismiss');
  }
});

test('handing over is optional and hiding practice survives a reload', async (t) => {
  const { page, el, act, at, start, spend } = await watch(t);
  await start('last-order');
  await at(8);
  await el('.practice-orders [data-do=follow]').click();
  await spend('commit');
  await el('[data-do=relief]').waitFor();
  await spend('end');
  assert.equal(await el('[data-do=relief]').count(), 0);
  assert.equal((await savedGame(page)).journal.entries.at(-1).command, 'EndHour');
  await act('full');
  await page.reload();
  await at(10);
  assert.equal(await el('.follow-up').count(), 0);
  assert.equal(await el('#ballot').count(), 0);
});

for (const width of [320, 1200]) {
  test('one order left compares village protection and corroboration at ' + width + 'px', async (t) => {
    const { page, el, act, at, start, spend, submit, seek } = await watch(t, width);
    await start('last-order');
    await at(8);
    const opening = await savedGame(page);
    const choice = el('.practice-orders');
    const pins = el('.village-pin.suggested');
    assert.equal(await pins.count(), 2);
    assert.match(await pins.allTextContents().then((items) => items.join(' ')), /Pine End/);
    if (width === 320) await el('.map-brief').click();
    assert.match(await choice.innerText(), /Preview barrier · E2[\s\S]*Preview register · D2/);
    assert.equal(await choice.evaluate((node) => node.scrollWidth <= node.clientWidth), true);
    for (const preview of ['follow', 'register']) {
      await choice.locator('[data-do=' + preview + ']').click();
      await el('.preview').waitFor();
      assert.match(await el('.preview').innerText(), /Last order/);
    }
    assert.deepEqual(await savedGame(page), opening);
    await act('journal');
    await el('.inspector > summary').click();
    assert.match(await el('.info-choice').innerText(), /build a barrier at Pine End/);
    assert.doesNotMatch(await el('.records').textContent(), /signed tally/);
    await act('dismiss');

    async function play(check) {
      // The map and order panel use the same validated previews.
      if (width === 320 && await el('#sheet-toggle').getAttribute('aria-expanded') === 'true')
        await el('#sheet-toggle').click();
      await pins.filter({ hasText: check ? 'North Gate' : 'Pine End' }).click();
      assert.match(await el('.preview').innerText(), check ? /Check register/ : /Build barrier at E2/);
      await spend('commit');
      await el('[data-do=relief]').waitFor();
      assert.equal((await el('.follow-up').textContent()).includes('signed tally'), check);
      assert.equal(await el('[data-do=commit]').count(), 0);
      await act('relief');
      await at(check ? 32 : 30);
      await el('#ballot').waitFor();
      assert.doesNotMatch(await el('#ballot').innerText(), /estimate|%|cite a witness|independent record/i);
      assert.equal(await el('#layer option[value=risk]').count(), 0);
      await act('journal');
      assert.doesNotMatch(await el('.records').innerText(), /Opponent estimate|Origin estimate/);
      await act('dismiss');
      assert.equal(await el('#ballot [value=register]').count(), check ? 1 : 0);
      assert.equal(await el('[name=verdict]:checked').count(), 0);
      assert.equal(await el('.branch-comparison').count(), 0);
      await el('#ballot [value=Clear]').check();
      await el('#ballot [value=elsi]').check();
      if (check) await el('#ballot [value=register]').check();
      const text = await submit('yes');
      assert.match(text, check ? /Pine End was lost/ : /Pine End survived/);
      assert.match(text, /On another day, the barrier might not have mattered\./);
      assert.match(text, /Estimated presence before the vote.*%/);
      assert.match(text, /cite a witness and an independent record/);
      assert.match(text, /Factually correct/);
      assert.match(text, check ? /Evidence supported/ : /unsupported/);
    }
    const readFirst = width === 320;
    await play(readFirst);
    await act('try-order');
    await at(8);
    await page.reload();
    await at(8);
    assert.equal(await el('.branch-comparison').count(), 0);
    assert.doesNotMatch(await el('.follow-up').textContent(), /signed tally/);
    await play(!readFirst);
    const journals = await savedJournals(page);
    assert.equal(journals.length, 2);
    for (const journal of journals) {
      assert.deepEqual(journal.entries.slice(0, 8), opening.journal.entries);
      assert.equal(journal.entries.filter((e) => e.command.Testify).length, 1);
    }
    await page.reload();
    await el('[data-do=compare-endings]').waitFor();
    await act('compare-endings');
    const comparison = el('.branch-comparison');
    assert.match(await comparison.innerText(), /First difference · Decision 9/);
    for (const line of await comparison.locator('.branch-pair>div').allInnerTexts()) {
      assert.match(line, /Crew lost · 2/);
      if (/register checked/.test(line)) assert.match(line, /accurate · supported[\s\S]*Pine End was lost/);
      else assert.match(line, /E2[\s\S]*accurate · unsupported[\s\S]*Pine End survived/);
    }
    await seek(8);
    assert.equal(await comparison.count(), 0);
    assert.doesNotMatch(await el('.records').textContent(), /signed tally|Relief watch from|Pine End was lost|Pine End survived/);
  });
}

async function savedJournals(page) {
  return page.evaluate(async () => {
    const read = (req) => new Promise((ok, fail) => {
      req.onsuccess = () => ok(req.result);
      req.onerror = () => fail(req.error);
    });
    const db = await read(indexedDB.open('tell-solo:/'));
    try {
      const records = await read(db.transaction('games').objectStore('games').getAll());
      return records.filter((s) => s.room).map((s) => s.room.journal);
    } finally { db.close(); }
  });
}

for (const width of [320, 1200]) {
  test('How Tell works follows the public watch and keeps experiments isolated at ' + width + 'px', async (t) => {
    const { page, el, at, act, spend } = await watch(t, width);
    const requests = [];
    page.on('request', (req) => { if (req.method() !== 'GET') requests.push(req.url()); });
    await page.goto(origin + '#how-it-works');
    await at(8);
    const walkthrough = page.getByRole('dialog', { name: 'How Tell works', exact: true });
    const journal = page.getByRole('dialog', { name: 'Journal', exact: true });
    const views = el('#modal .record-nav');
    const view = (name) => views.getByRole('button', { name, exact: true });
    const checkPage = async (name, decision) => {
      const current = name === 'Journal' ? journal : walkthrough;
      await current.waitFor();
      const bounds = await current.boundingBox();
      assert.deepEqual(bounds, { x: 0, y: 0, ...page.viewportSize() });
      assert.deepEqual(await views.locator('button').allInnerTexts(), ['Map', 'Journal', 'How Tell works']);
      assert.equal(await views.locator('[aria-pressed=true]').innerText(), name);
      assert.equal(await current.locator('#scrub').inputValue(), String(decision));
      assert.ok(await current.locator('.records').evaluate((n) => n.scrollWidth <= n.clientWidth));
      return views.boundingBox();
    };
    const position = await checkPage('How Tell works', 8);
    for (const [group, labels] of [
      ['Your game', ['Orders', 'Evidence', 'Replay']],
      ['Test room', ['Permissions', 'Lost reply']],
    ]) {
      const row = walkthrough.getByRole('group', { name: group, exact: true });
      assert.deepEqual(await row.getByRole('button').allTextContents(), labels);
      assert.ok(await row.evaluate((n) => n.scrollWidth <= n.clientWidth));
    }
    assert.equal(new URL(page.url()).hash, '');
    const opening = await savedGame(page);
    const panel = el('.demo-panel');
    const button = (text) => panel.getByRole('button', { name: text, exact: true });
    const topic = async (name) => {
      await el('.demo-nav').getByText(name, { exact: true }).click();
      await el('.demo-panel[aria-label="' + name + '"]').waitFor();
      assert.equal(await el('.demo-nav [aria-pressed=true]').innerText(), name);
      assert.ok(await el('.demo-body').evaluate((n) => n.scrollWidth <= n.clientWidth));
    };
    assert.equal(await el('.demo-nav [aria-pressed=true]').innerText(), 'Orders');
    const price = el('.demo-panel .info-settings select').last();
    await price.selectOption('1');
    await panel.getByText(/Read the register/).waitFor();
    await price.selectOption('3');
    await panel.getByText(/Keep the order/).waitFor();
    await topic('Evidence');
    assert.doesNotMatch(await panel.textContent(), /signed tally/);
    await el('.demo-edge').filter({ hasText: 'Elsi' }).click();
    assert.match(await el('.demo-node').innerText(), /challenges.*Konrad/s);
    await topic('Permissions');
    assert.match(await panel.innerText(), /Recorded run/);
    await button('Grant access').click();
    for (const action of ['Check register', 'Give testimony']) {
      await button(action).click();
      await el('.demo-observation').getByText(/HTTP 403/).waitFor();
      assert.deepEqual(await el('.demo-observation dd').allTextContents(), ['6','3','0','0']);
    }
    await button('Investigate').click();
    await el('.demo-observation').getByText(/HTTP 200/).waitFor();
    await button('Revoke and retry').click();
    await el('.demo-observation').getByText(/HTTP 403/).waitFor();
    assert.doesNotMatch(await panel.textContent(), /investigator\.|delegateToken|requestId/);
    await topic('Lost reply');
    await button('Grant access').click();
    for (const action of ['Drop the reply', 'Restart server', 'Retry same request']) {
      await button(action).click();
      await el('.demo-observation h4').filter({ hasText: action }).waitFor();
      assert.deepEqual(await el('.demo-observation dd').allTextContents(), ['7','2','1','1']);
    }
    await topic('Replay');
    await button('Replay and compare').click();
    await panel.getByText(/Match ·/).waitFor();
    assert.match(await panel.innerText(), /Three Lean theorems/);
    assert.deepEqual(requests, []);
    assert.deepEqual(await savedGame(page), opening);
    await topic('Orders');
    await button('Preview register · D2').click();
    await el('.preview').waitFor();
    await spend('commit');
    await page.getByRole('button', { name: 'How Tell works', exact: true }).click();
    await topic('Evidence');
    assert.match(await panel.textContent(), /signed tally/);
    await walkthrough.getByRole('button', { name: 'Previous decision' }).click();
    await at(8);
    await el('.demo-graph').waitFor();
    assert.doesNotMatch(await panel.textContent(), /signed tally|corroborates/);
    assert.equal(await el('.demonstrator [data-do=download]').count(), 0);
    await view('Journal').click();
    assert.deepEqual(await checkPage('Journal', 8), position);
    assert.equal(await views.locator('button:focus').innerText(), 'Journal');
    assert.doesNotMatch(await journal.textContent(), /signed tally/);
    await view('How Tell works').press('Enter');
    assert.deepEqual(await checkPage('How Tell works', 8), position);
    assert.equal(await views.locator('button:focus').innerText(), 'How Tell works');
    assert.equal(await el('.demo-nav [aria-pressed=true]').innerText(), 'Evidence');
    if (width === 320) {
      await page.setViewportSize({ width: 560, height: 350 });
      await view('Map').click();
      await walkthrough.waitFor({ state: 'hidden' });
      assert.ok(await el('#head').evaluate((n) => n.scrollWidth <= n.clientWidth), 'landscape replay fits');
      await el('#head .demo-link').click();
      await checkPage('How Tell works', 8);
      await page.setViewportSize({ width: 320, height: 640 });
    }
    await walkthrough.getByRole('button', { name: 'Next decision' }).click();
    await at(9);
    await panel.getByText(/signed tally/).first().waitFor();
    await view('Map').click();
    await walkthrough.waitFor({ state: 'hidden' });
    assert.equal(await el('#head .record-nav [aria-pressed=true]').innerText(), 'Map');
    await page.reload();
    await at(9);
    await act('journal');
    await journal.getByRole('button', { name: 'How Tell works', exact: true }).click();
    await walkthrough.getByRole('button', { name: 'Hide “How Tell works” for this game' }).click();
    await page.reload();
    await at(9);
    assert.equal(await el('.demo-link').count(), 0);
    assert.equal((await savedGame(page)).journal.entries.length, 9);
  });
}

test('only an exact local trace can replace the recording and the barrier stays a free preview', async (t) => {
  const { page, el, at, act } = await watch(t);
  const recorded = JSON.parse(await readFile('src/game/grant-trace.json', 'utf8'));
  const other = structuredClone(recorded);
  other.steps.at(-1).receipts++;
  const attempts = [];
  await page.route('**/demo-run', (route) => {
    attempts.push(route.request());
    return route.fulfill({ json: attempts.length === 1 ? other : recorded });
  });
  // Keep the original bookmark working.
  await page.goto(origin + '#demo');
  await at(8);
  const opening = await savedGame(page);
  const topic = (name) => el('.demo-nav').getByText(name).click();
  await topic('Permissions');
  const run = el('.demo-run button');
  await run.click();
  await el('.demo-panel [role=status]').filter({ hasText: 'differ' }).waitFor();
  assert.match(await el('.demo-run').innerText(), /Recorded run/);
  await run.click();
  await el('.demo-run').filter({ hasText: 'Local run · verified' }).waitFor();
  await topic('Lost reply');
  assert.match(await el('.demo-run').innerText(), /Local run · verified/);
  assert.equal(attempts.length, 2);
  for (const request of attempts) {
    assert.equal(request.method(), 'POST');
    assert.equal(request.postData(), null);
    assert.equal(request.headers()['x-tell-experiment'], 'investigator');
  }
  await topic('Orders');
  await act('demo-barrier');
  await el('.preview').waitFor();
  assert.match(await el('.preview').innerText(), /Build barrier/);
  assert.deepEqual(await savedGame(page), opening);
  for (const width of [320, 560, 660, 850, 1024, 1200]) {
    await page.setViewportSize({ width, height: width < 500 ? 640 : 390 });
    await el('#head .demo-link').click({ trial: true });
    assert.ok(await el('#head').evaluate((n) => n.scrollWidth <= n.clientWidth), 'watch header at ' + width);
  }
});
