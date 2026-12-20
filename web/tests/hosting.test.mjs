import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, rm, writeFile, readFile, symlink } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createFrontend } from '../frontend.mjs';

const exec = promisify(execFile);
const scriptPolicy = (response) =>
  response.headers
    .get('content-security-policy')
    .split(';')
    .map((x) => x.trim())
    .find((s) => s.startsWith('script-src '));

test('Node and Rust expose the same prefixed deployment, bytes and script permissions', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'tell-hosts-'));
  console.log('Temporary packed consumer', dir);
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const name of ['src', 'knowledge', 'package.json', 'astro.config.mjs'])
    await cp(name, join(dir, name), { recursive: true });
  await symlink(resolve('node_modules'), join(dir, 'node_modules'), 'dir');
  const close = join(dir, 'knowledge/actions/close.md');
  const practice = join(dir, 'knowledge/practice.md');
  await writeFile(practice, (await readFile(practice, 'utf8')).replace('the first hour', 'the opening hour'));
  const record = join(dir, 'src/verified.json');
  const evidence = JSON.parse(await readFile(record, 'utf8'));
  evidence.binding.inputsSha256 = '0'.repeat(64);
  await writeFile(record, JSON.stringify(evidence));
  const sentence = 'Compare the approach at the stream.';
  await writeFile(
    close,
    (await readFile(close, 'utf8')).replace(
      'Compare the injury previews',
      sentence + ' Compare the injury previews',
    ),
  );
  await exec(
    process.execPath,
    [resolve('node_modules/astro/bin/astro.mjs'), 'build', '--base', '/training/'],
    { cwd: dir, env: { ...process.env, TELL_ROOT: resolve('..') } },
  );
  const dist = join(dir, 'dist');
  const historical = await readFile(join(dist, 'evidence/index.html'), 'utf8');
  const edited = await readFile(join(dist, 'practice/index.html'), 'utf8');
  const guide = await readFile(join(dist, 'guide/index.html'), 'utf8');
  assert.doesNotMatch(guide, /Checked with lo-spec/);
  assert.match(guide, /checks for this build are unverified/);
  assert.match(edited, /the opening hour/);
  assert.match(edited, /These examples need verification/);
  assert.doesNotMatch(edited, /Checked with lo-spec|lo-spec-table|expect\/rust/);
  assert.match(historical, /Verification needs review/);
  assert.doesNotMatch(historical, /Checked by Lean|Direct proof|Rust implementation/);
  assert.match(historical, /lean\/rust\/Refinement\.lean/);
  const manifest = JSON.parse(await readFile(join(dist, 'astrok-deployment.json'), 'utf8'));
  assert.equal(manifest.base, '/training/');
  await writeFile(join(dist, 'unlisted.html'), 'private');
  const app = await createFrontend(1, dist);
  assert.equal(app.basePath, manifest.base);
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const node = 'http://127.0.0.1:' + app.address().port;
  const { stdout } = await exec(
    'cargo',
    ['build', '--locked', '--release', '--example', 'static_manifest', '--message-format=json'],
    { cwd: '..' },
  );
  const bin = stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
    .find((record) => record.target?.name === 'static_manifest' && record.executable)?.executable;
  assert.ok(bin);
  const fixture = spawn(bin, [dist], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(async () => {
    if (fixture.exitCode === null && fixture.signalCode === null) {
      fixture.kill();
      await once(fixture, 'exit');
    }
  });
  const rust = String(
    (
      await Promise.race([
        once(fixture.stdout, 'data'),
        once(fixture, 'exit').then(() => {
          throw Error('Rust host exited');
        }),
      ])
    )[0],
  ).trim();
  assert.match(rust, /^http:\/\/127\.0\.0\.1:\d+$/);
  for (const { path, routes, mime, scripts, bytes } of manifest.files) {
    const original = await readFile(join(dist, path));
    assert.equal(original.length, bytes);
    for (const url of routes) {
      for (const origin of [node, rust]) {
        const reply = await fetch(origin + url, { redirect: 'error' });
        assert.equal(reply.status, 200, url);
        assert.equal(reply.headers.get('content-type').split(';')[0], mime);
        assert.equal(
          scriptPolicy(reply),
          [
            "script-src 'self'",
            ...(/^_astro\/solo\.worker-[\w-]+\.js$/.test(path) ? ["'wasm-unsafe-eval'"] : []),
            ...scripts.map((s) => "'" + s + "'"),
          ].join(' '),
        );
        assert.deepEqual(Buffer.from(await reply.arrayBuffer()), original, url);
      }
    }
  }
  for (const origin of [node, rust]) {
    for (const path of [
      '/guide/',
      '/api',
      '/training/api',
      '/training/unlisted.html',
      '/training/astrok-deployment.json',
      '/training/.env',
      '/training/%2e%2e%2fprivate',
    ])
      assert.equal((await fetch(origin + path)).status, 404, path);
    for (const path of [
      '/training/',
      '/training/actions/close/',
      '/training/okf/actions/close.md',
      '/training/okf/search.json',
    ]) {
      const text = await (await fetch(origin + path)).text();
      assert.ok(text.includes(sentence), path);
    }
    const page = await (await fetch(origin + '/training/actions/close/')).text();
    assert.match(page, /href="\/training\/practice\/"/);
    assert.doesNotMatch(page, /Examine a handled case/);
  }
});
