import { evidenceFor } from '@astrokjs/okf/browser';

// Each source also becomes a raw download. Keep the public catalog explicit.
const commands = new Map(
  ['Close', 'Ranged', 'Investigate'].map((name) => ['actions/' + name.toLowerCase(), name]),
);
const published = new Set([
  'guide',
  ...commands.keys(),
  'climate',
  'watch',
  'flares',
  'practice',
  'evidence',
]);
export const currentRules = 4;
export function review({ documents, assets, warnings }) {
  if (warnings.length) throw Error(warnings.join('\n'));
  for (const path of assets.keys()) throw Error('Unapproved asset ' + path);
  const remaining = new Set(published);
  for (const { id, path, metadata: m, type } of documents) {
    if (!remaining.delete(id)) throw Error('Unreviewed guide article ' + path);
    if (m.command !== commands.get(id) || commands.has(id) !== (type === 'Action'))
      throw Error('Command and guide path disagree for ' + path);
    if (
      m.locale !== 'en' ||
      !Array.isArray(m.rules_versions) ||
      !m.rules_versions.includes(currentRules) ||
      !m.rules_versions.every(Number.isSafeInteger) ||
      (m.requires !== undefined &&
        (!Array.isArray(m.requires) ||
          !m.requires.every((key) => ['climate', 'flares', 'watch'].includes(key))))
    )
      throw Error('Invalid guidance metadata in ' + path);
    if (id === 'practice') {
      const input = m.example?.inputs;
      if (
        m.example?.id !== 'valley-opening' ||
        !input ||
        Object.keys(input).sort().join() !== 'mode,pack,scenario,seed' ||
        input.mode !== 'solo' ||
        input.pack !== 'valley' ||
        input.scenario !== 'trail' ||
        input.seed !== 4
      )
        throw Error('Unknown practice setup in ' + path);
    }
    if (id === 'evidence') {
      try {
        const records = evidenceFor(m.evidence, currentRules);
        const proofs = m.evidence.filter((entry) => entry.kind === 'proof');
        if (
          proofs.length !== 1 ||
          proofs[0].trace !== 'percent_hit' ||
          proofs[0].sourceId !== 'lean/rust/Refinement.lean' ||
          m.evidence.some((entry) => entry.kind !== 'proof' && 'trace' in entry)
        )
          throw Error('Expected the reviewed percent_hit proof binding');
        if (typeof m.source_revision !== 'string' || !/^[0-9a-f]{40}$/.test(m.source_revision))
          throw Error('Expected an immutable source revision');
        if (
          !records.length ||
          !records.every(
            (record) =>
              ['proof', 'replay', 'empirical'].includes(record.kind) &&
              /^(lean|fixtures|docs)\/[a-zA-Z0-9_/-]+\.(lean|json|md)$/.test(record.sourceId),
          )
        )
          throw Error('Invalid claim kind or source');
      } catch (error) {
        throw Error(path + ' ' + error.message);
      }
    }
  }
  if (remaining.size)
    throw Error('Missing guide sources ' + [...remaining].map((id) => id + '.md').join(', '));
}
