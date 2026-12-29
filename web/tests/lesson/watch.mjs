// Trusted Atka adapter. Only game inputs reach this module, never the expected answers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { savedGame } from './preview.mjs';

function watch(call, start) {
  const opening = call({ op: 'start', ...start });
  const { cells } = opening.public;
  const site = (label) => {
    const id = cells.findIndex((c) => c.label === label);
    assert.ok(id >= 0, label);
    return id;
  };
  const submit = (state, command) => call({ op: 'order', room: state.room, command });
  const order = (state, command) => {
    const next = submit(state, command);
    assert.ok(next.public, JSON.stringify(command) + ' ' + next.error);
    return next;
  };
  function rewind(state, prior) {
    const at = prior.public.at;
    const seek = call({ op: 'seek', room: state.room, at });
    assert.deepEqual(seek.room, state.room);
    assert.deepEqual(seek.public.story, prior.public.story);
    const branch = call({ op: 'branch', room: state.room, at });
    assert.deepEqual(branch, prior);
    return branch;
  }
  function replay(state) {
    assert.deepEqual(call({ op: 'view', room: state.room }), state);
    assert.equal(state.public.view.phase, 'Revealed');
    assert.ok(submit(state, 'EndHour').error);
  }
  return { opening, cells, site, submit, order, rewind, replay };
}

function learn(day, input) {
  const { opening, cells, site, order, submit, rewind } = day;
  const fire = opening.public.view.cases[0].first;
  const actions = input.routes.map((route) => opening.public.actions.find(({ command: { Close: c } }) =>
    c && c[0] === fire && c[1] === 0 && c[2] === site(route)));
  const [handled, alternate] = actions.map((a) => order(opening, a.command));
  const survey = (state) => order(state, { Investigate: 0 });
  const warning = survey(handled);
  const view = warning.public.view;
  assert.deepEqual(survey(alternate).public.view.cases[0], view.cases[0]);
  const { cell, due } = view.cases[0].warning;
  const jobs = [{ Prevent: cell }, { Patrol: cells[site(input.patrol)].zone }, { Deploy: [0, site(input.scout)] }];
  let pairs = 0;
  for (const first of jobs) {
    const one = order(warning, first);
    assert.equal(one.public.view.orders, view.orders - 1);
    for (const second of jobs.filter((job) => job !== first)) {
      const both = order(one, second);
      assert.equal(both.public.view.orders, 0);
      assert.ok(submit(both, jobs.find((job) => job !== first && job !== second)).error);
      rewind(both, warning);
      pairs++;
    }
  }
  const wait = (s) => order(order(s, 'EndHour'), 'EndHour');
  const exposed = wait(warning);
  const protectedDay = wait(order(rewind(exposed, warning), jobs[0]));
  const odds = (state) => state.public.forecast.origins[0];
  return {
    hexes: cells.length, fire: cells[fire].label, orders: opening.public.view.orders,
    risks: actions.map((a) => a.preview.injury), signs: [handled.public.view.cases[0].weak, view.cases[0].clue],
    estimates: [opening, handled, warning].map(odds), remaining: view.orders, pairs,
    warning: [cells[cell].label, due], exposed: !!exposed.public.view.seen[cell].state.Fire,
    protected: protectedDay.public.view.barriers[cell],
  };
}

// Hold the opening, response policy, verdict and all fire answers fixed.
// Only the last order and the available citations differ.
function lastOrder(day, call, state, input) {
  const { order, submit, site, rewind, replay } = day;
  const { council, orders, hour } = state.public.view;
  assert.equal(orders, 1);
  assert.equal(council.deadline, hour);
  const relief = (s) => call({ op: 'relief', room: s.room });
  assert.ok(relief(state).error);
  const register = { CheckRegister: council.gate };
  const barrier = { Prevent: site(input.protect) };
  assert.ok(day.cells[barrier.Prevent].settlement);
  function path(first, other, citations) {
    const spent = order(state, first);
    assert.equal(spent.public.view.orders, 0);
    assert.ok(submit(spent, other).error);
    const ballot = relief(spent);
    assert.equal(ballot.public.view.phase, 'Ballot');
    assert.equal(ballot.public.outcome, null);
    assert.deepEqual(ballot.public.view.council, spent.public.view.council);
    assert.ok(relief(ballot).error);
    const { verdict, present } = input;
    const final = order(ballot, { Testify: {
      present, calls: ballot.public.view.cases.map(() => null),
      testimony: { subject: council.subject, verdict, citations },
    } });
    replay(final);
    rewind(final, state);
    const { score, council: result } = final.public.outcome;
    const village = final.public.view.seen[barrier.Prevent];
    assert.equal(village.hour, final.public.view.hour);
    return {
      spentAt: spent.public.at, protected: spent.public.view.barriers[barrier.Prevent],
      finding: spent.public.view.council.finding, ballotAt: ballot.public.at,
      survived: score.survived, casualties: score.casualties, settlements: score.settlements,
      village: village.state, accurate: result.accurate, warranted: result.warranted,
    };
  }
  return {
    at: state.public.at, hour, orders, prior: state.public.information.prior,
    register: path(register, barrier, input.withRecord),
    barrier: path(barrier, register, input.withoutRecord),
  };
}

function play(day, call, policies) {
  return policies.map((policy) => {
    let state = day.opening;
    while (state.public.view.phase !== 'Revealed') {
      assert.ok(state.public.revision < 100);
      assert.equal(state.public.outcome, null);
      state = call({ op: 'auto', room: state.room, policy });
    }
    day.replay(state);
    const { view, outcome } = state.public;
    const { survived, casualties, settlements } = outcome.score;
    return { policy, hour: view.hour, survived, casualties, settlements, council: !!view.council };
  });
}

// Compare the power set of available and unavailable citations against each verdict.
// Acceptance, factual accuracy and the standard of evidence are independent observations.
function council(day, state, input, labels) {
  const { order, submit, rewind, replay, cells } = day;
  const { council: c, orders } = state.public.view;
  const { claim, decision, sources } = labels[c.subject];
  const check = { CheckRegister: c.gate };
  const entry = (s, id) => s.public.story.find((n) => n.id === id);
  const accusation = entry(state, claim);
  assert.equal(accusation.kind, 'allegation');
  assert.equal(state.public.outcome, null);
  assert.equal(c.finding, null);
  assert.ok(submit(state, check).error);
  const site = state.public.view.cases[c.case].first;
  if (input.survey) {
    state = order(order(state, { Ranged: site }), { Investigate: c.case });
  }
  const clue = state.public.view.cases[c.case].clue ?? null;
  const before = order(state, 'EndHour');
  assert.equal(before.public.view.hour, c.deadline);
  assert.equal(before.public.canAdvance, false);
  assert.ok(submit(before, { CheckRegister: site }).error);
  assert.ok(!entry(before, 'register'));
  let example;
  if (input.recommendation) {
    const info = before.public.information;
    const [normal, blind] = info.models;
    const reread = rewind(before, before);
    assert.deepEqual(reread.public.information, info);
    example = {
      revision: before.public.at, orders: before.public.view.orders, prior: info.prior,
      chances: normal.branches.map(({ probability }) => probability),
      before: info.before.loss, after: normal.after, threshold: normal.breakEven.amount,
      uninformative: blind.breakEven.amount,
    };
  }
  let cost = 0;
  if (input.read) {
    state = order(before, check);
    cost = before.public.view.orders - state.public.view.orders;
    assert.ok(submit(state, check).error);
    assert.ok(entry(state, 'register'));
    rewind(state, before);
  } else {
    state = order(before, 'EndHour');
    assert.ok(submit(state, check).error);
    assert.ok(!entry(state, 'register'));
  }
  while (state.public.view.phase === 'Playing') {
    assert.ok(state.public.at < 100);
    state = order(state, 'EndHour');
  }
  const { view } = state.public;
  assert.equal(view.phase, 'Ballot');
  assert.equal(state.public.outcome, null);
  assert.ok(!entry(state, decision));
  const vote = (verdict, citations) => submit(state, { Testify: {
    present: true, calls: view.cases.map(() => null), testimony: { subject: c.subject, verdict, citations },
  } });
  const ids = Object.keys(sources);
  assert.ok(vote('Clear', [ids[0], ids[0]]).error);
  assert.ok(vote('Clear', ['invented']).error);
  const sets = ids.reduce((all, id) => [...all, ...all.map((group) => [...group, id])], [[]]);
  const record = entry(state, 'register');
  const impact = record?.links.find((l) => l.target === claim)?.relation ?? null;
  const verdicts = {};
  let truth;
  let rejected = 0;
  for (const verdict of ['Clear', 'Charge', 'Inquire']) {
    const justified = [];
    let effect;
    for (const citations of sets) {
      const result = vote(verdict, citations);
      if (citations.some((id) => !entry(state, id))) {
        assert.ok(result.error);
        rejected++;
        continue;
      }
      const outcome = result.public.outcome;
      const account = outcome.council;
      const disclosed = {
        opponent: outcome.profile,
        origin: outcome.roots[outcome.observed[c.case]].origin,
        responsible: account.responsible,
      };
      truth ??= disclosed;
      assert.deepEqual(disclosed, truth);
      const link = entry(result, decision);
      assert.equal(link.kind, 'disclosure');
      assert.deepEqual(link.links.filter((l) => l.relation === 'cites').map((l) => l.target), citations);
      assert.deepEqual(entry(result, claim), accusation);
      assert.deepEqual(account.testimony.citations, citations);
      const observed = [account.consequence, account.accurate];
      if (!effect) {
        effect = observed;
        replay(result);
        rewind(result, before);
      }
      assert.deepEqual(observed, effect);
      if (verdict === input.recommendation?.verdict && citations.join('+') === input.recommendation.citations.join('+')) {
        replay(result);
        example.result = {
          revision: result.public.at, verdict: account.testimony.verdict,
          citations: account.testimony.citations, accurate: account.accurate, warranted: account.warranted,
        };
      }
      if (account.warranted) justified.push(citations.join('+'));
    }
    verdicts[verdict] = { effect, justified };
  }
  return {
    ...(example ? { example } : {}),
    hour: state.public.view.hour, orders, deadline: c.deadline, site: cells[site].label,
    gate: cells[c.gate].label, clue, cost, finding: view.council.finding, impact, truth, rejected, verdicts,
  };
}

// Execute the same ordered requests in the browser with the shipped WASM and
// the pinned production WASI bridge. Compare complete replies, including errors.
async function compareBrowser(page, requests, replies, bridge, origin) {
  const url = origin + '/verified-table.mjs';
  const worker = page.workers().find((w) => w.url().includes('/solo.worker-'));
  assert.ok(worker, 'Missing the dedicated solo worker');
  await page.context().route(url, (route) => route.fulfill({ contentType: 'text/javascript', body: bridge }));
  const actual = await worker.evaluate(async ({ url, requests }) => {
    const { runTable } = await import(url);
    const wasm = await WebAssembly.compile(await (await fetch('/table.wasm')).arrayBuffer());
    const results = requests.map((q) => runTable(wasm, q));
    const data = new TextEncoder().encode(JSON.stringify(results));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
  }, { url, requests });
  assert.deepEqual(actual, Array.from(createHash('sha256').update(JSON.stringify(replies)).digest()));
}

export async function observe({ page, input }, files) {
  const read = (file) => files ? files[file] : readFile(new URL(file, import.meta.url), 'utf8');
  const { featured } = JSON.parse(await read('starts.json'));
  const { inputs } = featured.find((item) => item.id === input.start);
  const { pack, mode, scenario } = inputs;
  const requests = [], replies = [];
  function call(request) {
    const reply = JSON.parse(execFileSync(process.env.TELL_SPEC_ENGINE, {
      input: JSON.stringify(request), maxBuffer: 8 * 1024 * 1024,
    }));
    requests.push(request);
    replies.push(reply);
    return reply;
  }
  const origin = process.env.TELL_SPEC_ORIGIN;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  await page.goto(origin + '/solo/#example=' + encodeURIComponent(input.path === 'exercise' ? input.exercise : input.start));
  await page.locator('#head[data-step]').waitFor();
  const saved = await savedGame(page);
  assert.equal(await page.locator('#head').getAttribute('data-step'), String(saved.journal.entries.length));
  const day = watch(call, { pack, mode, scenario, seed: input.seed });
  let state = day.opening;
  if (input.departure) {
    const { from, patrol } = input.departure;
    const fire = state.public.view.cases[0].first;
    state = day.order(state, { Close: [fire, 0, day.site(from)] });
    state = day.order(state, { Patrol: day.cells[day.site(patrol)].zone });
    state = day.order(state, 'EndHour');
    day.rewind(state, day.opening);
  }
  if (input.path === 'exercise') {
    const { council } = state.public.view;
    const fire = state.public.view.cases[council.case].first;
    state = day.order(state, { Ranged: fire });
    state = day.order(state, { Investigate: council.case });
    state = day.order(state, 'EndHour');
    state = day.order(state, { Deploy: [input.unit, day.site(input.scout)] });
    state = day.order(state, { Observe: input.unit });
  }
  assert.equal(await page.locator('#world .site').count(), day.cells.length);
  if (inputs.seed !== undefined) {
    assert.deepEqual(saved, state.room);
  } else {
    const fresh = call({ op: 'start', pack, mode, scenario, seed: saved.journal.setup.seed });
    assert.deepEqual(saved, fresh.room);
  }
  let observed;
  switch (input.path) {
    case 'learn': observed = learn(day, input); break;
    case 'play': observed = play(day, call, input.policies); break;
    case 'exercise': observed = lastOrder(day, call, state, input); break;
    case 'council':
      if (!input.departure) state = day.order(state, 'EndHour');
      observed = council(day, state, input, JSON.parse(await read('councils.json')));
      break;
    default: throw Error('Unsupported path');
  }
  await compareBrowser(page, requests, replies, await read('table.mjs'), origin);
  return observed;
}
