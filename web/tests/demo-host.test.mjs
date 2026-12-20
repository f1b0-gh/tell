import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createFrontend } from '../frontend.mjs';
import recorded from '../src/game/grant-trace.json' with { type: 'json' };

async function host(t, experiment) {
  const app = await createFrontend(1, undefined, experiment);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => {
    app.closeAllConnections();
    app.close();
  });
  const origin = 'http://127.0.0.1:' + app.address().port;
  return (extra = {}, body) => fetch(origin + '/demo-run', {
    method: 'POST', headers: { origin, 'X-Tell-Experiment': 'investigator', ...extra }, body,
  });
}

test('the ordinary host has no experiment route', async (t) => {
  const run = await host(t);
  assert.equal((await run()).status, 404);
});

test('one isolated run at a time, no input, same origin and no internal errors exposed', async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  let calls = 0;
  let finish;
  const run = await host(t, (...args) => {
    calls++;
    assert.deepEqual(args, []);
    if (calls > 1) throw Error('private');
    resolve();
    return new Promise((done) => { finish = done; });
  });
  assert.equal((await run({ origin: 'https://other.invalid' })).status, 403);
  assert.equal((await run({ 'X-Tell-Experiment': 'other' })).status, 403);
  assert.equal((await run({}, '{"token":"other"}')).status, 400);
  assert.equal(calls, 0);
  const started = run();
  await promise;
  assert.equal((await run()).status, 409);
  finish(recorded);
  const response = await started;
  assert.deepEqual(await response.json(), recorded);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const failed = await run();
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /private/);
  assert.equal(calls, 2);
});
