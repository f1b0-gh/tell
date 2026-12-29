import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual, promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { reviewWebExamples } from '@astrokjs/testing/examples';
import { lessonBundle, lessonDir } from './src/lesson.mjs';
import { createFrontend } from './frontend.mjs';
import { observe } from './tests/lesson/preview.mjs';
import { observe as watch } from './tests/lesson/watch.mjs';

const drivers = new Map([['close.preview.web', observe], ['glen.watch.web', watch]]);

const mode = process.argv[2];
if (!['--baseline', '--record', '--check', '--test'].includes(mode) || process.argv.length !== 3)
  throw Error('Expected --baseline, --record, --check or --test');
const root = resolve('..');
process.env.TELL_ROOT = root;
const cli = process.env.ATKA_PROMISE || 'atka-promise';
const browserPath = process.env.CHROME || process.env.CHROME_PATH || '/usr/bin/google-chrome';
const run = promisify(execFile);
const spec = join(root, lessonDir);
const lockPath = join(spec, 'atka.lock.json');
const recordPath = join(spec, 'checked.json');
const read = async (path) => JSON.parse(await readFile(path, 'utf8'));
const snapshot = async () => lessonBundle(root, await readFile('knowledge/practice.md', 'utf8'));
const pretty = (value) => JSON.stringify(value, null, 2) + '\n';
const buildSite = () => run('npm', ['run', 'build'], { maxBuffer: 8 * 1024 * 1024 });

async function promiseResult(args) {
  const { stdout } = await run(cli, ['--json', ...args], { maxBuffer: 8 * 1024 * 1024 });
  const reply = JSON.parse(stdout);
  assert.equal(reply.format, 'atka-cli/1', 'Unexpected Promise CLI profile');
  assert.equal(reply.status, 'ok');
  assert.equal(reply.code, 'ok');
  return reply.result;
}

async function portable({ cases, files }) {
  // Repeat the same reviewed adapter in ordinary Tell CI. This cannot issue a receipt.
  const browser = await chromium.launch({ executablePath: browserPath });
  try {
    for (const row of cases) {
      const page = await browser.newPage({ serviceWorkers: 'block' });
      try {
        const result = await drivers.get(row.binding)({ page, input: row.input }, files);
        assert.deepEqual(result, row.expect, row.id);
        console.log(row.id, 'passed');
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

async function native(bundle, directory, review) {
  const evidence = join(root, 'local', 'atka');
  await mkdir(evidence, { recursive: true, mode: 0o700 });
  const output = await mkdtemp(join(evidence, 'practice-'));
  console.log('Private Atka evidence', output);
  const args = [
    'verify',
    directory,
    '--target',
    'web',
    '--evidence',
    output,
    '--node',
    process.execPath,
    '--browser',
    browserPath,
  ];
  const result = await promiseResult(args);
  const runs = (await readdir(output)).filter((name) => name.startsWith('run-'));
  assert.equal(runs.length, 1, 'Expected one native verification run');
  const report = await read(join(output, runs[0], 'report.json'));
  assert.ok(isDeepStrictEqual(report, result), 'Stored evidence differs from the CLI result');
  const receipt = review.accept(report);
  console.log(receipt.cases.length, 'Atka cases passed');
  assert.deepEqual(await snapshot(), bundle, 'Inputs changed during verification');
  if (mode === '--record') {
    await writeFile(recordPath, pretty(receipt));
    await buildSite();
    for (const page of ['practice', 'guide'])
      assert.match(await readFile('dist/' + page + '/index.html', 'utf8'), /Checked with Atka/);
  }
  assert.deepEqual(await read(recordPath), receipt, 'Recorded lesson needs review');
}

async function verify(directory) {
  const bundle = await snapshot();
  const { location } = JSON.parse(bundle.files['implementation.json']);
  for (const [name, content] of Object.entries({ ...bundle.documents, ...bundle.files }))
    await writeFile(join(directory, name), content);
  await writeFile(join(directory, 'bindings.json'), pretty(bundle.declarations));
  const stagedLock = join(directory, 'atka.lock.json');
  if (mode === '--baseline') {
    const result = await promiseResult(['baseline', directory]);
    assert.equal(result.baseline, stagedLock);
    assert.equal(result.target_cases, bundle.cases.length);
    const lock = await read(stagedLock);
    reviewWebExamples({ ...bundle, lock });
    await writeFile(lockPath, pretty(lock));
    console.log('Review the baseline changes before recording evidence.');
    return;
  }
  const lock = await read(lockPath);
  const review = reviewWebExamples({ ...bundle, lock });
  await writeFile(stagedLock, pretty(lock));
  if (mode === '--record') {
    const pinned = await run('git', ['show', location.revision + ':' + location.path], { cwd: root });
    assert.equal(pinned.stdout, await readFile(join(root, location.path), 'utf8'), 'Review the Rust link');
  }

  if (mode !== '--test') await buildSite();
  const build = await run(
    'cargo',
    ['build', '--locked', '--release', '--bin', 'table', '--message-format=json-render-diagnostics'],
    { cwd: root, maxBuffer: 8 * 1024 * 1024 },
  );
  process.env.TELL_SPEC_ENGINE = build.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .find((record) => record.target?.name === 'table' && record.executable).executable;
  const server = await createFrontend(1);
  try {
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
    process.env.TELL_SPEC_ORIGIN = 'http://127.0.0.1:' + server.address().port;
    if (mode === '--test') {
      await portable(bundle);
      assert.ok(review.current(await read(recordPath)), 'Stale Atka receipt');
    } else await native(bundle, directory, review);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

const directory = await mkdtemp(join(tmpdir(), 'tell-lesson-'));
console.log('Temporary lesson bundle', directory);
try {
  await verify(directory);
} finally {
  await rm(directory, { recursive: true, force: true });
}
