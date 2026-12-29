import { createReader } from '@astrokjs/semantic';
import { browserEngine } from '@astrokjs/semantic/browser';
import { councilLabels } from './display.js';
import { villageOutcome } from './openings.js';
import { runWasi } from './table.js';

const predicates = ['challenges', 'qualifies', 'corroborates', 'cites'];
const locked = (g) => g.mode === 'solo' && g.at === g.revision && g.view.phase === 'Revealed' &&
  !g.outcome?.sealed && g.outcome?.council && g.view.council;

// The council speaks about a small part of the public story. Do not copy a
// transport envelope, parent key, journal or incident map into the reader.
async function testimony(game, branch) {
  const council = game.view.council;
  const cast = councilLabels(council);
  const known = new Set([cast.claim, ...Object.keys(cast.sources), cast.decision]);
  const rows = game.story.filter((n) => known.has(n.id));
  const claims = [], links = [], sources = [];
  for (const { id, kind, revision, text, links: outgoing } of rows) {
    if (!Number.isSafeInteger(revision) || revision < 0 || revision > game.at)
      throw Error('Account outside this decision');
    const excerpt = '## ' + id + '\n\n' + text + '\n';
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(excerpt));
    sources.push({ id, documentId: 'testimony', fragment: id, excerpt, digest: new Uint8Array(hash).toHex() });
    claims.push({ id, subject: council.subject, value: kind, order: claims.length, sourceId: id, support: [] });
    for (const { relation, target } of outgoing) {
      // Decision and incident references are outside the council accounts.
      if (relation === 'revealed_by' || relation === 'same_case_as') continue;
      if (!predicates.includes(relation)) throw Error('Unknown council relationship');
      links.push({ from: id, predicate: 'tell:' + relation, to: target });
    }
  }
  return {
    format: 'astrok-story/1', profile: 'gamma34-eq21/1', editionId: branch,
    scope: { space: game.pack, caseId: council.subject, policy: 'rules-' + game.rulesVersion, audience: 'solo' },
    position: { kind: 'revision', branch, revision: game.at },
    priorPredicates: predicates.map((name) => 'tell:' + name),
    claims, links, sources, anchors: [], gamma: [],
  };
}

function account(game, id) {
  const row = game.story.find((n) => n.id === id);
  if (row?.kind !== 'evidence' || !Object.hasOwn(councilLabels(game.view.council).sources, id)) return;
  return { id, text: row.text, links: row.links.filter((l) => predicates.includes(l.relation))
    .map(({ relation, target }) => ({ relation, target })) };
}

// The worker has already checked the parent relationship in private storage.
export async function compareEndings(original, branch, load) {
  if (!locked(original) || !locked(branch) || original.pack !== branch.pack ||
      original.rulesVersion !== branch.rulesVersion ||
      original.view.council.case !== branch.view.council.case ||
      original.view.council.subject !== branch.view.council.subject) return;
  const first = branch.events.findIndex((e, i) =>
    JSON.stringify(e.command) !== JSON.stringify(original.events[i]?.command));
  if (first < 0 || !original.events[first]) return;
  const summarize = (g) => {
    const { accurate, warranted, testimony } = g.outcome.council;
    const event = g.events[first];
    const { casualties, settlements } = g.outcome.score;
    return { hour: event.hour, text: event.text, accurate, warranted, casualties, settlements, relief: g.relief,
      village: villageOutcome(g), verdict: testimony.verdict, citations: testimony.citations };
  };
  const summary = { revision: branch.events[first].revision, original: summarize(original), branch: summarize(branch) };
  try {
    const before = await testimony(original, 'original');
    const after = await testimony(branch, 'branch');
    const module = await load();
    const reader = createReader(await browserEngine(async () => (bytes) => runWasi(module, bytes)));
    const delta = await reader.compare(before, after);
    const changed = [];
    for (const { id, fields } of delta.changed) {
      if (!fields.includes('source') && !fields.includes('links')) continue;
      const left = account(original, id);
      const right = account(branch, id);
      if (left && right) changed.push({ before: left, after: right });
    }
    return { ...summary, changed,
      removed: delta.removed.map((id) => account(original, id)).filter(Boolean),
      added: delta.added.map((id) => account(branch, id)).filter(Boolean) };
  } catch {
    return { ...summary, evidenceUnavailable: true };
  }
}
