import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { reviewWebExamples } from '@astrokjs/testing/examples';
import { locateRustFunction } from '@astrokjs/syntax';

export const lessonDir = 'web/tests/lesson';
const revision = '063811a0692d3b693bd67eb49bcf409a96a9414c';
const rust = 'crates/mechanics/src/response.rs';
const binding = 'close.preview.web';

// This is the reviewed Valley profile. Markdown cannot name an
// adapter, URL, program or source path outside these two public examples.
export function practiceCases(source) {
  const lines = source.split(/\r?\n/);
  const marker = lines.indexOf('```atka-table');
  const valid =
    marker > 0 &&
    marker === lines.lastIndexOf('```atka-table') &&
    lines[marker - 2] === '## Check your answer' &&
    lines[marker + 1] ===
      '{"operation":"close.preview","category":"success","targets":{"web":"close.preview.web"}}' &&
    lines[marker + 2] === '```' &&
    lines[marker + 4] ===
      '| id | input/seed | input/approach | expect/rust | expect/browser | expect/ordersSpent | expect/journalEntries |' &&
    lines[marker + 5] === '| --- | --- | --- | --- | --- | --- | --- |' &&
    lines.slice(marker + 8).every((line) => !line.trim());
  if (!valid) throw Error('Review the practice example table');
  return ['H3', 'I2'].map((approach, i) => {
    const n = marker + 6 + i;
    const match = lines[n]?.match(
      /^\| (close\.[hi][23]) \| 4 \| "([HI][23])" \| (\d{1,3}) \| (\d{1,3}) \| 0 \| 0 \|$/,
    );
    if (
      !match ||
      match[1] !== 'close.' + approach.toLowerCase() ||
      match[2] !== approach ||
      +match[3] > 100 ||
      match[3] !== match[4]
    )
      throw Error('Review approach ' + approach);
    return {
      id: match[1],
      source: 'practice.md',
      line: n + 1,
      binding,
      input: { seed: 4, approach },
      expect: { rust: +match[3], browser: +match[4], ordersSpent: 0, journalEntries: 0 },
    };
  });
}

// Only the typed local driver is allowed. Check the source lines against the
// native baseline before invoking anything, including in portable CI.
export function glenCases(source, catalog) {
  const cases = [];
  const starts = new Map(catalog.featured.map((item) => [item.id, item]));
  const seen = new Set();
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== '```atka') continue;
    const end = lines.indexOf('```', i + 1);
    if (end < 0) throw Error('Missing end of scenario');
    const { id, targets } = JSON.parse(lines.slice(i + 1, end).join('\n'));
    const { binding, input, expect } = targets.web;
    if (Object.keys(targets).length !== 1 || binding !== 'glen.watch.web' || seen.has(id) ||
        !starts.has(input.start) || !Number.isSafeInteger(input.seed) || input.seed < 0 ||
        !['learn', 'play', 'council', 'exercise'].includes(input.path) || !expect ||
        (input.path === 'exercise' && (!input.exercise ||
          input.exercise !== starts.get(input.start)?.checkpoint?.exercise?.id)))
      throw Error('Review Glen case ' + id);
    cases.push({ id, source: 'glen.md', line: i + 1, binding, input, expect });
    seen.add(id);
    i = end;
  }
  for (const [id, start] of starts) {
    if (!cases.some((row) => row.input.start === id && row.input.path !== 'exercise')) throw Error('Uncovered start ' + id);
    if (start.checkpoint?.exercise && !cases.some((row) => row.input.start === id && row.input.path === 'exercise'))
      throw Error('Uncovered exercise ' + id);
  }
  return cases;
}

// Include added and removed modules as well as edited files. Keep receipts,
// credentials and other workspaces outside the inventory. Pin the exact checker used.
async function implementation(root) {
  const paths = [
    'Cargo.toml',
    'Cargo.lock',
    'rust-toolchain.toml',
    'packs/valley/rules.json',
    'packs/glen/rules.json',
    'packs/glen/story.md',
    'packs/glen/information.json',
    'fixtures/replay/v5.json',
    'fixtures/replay/v5-missed.json',
    'lean/rust/Refinement.lean',
    'docs/evidence/rust-council-v5.txt',
    'web/astro.config.mjs',
    'web/package.json',
    'web/package-lock.json',
    'web/frontend.mjs',
    'web/verify-lesson.mjs',
    'web/src/manual.mjs',
    'web/src/publication.mjs',
    'web/src/offline.mjs',
    'web/src/lesson.mjs',
    'web/src/pages/index.astro',
    'web/src/pages/offline.astro',
    'web/src/pages/solo.astro',
    'web/src/pages/[...slug].astro',
  ];
  for (const dir of ['crates/core', 'crates/host', 'crates/mechanics', 'crates/sim', 'vendor/libara']) {
    paths.push(dir + '/Cargo.toml');
    const build = (await readdir(join(root, dir))).includes('build.rs');
    if (build) paths.push(dir + '/build.rs');
  }
  for (const dir of [
    'crates/core/src',
    'crates/host/src',
    'crates/mechanics/src',
    'crates/sim/src',
    'vendor/libara/src',
    'web/src/game',
    'web/src/layouts',
    'web/src/styles',
  ]) {
    const files = await readdir(join(root, dir), { recursive: true, withFileTypes: true });
    for (const file of files) {
      if (file.isSymbolicLink()) throw Error('Unexpected symlink in ' + dir);
      // Older Node test runners expose the containing directory as Dirent.path.
      if (file.isFile()) {
        const path = join(file.parentPath ?? file.path, file.name);
        paths.push(relative(root, path).replaceAll('\\', '/'));
      }
    }
  }
  const hash = createHash('sha256');
  const checker = '@astrokjs/testing/examples';
  const entry = await readFile(new URL(import.meta.resolve(checker)));
  hash.update(JSON.stringify([checker, createHash('sha256').update(entry).digest('hex')]));
  let location;
  for (const path of paths.sort()) {
    const bytes = await readFile(join(root, path));
    hash.update(JSON.stringify([path, createHash('sha256').update(bytes).digest('hex')]));
    if (path === rust) {
      const match = await locateRustFunction(
        [{ path, module: 'tell_mechanics::response', source: bytes.toString('utf8') }],
        { revision, symbol: 'tell_mechanics::response::risk' },
      );
      if (match.status !== 'located') throw Error('Stale Rust risk calculation');
      location = match.location;
    }
  }
  if (!location) throw Error('Missing risk implementation');
  return { sha256: hash.digest('hex'), location };
}

export async function lessonBundle(root, article) {
  const read = (file) => readFile(join(root, lessonDir, file), 'utf8');
  const game = (file) => readFile(join(root, 'web/src/game', file), 'utf8');
  const glen = await read('glen.md');
  const documents = { 'index.md': await read('index.md'), 'practice.md': article, 'glen.md': glen };
  const files = {
    'preview.mjs': await read('preview.mjs'),
    'watch.mjs': await read('watch.mjs'),
    'table.mjs': await game('table.js'),
    'starts.json': await game('starts.json'),
    'councils.json': await game('councils.json'),
    'implementation.json': JSON.stringify(await implementation(root)),
  };
  const declarations = JSON.parse(await read('bindings.json'));
  const cases = [...practiceCases(article), ...glenCases(glen, JSON.parse(files['starts.json']))];
  return { documents, declarations, files, cases };
}

export async function lessonForGuide(article) {
  try {
    const root = resolve(process.env.TELL_ROOT || '..');
    const read = async (file) => JSON.parse(await readFile(join(root, lessonDir, file), 'utf8'));
    const bundle = await lessonBundle(root, article);
    const lock = await read('atka.lock.json');
    const review = reviewWebExamples({ ...bundle, lock });
    const receipt = await read('checked.json');
    if (!review.current(receipt)) return { status: 'stale' };
    const { location, sha256 } = JSON.parse(bundle.files['implementation.json']);
    const rows = bundle.cases.filter((row) => row.source === 'practice.md');
    // Keep alternative findings and verdicts out of the public guide.
    const [loss, scale] = bundle.cases.find((row) => row.input.recommendation).expect.example.threshold;
    return { status: 'checked', threshold: loss / scale, rows, watches: bundle.cases.length - rows.length, location, sha256, spec: receipt.spec };
  } catch {
    // A partial archive or an edit can still publish the ordinary practice lesson.
    return { status: 'unverified' };
  }
}
