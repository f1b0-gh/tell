export function changedAt(game) {
  const current = game.events.find((event) => event.revision === game.at);
  const previous = game.events.find((event) => event.revision === game.at - 1);
  return {
    current, previous,
    additions: game.story.filter((n) => n.revision === game.at && n.kind !== 'decision'),
  };
}
