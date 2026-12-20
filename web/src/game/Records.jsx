import { Inquiry } from './Council.jsx';
import Inspector from './Inspector.jsx';
import { lockedVote, apple, clues, icon, origins, packs, pct, place } from './display.js';
import { openingTradeoff } from './first-watch.js';
import { meter, opponentEstimate, watchReport } from './reports.jsx';

const terms = {
  observation: 'Observation', allegation: 'Allegation', evidence: 'Evidence',
  hypothesis: 'Hypothesis', disclosure: 'Result',
};
const relations = {
  follows: 'First report', same_case_as: 'First report', supported_by: 'Supporting clue',
  corroborates: 'Corroborates', cites: 'Cited source', challenges: 'Challenges the claim', qualifies: 'Related claim',
};

export function WatchViews(props) {
  return (
    <div class="record-nav" role="group" aria-label="Watch views">
      <button aria-pressed={String(!props.reading)} data-do={props.reading ? 'dismiss' : undefined}>
        <span innerHTML={icon('map', 20)} /> Map
      </button>
      <button aria-pressed={String(!!props.reading)} data-do={props.reading ? undefined : 'journal'}>
        <span innerHTML={icon('journal', 20)} /> Journal
      </button>
    </div>
  );
}

function Replay(props) {
  const { game, canBranch } = props.data;
  const { at, revision } = game;
  return (
    <div class="journal-controls">
      <div class="row scrubber">
        <button data-do="seek" data-id={at - 1} aria-label="Previous decision" disabled={!at}
          innerHTML={icon('back')} />
        <label>
          Decision {at} of {revision}
          <input type="range" id="scrub" min="0" max={revision} value={at} disabled={!revision} />
        </label>
        <button data-do="seek" data-id={at + 1} aria-label="Next decision" disabled={at >= revision}
          innerHTML={icon('arrow')} />
      </div>
      {at < revision && (
        <div class="row wrap">
          <button data-do="live">{game.local ? 'Back to latest' : 'Back to live'}</button>
          {canBranch && <button class="primary" data-do="branch">Branch from here</button>}
        </div>
      )}
    </div>
  );
}

function estimate(fc, i) {
  const now = fc.origins[i];
  const before = fc.without_investigation?.[i];
  const mismatch = fc.mismatches.includes(i);
  // Compare the same observation with and without its paid clue. The host
  // computes both distributions. Only show the largest positive change.
  const gain = before && now.map((value, j) => value - before[j]);
  const changed = gain ? gain.findIndex((value) => value > 0 && value === Math.max(...gain)) : -1;
  return (
    <div class="origin-report">
      <h4>Origin estimate</h4>
      {!mismatch && changed >= 0 && (
        <p class="shift">
          {origins[changed]} cause · <strong>{pct(before[changed])} → {pct(now[changed])}</strong>
          <small>Before and after investigation</small>
        </p>
      )}
      {origins.map((o, n) => meter(o, now[n] / 100, pct(now[n]), n))}
      {mismatch && <p>The clues did not fit the model. The prior estimate stands.</p>}
    </div>
  );
}

export function Records(props) {
  const { game, aids, actions, readOnly, zoneTitle, flareChance, current } = props.data;
  const { view, cells, story: nodes } = game;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const step = (n) => n.revision ? 'Decision ' + n.revision : 'Dawn';
  const claim = byId.get('accusation');
  const playing = view.phase === 'Playing';
  const revealed = view.phase === 'Revealed';
  const outcome = revealed && game.outcome && !game.outcome.sealed ? game.outcome : null;
  const tradeoff = openingTradeoff(game);
  // Preserve the host's incident handles while showing the latest report first.
  const cases = view.cases.map((incident, i) => ({ incident, i })).reverse();
  const latest = cases[0]?.incident;
  const lastSite = latest && cells[latest.first];
  const where = lastSite && (place(game.pack, lastSite) || lastSite.label);
  const recent = cases.length > 1 && latest.spotted === view.hour;
  const ballot = outcome && lockedVote(game);
  let body, history;

  function focus(selector) {
    const entry = body.querySelector(selector);
    entry?.focus({ preventScroll: true });
    entry?.scrollIntoView({ block: 'center' });
  }

  // Evidence links only move the reader. A replay control explicitly seeks.
  function trace(id) {
    history.open = true;
    focus('[data-node="' + CSS.escape(id) + '"]');
  }
  function site(id) {
    const cell = cells[id];
    if (!cell) return;
    const label = [place(game.pack, cell), cell.label].filter(Boolean).join(' · ');
    return (
      <button class="plain record-site" data-do="story-cell" data-id={id}
        aria-label={'Show on map · ' + label}>{label} ↗</button>
    );
  }

  function warning(incident, i) {
    if (!playing) return null;
    if (!incident.warning)
      return incident.clue && view.spot_chance > 0 ? <p>No remaining flare window.</p> : null;
    const { cell, due } = incident.warning;
    const ready = actions.some((a) => a.command.Prevent === cell);
    return (
      <div class="flare-report">
        <strong>Flare · </strong>{site(cell)}
        {due < view.hour ? 'Window closed after hour ' + due + '.'
          : view.barriers[cell] ? 'Protected by a barrier.'
          : <>
            <p>{flareChance(i)}% risk at the end of hour {due} if clear and unprotected.</p>
            {ready && !readOnly ? <button data-do="protect" data-id={cell}>Preview barrier at {cells[cell].label}</button>
              : !current(cell) ? <p>Observe the site again before building.</p> : null}
          </>}
      </div>
    );
  }

  function caseNote(incident, i) {
    const result = byId.get('result-' + i);
    const theory = byId.get('cause-' + i);
    const prints = byId.get('trace-' + i);
    const source = result ?? theory ?? prints ?? byId.get('sign-' + i) ?? byId.get('case-' + i);
    const signs = [...new Set([incident.weak, incident.clue].filter(Boolean))];
    const canInvestigate = playing && !readOnly && actions.some((a) => a.command.Investigate === i);
    return (
      <section class="case-note" tabindex="-1" data-case={i}>
        <div class="row spread wrap">
          <h3>{site(incident.first)}</h3>
          <small>{recent && playing && incident === latest ? 'New report · ' : ''}Case {i} · Seen in hour {incident.spotted}</small>
        </div>
        <dl>
          <dt>Clues</dt>
          <dd>
            {prints && !incident.clue ? prints.text : signs.length
              ? signs.map((sign) => sign === 'Trace' && claim ? 'Boot prints' : clues[sign]).join(' · ')
              : !playing ? 'No clues collected.' : incident.handled ? 'No clues yet.' : 'Contain a front to investigate.'}
          </dd>
          <dt>{result ? 'Confirmed' : 'Theory'}</dt>
          <dd>{result?.text ?? theory?.text ?? 'Cause unknown.'}</dd>
          {result && ballot && (
            <>
              <dt>Your call</dt>
              <dd>{ballot.calls[i] || 'Unsure'}</dd>
            </>
          )}
          {incident.lead && !result && (
            <>
              <dt>Lead</dt>
              <dd>{incident.lead.map(zoneTitle).join(' or ')}. {i === 0
                ? 'This lead cannot identify an arsonist.'
                : 'If hostile, one is the home zone. Innocent incidents also produce leads.'}</dd>
            </>
          )}
        </dl>
        {aids && !revealed && estimate(game.forecast, i)}
        {warning(incident, i)}
        <div class="case-actions row wrap">
          {canInvestigate && <button class="primary" data-do="investigate" data-id={i}>Preview investigation</button>}
          {source && <button class="plain follow-evidence" onClick={() => trace(source.id)}>Follow evidence →</button>}
        </div>
      </section>
    );
  }

  function council() {
    if (outcome) {
      return outcome.roots.some((r) => r.origin === 'Hostile')
        ? 'Someone set a fire. No evidence connects the culprit to Tell’s friends.'
        : 'No fire was deliberate. The accusation has no basis.';
    }
    if (revealed) return 'The council will disclose the findings at the end of the campaign.';
    if (cases.length < 2) return byId.get('opening-rule')?.text;
    return 'The fire reported at ' + where + ' is a separate incident. It could have been deliberate. No clue identifies Tell’s friends.';
  }

  function watch() {
    if (!view.briefing && !aids && !outcome) return null;
    return (
      <section class="watch-report" tabindex="-1">
        {outcome ? (
          <>
            <h3>{outcome.home == null ? 'No opponent was present'
              : outcome.roots.some((r) => r.origin === 'Hostile') ? 'An opponent struck' : 'An opponent was present but never struck'}</h3>
            {ballot && <p>Your call · {ballot.present ? 'Present' : 'Absent'}</p>}
            {aids && <p>Estimated presence before the vote · {pct(game.forecast.present)}</p>}
          </>
        ) : revealed ? <h3>Investigation sealed</h3> : null}
        {view.briefing && <h3>Watch readings</h3>}
        {watchReport(game)}
        {aids && !revealed && opponentEstimate(props.data)}
      </section>
    );
  }

  function decisions() {
    const events = new Map(game.events.map((e) => [e.revision, e]));
    const frames = new Map();
    for (const n of nodes) {
      if (!frames.has(n.revision)) frames.set(n.revision, []);
      frames.get(n.revision).push(n);
    }
    return (
      <details class="decision-log" ref={(el) => { history = el; }}>
        <summary>Decisions and discoveries</summary>
        <ol class="story-path">
          {[...frames].map(([revision, items]) => {
            const event = events.get(revision);
            const left = event?.delta.orders_left;
            return (
              <li>
                <h3>
                  <button data-do="seek" data-id={revision} disabled={game.at === revision}
                    aria-label={'Review ' + step(items[0])}>{step(items[0])}</button>
                  {event && <small>Hour {event.hour}</small>}
                </h3>
                {items.map((n) => (
                  <div class={'story-node ' + n.kind} tabindex="-1" data-node={n.id}>
                    {n.kind === 'decision' ? (
                      <>
                        <strong>{n.text}</strong>
                        {left != null && event.command !== 'EndHour' && !event.command.Ballot && !event.command.Testify &&
                          <span class="order-count">{left} {left === 1 ? 'order' : 'orders'} left</span>}
                      </>
                    ) : (
                      <>
                        <b>{terms[n.kind]}</b>
                        <p>{n.text}</p>
                      </>
                    )}
                    <div class="story-links">
                      {site(n.cell)}
                      {n.links.map(({ relation, target }) => (
                        <button class="record-link" data-do="story-link" onClick={() => trace(target)}>
                          {relation === 'revealed_by' ? step(byId.get(target)) : relations[relation]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </li>
            );
          })}
        </ol>
      </details>
    );
  }

  return (
    <>
      <header class="records-head">
        <span class="brand"><span innerHTML={apple} /><span class="title">Tell</span></span>
        <span class="meta">{packs[game.pack]}</span>
        <WatchViews reading />
        <span class="record-time">Hour {view.hour} / 12</span>
        <button data-do="dismiss" class="plain" aria-label="Close dialog" innerHTML={icon('x')} />
      </header>
      <div class="records" ref={(el) => { body = el; }}>
        <div class="record-page">
          <div class="record-title row spread wrap">
            <h2 id="dialog-title">Journal</h2>
            <Replay data={props.data} />
          </div>
          {(view.council || game.authority?.length > 0) &&
            <Inspector data={props.data} trace={trace} />}
          {tradeoff && playing && view.hour <= 2 && !recent &&
            <section class="tradeoff"><h3>Your last two orders in hour one</h3><p>{tradeoff}</p></section>}
          <div class={'casebook' + (playing ? '' : ' closed')}>
            <div class="case-list">
              {!view.cases.length && <p>No incidents reported yet.</p>}
              {cases.map(({ incident, i }) => caseNote(incident, i))}
            </div>
            <div class="watch-notes">
              {!playing && watch()}
              {view.council ? <Inquiry data={props.data} trace={trace} /> : claim && (
                <section class="dispute">
                  <h3>Disputed claim</h3>
                  <p>{claim.text}</p>
                  <h4>{outcome ? 'Findings' : 'What you can tell the council'}</h4>
                  <p>{council()}</p>
                  {!revealed && cases.length === 1 && byId.has('trace-0') && <p>The prints put someone at the site. They identify nobody.</p>}
                  <button class="plain follow-evidence" onClick={() => trace(claim.id)}>Trace the claim →</button>
                </section>
              )}
              {playing && watch()}
            </div>
          </div>
          {decisions()}
        </div>
      </div>
    </>
  );
}
