// Receives two *public* timelines. The worker keeps the link between saves private.
export function compareEndings(original, branch) {
  const locked = (g) => g.at === g.revision && g.view.phase === 'Revealed' && g.outcome?.council;
  if (!locked(original) || !locked(branch) || original.pack !== branch.pack ||
      original.view.council.subject !== branch.view.council.subject) return;
  const first = branch.events.findIndex((e, i) =>
    JSON.stringify(e.command) !== JSON.stringify(original.events[i]?.command));
  if (first < 0 || !original.events[first]) return;
  const summarize = (g) => {
    const { accurate, warranted, testimony } = g.outcome.council;
    const event = g.events[first];
    const { casualties, settlements } = g.outcome.score;
    return { hour: event.hour, text: event.text, accurate, warranted, casualties, settlements, relief: g.relief,
      verdict: testimony.verdict, citations: testimony.citations };
  };
  const lost = (from, to) => from.story.filter((n) => n.kind === 'evidence' &&
    !to.story.some((other) => other.id === n.id && other.text === n.text))
    .map(({ id, links }) => ({ id, links: links.filter((l) => l.relation !== 'revealed_by') }));
  return {
    revision: branch.events[first].revision, original: summarize(original), branch: summarize(branch),
    removed: lost(original, branch), added: lost(branch, original),
  };
}

export function changedAt(game) {
  const current = game.events.find((event) => event.revision === game.at);
  const previous = game.events.find((event) => event.revision === game.at - 1);
  return {
    current, previous,
    additions: game.story.filter((n) => n.revision === game.at && n.kind !== 'decision'),
  };
}
