import { apple, icon, packs } from './display.js';
import { howItWorks } from './openings.js';

export function WatchViews(props) {
  const active = props.active ?? 'map';
  return (
    <div class="record-nav" role="group" aria-label="Watch views">
      <button aria-pressed={String(active === 'map')} data-do={active === 'map' ? undefined : 'dismiss'}>
        <span innerHTML={icon('map', 20)} /> Map
      </button>
      <button aria-pressed={String(active === 'records')} data-do={active === 'records' ? undefined : 'journal'}>
        <span innerHTML={icon('journal', 20)} /> Journal
      </button>
      {props.demo && (
        <button class="demo-link" aria-pressed={String(active === 'demonstrator')}
          data-do={active === 'demonstrator' ? undefined : 'demo'}>
          <span innerHTML={icon('info', 20)} /> {howItWorks.title}
        </button>
      )}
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

export function WatchPage(props) {
  const { kind, game, demo } = props.data;
  return (
    <>
      <header class="records-head">
        <span class="brand"><span innerHTML={apple} /><span class="title">Tell</span></span>
        <span class="meta">{packs[game.pack]}</span>
        <WatchViews active={kind} demo={demo} />
        <span class="record-time">Hour {game.view.hour} / 12</span>
        <button data-do="dismiss" class="plain" aria-label="Close dialog" innerHTML={icon('x')} />
      </header>
      <div class="records" data-view={kind}>
        <div class="record-page">
          <div class="record-title row spread wrap">
            <h2 id="dialog-title">{kind === 'records' ? 'Journal' : howItWorks.title}</h2>
            <Replay data={props.data} />
          </div>
          {props.children}
        </div>
      </div>
    </>
  );
}
