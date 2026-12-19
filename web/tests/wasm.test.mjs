import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { packs, scenarios } from '../src/game/display.js';
import { runTable } from '../src/game/table.js';

const wasm = await WebAssembly.compile(await readFile('dist/table.wasm'));
const executable = execFileSync(
  'cargo',
  ['build', '--locked', '--release', '--bin', 'table', '--message-format=json-render-diagnostics'],
  { cwd: '..', encoding: 'utf8' },
)
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((record) => record.target?.name === 'table' && record.executable).executable;

function compare(request) {
  const native = JSON.parse(
    execFileSync(executable, { input: JSON.stringify(request), maxBuffer: 8 * 1024 * 1024 }),
  );
  const browser = runTable(wasm, request);
  assert.deepEqual(browser, native, request.op + ' diverged from native table');
  return browser;
}

test('the offline engine imports only WASI streams, an empty environment and exit', () => {
  assert.deepEqual(
    WebAssembly.Module.imports(wasm),
    ['environ_get', 'environ_sizes_get', 'fd_read', 'fd_write', 'proc_exit'].map((name) => ({
      module: 'wasi_snapshot_preview1',
      name,
      kind: 'function',
    })),
  );
});

test('native and WASM agree on solo openings, commands, replay, branches and invalid journals', () => {
  for (const pack of Object.keys(packs)) {
    for (const scenario of Object.keys(scenarios)) {
      const start = compare({ op: 'start', pack, scenario, mode: 'solo', seed: Number.MAX_SAFE_INTEGER });
      assert.equal(start.public.revision, 0);
      const played = compare({ op: 'order', room: start.room, command: 'EndHour' });
      assert.equal(played.public.revision, 1);
      const { room } = compare({ op: 'auto', room: played.room, policy: 'mixed' });
      assert.equal(compare({ op: 'seek', at: 0, room }).public.at, 0);
      assert.deepEqual(compare({ op: 'branch', at: 1, room }), played);
      compare({ op: 'advance', room });
      room.journal.head = start.room.journal.head;
      assert.equal(compare({ op: 'view', room }).error, 'invalid or outdated session');
    }
  }
});

test('the same complete day, including the ballot and debrief, replays in both engines', () => {
  let game = compare({ op: 'start', seed: 4 });
  while (game.public.view.phase !== 'Revealed') {
    assert.ok(game.public.revision < 100);
    game = compare({ op: 'auto', room: game.room, policy: 'mixed' });
  }
  assert.deepEqual(compare({ op: 'view', room: game.room }), game);
});
