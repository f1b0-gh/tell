import { pct } from './display.js';

export const meter = (name, value, text, n = 0) => (
  <div class={`meter m${n}`}>
    <span>{name}</span>
    <div>
      <i style={{ width: value + '%' }}></i>
    </div>
    <b>{text}</b>
  </div>
);

export function watchReport(game) {
  const { view } = game;
  const b = view.briefing;
  if (!b) return '';
  const open = view.phase === 'Playing' && view.hour < 12;
  const status = !open ? 'Watch closed' : game.listening ? 'Listening this hour' : 'No watch this hour';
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
  return (
    <section class="brief">
      <strong>{status}</strong>
      {dawn}
      <p>{b.watch.map(reading).join(' / ') || 'No readings yet.'}</p>
      {view.phase !== 'Revealed' && (
        <p class="meta">A signal follows 80% of attempts, even deterred ones. False alarms occur in 5% of hours without an attempt. An unwatched hour gives no evidence.</p>
      )}
    </section>
  );
}

export function opponentEstimate({ game, zones, zoneName, zoneTitle }) {
  const { view, forecast: fc } = game;
  const active = view.phase === 'Playing' && view.hour < 12;
  return (
    <>
      <h2>Opponent estimate</h2>
      <p>An innocent case can occur on a day with an opponent.</p>
      {view.briefing ? meter('Signs alone', fc.signs_only / 100, pct(fc.signs_only), 1) : ''}
      {meter('Present', fc.present / 100, pct(fc.present), 2)}
      {active && fc.present ? (
        <>
          <h3>Home zone if present</h3>
          {zones().map((z) => meter(zoneTitle(z), fc.home[z] / 100, pct(fc.home[z]), 0))}
        </>
      ) : (
        ''
      )}
      {active && (
        <>
          <p>Estimated next decision · absent {pct(fc.absent)} · waiting {pct(fc.wait)}</p>
          {zones().map((z) => meter('Hit ' + zoneName(z), fc.zone[z] / 100, pct(fc.zone[z]), 1))}
          <p class="meta">
            Based on public clues and map averages. Hidden activity and unseen occupancy can change the odds.
          </p>
        </>
      )}
    </>
  );
}
