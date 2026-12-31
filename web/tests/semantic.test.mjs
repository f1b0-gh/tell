import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runTable } from '../src/game/table.js';
import { compareEndings } from '../src/game/comparison.js';

const table = await WebAssembly.compile(await readFile('dist/table.wasm'));
async function ending(name) {
  const { entries } = JSON.parse(await readFile('../fixtures/replay/' + name + '.json'));
  let state = runTable(table, { op: 'start', pack: 'glen', mode: 'solo', scenario: 'trail', seed: 6 });
  for (const { command } of entries)
    state = runTable(table, { op: 'order', room: state.room, command });
  assert.equal(state.public.view.phase, 'Revealed');
  return state.public;
}
const original = await ending('v5');
const missed = await ending('v5-missed');
const load = async () => WebAssembly.compile(await readFile('dist/semantic.wasm'));

test('the comparison engine needs only the public table stream capabilities', async () => {
  assert.deepEqual(
    WebAssembly.Module.imports(await load()),
    ['environ_get', 'environ_sizes_get', 'fd_read', 'fd_write', 'proc_exit'].map((name) => ({
      module: 'wasi_snapshot_preview1',
      name,
      kind: 'function',
    })),
  );
});

test('completed solo replays compare the disclosed register in both directions', async () => {
  const result = await compareEndings(original, missed, load);
  assert.equal(result.revision, 7);
  assert.deepEqual(result.removed.map((n) => n.id), ['register']);
  assert.deepEqual(result.changed, []);
  assert.match(result.removed[0].text, /signed tally/);
  assert.ok(result.removed[0].links.some((l) => l.relation === 'corroborates' && l.target === 'elsi'));
  assert.doesNotMatch(JSON.stringify(result), /decision-7|revealed_by|same_case_as/);
  const reversed = await compareEndings(missed, original, load);
  assert.deepEqual(reversed.added, result.removed);
});

test('a change in corroboration alone changes the account even with identical words', async () => {
  const branch = structuredClone(original);
  branch.events[6].command = 'EndHour';
  const register = branch.story.find((n) => n.id === 'register');
  register.links.find((l) => l.relation === 'corroborates').target = 'konrad';
  const delta = await compareEndings(original, branch, load);
  assert.deepEqual(delta.removed, []);
  assert.deepEqual(delta.added, []);
  assert.equal(delta.changed.length, 1);
  const [{ before, after }] = delta.changed;
  assert.equal(before.id, 'register');
  assert.equal(before.text, after.text);
  assert.equal(before.links.at(-1).target, 'elsi');
  assert.equal(after.links.at(-1).target, 'konrad');
});

test('changed wording stays attached to its source and unrelated records stay private', async () => {
  const branch = structuredClone(original);
  branch.events[6].command = 'EndHour';
  const register = branch.story.find((n) => n.id === 'register');
  register.text = 'The witness corrected the date.';
  register.private = 'private note';
  register.links[1].internal = 'private link';
  branch.story.push({ ...register, id: 'outside', text: 'private incident' });
  const result = await compareEndings(original, branch, load);
  assert.equal(result.changed.length, 1);
  assert.match(result.changed[0].before.text, /signed tally/);
  assert.equal(result.changed[0].after.text, register.text);
  assert.doesNotMatch(JSON.stringify(result), /private/);
});

test('no comparison or engine access on a rewind, sealed day, room or different case', async () => {
  let loads = 0;
  const fail = async () => { loads++; throw Error('unexpected load'); };
  for (const change of [
    { at: 6 }, { mode: 'room' }, { rulesVersion: 4 },
    { view: { ...original.view, phase: 'Playing' } },
    { outcome: { ...original.outcome, sealed: true } },
    { view: { ...original.view, council: { ...original.view.council, case: 2 } } },
  ]) {
    const other = { ...original, ...change };
    assert.equal(await compareEndings(other, missed, fail), undefined);
    assert.equal(await compareEndings(missed, other, fail), undefined);
  }
  assert.equal(await compareEndings(original, original, fail), undefined);
  assert.equal(loads, 0);
});

test('unavailable engine or undisclosed targets preserve verdicts without partial evidence', async () => {
  const unavailable = async () => { throw Error('offline'); };
  const broken = structuredClone(original);
  broken.story.find((n) => n.id === 'register').links.at(-1).target = 'absent';
  const future = structuredClone(original);
  future.story.find((n) => n.id === 'register').revision = future.revision + 1;
  for (const [game, engine] of [[original, unavailable], [broken, load], [future, load]]) {
    const result = await compareEndings(game, missed, engine);
    assert.equal(result.original.warranted, true);
    assert.equal(result.branch.warranted, false);
    assert.equal(result.evidenceUnavailable, true);
    assert.doesNotMatch(JSON.stringify(result), /signed tally|absent/);
  }
});
