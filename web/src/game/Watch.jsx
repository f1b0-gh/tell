import { createSignal, flush, onSettled } from 'solid-js';
import { Show } from '@solidjs/web';
import { startSession } from './session.js';
import { apple, defaultDay, featured, featuredTitle, hasTrace, icon, modes, packs, place, siteName, wind } from './display.js';
import { boardBox, magnifiedCell } from './board.js';
import { openKnowledge } from '@astrokjs/runtime/mobile';
import { exampleLink } from '@astrokjs/okf/browser';
import Dialog from './Dialog.jsx';
import { WatchViews } from './WatchViews.jsx';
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
      <WatchViews demo={props.screen.demo} />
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
            <strong class="wind-pair" title="Wind now and next hour">
              {wind(view().wind)}
              {playing() && view().hour < 12 && <span><span aria-hidden="true"> → </span><span class="sr">Next wind </span>{wind(view().forecast)}</span>}
            </strong>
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
  const tip = () => props.screen.panel.follow;
  const firstDay = () => {
    const { game, view, aids } = props.screen;
    return aids && game.pack === defaultDay.pack && game.mode === defaultDay.mode &&
      game.at === 0 && game.revision === 0 && view.scenario.toLowerCase() === defaultDay.scenario;
  };
  return (
    <section class="atlas" aria-label="Tactical map">
      <div id="map-tools">
        <h1 class="sr">Watch map</h1>
        <button class={'plain incidents' + (props.screen.fireCount ? ' active' : '')} data-do="incidents"
          aria-label={'Locate sightings · ' + props.screen.fireCount + (props.screen.fireCount === 1 ? ' current fire' : ' current fires')}>
          <Icon name="fire" /> {props.screen.fireCount} {props.screen.fireCount === 1 ? 'fire' : 'fires'}<span>in sight</span>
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
            viewBox={boardBox(props.screen.game.cells)}
            role="group"
            aria-label="Tactical map. Arrow keys move selection. Press Enter for orders."
            innerHTML={props.screen.svg}
          />
        </div>
        <Show when={firstDay()}>
          <div class="starts" role="group" aria-label={featuredTitle}>
            {featured.map(({ id, title, detail }) => (
              <a class="learn-link" title={detail} {...exampleLink(import.meta.env.BASE_URL + 'solo/', id)}>
                {title}<span class="sr"> · {detail} in {packs[defaultDay.pack]}</span><Icon name="arrow" size={16} />
              </a>
            ))}
          </div>
        </Show>
        <Show keyed when={tip()}>
          {(advice) => (
            <button class="map-brief" data-do={advice.action && !advice.runner ? 'map-follow' : 'show-tip'}>
              <span>
                <strong>{advice.title}{advice.runner ? ' · Compare orders' : advice.relief ? ' · Next steps' : ''}</strong>
                <small>{advice.text}</small>
              </span>
              <Icon name="arrow" size={18} />
            </button>
          )}
        </Show>
      </div>
      <MapKey screen={props.screen} />
    </section>
  );
}

function MapKey(props) {
  const lastOrder = () => {
    const { game } = props.screen;
    const event = game.events.find((e) => e.revision === game.at);
    return event && event.command !== 'EndHour' && !event.command.Ballot && !event.command.Testify ? event : null;
  };
  return (
    <div id="map-key">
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

      <Show keyed when={lastOrder()}>
        {(event) => <div class="latest"><b>Last order</b> · {event.text}</div>}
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
    const label = { CheckRegister: 'Check register', Prevent: 'Build barrier', MovePost: 'Move post' };
    return [label[order.kind] ?? order.kind, risk, '1 order'].filter(Boolean).join(' · ');
  };
  return (
    <aside id="panel" tabindex="-1" aria-label="Command post">
      <button id="sheet-toggle" aria-expanded="false" aria-controls="sheet-body">
        <svg class="loupe" viewBox={magnifiedCell(cell())} aria-hidden="true">
          <use href="#board-art" />
        </svg>
        <span class="sheet-title">
          <strong>
            {siteName(props.screen.game.pack, cell())}
          </strong>
          <small>{summary()}</small>
        </span>
        <span class="sheet-label">
          <span>{props.screen.view.phase === 'Playing'
            ? props.screen.tab[0].toUpperCase() + props.screen.tab.slice(1)
            : props.screen.view.phase === 'Ballot' ? 'Vote' : 'Report'}</span>
          <Icon name="down" />
        </span>
      </button>
      <div id="sheet-body">
        <Show when={props.screen.view.phase === 'Playing'}>
          <nav aria-label="Command post">
            {['orders', 'crew', 'agent'].map((name) => (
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

function FirstWatch(props) {
  const { title, step, routes, action, text, retry, tasks, note } = props.screen.lesson;
  const { game, view } = props.screen;
  const trace = hasTrace(view.cases[0]) ? ' · Human trace at Pine Wood (D3)' : '';
  return (
    <>
      <header id="head" class="first-head" data-step={game.at}>
        <button class="brand plain" data-do="setup" aria-label="New game and session settings">
          <span innerHTML={apple} /> <span class="title">Tell</span>
        </button>
        <span class="meta">Kessel Glen</span>
        <WatchViews />
        <button class="plain" data-do="snapshot" disabled={props.screen.reviewing} aria-label="Share a public snapshot">Share</button>
        <button class="plain" data-do="full">Skip guide <Icon name="arrow" size={16} /></button>
      </header>
      <main class="first-watch">
        <div class="first-map">
          <div class="watch-note" aria-live="polite" aria-atomic="true">
            <strong>{note.heading}</strong>
            <p>{note.text}</p>
            {note.estimate && <span>{note.estimate}</span>}
          </div>
          <svg id="world" viewBox={boardBox(game.cells)} role="group"
            aria-label={title + ' · ' + game.cells[props.screen.lesson.target].label + trace}
            innerHTML={props.screen.svg} />
        </div>
        <section id="panel" tabindex="-1" aria-labelledby="task">
          <div class="lesson-budget" role="status">
            <span class="pips" aria-hidden="true">
              {Array.from({ length: view.order_limit }, (_, i) => <i class={i < view.orders ? 'left' : ''} />)}
            </span>
            Hour {view.hour} · {view.orders} of {view.order_limit} orders left
          </div>
          <div aria-live="polite">
            <h1 id="task">{title}</h1>
            <p>{props.screen.reviewing ? 'Earlier decision · Read only' : text}</p>
          </div>
          {props.screen.reviewing ? (
            <button class="primary" data-do="live">Back to latest</button>
          ) : routes ? (
            <>
              <div class="routes">
                {routes.map((route) => (
                  <button data-do="route" data-id={route.arg[2]} aria-pressed={String(action === route)}>
                    <strong>{place(game.pack, game.cells[route.arg[2]])} · {game.cells[route.arg[2]].label}</strong>
                    <span>{route.preview.injury}% injury risk</span>
                  </button>
                ))}
              </div>
              <button class="primary" data-do="lesson-order" disabled={!action}>
                {action ? 'Send crew from ' + game.cells[action.arg[2]].label + ' · 1 order' : 'Choose a route first'}
              </button>
            </>
          ) : step === 2 ? (
            <button class="primary" data-do="lesson-order">Investigate the fire · 1 order</button>
          ) : step === 3 ? (
            <div class="tasks">
              {tasks.map(({ id, title, benefit, done }) => (
                <button data-do="task" data-id={id} disabled={done}>
                  <span><strong>{title}</strong><small>{benefit}</small></span>
                  <span>{done ? '✓ Done' : '1 order'}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <button class="primary" data-do="end">Start hour 2 · Open full controls</button>
              {retry != null && <button data-do="try-again">Try another plan</button>}
            </>
          )}
        </section>
      </main>
    </>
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
        const openingPage = !modal.open || opener?.closest('.record-nav');
        flush(() => show(value));
        if (!modal.open) {
          if (opener) openKnowledge(modal, opener);
          else modal.showModal();
        }
        if (openingPage) modal.querySelector('.record-nav [aria-pressed=true]')?.focus({ preventScroll: true });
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
      <Show when={screen() && !screen().lesson}>
        <Header screen={screen()} />
      </Show>
      <SessionError error={!error()?.dialog && error()} />
      <Show when={!!screen()} fallback={<p>Opening the watch…</p>}>
        <Show keyed when={screen()?.lesson ? screen() : null}>
          {(state) => <FirstWatch screen={state} />}
        </Show>
        <Show when={screen() && !screen().lesson}>
          <main class="watch">
            <Atlas screen={screen()} />
            <CommandPost screen={screen()} />
          </main>
        </Show>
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
