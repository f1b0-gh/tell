import { pct, unique, clues, icon as glyph, origins, roles, units, tactics } from './display.js';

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
}) {
  // Select only among complete commands supplied for this particular view.
  const names = {
    Ranged: 'Ranged',
    Close: 'Close',
    Investigate: 'Investigate',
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
    const c = cells[focusCell],
      sighting = view.seen[focusCell];
    const fire = sighting?.state.Fire;
    const alert = alertAt(focusCell);
    return (
      <>
        <div class="row spread">
          <select id="site" aria-label="Select cell">
            {options(
              cells.map((cell, i) => [i, cell.label + ' · ' + cell.terrain]),
              focusCell,
            )}
          </select>
          <span class={`state ${fire && current(focusCell) ? 'hot' : ''}`}>
            {fire ? icon('fire', 16) : ''} {status(focusCell)}
          </span>
        </div>
        <div class="meta">
          Zone {zoneTitle(c.zone)} · Visibility {view.visibility[c.zone]} / 31
          {view.watched[c.zone] ? ' · Patrolled' : ''}
          {view.barriers[focusCell] ? ' · Barrier' : ''}
          {view.barriers_left != null ? ' · Barriers left this hour ' + view.barriers_left : ''}
          {focusCell === view.post ? ' · Post' : ''}
        </div>
        {alert ? (
          <p class="coop">
            Flare risk · {alert.chance}% at the end of hour {alert.due}. A barrier blocks the flare.
          </p>
        ) : (
          ''
        )}
        <div class="meta">
          Value {c.value} · Access {c.access} · Sensitivity {c.sensitivity}
          {c.links.length ? ' · Pass to ' + c.links.map(label).join(', ') : ''}
        </div>
      </>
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
          ' Independent incidents can still start here.'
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
    if (!order) return !view.orders ? <p>Orders spent. End the hour to get a new budget.</p> : '';
    const { kind, preview: p } = order;
    const help = ['Close', 'Ranged', 'Investigate'].includes(kind) ? (
      <button class="explain" data-do="explain" data-article={kind}>
        {kind === 'Close' ? 'Why this risk?' : 'How does this work?'}
      </button>
    ) : (
      ''
    );
    return (
      <section class="preview">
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
            {verbs[kind]} {icon('arrow', 17)}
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
      return `Check Cases for the flare risk at ${label(threat.cell)} before ending hour ${threat.due}.`;
    if (view.briefing && view.hour <= 2 && actions.some((a) => a.command.Investigate === 0)) {
      return 'Compare the opening risk with the cost of a survey and barrier. A patrol can listen for activity instead.';
    }
    if (view.spot_chance && actions.some((a) => a.kind === 'Investigate'))
      return 'Investigate early to locate a possible flare. A barrier costs one more order.';
    if (actions.some((a) => a.kind === 'Investigate'))
      return 'Investigation can guide your next patrol. Compare the clues and estimates under Cases.';
    if (view.units.some((u) => u.position.At != null))
      return 'Observe with deployed units under Crew. Recall them before endurance runs out.';
    return 'No current sightings. Select a clear cell to build a barrier, scout under Crew or advance the clock.';
  }
  function watchReport(full = false) {
    const b = view.briefing;
    if (!b) return '';
    const open = view.phase === 'Playing' && view.hour < 12;
    const status = !open ? 'Watch closed' : game.listening ? 'Listening this hour' : 'No watch this hour';
    const recent = b.watch.at(-1);
    const reading = (r) => `Hour ${r.hour} · ${r.heard ? 'Signal' : 'Quiet'}`;
    const dawn =
      view.hour <= 2 && view.phase === 'Playing' ? (
        <p>
          <strong>Opening flare · {b.opening_chance}%</strong> at the end of hour 2 if clear and unprotected.
          Initial intensity {b.intensity}.
        </p>
      ) : (
        ''
      );
    if (!full)
      return (
        <div class="brief">
          {dawn}
          {status}
          {recent ? ' · ' + reading(recent) : ''}
        </div>
      );
    return (
      <section class="brief">
        <strong>{status}</strong>
        {dawn}
        <p>{b.watch.map(reading).join(' / ') || 'No readings yet.'}</p>
        <p class="meta">
          A patrol or active lookout gives one reading per hour through hour 11. Signals occur on 80% of
          attempts, including deterred ones, and 5% of hours without attempts. Unwatched hours give no
          evidence.
        </p>
      </section>
    );
  }
  function ordersPanel() {
    const threat = current(focusCell) && view.seen[focusCell].state.Fire;
    const c = view.cases[selectedCase];
    const extra = ['Investigate', 'Prevent', 'Deploy', 'Move', 'Patrol', 'MovePost'];
    const message = hint();
    return (
      <>
        {sitePicker()}
        {threat ? responses() : ''}
        {c && !threat ? evidence(c, selectedCase) : ''}
        {!threat ? choicesRow(extra) : ''}
        {previewBox()}
        {threat ? choicesRow(extra) : ''}
        {watchReport()}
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
        {aids && game.at === 0 ? (
          <div class="brief">
            <div class="row spread">
              <strong>Opening estimate</strong>
              <button data-do="forecast" class="plain">
                Cases {icon('arrow', 15)}
              </button>
            </div>
            {meter('Opponent', game.forecast.present / 100, pct(game.forecast.present), 2)}
            <p class="meta">
              {game.forecast.present
                ? 'The first fire is natural or accidental. Its cause tells you nothing about an opponent’s presence.'
                : 'This is a practice day with no opponent. Protect your crew and contain the spread.'}
            </p>
          </div>
        ) : (
          ''
        )}
        {game.canAdvance && !readOnly() ? <button data-do="advance">Skip quiet hours →</button> : ''}
      </>
    );
  }
  function warning(c, i) {
    if (!c.warning) return c.clue && view.spot_chance ? <p>No remaining flare window for this case.</p> : '';
    const { cell, due } = c.warning;
    const text = `Flare risk · ${label(cell)} at the end of hour ${due}`;
    if (due < view.hour || view.phase !== 'Playing') return <p>{text} · window closed</p>;
    if (view.barriers[cell]) return <p>{text} · protected by a barrier</p>;
    const ready = actions.some((a) => a.command.Prevent === cell);
    const reason = !view.orders
      ? 'No orders left this hour.'
      : !view.barriers_left
        ? 'Both barriers used this hour.'
        : !current(cell)
          ? 'Observe the site again to build.'
          : 'Only a clear site can take a barrier.';
    return (
      <>
        <p>
          <strong>{text}</strong> · {flareChance(i)}% if clear and unprotected.
        </p>
        {ready ? (
          <button data-do="protect" data-id={cell}>
            Preview barrier at {label(cell)}
          </button>
        ) : (
          <>
            <p>{reason}</p>
            <button data-do="locate" data-id={cell}>
              Find {label(cell)}
            </button>
          </>
        )}
      </>
    );
  }
  function evidence(c, i) {
    return (
      <div class="evidence">
        <strong>
          Case {i} · {label(c.first)}
        </strong>{' '}
        <span class="meta">sighted in hour {c.spotted}</span>
        {c.weak ? <p>First impression · {clues[c.weak]}</p> : ''}
        {c.clue ? <p>Investigation · {clues[c.clue]}</p> : ''}
        {warning(c, i)}
        {c.lead ? (
          <p>
            Lead · {c.lead.map(zoneTitle).join(' or ')}. If hostile, one is the home zone. Innocent incidents
            also produce leads.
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
  const meter = (name, value, text, n = 0) => (
    <div class={`meter m${n}`}>
      <span>{name}</span>
      <div>
        <i style={{ width: value + '%' }}></i>
      </div>
      <b>{text}</b>
    </div>
  );
  function casesPanel() {
    const fc = game.forecast;
    return (
      <>
        <h2>Field reports</h2>
        {watchReport(true)}
        {view.cases.map((c, i) => (
          <section class="case">
            {evidence(c, i)}
            <div class="row">
              <button data-do="locate" data-id={c.first}>
                Find {label(c.first)}
              </button>
              {actions.some((a) => a.command.Investigate === i) ? (
                <button data-do="investigate" data-id={i}>
                  Investigate
                </button>
              ) : (
                ''
              )}
            </div>
            {order?.kind === 'Investigate' && order.arg === i ? previewBox() : ''}
            {aids ? (
              <>
                <h3>Origin estimate</h3>
                {origins.map((o, n) => meter(o, fc.origins[i][n] / 100, pct(fc.origins[i][n]), n))}
                {fc.mismatches.includes(i) ? 'Clues did not fit the model. Prior retained.' : ''}
              </>
            ) : (
              ''
            )}
          </section>
        ))}
        {aids ? (
          <>
            <h2>Opponent estimate</h2>
            <p>An innocent case can occur on a day with an opponent.</p>
            {view.briefing ? meter('Signs alone', fc.signs_only / 100, pct(fc.signs_only), 1) : ''}
            {meter('Present', fc.present / 100, pct(fc.present), 2)}
            {fc.present ? (
              <>
                <h3>Home zone if present</h3>
                {zones().map((z) => meter(zoneTitle(z), fc.home[z] / 100, pct(fc.home[z]), 0))}
              </>
            ) : (
              ''
            )}
            <p>
              Estimated next decision · absent {pct(fc.absent)} · waiting {pct(fc.wait)}
            </p>
            {zones().map((z) => meter('Hit ' + zoneName(z), fc.zone[z] / 100, pct(fc.zone[z]), 1))}
            <p class="meta">
              Based on public clues and map averages. Hidden activity and unseen occupancy can change the
              odds.
            </p>
          </>
        ) : (
          ''
        )}
      </>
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
        <h2>Zones</h2>
        {zones().map((z) => (
          <div class="row spread">
            <strong>{zoneTitle(z)}</strong>
            {view.visibility[z]} / 31 visible {view.watched[z] ? '· Patrolled' : ''}{' '}
            {view.reports[z] ? '· Alert' : ''}
          </div>
        ))}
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
  function agentPanel() {
    return (
      <>
        <h2>Agent</h2>
        <p>Let an agent take a single step on your seat. It can spend an order or end the hour.</p>
        <label>
          Policy<select id="policy">{options(Object.entries(tactics), policy)}</select>
        </label>
        <button class="primary" data-do="auto" disabled={readOnly()}>
          Run one step {icon('arrow')}
        </button>
        <p>
          Mixed weighs the opening risk against other orders. Compare it with Survey at dawn or Skip first
          survey. Save investigation orders uses only free evidence. Clue-blind ignores case signs, leads and
          warnings.
        </p>
        <p>Use Timeline to inspect each decision and try a different approach.</p>
        {delegationPanel()}
        <h2>Field aids</h2>
        {aidsToggle()}
      </>
    );
  }
  function aidsToggle() {
    return (
      <label class="row toggle">
        <input type="checkbox" class="aids" checked={aids} /> Show tips, probability estimates and risk map
      </label>
    );
  }

  function ballotPanel() {
    const values = [['', 'Unsure'], ...origins.map((o) => [o, o])];
    return (
      <>
        <h2>{view.hour < 12 ? 'Watch cut short' : 'At dusk'}</h2>
        <p>
          Was an opponent present at any point? A quiet opponent still counts. Assign a cause to each incident
          you saw.
        </p>
        <form id="ballot">
          <fieldset class="vote-choice">
            <legend>Opponent present?</legend>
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
              <label>
                Cause of case {i}
                <select name="calls">{options(values, '')}</select>
              </label>
            </section>
          ))}
          <p class="meta">
            Locking your answers is final.
            {game.mode === 'campaign' ? ' The full investigation stays sealed until the campaign ends.' : ''}
          </p>
          <button class="primary" disabled={readOnly()}>
            Lock ballot
          </button>
        </form>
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
    const ballot = game.events.find((e) => e.command?.Ballot)?.command.Ballot;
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
            <h2>What happened</h2>
            <p>
              {home == null
                ? 'No opponent was present.'
                : (profile || 'Opportunist') + ' was based in zone ' + zoneName(home) + '.'}
              Your presence call was {score.presence_correct ? 'correct' : 'incorrect'}.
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
      </>
    );
  }

  if (view.phase === 'Ballot') return ballotPanel();
  if (view.phase !== 'Playing') return reportPanel();
  return { orders: ordersPanel, cases: casesPanel, crew: crewPanel, agent: agentPanel }[tab]();
}
