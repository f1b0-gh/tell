import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBundle } from '@astrokjs/okf';
import { defaultDay, experiments, featured, firstWatchId, packs, scenarios, training } from '../src/game/display.js';
import { checkpoints, exercises, exerciseAt, demonstration, openingOrders, villageOutcome } from '../src/game/openings.js';
import councils from '../src/game/councils.json' with { type: 'json' };

test('opening links are unique, including experiments, and the default is a fresh featured day', () => {
  const all = [...featured, ...experiments];
  assert.deepEqual(training, all);
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length);
  assert.equal(all.filter(({ guide }) => guide === 'first-watch').length, 1);
  assert.ok(featured.some(({ id }) => id === firstWatchId));
  assert.ok(featured.some(({ inputs }) => inputs === defaultDay));
  assert.equal(defaultDay.seed, undefined);
  const openings = new Set();
  for (const { id, title, detail, inputs, orders } of all) {
    if (inputs.opening) {
      assert.ok(!openings.has(inputs.opening) && Number.isSafeInteger(inputs.seed) && orders?.length);
      openings.add(inputs.opening);
    } else assert.equal(orders, undefined);
    assert.match(id, /^[a-z][a-z0-9-]*$/);
    assert.ok(title && detail && Object.hasOwn(packs, inputs.pack) && Object.hasOwn(scenarios, inputs.scenario));
    assert.equal(inputs.mode, 'solo');
  }
  for (const { inputs } of featured) {
    assert.equal(inputs.pack, defaultDay.pack);
    assert.equal(inputs.scenario, defaultDay.scenario);
  }
});

test('a checkpoint only plays the published orders of the matching watch', () => {
  const all = [...training, ...checkpoints, ...exercises];
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length);
  assert.ok(checkpoints.length);
  for (const { id, inputs, orders } of checkpoints) {
    const parent = featured.find((item) => item.checkpoint?.id === id);
    assert.deepEqual(openingOrders({ ...inputs, orders: ['EndHour'] }), [...parent.orders, ...parent.checkpoint.orders]);
    assert.deepEqual(openingOrders(inputs), orders);
    for (const key of ['opening', 'pack', 'scenario', 'seed'])
      assert.equal(openingOrders({ ...inputs, [key]: null }), undefined);
  }
});

test('an exercise requires its published checkpoint and the same sequence of orders', () => {
  assert.ok(demonstration);
  assert.deepEqual(exercises.filter((item) => item.demonstrator), [demonstration]);
  for (const { id, inputs, orders, protect } of exercises) {
    const parent = checkpoints.find((item) => item.exercise?.id === id);
    const expected = [...parent.orders, ...parent.exercise.orders];
    assert.equal(inputs.seed, parent.exercise.seed ?? parent.inputs.seed);
    if (inputs.seed !== parent.inputs.seed)
      assert.equal(openingOrders({ ...inputs, seed: parent.inputs.seed }), undefined);
    assert.deepEqual(openingOrders({ ...inputs, orders: ['EndHour'] }), expected);
    for (const key of ['opening', 'pack', 'scenario', 'seed'])
      assert.equal(openingOrders({ ...inputs, [key]: null }), undefined);
    const game = {
      exercise: id, view: { council: {} }, cells: [{ label: protect }],
      at: orders.length, events: expected.map((command) => ({ command })),
    };
    assert.deepEqual(exerciseAt(game), { at: orders.length, protect: 0 });
    assert.equal(exerciseAt({ ...game, at: game.at - 1 }), undefined);
    assert.equal(exerciseAt({ ...game, exercise: parent.id }), undefined);
    assert.equal(exerciseAt({ ...game, cells: [] }), undefined);
    assert.equal(exerciseAt({ ...game, events: game.events.with(0, { command: 'EndHour' }) }), undefined);
  }
});

test('a stale sighting cannot identify which village fell, and a pending ballot reveals no outcome', () => {
  const { id, inputs, orders, protect } = demonstration;
  const game = {
    pack: inputs.pack, exercise: id, cells: [{ label: protect }],
    view: { council: {}, seen: [{ hour: 3, state: 'Clear' }] },
    at: orders.length, events: orders.map((command) => ({ command })),
  };
  assert.equal(villageOutcome(game), undefined);
  game.outcome = { council: {}, score: { settlements: 1 } };
  assert.equal(villageOutcome(game), 'The fate of Pine End is unknown.');
  game.outcome.score.settlements = 0;
  assert.equal(villageOutcome(game), 'Pine End survived.');
});

test('each public scene has labels for its parties and every citable source', async () => {
  const { documents } = await readBundle('../packs/' + defaultDay.pack);
  const scenes = documents.filter((doc) => doc.type === 'Scene');
  assert.ok(scenes.length);
  for (const { metadata, body } of scenes) {
    const graph = JSON.parse(body.split('```story-graph\n')[1].split('\n```')[0]);
    const [subject, ...witnesses] = metadata.actors;
    const labels = councils[subject];
    assert.ok(labels?.name && labels.accuser && labels.conflict);
    const evidence = graph.filter((rule) => rule.kind === 'evidence');
    assert.deepEqual(new Set(evidence.map((n) => n.id)), new Set(Object.keys(labels.sources)));
    assert.deepEqual(evidence.filter((rule) => rule.when === 'reported').map((n) => n.id), witnesses);
    assert.deepEqual(graph.filter((n) => n.kind === 'allegation').map((n) => n.id), [labels.claim]);
    assert.deepEqual(new Set(graph.filter((n) => n.kind === 'disclosure').map((n) => n.id)), new Set([labels.decision]));
  }
});
