// The only source is the current public projection returned by table.wasm.
// Never read IndexedDB or spread a transport envelope into the download.
export function publicSnapshot(game) {
  const { pack, revision, rulesVersion, severity, view, outcome } = game;
  if (!game.local || game.mode !== 'solo' || game.at !== revision || outcome?.sealed)
    throw Error('Return to the latest solo position first.');
  return {
    format: 'tell-observer-v1',
    pack, revision, rulesVersion, severity, view, story: game.story,
    cells: game.cells.map(({ label, terrain, settlement, zone, near, links }) =>
      ({ label, terrain, settlement, zone, near, links })),
    actions: game.actions.map(({ command, preview }) => ({
      command,
      preview: preview && {
        signal: preview.signal, zone: preview.zone, success: preview.success,
        injury: preview.injury, shift: preview.shift,
      },
    })),
    events: game.events.map(({ revision, hour, command, text, delta }) => ({
      revision, hour, command, text, ordersLeft: delta.orders_left,
      casualties: delta.casualties, casesFound: delta.cases_found,
    })),
    outcome: view.phase === 'Revealed' && outcome ? {
      ...(outcome.council && { council: outcome.council }),
      score: outcome.score, home: outcome.home, roots: outcome.roots,
      observed: outcome.observed, unresolved: outcome.unresolved,
    } : null,
  };
}

export function downloadSnapshot(game) {
  const bytes = JSON.stringify(publicSnapshot(game));
  const link = document.createElement('a');
  link.download = 'tell-' + game.pack + '-r' + game.revision + '.json';
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
