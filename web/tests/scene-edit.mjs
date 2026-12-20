// Opt-in authoring check. Both compilers read a disposable copy of the scene.
// Neither a user's checkout nor its build directory is modified.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTable } from '../src/game/table.js';
import { lessonBundle } from '../src/lesson.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'tell-scene-'));
console.log('Temporary scene build', dir);
const target = join(dir, 'target');
const source = 'packs/glen/story.md';
const read = (file) => readFile(join(root, file), 'utf8');

async function project(scene, room) {
  await writeFile(join(dir, source), scene);
  const build = (...args) => execFileSync('cargo', [
    'build', '--locked', '--release', '--bin', 'table', '--target-dir', target, ...args,
  ], { cwd: dir, stdio: 'inherit' });
  build();
  build('--target', 'wasm32-wasip1');
  const wasm = await WebAssembly.compile(await readFile(join(target, 'wasm32-wasip1/release/table.wasm')));
  const request = { op: 'branch', room, at: 6 };
  const native = JSON.parse(execFileSync(join(target, 'release/table'), { input: JSON.stringify(request) }));
  assert.deepEqual(runTable(wasm, request), native);
  return native;
}

try {
  for (const path of ['Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', 'crates', 'packs', 'vendor/libara',
    'fixtures/replay', 'web/src', 'web/tests/lesson', 'web/astro.config.mjs', 'web/package.json',
    'web/package-lock.json', 'web/frontend.mjs', 'web/verify-lesson.mjs', 'lean/rust/Refinement.lean',
    'docs/evidence/rust-council-v5.txt']) {
    await cp(join(root, path), join(dir, path), { recursive: true, filter: (p) => basename(p) !== 'target' });
  }
  const scene = await read(source);
  const journal = JSON.parse(await read('fixtures/replay/v5.json'));
  const room = { mode: 'solo', pack: 'glen', previous: [], scores: [], journal };
  const article = await read('web/knowledge/practice.md');
  const inventory = async () => (await lessonBundle(dir, article)).files['implementation.json'];
  const original = await inventory();
  const day = await project(scene, room);
  const witness = day.public.story.find((n) => n.id === 'konrad');
  assert.deepEqual(witness.links[0], { relation: 'qualifies', target: 'charge' });
  const edited = await project(scene.replace('["qualifies","charge"]', '["challenges","charge"]'), room);
  witness.links[0].relation = 'challenges';
  assert.deepEqual(edited, day, 'only the authored relationship may change');
  assert.notEqual(await inventory(), original, 'an edited relationship must invalidate the receipt');
  const invalid = await project(scene.replace('["qualifies","charge"]', '["qualifies","register"]'), room);
  assert.deepEqual(invalid, { error: 'invalid story scene: unavailable link' });
  console.log('Both engines applied the same edit, preserved the journal and rejected a future link.');
} finally {
  await rm(dir, { recursive: true, force: true });
}
