import { test } from 'node:test';
import { readBundle } from '@astrokjs/okf';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { packs, scenarios, training } from '../src/game/display.js';
import { followUp } from '../src/game/follow-up.js';
import { openingTradeoff } from '../src/game/first-watch.js';
import { runTable } from '../src/game/table.js';
import { boardSvg } from '../src/game/board.js';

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

test('the offline engine uses bounded WASI streams, an empty environment, a denied clock and exit', () => {
  assert.deepEqual(
    WebAssembly.Module.imports(wasm),
    ['environ_get', 'environ_sizes_get', 'clock_time_get', 'fd_read', 'fd_write', 'proc_exit'].map((name) => ({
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

test('Glen terrain shows a human trace only at the site and revisions that report it', () => {
  const start = compare({ op: 'start', ...training.find((t) => t.id === 'glen').inputs });
  const first = start.public.view.cases[0].first;
  const stage = start.public.actions.find(({ command: { Close: c } }) =>
    c && c[0] === first && c[1] === 0 && c[2] === start.public.view.post);
  const handled = compare({ op: 'order', room: start.room, command: stage.command });
  const { room } = compare({ op: 'order', room: handled.room, command: { Investigate: 0 } });
  const draw = (game, cases = game.view.cases) => boardSvg({
    game, cells: game.cells, view: { ...game.view, cases }, layer: 'terrain', focusCell: first,
    current: (i) => game.view.seen[i]?.hour === game.view.hour,
    description: () => '', alertAt: () => null, alertDue: () => null,
  });
  const replay = (at) => compare({ op: 'seek', at, room }).public;
  const marker = /class="case-mark human-trace"/;
  assert.doesNotMatch(draw(replay(0)),marker);
  assert.match(draw(replay(1)),marker);
  assert.match(draw(replay(2)),marker);
  const game = handled.public;
  const incident = game.view.cases[0];
  assert.match(draw(game),/Human trace · D3 · Pine Wood/);
  const weather = { ...incident, weak: null, clue: 'Weather' };
  assert.doesNotMatch(draw(game,[weather]),marker);
  assert.match(draw(game,[weather]),/Weather signs · D3 · Pine Wood/);
  const elsewhere = game.cells.findIndex((c) => c.label === 'C1');
  const moved = { ...weather, first: elsewhere, clue: 'Trace' };
  assert.match(draw(game,[moved]),/Human trace · C1/);
  assert.doesNotMatch(draw(game,[moved]),/Human trace · D3/);
  assert.equal((draw(game,[weather,incident]).match(/class="case-mark/g) || []).length,1);
});

test('Glen teaches staging and lets a player branch at the warning', async () => {
  const opening = training.find((entry) => entry.id === 'glen');
  const start = compare({ op: 'start', ...opening.inputs });
  const { cells, actions, view } = start.public;
  assert.equal(cells.length, 19);
  assert.equal(cells[view.post].label, 'C3');
  const byName = (label) => cells.findIndex((c) => c.label === label);
  const close = (label) => actions.find(({ command: { Close: c } }) =>
    c && c[0] === byName('D3') && c[1] === 0 && c[2] === byName(label));
  assert.equal(close('C3').preview.injury, 0);
  assert.equal(close('E2').preview.injury, 20);
  const submit = (state, command) => compare({ op: 'order', room: state.room, command });
  // The lesson explains the change of mind using the published clue rates.
  const { clues } = JSON.parse(await readFile('../packs/glen/rules.json', 'utf8'));
  assert.deepEqual([clues[0][0], clues[1][0]], [60, 20]);
  const openingOdds = (state) => state.public.forecast.origins[0];
  assert.deepEqual(openingOdds(start), [5000, 5000, 0]);
  const handled = submit(start, close('C3').command);
  assert.equal(handled.public.view.cases[0].weak, 'Trace');
  assert.deepEqual(openingOdds(handled), [4565, 5435, 0]);
  assert.deepEqual(handled.public.forecast.without_investigation, [null]);
  const warning = submit(handled, { Investigate: 0 });
  assert.equal(warning.public.view.cases[0].clue, 'Weather');
  assert.deepEqual(openingOdds(warning), [7159, 2841, 0]);
  assert.deepEqual(warning.public.forecast.without_investigation, [openingOdds(handled)]);
  assert.equal(warning.public.forecast.present, start.public.forecast.present);
  const otherRoute = submit(submit(start, close('E2').command), { Investigate: 0 });
  assert.deepEqual(openingOdds(otherRoute), openingOdds(warning));
  assert.deepEqual(otherRoute.public.view.cases[0], warning.public.view.cases[0]);
  assert.deepEqual(warning.public.view.cases[0].warning, { cell: byName('A4'), due: 2 });
  // The budget constraint comes from the same rules as free play. Any
  // two tasks are possible, in either order, but the third is not.
  const tasks = [
    { Prevent: byName('A4') },
    { Patrol: cells[byName('D2')].zone },
    { Deploy: [0, byName('B5')] },
  ];
  assert.equal(warning.public.view.orders, 2);
  for (const first of tasks) {
    const one = submit(warning, first);
    assert.equal(one.public.view.orders, 1);
    for (const second of tasks.filter((action) => action !== first)) {
      const spent = submit(one, second);
      assert.equal(spent.public.view.orders, 0);
      assert.equal(spent.public.actions.some((a) => a.preview), false);
      const third = tasks.find((action) => action !== first && action !== second);
      assert.ok(submit(spent, third).error);
      assert.deepEqual(compare({ op: 'branch', room: spent.room, at: 2 }), warning);
    }
  }
  const wait = (state) => submit(submit(state, 'EndHour'), 'EndHour');
  const exposed = wait(warning);
  assert.ok(exposed.public.view.seen[byName('A4')].state.Fire);
  const branch = compare({ op: 'branch', room: exposed.room, at: 2 });
  assert.deepEqual(branch, warning);
  const protectedDay = wait(submit(branch, { Prevent: byName('A4') }));
  assert.equal(protectedDay.public.view.barriers[byName('A4')], true);
  // A stale sighting cannot establish the outcome. Wait for the debrief.
  const result = (day) => {
    while (day.public.view.phase !== 'Revealed') {
      assert.ok(day.public.revision < 100);
      day = compare({ op: 'auto', room: day.room, policy: 'mixed' });
    }
    return day.public.outcome.spots.find((spot) => spot.root === 0).result;
  };
  assert.equal(result(exposed), 'Flared');
  assert.equal(result(protectedDay), 'Blocked');
  assert.deepEqual(compare({ op: 'view', room: exposed.room }), exposed);
});

test('Glen follow-up uses legal previews and fresh observations on all six paths', () => {
  const start = compare({ op: 'start', ...training.find((t) => t.id === 'glen').inputs });
  const id = (name) => start.public.cells.findIndex((c) => c.label === name);
  const mill = id('A4'), fold = id('B5'), gate = id('D2');
  const issue = (s, command) => compare({ op: 'order', room: s.room, command });
  const warning = issue(issue(start, { Close: [id('D3'), 0, id('C3')] }), { Investigate: 0 });
  const build = { Prevent: mill }, patrol = { Patrol: start.public.cells[gate].zone }, send = { Deploy: [0, fold] };
  const tasks = [build, patrol, send];
  const end = (s) => issue(s, 'EndHour');
  const guide = ({ public: game }) => {
    const { view, cells } = game;
    const actions = game.actions.filter((a) => a.preview).map((a) => {
      const [[kind, arg]] = Object.entries(a.command);
      return { ...a, kind, arg };
    });
    const current = (i) => view.seen[i]?.hour === view.hour;
    const fires = () => cells.map((_, i) => i).filter((i) => current(i) && view.seen[i].state.Fire);
    const tip = followUp({ game, view, cells, actions, current, fires, flareChance: () => view.briefing.opening_chance });
    if (tip?.action) assert(actions.includes(tip.action));
    return tip;
  };
  for (const first of tasks) {
    for (const second of tasks.filter((t) => t !== first)) {
      const partial = issue(warning, first);
      assert.equal(openingTradeoff(partial.public), undefined);
      let state = end(issue(partial, second));
      const missing = tasks.find((t) => t !== first && t !== second);
      assert.match(openingTradeoff(state.public),
        missing === build ? /three orders/ : missing === send ? /High Fold/ : /North Gate/);
      const rewind = compare({ op: 'seek', room: state.room, at: 2 });
      assert.equal(openingTradeoff(rewind.public), undefined);
      if (missing === build) {
        assert.equal(state.public.view.seen[mill].hour, 1);
        assert.match(guide(state).text, /three orders/);
        // An observation from High Fold does not cover Millford.
        const elsewhere = issue(state, { Observe: 0 });
        assert.equal(elsewhere.public.view.seen[mill].hour, 1);
        assert.equal(guide(elsewhere).action.kind, 'Deploy');
        const late = issue(elsewhere, patrol);
        assert.equal(guide(late).action, undefined);
        const missed = end(state);
        assert.match(guide(missed).text, /same case/);
        assert.equal(guide(missed).target, mill);
      }
      const steps = missing === build
        ? [{ Deploy: [1, mill] }, { Observe: 1 }, build, patrol]
        : missing === send ? [send, { Observe: 0 }, patrol] : [{ Observe: 0 }, patrol];
      for (const expected of steps) {
        const { action } = guide(state);
        assert.deepEqual(action.command, expected);
        const before = state.public.view.orders;
        state = issue(state, action.command);
        assert.equal(state.public.view.orders, before - 1);
      }
      assert.equal(state.public.view.barriers[mill], true);
      assert.equal(state.public.listening, true);
      assert.equal(guide(state).action, undefined);
      const next = end(state);
      assert.equal(next.public.view.briefing.watch.at(-1).heard, false);
      assert.match(guide(next).title, /quiet watch/);
      assert.match(guide(next).text, new RegExp(Math.round(next.public.forecast.present / 100) + '%'));
      assert.equal(guide(end(next)).title, 'No watch reading');
    }
  }
});

test('different private registers give identical public previews until checked', () => {
  const games = [414, 994].map((seed) => {
    let day = compare({ op: 'start', pack: 'glen', mode: 'solo', scenario: 'trail', seed });
    for (let hour = 1; hour <= 2; hour++)
      day = compare({ op: 'order', room: day.room, command: 'EndHour' });
    return day;
  });
  assert.ok(games[0].public.information);
  assert.deepEqual(games[0].public, games[1].public);
  const findings = games.map(({ room, public: prefix }) => {
    const checked = compare({ op: 'order', room, command: { CheckRegister: prefix.view.council.gate } });
    assert.equal(checked.public.information, undefined);
    assert.deepEqual(compare({ op: 'branch', room: checked.room, at: prefix.at }).public, prefix);
    return checked.public.view.council.finding;
  });
  assert.deepEqual(findings, ['Alibi', 'Identification']);
});

test('both courier fixtures replay the same prefix and judge the same verdict differently', async () => {
  const checkScene = await councilScene();
  let prefix;
  for (const [file, warranted] of [['v5', true], ['v5-missed', false]]) {
    const journal = JSON.parse(await readFile('../fixtures/replay/' + file + '.json', 'utf8'));
    const room = { mode: 'solo', pack: 'glen', previous: [], scores: [], journal };
    const game = compare({ op: 'view', room }).public;
    checkScene(game);
    const result = game.outcome.council;
    assert.equal(result.testimony.verdict, 'Clear');
    assert.equal(result.accurate, true);
    assert.equal(result.warranted, warranted);
    const copy = compare({ op: 'branch', room, at: 6 });
    prefix ??= copy;
    assert.deepEqual(copy, prefix);
    const earlier = compare({ op: 'seek', room, at: 6 }).public;
    assert.equal(earlier.outcome, null);
    assert.deepEqual(earlier.information, prefix.public.information);
    assert.deepEqual(earlier.story, prefix.public.story);
    assert.equal(earlier.view.orders, 3);
    const next = compare({ op: 'seek', room, at: 7 }).public;
    assert.equal(next.information, undefined);
    assert.equal(next.story.some((n) => n.id === 'register'), warranted);
  }
});

async function councilScene() {
  const { documents, warnings, errors } = await readBundle('../packs/glen');
  assert.deepEqual([...warnings, ...errors], []);
  const scene = documents.find((doc) => doc.metadata.id === 'millford-inquiry');
  assert.equal(scene.type, 'Scene');
  assert.deepEqual(scene.metadata.actors, ['marta-millford', 'konrad', 'elsi']);
  const graph = JSON.parse(scene.body.split('```story-graph\n')[1].split('\n```')[0]);
  const paragraphs = new Map(scene.body.split('\n## ').slice(1).map((section) => {
    const [key, text] = section.trim().split('\n\n');
    return [key, text];
  }));
  return (game) => {
    const { council } = game.view;
    const vote = game.outcome?.council?.testimony;
    const active = graph.filter(({ when }) => when === 'reported' ||
      (when.finding && when.finding === council.finding) || (when.verdict && when.verdict === vote?.verdict));
    const accounts = game.story.filter((node) => graph.some((rule) => rule.id === node.id));
    assert.deepEqual(accounts.map((n) => n.id), active.map((rule) => rule.id));
    for (const rule of active) {
      const node = accounts.find((n) => n.id === rule.id);
      assert.equal(node.kind, rule.kind);
      assert.equal(node.text, paragraphs.get(rule.paragraph ?? rule.id));
      assert.equal(node.cell, rule.at === 'site' ? game.view.cases[council.case].first : council[rule.at]);
      const links = rule.links.map(([relation, target]) =>
        ({ relation, target: target === '$case' ? 'case-' + council.case : target }));
      if (rule.when !== 'reported') links.unshift({ relation: 'revealed_by', target: 'decision-' + node.revision });
      if (rule.when.verdict) links.push(...vote.citations.map((target) => ({ relation: 'cites', target })));
      assert.deepEqual(node.links, links);
      for (const { target } of links)
        assert.ok(game.story.some((n) => n.id === target && n.revision <= node.revision), target);
    }
    for (const [key, body] of paragraphs)
      if (!active.some((r) => (r.paragraph ?? r.id) === key)) assert.equal(JSON.stringify(game).includes(body), false);
  };
}

test('the council shares identical public prefixes and testimony on native Rust and WASM', async () => {
  const checkScene = await councilScene();
  let day = compare({ op: 'start', pack: 'glen', mode: 'solo', scenario: 'trail', seed: 6 });
  const issue = (command) => { day = compare({ op: 'order', room: day.room, command }); };
  for (const command of [{ Close: [14, 0, 9] }, { Patrol: 4 }, 'EndHour', { Ranged: 9 }, { Investigate: 1 }, 'EndHour'])
    issue(command);
  checkScene(day.public);
  const gate = day.public.view.council.gate;
  const before = day;
  issue({ CheckRegister: gate });
  assert.deepEqual(compare({ op: 'branch', room: day.room, at: 6 }), before);
  const record = day.public.story.find((n) => n.id === 'register');
  checkScene(day.public);
  assert.equal(record.revision, 7);
  while (day.public.view.phase === 'Playing') issue('EndHour');
  issue({ Testify: { present: true, calls: day.public.view.cases.map(() => null),
    testimony: { subject: 'marta-millford', citations: ['elsi', 'register'], verdict: 'Clear' } } });
  checkScene(day.public);
  assert.equal(day.public.outcome.council.warranted, true);
  assert.deepEqual(compare({ op: 'view', room: day.room }), day);
});

test('other public records can justify a charge or leave the witnesses in conflict', async () => {
  const checkScene = await councilScene();
  for (const [seed, finding, verdict, citations] of [
    [11, 'Identification', 'Charge', ['konrad', 'register']],
    [87, 'Passage', 'Inquire', []],
  ]) {
    let day = compare({ op: 'start', pack: 'glen', mode: 'solo', scenario: 'trail', seed });
    const issue = (command) => { day = compare({ op: 'order', room: day.room, command }); };
    issue('EndHour');
    issue('EndHour');
    assert.equal(day.public.view.council.finding, null);
    checkScene(day.public);
    issue({ CheckRegister: day.public.view.council.gate });
    checkScene(day.public);
    assert.equal(day.public.view.council.finding, finding);
    while (day.public.view.phase === 'Playing') issue('EndHour');
    issue({ Testify: { present: true, calls: day.public.view.cases.map(() => null),
      testimony: { subject: 'marta-millford', citations, verdict } } });
    checkScene(day.public);
    assert.equal(day.public.outcome.council.warranted, true);
    assert.equal(day.public.outcome.council.accurate, verdict === 'Inquire' ? null : true);
  }
});
