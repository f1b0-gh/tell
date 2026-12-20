// Trusted lo-spec adapter. Only the case inputs cross the verifier boundary.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function native(request) {
  return JSON.parse(
    execFileSync(process.env.TELL_SPEC_ENGINE, {
      input: JSON.stringify(request),
      maxBuffer: 8 * 1024 * 1024,
    }),
  );
}

export async function savedGame(page) {
  return page.evaluate(async () => {
    const read = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await read(indexedDB.open('tell-solo:/'));
    try {
      const values = await read(db.transaction('games').objectStore('games').getAll());
      const games = values.filter((entry) => entry.room);
      if (games.length !== 1) throw Error('Expected one isolated practice game');
      return games[0].room;
    } finally {
      db.close();
    }
  });
}

export async function observe({ page, input }) {
  const { seed, approach } = input;
  assert.equal(seed, 4);
  assert.ok(['H3', 'I2'].includes(approach));
  const setup = { op: 'start', pack: 'valley', scenario: 'trail', mode: 'solo', seed };
  const { room, public: opening } = native(setup);
  assert.deepEqual([opening.at, opening.revision, opening.view.hour, opening.view.orders], [0, 0, 1, 4]);
  const cell = (label) => {
    const index = opening.cells.findIndex((c) => c.label === label);
    assert.ok(index >= 0);
    return index;
  };
  const target = cell('I3');
  const from = cell(approach);
  const matches = opening.actions.filter(
    ({ command: { Close } }) => Close && Close[0] === target && Close[1] === 0 && Close[2] === from,
  );
  assert.equal(matches.length, 1);
  assert.deepEqual(native({ op: 'view', room }).public, opening);

  const origin = process.env.TELL_SPEC_ORIGIN;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  await page.goto(origin + '/solo/#example=valley-opening');
  await page.locator('#head[data-step="0"]').waitFor();
  assert.deepEqual(await savedGame(page), room);
  const orders = page.locator('#head .pips .left');
  const before = await orders.count();
  assert.equal(before, opening.view.orders);
  await page.locator('#cell-' + target).click();
  await page.locator('[data-kind=Close]').click();
  assert.equal(await page.inputValue('#role'), '0');
  await page.selectOption('#stage', String(from));
  assert.ok((await page.locator('#stage option:checked').textContent()).startsWith(approach + ' · '));
  const text = await page.locator('.preview').innerText();
  const risk = text.match(/\b(\d+)% injury risk\b/);
  assert.ok(risk, 'Missing injury percentage');
  assert.equal(await page.getAttribute('#head', 'data-step'), '0');
  const saved = await savedGame(page);
  assert.deepEqual(saved, room);
  return {
    rust: matches[0].preview.injury,
    browser: Number(risk[1]),
    ordersSpent: before - (await orders.count()),
    journalEntries: saved.journal.entries.length,
  };
}
