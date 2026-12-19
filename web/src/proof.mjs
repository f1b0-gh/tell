import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { locateRustFunction } from '@astrokjs/syntax';
import { evidenceFor } from '@astrokjs/okf/browser';
import { currentRules } from './publication.mjs';

// Reviewed inputs only. No path, command or parser is chosen by article metadata.
const rust = 'crates/mechanics/src/response.rs';
const translation = 'lean/rust/TellMechanics.lean';
const refinement = 'lean/rust/Refinement.lean';
const theorem = 'Tell.Rust.percent_hit';
const name = 'tell_mechanics::response::percent_hit';
const inputs = [
  'Cargo.lock',
  'Cargo.toml',
  'rust-toolchain.toml',
  'crates/core/Cargo.toml',
  'crates/mechanics/Cargo.toml',
  ...['dice', 'journal', 'lib'].map((n) => 'crates/core/src/' + n + '.rs'),
  ...['briefing', 'council', 'evidence', 'lib', 'opponent', 'propagation', 'response', 'spot'].map(
    (n) => 'crates/mechanics/src/' + n + '.rs',
  ),
  'lean/lean-toolchain',
  'lean/lakefile.toml',
  'lean/lake-manifest.json',
  ...['Depth', 'Operations', 'Public', 'Step', 'Trail'].map((n) => 'lean/Tell/' + n + '.lean'),
  'lean/rust/lakefile.lean',
  'lean/rust/lake-manifest.json',
  'lean/rust/toolchain.sha256',
  'lean/rust/TellCore.lean',
  translation,
  refinement,
  'lean/rust/Check.lean',
  'tools/translate.sh',
  'tools/verify_rust.sh',
];

export async function readInputs(root) {
  return Object.fromEntries(
    await Promise.all(inputs.map(async (path) => [path, await readFile(resolve(root, path), 'utf8')])),
  );
}

function uniqueLine(text, pattern) {
  const matches = text.split('\n').flatMap((line, index) => (pattern.test(line) ? [index + 1] : []));
  if (matches.length !== 1) throw Error('Missing or ambiguous proof binding');
  return matches[0];
}

// These source anchors help a reader navigate the pinned check. Only the external
// verifier can establish agreement between the translation, theorem and Rust.
export async function snapshot(metadata, files) {
  const revision = metadata.source_revision;
  const proof = evidenceFor(metadata.evidence, currentRules).find((item) => item.kind === 'proof');
  if (
    !proof ||
    proof.sourceId !== refinement ||
    proof.stale ||
    proof.tool !== 'Lean' ||
    files['lean/lean-toolchain'].trim() !== 'leanprover/lean4:v' + proof.toolVersion
  )
    throw Error('Proof metadata does not match the reviewed check');
  const resolved = await locateRustFunction(
    [{ path: rust, module: 'tell_mechanics::response', source: files[rust] }],
    { revision, symbol: name },
  );
  if (resolved.status !== 'located') throw Error('Rust source is ' + resolved.reason);
  const { startLine, endLine, digest } = resolved.location;
  const generated = files[translation];
  const def = uniqueLine(generated, /^def response\.percent_hit /);
  const lines = generated.split('\n');
  if (
    lines[def - 4] !== '/-- [' + name + ']:' ||
    lines[def - 3] !== "    Source: '" + rust + "', lines " + startLine + ':0-' + endLine + ':1'
  )
    throw Error('Aeneas source range changed');
  const lean = files[refinement];
  const statement = uniqueLine(lean, /^theorem percent_hit /);
  if (!lean.split('\n')[statement].trimStart().startsWith('response.percent_hit '))
    throw Error('Lean statement changed');
  const check = uniqueLine(files['lean/rust/Check.lean'], /^#print axioms Tell\.Rust\.percent_hit$/);
  const hash = createHash('sha256');
  hash.update(JSON.stringify([revision, proof]));
  for (const path of inputs) hash.update(JSON.stringify([path, files[path]]));
  return {
    revision,
    inputsSha256: hash.digest('hex'),
    tool: proof.tool,
    toolVersion: proof.toolVersion,
    rust: { path: rust, symbol: name, startLine, endLine, digest },
    translation: { path: translation, symbol: 'response.percent_hit', startLine: def },
    theorem: { path: refinement, symbol: theorem, startLine: statement },
    check: { path: 'lean/rust/Check.lean', symbol: '#print axioms', startLine: check },
  };
}

export function checkedAxioms(output) {
  const expected = "'" + theorem + "' depends on axioms: [propext, Classical.choice, Quot.sound]";
  const lines = output.split('\n').filter((line) => line.startsWith("'" + theorem + "' "));
  if (lines.length !== 1 || lines[0] !== expected || output.includes('sorryAx'))
    throw Error('Unexpected Lean axiom report');
  return lines[0];
}

export async function assessProof(metadata, files, receipt) {
  const binding = await snapshot(metadata, files);
  if (
    !isDeepStrictEqual(receipt?.binding, binding) ||
    receipt?.command !== 'tools/verify_rust.sh' ||
    receipt.exitCode !== 0 ||
    typeof receipt.axioms !== 'string' ||
    checkedAxioms(receipt.axioms) !== receipt.axioms
  )
    throw Error('Proof record needs review');
  return binding;
}

export async function publishedProof(metadata) {
  try {
    const files = await readInputs(process.env.TELL_ROOT || resolve('..'));
    const receipt = JSON.parse(await readFile('src/verified.json', 'utf8'));
    return { checked: true, binding: await assessProof(metadata, files, receipt), axioms: receipt.axioms };
  } catch {
    // Keep the historical citation readable. CI rejects stale records.
    return { checked: false };
  }
}
