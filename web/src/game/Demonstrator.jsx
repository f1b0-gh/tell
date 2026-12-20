import { createSignal, Show } from 'solid-js';
import { councilLabels, place } from './display.js';
import { exerciseAt, howItWorks } from './openings.js';
import { Comparison, Decision, Verification } from './Inspector.jsx';
import Experiment from './Experiment.jsx';

const topics = {
  Decision: { label: 'Orders', tools: 'libara · value of information' },
  Knowledge: { label: 'Evidence', tools: 'OKF · public story graph' },
  Verification: { label: 'Replay', tools: 'Astrok · lo-spec · Aeneas · Lean' },
  Authority: { label: 'Permissions', tools: 'lo-pdp · Dogwood · lo-policy-journal' },
  Resilience: { label: 'Lost reply', tools: 'lo-sim · HTTP · SQLite' },
};

const groups = [
  { title: 'Your game', items: ['Decision', 'Knowledge', 'Verification'] },
  { title: 'Test room', items: ['Authority', 'Resilience'] },
];

function Choice(props) {
  const { game, actions, reviewing } = props.data;
  const exercise = exerciseAt(game);
  const target = exercise?.protect;
  const barrier = actions.find((a) => a.kind === 'Prevent' && a.arg === target);
  const gate = actions.find((a) => a.kind === 'CheckRegister');
  const site = (i) => place(game.pack, game.cells[i]) || game.cells[i].label;
  return (
    <>
      {game.information ? (
        <>
          {barrier && gate && !reviewing && (
            <>
              <h3>What is the last order worth?</h3>
              <p>Protect {site(target)} or check {councilLabels(game.view.council).name}’s alibi before the courier leaves. Preview either job for free, then confirm on the map.</p>
              <div class="demo-pair">
                <button data-do="demo-barrier" data-id={target}>Preview barrier · {game.cells[target].label}</button>
                <button data-do="register">Preview register · {game.cells[gate.arg].label}</button>
              </div>
            </>
          )}
          <p>libara weighs the possible readings against the loss table. Change the order price or the quality of the record to see when the recommendation changes.</p>
          <Decision data={props.data} />
        </>
      ) : (
        <>
          <h3>What changed?</h3>
          <p>{game.events.find((e) => e.revision === game.at)?.text ?? 'The watch begins.'} · {game.view.orders} orders remaining</p>
          {game.comparison ? <Comparison game={game} /> : (
            <p>Open Evidence to see which claims the watch can support. After both votes, compare the cost and evidence of the two endings.</p>
          )}
          {exercise && game.at > exercise.at &&
            <button data-do="seek" data-id={exercise.at}>Review the last order · Decision {exercise.at}</button>}
        </>
      )}
      <button class="plain" onClick={() => props.go('Knowledge')}>Follow the evidence →</button>
    </>
  );
}

const relations = {
  follows: 'follows', same_case_as: 'concerns the same fire as', challenges: 'challenges',
  qualifies: 'qualifies', corroborates: 'corroborates', cites: 'cites',
  supported_by: 'is supported by', revealed_by: 'was revealed by',
};

function Knowledge(props) {
  const { game, reviewing } = props.data;
  const { at } = game;
  const cast = game.view.council && councilLabels(game.view.council);
  // Only follow endpoints present in this public prefix. Never retain nodes
  // from a later position when the player rewinds.
  const nodes = game.story.filter((n) => n.revision <= at);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const name = (n) => cast?.sources[n.id] ?? (n.id === cast?.claim ? 'The charge'
    : n.kind === 'decision' ? 'Decision ' + n.revision : n.kind + ' · ' + n.id);
  const edges = nodes.flatMap((source) => source.links.filter((l) => byId.has(l.target))
    .map((l) => ({ source, target: byId.get(l.target), verb: relations[l.relation] })));
  const start = nodes.findLast((n) => n.revision === at && n.kind !== 'decision')
    ?? byId.get(cast?.claim) ?? nodes.at(-1);
  if (!start) return <p>No evidence has been disclosed at this decision.</p>;
  const [selected, select] = createSignal(start);
  return (
    <>
      <h3>Which accounts agree?</h3>
      <p>Rust reads the links authored in OKF. Follow one in either direction or rewind to see what the watch knew.</p>
      <div class="demo-graph">
        <label>Disclosed items · {nodes.length}
          <select value={selected().id} onChange={(e) => select(byId.get(e.currentTarget.value))}>
            {nodes.map((n) => <option value={n.id}>{name(n)}</option>)}
          </select>
        </label>
        <Show keyed when={selected()}>
          {(node) => (
            <div class="demo-node" aria-live="polite">
              <small>{node.kind} · Decision {node.revision}</small>
              <p>{node.text}</p>
              {edges.filter(({ source, target }) => source === node || target === node).map(({ source, target, verb }) => (
                <button class="demo-edge" onClick={() => select(node === source ? target : source)}>
                  <span>{name(source)}</span> <em>{verb} →</em> <span>{name(target)}</span>
                </button>
              ))}
              {!edges.some((edge) => edge.source === node || edge.target === node) &&
                <small>No disclosed links at this decision.</small>}
            </div>
          )}
        </Show>
      </div>
      {game.comparison && <Comparison game={game} />}
      <details>
        <summary>Study this evidence with Ladyness or MCP</summary>
        <p>Save public snapshots before and after a discovery. The optional read-only study compares the links added or withdrawn. The files stay on your device.</p>
        {!reviewing && !game.outcome?.sealed
          ? <button data-do="download">Download public snapshot</button>
          : <p>Return to the latest solo decision to export.</p>}
        <a href="https://github.com/f1b0-gh/tell/blob/main/docs/agent.md#practice-with-ladyness" target="_blank" rel="noopener">Study instructions ↗</a>
      </details>
    </>
  );
}

function Check(props) {
  const [result, setResult] = createSignal('');
  async function check() {
    setResult('checking');
    try { setResult(await props.data.replay()); }
    catch { setResult('failed'); }
  }
  const feedback = {
    checking: 'Replaying…', matched: 'Match · the replay reproduced the displayed position and its public evidence.',
    changed: 'The save changed. Reload the watch before checking again.',
    different: 'Mismatch · the replay differs from this position.', failed: 'Replay unavailable. Check this device’s saved watch.',
  };
  return (
    <>
      <h3>Can you reproduce this decision?</h3>
      <p>Ask the Rust engine in the Astrok worker to replay the saved orders up to decision {props.data.game.at}. This check reads the save without writing to it.</p>
      <button onClick={check} disabled={result() === 'checking'}>Replay and compare</button>
      <strong role="status">{feedback[result()]}</strong>
      <h4>What supports the council’s judgment?</h4>
      <p>lo-spec compares selected days in native Rust and browser WebAssembly. Aeneas translates the Rust rule for Lean to check which combinations of evidence and citations justify each recommendation.</p>
      <Verification expanded />
      <details>
        <summary>How are the graph and its inputs tested?</summary>
        <p>Separate Rust probes use lo-parser-json to reject malformed input and lo-sharedlog to compare incremental updates with a full replay at every step of two fixed watches.</p>
        <a href="https://github.com/f1b0-gh/tell/blob/main/docs/demonstrator.md#optional-live-room-and-research-checks" target="_blank" rel="noopener">Reproduce the probes ↗</a>
      </details>
      <a href={import.meta.env.BASE_URL + 'evidence/'} target="_blank" rel="noopener">Explore the proof trail in the field guide ↗</a>
    </>
  );
}

export default function Demonstrator(props) {
  const { demo } = props.data;
  const [topic, setTopic] = createSignal(demo.topic ?? 'Decision');
  let nav;
  function go(name) {
    demo.topic = name;
    setTopic(name);
    nav.closest('.records').scrollTop = 0;
    nav.querySelector('[data-topic="' + name + '"]').focus({ preventScroll: true });
  }
  return (
    <div class="demonstrator">
      <div class="demo-nav" ref={(el) => { nav = el; }}>
        {groups.map(({ title, items }) => (
          <div role="group" aria-label={title}>
            <strong>{title}</strong>
            {items.map((name) => (
              <button data-topic={name} aria-pressed={String(topic() === name)} onClick={() => go(name)}>{topics[name].label}</button>
            ))}
          </div>
        ))}
      </div>
      <div class="demo-body">
        <Show keyed when={topic()}>
          {(name) => (
            <section class="demo-panel" aria-label={topics[name].label}>
              <strong class="demo-tools">{topics[name].tools}</strong>
              {name === 'Decision' && <Choice data={props.data} go={go} />}
              {name === 'Knowledge' && <Knowledge data={props.data} />}
              {(name === 'Authority' || name === 'Resilience') && <Experiment demo={demo} topic={name} />}
              {name === 'Verification' && <Check data={props.data} />}
            </section>
          )}
        </Show>
        <div class="demo-footer">
          <button class="plain" data-do="exit-demo">Hide “{howItWorks.title}” for this game</button>
        </div>
      </div>
    </div>
  );
}
