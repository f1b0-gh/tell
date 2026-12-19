import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { loadSite } from '@astrokjs/okf/site';
import { review } from './src/publication.mjs';
import { assessProof, checkedAxioms, readInputs, snapshot } from './src/proof.mjs';

const root = resolve('..');
const file = 'src/verified.json';
const mode = process.argv[2];
if (!['--record', '--check'].includes(mode) || process.argv.length !== 3)
  throw Error('Use --check or --record');
const { bundle } = await loadSite({ strictLinks: true });
review(bundle);
const { metadata } = bundle.documents.find((d) => d.id === 'evidence');
const before = await readInputs(root);
const binding = await snapshot(metadata, before);
// Check the revision independently of the committed record on both paths.
for (const [path, content] of Object.entries(before)) {
  const pinned = execFileSync('git', ['show', binding.revision + ':' + path], {
    cwd: root,
    encoding: 'utf8',
  });
  if (pinned !== content) throw Error('Different from pinned revision: ' + path);
}
const output = execFileSync('tools/verify_rust.sh', [], {
  cwd: root,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
const axioms = checkedAxioms(output);
const after = await readInputs(root);
if (!isDeepStrictEqual(before, after)) throw Error('Proof inputs changed during verification');
const actual = { command: 'tools/verify_rust.sh', exitCode: 0, binding, axioms };
if (mode === '--record') await writeFile(file, JSON.stringify(actual, null, 2) + '\n');
const receipt = JSON.parse(await readFile(file, 'utf8'));
await assessProof(metadata, after, receipt);
if (!isDeepStrictEqual(receipt, actual)) throw Error('Recorded result differs from the verification run');
console.log(axioms);
console.log('Rust translation and Lean verification match the recorded evidence at', binding.revision);
