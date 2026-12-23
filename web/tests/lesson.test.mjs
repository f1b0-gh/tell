import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { reviewWebExamples } from '../../vendor/astrok-testing/examples.mjs';
import { glenCases, lessonBundle, lessonForGuide, practiceCases } from '../src/lesson.mjs';

test('practice publishes the reviewed Rust and browser checks without leaking the verifier', async () => {
  const page = await readFile('dist/practice/index.html', 'utf8');
  assert.match(page, /Checked with Atka/);
  assert.match(page, /H3 is safer by 20 percentage points/);
  assert.match(page, /H3[\s\S]*?10%[\s\S]*?I2[\s\S]*?30%/);
  assert.match(page, /four orders/i);
  assert.match(page, /response\.rs#L17-L21/);
  assert.doesNotMatch(page, /atka-table|expect\/rust|preview\.mjs|trace\.zip|report\.json/);
  assert.match(page, /href="\/solo\/#example=valley-opening"/);
});

test('the published Markdown is the single source of the two reviewed checks', async () => {
  const article = await readFile('knowledge/practice.md', 'utf8');
  assert.equal(await readFile('dist/okf/practice.md', 'utf8'), article);
  const { status, rows } = await lessonForGuide(article);
  assert.equal(status, 'checked');
  assert.deepEqual(
    rows.map(({ input, expect }) => [input.approach, ...Object.values(expect)]),
    [
      ['H3', 10, 10, 0, 0],
      ['I2', 30, 30, 0, 0],
    ],
  );
  for (const change of [
    article.replace(/\| close\.i2 .*/, ''),
    article.replace('close.h3', 'close.i2'),
    article.replace('close.preview.web', 'external'),
    article.replace('10 | 10', '10 | 11'),
    article.replace('30 | 0 | 0', '30 | 1 | 0'),
  ])
    assert.throws(() => practiceCases(change));
  assert.deepEqual(await lessonForGuide(article.replace('10 | 10', '11 | 11')), { status: 'unverified' });
});

test('the supported starts and every council evidence state have reviewed coverage', async () => {
  const article = await readFile('knowledge/practice.md', 'utf8');
  const bundle = await lessonBundle(resolve('..'), article);
  const scene = bundle.documents['glen.md'];
  const catalog = JSON.parse(bundle.files['starts.json']);
  const rows = glenCases(scene, catalog);
  const council = rows.filter((row) => row.input.path === 'council');
  assert.deepEqual(new Set(rows.map((row) => row.input.start)), new Set(catalog.featured.map((item) => item.id)));
  assert.deepEqual(new Set(council.map((row) => row.expect.finding)), new Set([null, 'Alibi', 'Identification', 'Passage']));
  for (const row of council)
    assert.deepEqual(Object.keys(row.expect.verdicts).sort(), ['Charge', 'Clear', 'Inquire']);
  for (const edit of [
    scene.replace('glen.watch.web', 'other.web'),
    scene.replace('"start":"glen"', '"start":"ridge"'),
    scene.replace('arrow.missed', 'arrow.alibi'),
    scene.replace('"exercise": "last-order"', '"exercise": "unknown"'),
    scene.slice(0, scene.lastIndexOf('```atka')),
    scene.replace('"path":"play"', '"path":"exec"'),
    scene.slice(scene.indexOf('## Play through')),
  ]) assert.throws(() => glenCases(edit, catalog));
  const evidence = await lessonForGuide(article);
  assert.equal(evidence.watches, rows.length);
  assert.ok(evidence.rows.every(({ source }) => source === 'practice.md'));
  const guide = await readFile('dist/guide/index.html', 'utf8');
  assert.match(guide, /Kessel Glen · Checked with Atka/);
  assert.ok(guide.includes(evidence.spec));
  assert.ok(guide.includes(evidence.sha256));
  assert.equal(evidence.threshold, 2);
  assert.match(guide, /at 2 loss units/);
  assert.ok(guide.includes('/solo/#example=last-order'));
  assert.ok(guide.includes('/solo/#how-it-works'));
  assert.match(guide, /How Tell works/);
  const solo = await readFile('dist/solo/index.html', 'utf8');
  assert.ok(solo.includes('data-implementation="' + evidence.sha256 + '"'));
  assert.ok(solo.includes('data-spec="' + evidence.spec + '"'));
  assert.doesNotMatch(guide, /arrow\.alibi|arrow\.passage|konrad\+register|watch\.mjs|atka-table/);
});

test('a different implementation, driver or incomplete receipt cannot reuse the result', async () => {
  const bundle = await lessonBundle(resolve('..'), await readFile('knowledge/practice.md', 'utf8'));
  const read = async (name) => JSON.parse(await readFile('tests/lesson/' + name, 'utf8'));
  const lock = await read('lo-spec.lock.json');
  const receipt = await read('checked.json');
  const review = reviewWebExamples({ ...bundle, lock });
  assert.equal(receipt.profile, 'atka-native/1');
  assert.ok(review.current(receipt));
  assert.equal(review.current({ ...receipt, profile: 'lo-spec-native/1' }), false);
  assert.equal(review.current({ ...receipt, cases: receipt.cases.slice(1) }), false);
  for (const name of Object.keys(bundle.files)) {
    const files = { ...bundle.files, [name]: bundle.files[name] + ' ' };
    assert.equal(reviewWebExamples({ ...bundle, files, lock }).current(receipt), false);
  }
});
