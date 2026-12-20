import { CouncilResult, Testimony } from './Council.jsx';
import { councilLabels, lockedVote, pct, unique, clues, icon as glyph, origins, readSign, roles, place, units, tactics, policyNotes } from './display.js';
import { meter } from './reports.jsx';
import { alpine as isAlpine, synopsis } from './scenario.js';

function icon(name, size) {
  return <span class="glyph" aria-hidden="true" innerHTML={glyph(name, size)} />;
}
function options(entries, value) {
  return entries.map(([id, text]) => (
    <option value={id} selected={id === value}>
      {text}
    </option>
  ));
}

// Render only the selected panel from the current public view. Session timing,
// polling and focus belong to the Solid watch and its controller.
export function panelContent({
  game,
  view,
  cells,
  actions,
  focusCell,
  order,
  tab,
  unit,
  choices,
  current,
  description,
  selectedCase,
  aids,
  policy,
  readOnly,
  reviewing,
  label,
  status,
  zoneName,
  zoneTitle,
  zones,
  alertAt,
  fires,
  position,
  flareChance,
  learning,
  follow,
}) {
  // Select only among complete commands supplied for this particular view.
  const alpine = isAlpine(game.pack);
  const tell = alpine && view.scenario === 'Trail';
  const names = {
    Ranged: 'Ranged',
    Close: 'Close',
    Investigate: 'Investigate',
    CheckRegister: 'Check register',
    Prevent: 'Build barrier',
    Patrol: 'Patrol',
    MovePost: 'Move post',
    Deploy: 'Deploy',
    Move: 'Move',
    Observe: 'Observe',
    Recall: 'Recall',
    Resupply: 'Resupply',
  };
  const verbs = { ...names, Ranged: 'Send ranged', Close: 'Send crew' };
  function choicesRow(kinds) {
    return (
      <div class="row wrap choices">
        {kinds.map((k) =>
          choices(k).length ? (
            <button data-do="pick" data-kind={k} aria-pressed={String(order?.kind === k)}>
              {names[k]}
            </button>
          ) : (
            ''
          ),
        )}
      </div>
    );
  }
  function responses() {
    const ranged = choices('Ranged')[0],
      close = choices('Close');
    const risk = unique(close.map((a) => a.preview.injury)).sort((a, b) => a - b);
    const levels = risk.length < 2 ? risk[0] + '%' : risk[0] + '–' + risk.at(-1) + '%';
    return (
      <div class="responses">
        <button
          data-do="pick"
          data-kind="Ranged"
          disabled={!ranged}
          aria-pressed={String(order?.kind === 'Ranged')}
        >
          <strong>
            {icon('ranged')} Ranged <small>×{view.ranged}</small>
          </strong>
          {ranged ? ranged.preview.success + '% to clear' : 'Unavailable'}
        </button>
        <button
          data-do="pick"
          data-kind="Close"
          disabled={!close.length}
          aria-pressed={String(order?.kind === 'Close')}
        >
          <strong>
            {icon('close')} Close <small>×{view.close}</small>
          </strong>
          {close.length ? '−1 level · ' + levels + ' risk' : 'Unavailable'}
        </button>
      </div>
    );
  }
  function sitePicker() {
    const sighting = view.seen[focusCell];
    const fire = sighting?.state.Fire;
    const alert = alertAt(focusCell);
    return (
      <>
        <div class="row spread">
          <select id="site" aria-label="Select cell">
            {options(
              cells.map((cell, i) => [i, cell.label + ' · ' + (place(game.pack, cell) || cell.terrain)]),
              focusCell,
            )}
          </select>
          <span class={`state ${fire && current(focusCell) ? 'hot' : ''}`}>
            {fire ? icon('fire', 16) : ''} {status(focusCell)}
          </span>
        </div>
        {view.barriers[focusCell] && <strong>Protected by a barrier</strong>}
        {alert ? (
          <p class="coop">
            Flare risk · {alert.chance}% at the end of hour {alert.due}. A barrier blocks the flare.
          </p>
        ) : (
          ''
        )}
      </>
    );
  }
  function siteDetails() {
    const c = cells[focusCell];
    return (
      <details class="site-details">
        <summary>Site details · {c.terrain}</summary>
        <p>Zone {zoneTitle(c.zone)} · Visibility {view.visibility[c.zone]} / 31
          {view.watched[c.zone] ? ' · Patrolled' : ''}
          {focusCell === view.post ? ' · Post' : ''}
        </p>
        <p>Value {c.value} · Access {c.access} · Sensitivity {c.sensitivity}</p>
        {c.links.length > 0 && <p>Pass to {c.links.map(label).join(', ')}</p>}
        {view.barriers_left != null && <p>Barriers left this hour · {view.barriers_left}</p>}
      </details>
    );
  }
  function previewDetail() {
    const { kind, arg, preview: p } = order;
    switch (kind) {
      case 'Ranged':
        return (
          <>
            Use one ranged supply. <strong>{p.success}% chance</strong> to clear the entire cell. No crew
            exposure.
          </>
        );
      case 'Close': {
        const pairs = choices(kind).map((a) => a.arg);
        const cover = view.units.some((u) => u.position.At === focusCell && u.endurance > 0);
        return (
          <>
            <div class="row">
              <label>
                Responder
                <select id="role">
                  {options(
                    unique(pairs.map((a) => a[1])).map((i) => [i, roles[i]]),
                    arg[1],
                  )}
                </select>
              </label>
              <label>
                Approach
                <select id="stage">
                  {options(
                    choices(kind)
                      .filter((a) => a.arg[1] === arg[1])
                      .map((a) => [a.arg[2], label(a.arg[2]) + ' · ' + a.preview.injury + '%']),
                    arg[2],
                  )}
                </select>
              </label>
            </div>
            <p>
              Reduce intensity by one. {cover ? 'Scout cover.' : 'No scout cover.'}{' '}
              <strong>{p.injury}% injury risk</strong> at hour’s end.{' '}
              {p.shift == null
                ? 'No second roll.'
                : 'Survivors face a separate ' + p.shift + '% risk after the wind shifts.'}
            </p>
          </>
        );
      }
      case 'Deploy':
      case 'Move': {
        const fits = choices(kind);
        const selector =
          tab === 'crew' ? (
            <label>
              Destination
              <select id="destination">
                {options(
                  fits.map((a) => [a.arg[1], description(a.arg[1])]),
                  arg[1],
                )}
              </select>
            </label>
          ) : (
            <label>
              Unit
              <select id="mover">
                {options(
                  fits.map((a) => [
                    a.arg[0],
                    units[a.arg[0]] + ' · ' + view.units[a.arg[0]].endurance + ' endurance',
                  ]),
                  arg[0],
                )}
              </select>
            </label>
          );
        return (
          <>
            {selector}
            <p>
              {units[arg[0]]} reaches {label(arg[1])}{' '}
              {arg[0] === 2
                ? 'next hour. Range 2.' + (view.briefing && view.hour < 11 ? ' Listens while active.' : '')
                : 'now. Observe separately to scan nearby cells.'}{' '}
              Costs 1 endurance.
            </p>
          </>
        );
      }
      case 'CheckRegister':
        return 'Send a runner to copy the register at North Gate before the courier leaves. One fewer order for patrols, barriers or rescues this hour.';
      case 'Investigate':
        return (
          `Examine case ${arg} at ${label(view.cases[arg].first)} for a clue to its origin.` +
          (view.scenario === 'Trail' ? ' The report also names two possible home zones.' : '') +
          (view.spot_chance
            ? ` Early surveys locate a possible flare (${flareChance(arg)}% if clear). A barrier costs another order.`
            : '')
        );
      case 'Patrol': {
        const where =
          `Watch the hatched zone around ${zoneName(arg)} this hour.` +
          (view.briefing && view.hour < 12 ? ' Listen for a signal at hour’s end.' : '');
        if (!aids || !p.patrol)
          return where + ' Extra visibility can divert a hostile start to another zone.';
        const { before_bp, after_bp, change_bp } = p.patrol;
        const largest = Math.max(...change_bp);
        const shift =
          largest > 0
            ? `${zoneName(change_bp.indexOf(largest))} sees the largest rise (+${largest / 100} percentage points).`
            : 'No other zone gains risk.';
        return `${where} Estimated attack chance here · ${pct(before_bp)} → ${pct(after_bp)}. ${shift}`;
      }
      case 'Prevent':
        return (
          (view.spot_chance
            ? 'Block spread and flare-ups for the rest of the day.'
            : 'Stop incoming spread for the rest of the day.') +
          ' Independent incidents can still start here.' +
          (view.barriers_left != null ? ' Barriers left this hour · ' + view.barriers_left + '.' : '')
        );
      case 'MovePost':
        return 'Move your post and all docked units here. Each fit crew member takes 15 fatigue.';
      case 'Observe':
        return `Check all cells within ${arg === 2 ? 'two steps' : 'one step'} of ${units[arg]}. Costs 1 endurance.`;
      case 'Resupply':
        return 'Restore endurance to 8 at the post.';
      case 'Recall':
        return 'Return to the post at the start of the next hour.';
    }
  }
  function previewBox() {
    if (!order) return !view.orders && !follow ? <p>Orders spent. End the hour to get a new budget.</p> : '';
    const { kind, preview: p } = order;
    const help = ['Close', 'Ranged', 'Investigate'].includes(kind) ? (
      <button class="explain" data-do="explain" data-article={kind}>
        {kind === 'Close' ? 'Why this risk?' : 'How does this work?'}
      </button>
    ) : (
      ''
    );
    return (
      <section class="preview" tabindex="-1">
        {previewDetail()}
        <div class="row spread line-item">
          <span>
            <strong>{view.orders === 1 ? 'Last order' : '1 order'}</strong>
            {kind === 'Close' && (
              <b class="compact-risk">
                {label(order.arg[2])} · {p.injury}% injury
              </b>
            )}
            {kind === 'Ranged' && <b class="compact-risk">{p.success}% to clear</b>}
            <small>{p.signal ? '+' + p.signal + ' visibility · ' + zoneName(p.zone) : 'No visibility'}</small>
          </span>
          <button class="primary" data-do="commit" disabled={readOnly()}>
            {verbs[kind]}{kind === 'Prevent' ? ' at ' + label(order.arg) : ''} {icon('arrow', 17)}
          </button>
        </div>
        {help}
      </section>
    );
  }
  function hint() {
    if (!aids || !view.orders) return '';
    const active = fires();
    if (view.reports.some(Boolean)) return 'Send a scout to the reported zone, then observe.';
    if (game.at === 0 && view.briefing?.intensity === 2) {
      return 'Close needs two orders for this fire. One successful Ranged shot can clear it.';
    }
    if (active.length)
      return 'Contain the fire before it spreads. Keep the crew safe first, then protect your five settlements.';
    const threat = view.cases
      .map((c) => c.warning)
      .filter((w) => w && w.due >= view.hour && !view.barriers[w.cell])
      .sort((a, b) => a.due - b.due)[0];
    if (threat)
      return `A flare could reach ${label(threat.cell)} at the end of hour ${threat.due}. Check the Journal before ending the hour.`;
    if (view.briefing && view.hour <= 2 && actions.some((a) => a.command.Investigate === 0)) {
      return 'Compare the opening risk with the cost of a survey and barrier. A patrol can listen for activity instead.';
    }
    if (view.spot_chance && actions.some((a) => a.kind === 'Investigate'))
      return 'Investigate early to locate a possible flare. A barrier costs one more order.';
    if (actions.some((a) => a.kind === 'Investigate'))
      return 'Investigation can guide your next patrol. Compare the clues and estimates in the Journal.';
    if (view.units.some((u) => u.position.At != null))
      return 'Observe with deployed units under Crew. Recall them before endurance runs out.';
    return 'No current sightings. Select a clear cell to build a barrier, scout under Crew or advance the clock.';
  }
  function ordersPanel() {
    const threat = current(focusCell) && view.seen[focusCell].state.Fire;
    const c = view.cases[selectedCase];
    const extra = ['CheckRegister', 'Investigate', 'Prevent', 'Deploy', 'Move', 'Patrol', 'MovePost'];
    const message = follow ? '' : hint();
    const opening = game.at === 0 && aids && synopsis(game.pack, view.scenario);
    return (
      <>
        {opening && (
          <div class="hint synopsis">
            <strong>{opening.title}</strong>{opening.story}
            {alpine && <p>Protect five villages until dusk. {tell && 'The council will ask what started each fire and whether an arsonist was here.'}</p>}
          </div>
        )}
        {view.council && !follow?.runner && (view.hour <= view.council.deadline || focusCell === view.council.gate) && (
          <button class="case-link" data-do="inquiry">
            {icon('journal')} {councilLabels(view.council).name} · {view.council.finding ? 'Read the gate record' :
              view.hour < view.council.deadline ? 'Two conflicting accounts' :
              view.orders ? 'Courier leaves this hour' : 'No copy of the register'} {icon('arrow', 16)}
          </button>
        )}
        {sitePicker()}
        {threat ? responses() : ''}
        {!threat ? choicesRow(extra) : ''}
        {previewBox()}
        {threat ? choicesRow(extra) : ''}
        {c && (
          <button class="case-link" data-do="forecast" data-id={selectedCase}>
            {icon('journal')} Case {selectedCase} · {c.warning && c.warning.due >= view.hour && !view.barriers[c.warning.cell]
              ? 'Flare risk at ' + label(c.warning.cell) + ' · ' + flareChance(selectedCase) + '%'
              : 'Review evidence'} {icon('arrow', 16)}
          </button>
        )}
        {view.reports.some(Boolean) ? (
          <p class="coop">
            Disturbance reported near{' '}
            {zones()
              .filter((z) => view.reports[z])
              .map(zoneName)
              .join(', ')}
            .
          </p>
        ) : (
          ''
        )}
        {message ? (
          <div class="hint">
            <strong>{game.at === 0 ? 'Dawn briefing' : 'Field tip'}</strong> {message}
          </div>
        ) : (
          ''
        )}
        {siteDetails()}
        {game.canAdvance && !readOnly() && !follow?.action && (
          <button data-do="advance">Skip quiet hours · Unused orders expire →</button>
        )}
      </>
    );
  }
  function evidence(c, i) {
    const explain = (sign) => aids && alpine ? readSign(sign, i === 0) : clues[sign];
    return (
      <div class="evidence">
        <strong>
          Case {i} · {label(c.first)}
        </strong>{' '}
        <span class="meta">sighted in hour {c.spotted}</span>
        {c.weak ? <p>First impression · {explain(c.weak)}</p> : ''}
        {c.clue ? <p>Investigation · {explain(c.clue)}</p> : ''}
        {c.lead ? (
          <p>
            Lead · {c.lead.map(zoneTitle).join(' or ')}. {i === 0 && alpine
              ? 'The first fire is never deliberate. This lead cannot identify an arsonist.'
              : 'If hostile, one is the home zone. Innocent incidents also produce leads.'}
          </p>
        ) : (
          ''
        )}
        {!c.clue && !c.weak ? (
          <p>{c.handled ? 'Ready to investigate.' : 'Contain a front to investigate.'}</p>
        ) : (
          ''
        )}
      </div>
    );
  }
  function crewPanel() {
    return (
      <>
        <h2>Scouting units</h2>
        <div class="row wrap units">
          {view.units.map((u, n) => (
            <button data-do="unit" data-id={n} aria-pressed={String(unit === n)}>
              <strong>{units[n]}</strong>
              {position(u)}
              <small>{u.endurance}/8</small>
            </button>
          ))}
        </div>
        {choicesRow(['Deploy', 'Move', 'Observe', 'Recall', 'Resupply'])}
        {previewBox()}
        <p class="meta">Each action and hour away costs one endurance. Lookouts travel for one hour.</p>
        <h2>Crew fatigue</h2>
        {view.crew.map((c, n) =>
          meter(
            roles[n],
            c.fatigue,
            !c.fit ? 'Out' : c.fatigue + (c.committed ? ' · Busy' : ''),
            c.fatigue >= 80 || !c.fit ? 2 : 0,
          ),
        )}
        <p>
          Supplies · {view.ranged} ranged, {view.close} close
        </p>
        <details class="zone-details">
          <summary>Visibility by zone</summary>
          {zones().map((z) => (
            <div class="row spread">
              <strong>{zoneTitle(z)}</strong>
              {view.visibility[z]} / 31 {view.watched[z] ? '· Patrolled' : ''}{' '}
              {view.reports[z] ? '· Alert' : ''}
            </div>
          ))}
        </details>
      </>
    );
  }
  function delegationPanel() {
    if (!game.delegation || reviewing()) return '';
    if (game.delegation === 'revoked') return <p>Investigator access revoked.</p>;
    if (view.hour > 5) return <p>The investigator window ended after hour 5.</p>;
    const active = game.delegation === 'granted';
    return (
      <>
        <h2>Local investigator</h2>
        <p>
          During hours 3–5 an external agent can see your board and spend up to two of your orders
          investigating cases. You keep control of all other orders and the ballot.
        </p>
        <button data-do="delegate">{active ? 'Show investigator token' : 'Grant investigator access'}</button>
        {active ? <button data-do="revoke">Revoke for the rest of this game</button> : ''}
      </>
    );
  }
  function observerPanel() {
    if (game.mode !== 'solo' || reviewing()) return '';
    if (game.local) return <button data-do="snapshot">Share a public snapshot</button>;
    if (game.observer === 'revoked') return <p>Observer access revoked.</p>;
    if (!game.observer) return '';
    const active = game.observer === 'granted';
    return (
      <>
        <h2>Read-only adviser</h2>
        <p>Share the public board, decisions and final result with an MCP client.
          The adviser can explain your options. It cannot spend orders or vote.</p>
        <button data-do="share">{active ? 'Show observer token' : 'Grant observer access'}</button>
        {active && <button data-do="unshare">Stop sharing for the rest of this game</button>}
      </>
    );
  }
  function agentPanel() {
    return (
      <>
        <h2>Delegate one move</h2>
        <p>The agent can spend one order or end the hour. You keep control of the next move.</p>
        <label>
          Policy<select id="policy">{options(Object.entries(tactics), policy)}</select>
        </label>
        <p class="policy-note" aria-live="polite">{policyNotes[policy]}</p>
        <button class="primary" data-do="auto" disabled={readOnly()}>
          Run one step {icon('arrow')}
        </button>
        {observerPanel()}
        {delegationPanel()}
      </>
    );
  }

  function ballotPanel() {
    const values = [['', 'Unsure'], ...origins.map((o) => [o, o])];
    return (
      <>
        <h2>{view.hour < 12 ? 'Watch cut short' : 'At dusk'}</h2>
        {game.relief && <p class="hint">The relief watch played decisions {game.relief.from + 1}–{game.relief.to}.
          Review them in the Journal. You decide what to tell the council.</p>}
        <p>
          {tell && !view.council && 'Gessler wants a name. Your evidence can’t identify Tell’s supporters. '}
          {alpine
            ? 'The council asks what caused each fire. Hostile means someone set it on purpose. Was an arsonist here, even if they never struck?'
            : 'Was an opponent present at any point? A quiet opponent still counts. Assign a cause to each incident you saw.'}
        </p>
        <form id="ballot">
          <fieldset class="vote-choice">
            <legend>Opponent present?</legend>
            {learning && <p class="meta">Your estimate for the whole day · {pct(game.forecast.present)}</p>}
            <div class="row">
              <label>
                <input type="radio" name="present" value="yes" required /> Yes
              </label>
              <label>
                <input type="radio" name="present" value="no" required /> No
              </label>
            </div>
          </fieldset>
          {view.cases.map((c, i) => (
            <section class="case">
              {evidence(c, i)}
              {learning && (
                <p class="meta">Estimated cause · {origins.map((o, n) => o + ' ' + pct(game.forecast.origins[i][n])).join(' · ')}</p>
              )}
              <label>
                Cause of case {i}
                <select name="calls">{options(values, '')}</select>
              </label>
            </section>
          ))}
          {view.council && <Testimony game={game} readOnly={readOnly()} />}
          <p class="meta">
            Locking your answers is final.
            {game.mode === 'campaign' ? ' The full investigation stays sealed until the campaign ends.' : ''}
          </p>
          <button class="primary" disabled={readOnly()}>
            Lock ballot
          </button>
        </form>
        {observerPanel()}
      </>
    );
  }
  const flareResults = {
    Cold: 'No flare',
    Occupied: 'Site occupied',
    Blocked: 'Barrier stopped a flare',
    Flared: 'New front ignited',
  };
  const reasons = {
    Absent: 'No opponent',
    Cooldown: 'Recovering after a strike',
    Waiting: 'Waited for an opportunity',
    Deterred: 'No attractive target remained',
  };
  function reportPanel() {
    const { score, unresolved, sealed, decisions, observed, roots, home, profile } = game.outcome;
    const ballot = lockedVote(game);
    return (
      <>
        <h2>{score.survived ? 'Watch complete' : 'Defeat'}</h2>
        {!score.survived ? (
          <p>
            {score.casualties >= 4 ? 'The last crew member fell.' : 'Three settlements fell.'} The watch ended
            in hour {view.hour}.
          </p>
        ) : (
          ''
        )}
        <div class="summary">
          {[
            ['Crew lost', score.casualties],
            ['Settlements lost', score.settlements],
            ['Lost value', score.loss],
            ['Unresolved', unresolved],
          ].map(([k, v]) => (
            <span>
              {k}
              <b>{v}</b>
            </span>
          ))}
        </div>
        <p class="meta">
          Crew safety ranks first. Survival, settlement losses, lost value and correct calls break ties in
          that order.
        </p>
        {sealed ? (
          <>
            <p>The investigation stays sealed until the end of the campaign.</p>
            <button class="primary" data-do="next">
              Begin day {game.day + 1} {icon('arrow')}
            </button>
          </>
        ) : (
          <>
            {game.outcome.council && <CouncilResult game={game} />}
            <h2>What happened</h2>
            {tell && !game.outcome.council && (
              <p class="hint">
                <strong>The watch’s report</strong>
                {home == null
                  ? 'There was no arsonist in the valley. The bailiff’s accusation had no basis.'
                  : roots.some((r) => r.origin === 'Hostile')
                    ? 'Someone set a fire deliberately. The evidence does not link the culprit to Guillaume Tell.'
                    : 'An arsonist was in the valley but never struck. The fires give the bailiff no grounds to accuse Tell’s friends.'}
              </p>
            )}
            <p>
              {home == null
                ? 'No opponent was present.'
                : (profile || 'Opportunist') + ' was based in zone ' + zoneName(home) + '.'}
              {' '}Your presence call was {score.presence_correct ? 'correct' : 'incorrect'}.
            </p>
            <p>
              {score.correct} of {observed.length} origins correct. {roots.length - observed.length} unseen.
            </p>
            {roots.map((root, i) => {
              const handle = observed.indexOf(i);
              return (
                <div class="case">
                  <b>
                    Hour {root.hour} · {label(root.cell)} · {root.origin}
                  </b>
                  <p>
                    {handle === -1
                      ? 'Unseen'
                      : 'Case ' + handle + (ballot ? ' · Voted ' + (ballot.calls[handle] || 'unsure') : '')}
                  </p>
                </div>
              );
            })}
            <h2>Decisions</h2>
            {game.insights.map((s) => (
              <p>{s}</p>
            ))}
            {decisions.map((d) => (
              <div class="meta">
                Hour {d.hour} · {reasons[d.action] ?? 'Struck ' + label(d.action.Strike)}
              </div>
            ))}
            {game.days > 1 ? (
              <>
                <h2>Campaign</h2>
                {game.summary.map((s, i) => {
                  const day = game.history[i] ?? game.outcome;
                  return (
                    <details>
                      <summary>
                        Day {i + 1} · {s.casualties} crew lost · {s.settlements} settlements lost ·{' '}
                        {s.correct} correct
                      </summary>
                      <p>
                        Presence call {s.presence_correct ? 'correct' : 'incorrect'} · Lost value {s.loss}
                      </p>
                      {day.roots.map((r, j) => (
                        <p>
                          Hour {r.hour} · {label(r.cell)} · {r.origin}
                          {day.observed.includes(j) ? '' : ' · Unseen'}
                        </p>
                      ))}
                      {(day.spots ?? []).map((spot) => (
                        <p>
                          Hour {spot.warning.due} · {label(spot.warning.cell)} · {flareResults[spot.result]}
                        </p>
                      ))}
                    </details>
                  );
                })}
              </>
            ) : (
              ''
            )}
            <button class="primary" data-do="setup">
              New game
            </button>
          </>
        )}
        <button data-do="replay">Review what you saw</button>
        {observerPanel()}
      </>
    );
  }

  if (view.phase === 'Ballot') return ballotPanel();
  if (view.phase !== 'Playing') return reportPanel();
  const content = { orders: ordersPanel, crew: crewPanel, agent: agentPanel }[tab]();
  if (!follow || (tab !== 'orders' && tab !== 'crew')) return content;
  const { action, target, title, text } = follow;
  return (
    <>
      <section class="follow-up" aria-labelledby="guidance">
        <div class="row spread">
          <strong id="guidance">Hour {view.hour} · {title}</strong>
          <button class="plain" data-do="full">Hide guide</button>
        </div>
        <p aria-live="polite">{text}</p>
        {follow.runner && (
          <>
            <p>{follow.detail}</p>
            <div class="practice-orders">
              <button data-do="follow" aria-pressed={order === action}>Preview barrier · {label(target)}</button>
              <button data-do="register" aria-pressed={order === follow.runner}>Preview register · {label(follow.runner.arg)}</button>
            </div>
            <button class="plain" data-do="inquiry">Read both witnesses in the Journal →</button>
          </>
        )}
        {follow.relief && (
          <>
            <p>Use End hour to keep playing, or let the relief watch scout and fight fires until the ballot. You still vote.</p>
            <button class="primary" data-do="relief">Hand over until the vote →</button>
          </>
        )}
        {action && !follow.runner && (action === order ? (
          <small>Preview only · Confirm with {verbs[action.kind]} for 1 order.</small>
        ) : (
          <button data-do="follow">Preview · {names[action.kind]} {label(target)} {icon('arrow', 16)}</button>
        ))}
      </section>
      {content}
    </>
  );
}
