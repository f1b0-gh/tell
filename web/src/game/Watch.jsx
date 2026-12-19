import { createSignal, flush, onSettled } from 'solid-js';
import { Show } from '@solidjs/web';
import { startSession } from './session.js';
import { apple, icon, modes, packs, scenarios, wind } from './display.js';
import { compass, magnifiedCell } from './board.js';
import { openKnowledge } from '@astrokjs/runtime/mobile';
import Dialog from './Dialog.jsx';
import { panelContent } from './panels.jsx';

function Icon(props) {
  return <span class="glyph" aria-hidden="true" innerHTML={icon(props.name, props.size)} />;
}

function Header(props) {
  const view = () => props.screen.view;
  const game = () => props.screen.game;
  const playing = () => view().phase === 'Playing';
  return (
    <header id="head" data-step={game().at}>
      <button class="brand plain" data-do="setup" aria-label="New game and session settings">
        <span class="glyph" aria-hidden="true" innerHTML={apple} />
        <span class="title">Tell</span>
        <span class="subtitle">
          <strong>{packs[game().pack]}</strong>
          <small>
            {game().days > 1
              ? 'Day ' + game().day + ' / ' + game().days
              : (game().local ? 'Offline solo' : modes[game().mode]) + ' · ' + view().scenario}
          </small>
        </span>
        <Icon name="down" size={16} />
      </button>
      <button class="plain" data-do="help" title="Field guide" aria-label="Field guide">
        <Icon name="book" size={22} />
      </button>
      <div class="stats">
        <div>
          <Icon name="hour" size={24} />
          <span>
            <small>Hour</small>
            <strong>{view().hour} / 12</strong>
          </span>
        </div>
        <div>
          <Icon name="wind" size={24} />
          <span>
            <small>Wind</small>
            <strong>{wind(view().wind)}</strong>
          </span>
        </div>
        <div>
          <span>
            <small>{view().orders === 1 ? 'Last order' : 'Orders'}</small>
            <strong class="row">
              <span class="pips" aria-hidden="true">
                {Array.from({ length: view().order_limit }, (_, i) => (
                  <i class={i < view().orders ? 'left' : ''} />
                ))}
              </span>
              {view().orders}
            </strong>
          </span>
        </div>
      </div>
      <button
        class="primary end"
        data-do={props.screen.reviewing ? 'live' : playing() ? 'end' : 'result'}
        disabled={!props.screen.myTurn && !props.screen.reviewing && playing()}
      >
        {props.screen.reviewing
          ? game().local
            ? 'Back to latest'
            : 'Back to live'
          : view().phase === 'Ballot'
            ? 'Vote'
            : view().phase === 'Revealed'
              ? 'Debrief'
              : props.screen.myTurn
                ? 'End hour'
                : 'Waiting…'}
        <Icon name="arrow" />
      </button>
    </header>
  );
}

function Atlas(props) {
  return (
    <section class="atlas" aria-label="Map and journal">
      <div id="map-tools">
        <h1>
          <Icon name="map" size={22} /> Watch map
        </h1>
        <button class="plain incidents" data-do="incidents">
          <Icon name="fire" /> {props.screen.fireCount} sighted
        </button>
        <select aria-label="Map overlay" id="layer" value={props.screen.layer}>
          <option value="terrain">Terrain</option>
          <option value="labels">Coordinates</option>
          <option value="zones">Zones</option>
          {props.screen.aids && <option value="risk">Attack risk</option>}
        </select>
        <div class="zoom">
          <button data-do="zoom-in" aria-label="Zoom in">
            <Icon name="plus" />
          </button>
          <button data-do="zoom-out" aria-label="Zoom out">
            <Icon name="minus" />
          </button>
          <button data-do="zoom-reset" aria-label="Fit map">
            <Icon name="reset" />
          </button>
        </div>
      </div>
      <div id="map">
        <div id="board">
          <svg
            id="world"
            viewBox="-282 -252 564 504"
            role="group"
            aria-label="Tactical map. Arrow keys move selection. Press Enter for orders."
            innerHTML={props.screen.svg}
          />
        </div>
        <span class="glyph" innerHTML={compass()} />
        <div class="next">
          <small>Next wind</small>
          <strong>{wind(props.screen.view.forecast)}</strong>
        </div>
      </div>
      <Timeline screen={props.screen} />
    </section>
  );
}

function Timeline(props) {
  const room = () => props.screen.game;
  const events = () =>
    room()
      .events.filter((e) => e.revision <= room().at)
      .reverse();
  return (
    <div id="journal">
      <div id="key">
        {props.screen.layer === 'risk' && props.screen.aids ? (
          'Red shading shows estimated hostile starts by zone this hour. Includes possible absence and waiting.'
        ) : props.screen.layer === 'zones' ? (
          'Each label names the settlement at the heart of its zone.'
        ) : (
          <>
            <span>
              <b class="ring" />
              Observed
            </span>
            <span>◷ Earlier</span>
            <span>
              <b class="post" />
              Post
            </span>
            <span>
              <b class="watch" />
              Patrol
            </span>
            <span>
              <b class="wall" />
              Barrier
            </span>
            <span>┄ Pass</span>
            <span>× Lost</span>
          </>
        )}
      </div>

      <div class="row spread latest">
        <span>
          {events().length ? (
            <>
              <b>Hour {events()[0].hour}</b> · {events()[0].text}
            </>
          ) : (
            'Dawn · ' + scenarios[props.screen.view.scenario.toLowerCase()]
          )}
        </span>
        <button data-do="history" aria-expanded={String(props.screen.historyOpen)}>
          <Icon name="time" size={17} /> Timeline
        </button>
      </div>
      <Show when={props.screen.historyOpen}>
        <div class="replay">
          <div class="row">
            <button
              data-do="seek"
              data-id={room().at - 1}
              aria-label="Previous decision"
              disabled={!room().at}
            >
              <Icon name="back" />
            </button>
            <label>
              Decision {room().at} of {room().revision}
              <input type="range" id="scrub" min="0" max={room().revision} value={room().at} />
            </label>
            <button
              data-do="seek"
              data-id={room().at + 1}
              aria-label="Next decision"
              disabled={!props.screen.reviewing}
            >
              <Icon name="arrow" />
            </button>
          </div>
          <div class="row wrap">
            {props.screen.reviewing && (
              <button data-do="live">{room().local ? 'Back to latest' : 'Back to live'}</button>
            )}
            {(room().mode === 'solo' || props.screen.completedCoop) &&
              props.screen.reviewing &&
              props.screen.view.phase === 'Playing' && (
                <button class="primary" data-do="branch">
                  Branch from here
                </button>
              )}
          </div>
          <div class="events">
            {events().map((e) => (
              <button data-do="seek" data-id={e.revision}>
                <b>
                  #{e.revision} · H{e.hour}
                </b>{' '}
                {e.text}
              </button>
            ))}
          </div>
        </div>
      </Show>
    </div>
  );
}

function CommandPost(props) {
  const room = () => props.screen.game;
  const cell = () => props.screen.panel.cells[props.screen.panel.focusCell];
  const summary = () => {
    const { order, focusCell, status, view } = props.screen.panel;
    if (view.phase !== 'Playing') return view.phase === 'Ballot' ? 'Cast your ballot' : 'Read the debrief';
    if (props.screen.reviewing) return 'History · Read only';
    if (!props.screen.myTurn) return 'Waiting for partner';
    if (!order) return status(focusCell);
    const risk =
      order.kind === 'Close'
        ? order.preview.injury + '% injury'
        : order.kind === 'Ranged'
          ? order.preview.success + '% to clear'
          : '';
    return [order.kind, risk, '1 order'].filter(Boolean).join(' · ');
  };
  return (
    <aside id="panel" tabindex="-1" aria-label="Command post">
      <button id="sheet-toggle" aria-expanded="false" aria-controls="sheet-body">
        <svg class="loupe" viewBox={magnifiedCell(cell())} aria-hidden="true">
          <use href="#world" x="-282" y="-252" width="564" height="504" />
        </svg>
        <span class="sheet-title">
          <strong>
            {cell().label} · {cell().terrain}
          </strong>
          <small>{summary()}</small>
        </span>
        <span class="sheet-label">
          <span>{props.screen.view.phase === 'Playing' ? 'Orders' : 'Report'}</span>
          <Icon name="down" />
        </span>
      </button>
      <div id="sheet-body">
        <Show when={props.screen.view.phase === 'Playing'}>
          <nav aria-label="Watch">
            {['orders', 'cases', 'crew', 'agent'].map((name) => (
              <button data-do="tab" data-tab={name} aria-pressed={String(props.screen.tab === name)}>
                <Icon name={name} /> {name[0].toUpperCase() + name.slice(1)}
              </button>
            ))}
          </nav>
        </Show>
        <div class="panel-content">
          {props.screen.reviewing ? (
            <div class="coop">History · Orders are read only</div>
          ) : (
            room().mode === 'coop' && (
              <div class="coop">
                Seat {room().seat + 1} · {props.screen.myTurn ? 'Your turn' : 'Partner’s turn'}
                {room().invite && (
                  <label id="invite-code">
                    Send this invite to seat 2
                    <input readonly value={room().invite} />
                  </label>
                )}
              </div>
            )
          )}
          <div class="panel-body">
            <Show when={props.screen.panel} keyed>
              {(state) => panelContent(state)}
            </Show>
          </div>
        </div>
      </div>
    </aside>
  );
}

function SessionError(props) {
  return (
    <div id={props.dialog ? 'dialog-error' : 'error'} role="alert">
      <Show keyed when={props.error}>
        {(error) => (
          <>
            {error.message}
            {error.retry && <button data-do="retry">Retry</button>}
            {!props.dialog && !error.retry && <button data-do="live">Reconnect</button>}
            {!props.dialog && !error.poll && !error.retry && <button data-do="setup">New game</button>}
          </>
        )}
      </Show>
    </div>
  );
}

export default function Watch(props) {
  const [screen, publish] = createSignal(null);
  const [dialog, show] = createSignal(null);
  const [error, report] = createSignal(null);
  let root, modal;
  onSettled(() =>
    startSession(
      root,
      (value) => flush(() => publish(value)),
      (value, opener) => {
        if (!value) {
          modal.close();
          flush(() => show(null));
          return;
        }
        flush(() => show(value));
        if (opener) openKnowledge(modal, opener);
        else modal.showModal();
      },
      report,
      props.examples,
      props.local,
    ),
  );
  return (
    <div
      class="watch-shell"
      ref={(el) => {
        root = el;
      }}
    >
      <Show when={!!screen()}>
        <Header screen={screen()} />
      </Show>
      <SessionError error={!error()?.dialog && error()} />
      <Show when={!!screen()} fallback={<p>Opening the watch…</p>}>
        <main class="watch">
          <Atlas screen={screen()} />
          <CommandPost screen={screen()} />
        </main>
      </Show>
      <dialog
        ref={(el) => {
          modal = el;
        }}
        aria-labelledby="dialog-title"
        id="modal"
        onClose={() => {
          if (!modal.open) {
            show(null);
            report((previous) =>
              previous?.dialog ? (previous.retry ? { ...previous, dialog: false } : null) : previous,
            );
          }
        }}
      >
        <Show keyed when={dialog()}>
          {(data) => <Dialog data={data} articles={props.articles} />}
        </Show>
        <SessionError dialog error={error()?.dialog && error()} />
      </dialog>
      <div id="notice" class="sr" role="status" />
    </div>
  );
}
