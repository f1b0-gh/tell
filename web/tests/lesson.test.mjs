import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { reviewWebExamples } from '@astrokjs/testing/examples';
import { lessonBundle, lessonForGuide, practiceCases } from '../src/lesson.mjs';

test('practice publishes the reviewed Rust and browser checks without leaking the verifier', async () => {
  const page = await readFile('dist/practice/index.html', 'utf8');
  assert.match(page, /Checked with lo-spec/);
  assert.match(page, /H3 is safer by 20 percentage points/);
  assert.match(page, /H3[\s\S]*?10%[\s\S]*?I2[\s\S]*?30%/);
  assert.match(page, /four orders/i);
  assert.match(page, /response\.rs#L17-L21/);
  assert.doesNotMatch(page, /lo-spec-table|expect\/rust|preview\.mjs|trace\.zip|report\.json/);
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

test('a different implementation, driver or incomplete receipt cannot reuse the result', async () => {
  const bundle = await lessonBundle(resolve('..'), await readFile('knowledge/practice.md', 'utf8'));
  const read = async (name) => JSON.parse(await readFile('tests/lesson/' + name, 'utf8'));
  const lock = await read('lo-spec.lock.json');
  const receipt = await read('checked.json');
  const review = reviewWebExamples({ ...bundle, lock });
  assert.ok(review.current(receipt));
  assert.equal(review.current({ ...receipt, cases: receipt.cases.slice(1) }), false);
  for (const name of ['implementation.json', 'preview.mjs']) {
    const files = { ...bundle.files, [name]: bundle.files[name] + ' ' };
    assert.equal(reviewWebExamples({ ...bundle, files, lock }).current(receipt), false);
  }
});
