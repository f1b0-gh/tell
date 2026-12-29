import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadSite } from '@astrokjs/okf/site';
import { review } from '../src/publication.mjs';
import { assessProof, checkedAxioms, readInputs } from '../src/proof.mjs';

const { bundle } = await loadSite({ strictLinks: true });
const article = bundle.documents.find((d) => d.id === 'evidence');
const { metadata } = article;
const receipt = JSON.parse(await readFile('src/verified.json', 'utf8'));
const files = await readInputs('..');

test('the evidence page leads with the three council verdicts and separates support from guilt', async () => {
  const html = await readFile('dist/evidence/index.html', 'utf8');
  const heading = html.indexOf('What can the council justify?');
  assert.ok(heading >= 0 && heading < html.indexOf('A response succeeds'));
  assert.match(html, /cannot establish who set the fire/);
  assert.match(html, /Rules v4 and v5/);
  const base = 'https://github.com/f1b0-gh/tell/blob/8e6c15360d3246f4a8f3f1330bb0bfe3fdd6ecda/';
  const report = await readFile('../docs/evidence/rust-council-v5.txt', 'utf8');
  for (const [path, range, symbol] of [
    ['crates/mechanics/src/council.rs', '20-L34', 'pub fn warranted('],
    ['lean/rust/TellMechanics.lean', '108-L152', 'def council.warranted'],
    ['lean/rust/Refinement.lean', '118-L123', 'theorem charge_supported'],
    ['lean/rust/Refinement.lean', '125-L130', 'theorem clearance_supported'],
    ['lean/rust/Refinement.lean', '132-L137', 'theorem hearing_supported'],
    ['docs/evidence/rust-council-v5.txt', '14-L16', 'Tell.Rust.clearance_supported'],
  ]) {
    assert.ok(html.includes(base + path + '#L' + range), path);
    const [start, end] = range.split('-L').map(Number);
    const lines = (files[path] ?? report).split('\n').slice(start - 1, end);
    assert.ok(lines.some((line) => line.includes(symbol)), symbol);
  }
});

test('the guide binds the reviewed claim to exact Rust, generated Lean and theorem ranges', async () => {
  review(bundle);
  const proof = await assessProof(metadata, files, receipt);
  const html = await readFile('dist/evidence/index.html', 'utf8');
  assert.match(html, /Checked by Lean 4\.36\.0/);
  assert.ok(html.includes(proof.inputsSha256));
  for (const anchor of [proof.rust, proof.translation, proof.theorem, proof.check]) {
    const link =
      'https://github.com/f1b0-gh/tell/blob/' +
      proof.revision +
      '/' +
      anchor.path +
      '#L' +
      anchor.startLine +
      (anchor.endLine ? '-L' + anchor.endLine : '');
    assert.ok(html.includes(link), link);
  }
  assert.doesNotMatch(html, /Verification needs review|fn percent_hit\(/);
});

test('edits, incorrect bindings and missing or failed proof checks cannot retain checked status', async () => {
  const changed = structuredClone(metadata);
  changed.evidence[0].claim = 'All policies always succeed';
  await assert.rejects(assessProof(changed, files, receipt), /needs review/);
  changed.evidence[0].trace = 'arbitrary';
  assert.throws(
    () =>
      review({
        ...bundle,
        documents: bundle.documents.map((d) => (d === article ? { ...d, metadata: changed } : d)),
      }),
    /proof binding/,
  );
  await assert.rejects(
    assessProof({ ...metadata, source_revision: 'b'.repeat(40) }, files, receipt),
    /needs review/,
  );
  for (const [path, from, to] of [
    ['crates/mechanics/src/response.rs', 'roll <', 'roll <='],
    ['crates/mechanics/src/response.rs', 'pub fn percent_hit', '\npub fn percent_hit'],
    ['crates/mechanics/src/response.rs', 'fn percent_hit', 'fn renamed'],
    ['lean/rust/TellMechanics.lean', 'def response.percent_hit', 'def response.other'],
    ['lean/rust/Refinement.lean', 'response.percent_hit roll', 'response.no_match roll'],
    ['lean/rust/Check.lean', '#print axioms Tell.Rust.percent_hit', ''],
    ['tools/translate.sh', 'response::percent_hit', ''],
  ]) {
    const changedSource = files[path].replace(from, to);
    assert.notEqual(changedSource, files[path]);
    await assert.rejects(assessProof(metadata, { ...files, [path]: changedSource }, receipt));
  }
  for (const record of [undefined, { ...receipt, exitCode: 1 }, { ...receipt, axioms: 'no check' }])
    await assert.rejects(assessProof(metadata, files, record));
  for (const line of [
    'missing',
    receipt.axioms + '\nsorryAx',
    receipt.axioms.replace('propext', 'Other'),
    receipt.axioms + '\n' + receipt.axioms,
  ])
    assert.throws(() => checkedAxioms(line));
});
