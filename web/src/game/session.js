import { createCommandQueue } from '@astrokjs/runtime';
import {
  bindAppShell,
  bindBottomSheet,
  connectionStatus,
  createAppLifecycle,
  createZoomableSurface,
} from '@astrokjs/runtime/mobile';
import { exampleInputs } from '@astrokjs/okf/browser';
import { modes, packs, units } from './display.js';
import { boardSvg } from './board.js';
import { soloTransport } from './solo.js';

// One owner for requests, retries and navigation. The host supplies the
// projection. A render only publishes an immutable snapshot for this view.
export function startSession(root, publish, showDialog, report, examples, local = false) {
  const controller = new AbortController();
  const { signal } = controller;
  const solo = local && soloTransport(signal);
  const available = () => local || navigator.onLine;
  let localSeats = [];
  const $ = (id) => root.querySelector('#' + CSS.escape(id));
  let game,
    view,
    cells,
    actions,
    busy = false,
    focusCell = 0,
    selectedCase = 0;
  let tab = 'orders',
    order,
    unit = 0,
    layer = 'terrain',
    historyOpen = false;
  let completedCoop = false;
  let policy = 'mixed',
    aids = localStorage.getItem('tell-aids') !== 'off';
  const reviewing = () => game.at < game.revision;
  const myTurn = () => game.mode !== 'coop' || game.turn === game.seat;
  const readOnly = () => reviewing() || !myTurn();
  const label = (i) => cells[i].label;
  const current = (i) => view.seen[i]?.hour === view.hour;
  const fires = () => cells.map((_, i) => i).filter((i) => current(i) && view.seen[i].state.Fire);
  const zoneName = (z) => label(cells.findIndex((c) => c.settlement && c.zone === z));
  const zoneTitle = (z) => `${z} (${zoneName(z)})`;
  const zones = () => view.visibility.map((_, z) => z);
  const position = (u) =>
    u.position === 'Base'
      ? 'At post'
      : u.position === 'Returning'
        ? 'Returning'
        : u.position.At != null
          ? label(u.position.At)
          : 'To ' + label(u.position.Inbound);
  function status(i) {
    const obs = view.seen[i];
    const state = !obs ? 'Unseen' : obs.state.Fire ? `Fire · intensity ${obs.state.Fire[1]}` : obs.state;
    return (obs && !current(i) ? `Hour ${obs.hour} · ` : '') + state;
  }
  const flareChance = (handle) =>
    handle === 0 && view.briefing ? view.briefing.opening_chance : view.spot_chance;
  function alertAt(i) {
    let next = null;
    if (view.phase === 'Playing' && !view.barriers[i])
      view.cases.forEach(({ warning }, handle) => {
        if (warning?.cell === i && warning.due >= view.hour && (!next || warning.due < next.due)) {
          next = { due: warning.due, chance: flareChance(handle) };
        }
      });
    return next;
  }
  const alertDue = (i) => alertAt(i)?.due;
  function description(i) {
    const c = cells[i];
    return [
      c.label,
      c.terrain,
      i === view.post && 'Post',
      status(i),
      view.barriers[i] && 'Barrier',
      alertDue(i) && 'Flare risk at hour ' + alertDue(i),
      view.watched[c.zone] && 'Patrol',
      ...units.filter((_, n) => view.units[n].position.At === i),
    ]
      .filter(Boolean)
      .join(' · ');
  }

  function choices(kind) {
    const z = cells[focusCell].zone;
    return actions.filter((a) => {
      if (kind !== a.kind) return false;
      switch (kind) {
        case 'Ranged':
        case 'Prevent':
        case 'MovePost':
          return a.arg === focusCell;
        case 'Close':
          return a.arg[0] === focusCell;
        case 'Patrol':
          return a.arg === z;
        case 'Investigate':
          return tab === 'cases' || a.arg === selectedCase;
        case 'Deploy':
        case 'Move':
          return tab === 'crew' ? a.arg[0] === unit : a.arg[1] === focusCell;
        case 'Recall':
        case 'Resupply':
        case 'Observe':
          return a.arg === unit;
        default:
          return false;
      }
    });
  }
  function selectOrder(kind) {
    const fits = choices(kind);
    if (kind === 'Close') {
      // Surface the least exposed staging site first. Both numbers come from the preview.
      fits.sort(
        (a, b) => a.preview.injury - b.preview.injury || (a.preview.shift || 0) - (b.preview.shift || 0),
      );
    }
    order =
      fits.find((a) => ['Deploy', 'Move'].includes(kind) && a.arg[0] === unit && a.arg[1] === focusCell) ??
      fits.find((a) => kind === 'Investigate' && a.arg === selectedCase) ??
      fits[0];
  }
  function chooseTab(name) {
    tab = name;
    order = undefined;
    if (tab === 'orders') {
      const kinds = ['Ranged', 'Close', 'Investigate', 'Prevent', 'Deploy', 'Move', 'Patrol', 'MovePost'];
      selectOrder(kinds.find((k) => choices(k).length));
    }
  }
  function selectCell(i, keepTab = false) {
    focusCell = i;
    const fire = view.seen[i]?.state.Fire;
    selectedCase = fire?.[0] ?? view.cases.findLastIndex((c) => c.first === i);
    if (!keepTab) chooseTab('orders');
  }
  const saved = () => (local ? localSeats : JSON.parse(sessionStorage.getItem('tell-sessions') || '[]'));
  function setup() {
    showDialog({
      kind: 'setup',
      local,
      title: 'New game',
      seats: saved(),
      pack: game?.pack,
      mode: game?.mode,
      scenario: view?.scenario,
    });
  }
  function guide(opener, article = 'guide') {
    showDialog({ kind: 'guide', article, game, aids, opening: flareChance(0) }, opener);
  }
  function incidentList() {
    const incidents = cells.flatMap((_, i) =>
      view.seen[i]?.state.Fire ? [{ id: i, text: description(i) }] : [],
    );
    showDialog({
      kind: 'incidents',
      title: 'Incident reports',
      incidents,
      reports: zones()
        .filter((z) => view.reports[z])
        .map(zoneName),
    });
  }

  // Keep keyboard focus across DOM replacements. All selectors here use IDs and
  // data attributes generated by this module, never strings from an invitation.
  function restoreFocus(el) {
    if (!el || el.isConnected) return;
    let next = el.id && $(el.id);
    if (!next && el.dataset.do) {
      const selector = Object.keys(el.dataset)
        .map((k) => '[data-' + k + '="' + CSS.escape(el.dataset[k]) + '"]')
        .join('');
      next = root.querySelector(selector);
    }
    (next || $('panel')).focus({ preventScroll: true });
  }
  let surface, expand;
  bindAppShell(root, signal);
  function render(center = false) {
    const active = document.activeElement;
    document.body.dataset.pack = game.pack;
    const state = {
      game,
      view,
      cells,
      actions,
      focusCell,
      order,
      tab,
      unit,
      layer,
      current,
      choices,
      selectedCase,
      aids,
      policy,
      readOnly,
      reviewing,
      label,
      status,
      description,
      zoneName,
      zoneTitle,
      zones,
      alertAt,
      alertDue,
      fires,
      position,
      flareChance,
    };
    publish({
      game,
      view,
      tab,
      aids,
      layer,
      historyOpen,
      completedCoop,
      fireCount: fires().length,
      reviewing: reviewing(),
      myTurn: myTurn(),
      svg: boardSvg(state),
      panel: state,
    });
    if (!surface) {
      surface = createZoomableSurface($('board'), {
        aspect: 564 / 504,
        signal,
        changed: (scale) => {
          root.querySelector('[data-do=zoom-in]').disabled = scale >= 4;
          root.querySelector('[data-do=zoom-out]').disabled = scale <= 1;
        },
      });
      expand = bindBottomSheet($('sheet-toggle'), $('panel'), signal);
    }
    if (center) surface.centerOn($('cell-' + focusCell));
    restoreFocus(active);
  }
  function pickCell(i, mapFocus = false) {
    selectCell(i);
    render(true);
    $('sheet-body').scrollTop = 0;
    if (mapFocus) $('cell-' + i).focus({ preventScroll: true });
    $('notice').textContent = description(i);
  }
  function adopt(data, op) {
    const prior = game;
    const fresh = !prior || data.token !== prior.token;
    const phaseChanged = data.view.phase !== view?.phase;
    const newHour = data.view.hour !== view?.hour;
    game = data;
    view = game.view;
    cells = game.cells;
    actions = game.actions
      .filter((a) => a.preview)
      .map((a) => {
        const [kind, arg] = Object.entries(a.command)[0];
        return { ...a, kind, arg };
      });
    const title = [packs[game.pack], modes[game.mode], view.scenario, 'Day ' + game.day, 'Hour ' + view.hour];
    if (game.mode === 'coop') title.push('Seat ' + (game.seat + 1));
    if (local) {
      localSeats = data.seats.map(({ token, pack, scenario, hour, revision }) => ({
        token,
        title: [packs[pack], scenario, 'Hour ' + hour, 'Decision ' + revision].join(' · '),
      }));
    } else if (!reviewing()) {
      completedCoop = game.mode === 'coop' && view.phase === 'Revealed';
      const bookmarks = saved().filter(
        (s) => s.token !== game.token && !(op === 'next' && s.token === prior.token),
      );
      bookmarks.unshift({ token: game.token, title: title.join(' · ') });
      sessionStorage.setItem('tell-sessions', JSON.stringify(bookmarks.slice(0, 8)));
      sessionStorage.setItem('tell-seat', game.token);
    }
    if (fresh) {
      surface?.zoom(1);
      unit = 0;
      layer = 'terrain';
      historyOpen = false;
    }
    const last = game.events.find((e) => e.revision === game.at);
    const event = last?.command;
    if (fresh || (newHour && fires().length)) selectCell(fires()[0] ?? view.post);
    else if (op === 'seek' && event) {
      const target =
        event.Close?.[0] ??
        event.Ranged ??
        event.Prevent ??
        event.Deploy?.[1] ??
        event.Move?.[1] ??
        event.MovePost ??
        view.cases[event.Investigate]?.first;
      selectCell(target ?? focusCell);
    } else if (event?.Investigate != null && op === 'order') {
      selectCell(view.cases[event.Investigate].first);
    } else if (op === 'order' && (event?.Deploy || event?.Move)) {
      const [mover, to] = event.Deploy ?? event.Move;
      unit = mover;
      selectCell(to);
      chooseTab('crew');
      selectOrder('Observe');
    } else if ((tab === 'agent' && !newHour) || (tab === 'crew' && !newHour)) chooseTab(tab);
    else selectCell(focusCell);
    render(fresh || newHour || op === 'seek');
    $('notice').textContent = 'Hour ' + view.hour + '. ' + (last?.text || description(focusCell));
    if (phaseChanged && !fresh && op !== 'seek') {
      expand(true);
      $('sheet-body').scrollTop = 0;
      $('panel').focus();
    }
  }
  // This tab has one active seat. Never transfer an ambiguous write to a new seat.
  const scope = 'active-seat';
  let reads = new AbortController(),
    needsCheck = false,
    checking = false;
  let queuedSeek,
    pendingOp,
    generation = 0;
  async function transport(bytes, owner) {
    if (solo) return solo(bytes, owner);
    const body = JSON.parse(typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes));
    if (body.token?.startsWith('local-'))
      return { status: 'rejected', error: new Error('Open offline solo to resume that game.') };
    const response = await fetch('/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bytes,
      signal: AbortSignal.any([owner, AbortSignal.timeout(18000)]),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const status =
        response.status >= 500 || response.status === 408
          ? 'uncertain'
          : response.status === 409
            ? 'conflict'
            : 'rejected';
      return {
        status,
        error: new Error(
          (status === 'conflict' ? connectionStatus('conflict') + ' ' : '') +
            (data?.error || 'Unable to update the watch.'),
        ),
      };
    }
    const value = await response.json();
    if (!value?.view) throw new Error('Incomplete room response.');
    return { status: 'accepted', value };
  }
  const commands = createCommandQueue({
    makeRequestId: () => crypto.randomUUID(),
    encode: (body, requestId) => {
      // Pick the seed once, before the queue freezes the request for retry.
      if (local && body.op === 'start' && body.seed === undefined)
        body = { ...body, seed: crypto.getRandomValues(new Uint32Array(1))[0] };
      return JSON.stringify({ ...body, requestId });
    },
    transport: (_, bytes, owner) => transport(bytes, owner),
  });
  async function read(body) {
    const result = await transport(JSON.stringify(body), AbortSignal.any([signal, reads.signal]));
    if (result.status !== 'accepted') throw result.error;
    return result.value;
  }
  async function request(op, fields = {}) {
    if (signal.aborted) return;
    const retry = op === 'retry';
    if (busy) {
      if (op === 'seek') queuedSeek = fields.at;
      return;
    }
    const open = $('modal').open;
    if (!available()) {
      report({
        message: connectionStatus(pendingOp ? 'uncertain' : 'offline'),
        retry: !!pendingOp,
        poll: !pendingOp,
        dialog: open,
      });
      return;
    }
    if (pendingOp && !retry) {
      report({ message: 'Recover the previous reply first.', retry: true, dialog: open });
      return;
    }
    if (retry) {
      if (!pendingOp) return;
      op = pendingOp;
    } else if (needsCheck && game && !['view', 'start', 'join'].includes(op)) {
      await reconcile();
      return;
    }
    busy = true;
    const epoch = ++generation;
    const body =
      op === 'start' || op === 'join'
        ? { op, ...fields }
        : { op, token: game?.token, revision: game?.revision ?? 0, ...fields };
    try {
      let data;
      if (op === 'view' || op === 'seek') {
        data = await read(body);
        if (epoch !== generation) return;
        needsCheck = false;
      } else {
        const response = await (retry ? commands.retry(scope) : commands.submit(scope, body));
        if (signal.aborted) return;
        pendingOp = commands.paused(scope) ? op : undefined;
        if (response.status !== 'accepted') throw response.error ?? new Error('Command cancelled.');
        data = response.value;
        if (['start', 'join'].includes(op)) needsCheck = false;
      }
      if (signal.aborted) return;
      report(null);
      if (open) $('modal').close();
      const grant = data.delegateToken;
      delete data.delegateToken;
      adopt(data, op);
      if (grant && (!needsCheck || (await reconcile(true))))
        showDialog({ kind: 'grant', title: 'Investigator access', grant });
    } catch (e) {
      if (signal.aborted || ((op === 'view' || op === 'seek') && epoch !== generation)) return;
      queuedSeek = undefined;
      report({
        message: pendingOp
          ? local
            ? 'Save interrupted. Retry to check the last order.'
            : connectionStatus('uncertain')
          : e.message,
        retry: !!pendingOp,
        dialog: open && $('modal').open,
      });
    } finally {
      busy = false;
      if (needsCheck && !pendingOp && !document.hidden && available()) void reconcile();
      if (queuedSeek != null) {
        const at = queuedSeek;
        queuedSeek = undefined;
        request('seek', { at });
      }
    }
  }
  async function connect() {
    let token;
    if (local) {
      try {
        token = game?.token ?? (await read({ op: 'list' })).seats[0]?.token;
      } catch (error) {
        if (!signal.aborted && !document.hidden) report({ message: error.message });
        return;
      }
    } else token = sessionStorage.getItem('tell-seat');
    const practice = exampleInputs(examples, location.hash);
    if (practice) history.replaceState(null, '', location.pathname);
    if (token && !(local && practice)) return request('view', { token });
    return request('start', practice ?? { pack: 'valley', mode: 'solo', scenario: 'trail' });
  }
  // Reconcile public state without changing the map or draft when nothing changed.
  async function reconcile(afterGrant = false) {
    if (
      !game ||
      !needsCheck ||
      checking ||
      (busy && !afterGrant) ||
      pendingOp ||
      document.hidden ||
      !available()
    )
      return false;
    const prior = game,
      epoch = ++generation;
    checking = true;
    $('notice').textContent = connectionStatus('checking');
    try {
      const live = await read({ op: 'view', token: prior.token, revision: prior.revision });
      if (signal.aborted || epoch !== generation || game !== prior) return false;
      needsCheck = false;
      const same =
        live.revision === prior.revision &&
        live.delegation === prior.delegation &&
        live.turn === prior.turn &&
        live.day === prior.day &&
        live.invite === prior.invite;
      $('notice').textContent = '';
      if (same) {
        report((previous) => (previous?.poll ? null : previous));
        return true;
      }
      // Remove any displayed grant before publishing the new access state.
      // A native dialog's close event runs in a later task.
      showDialog(null);
      adopt(live, 'view');
      order = undefined;
      render();
      report({ message: connectionStatus('conflict'), poll: true });
      return false;
    } catch (error) {
      if (!signal.aborted && epoch === generation)
        report({ message: available() ? error.message : connectionStatus('offline'), poll: true });
      return false;
    } finally {
      checking = false;
      if (!signal.aborted && epoch !== generation && needsCheck) void reconcile();
    }
  }
  createAppLifecycle({
    signal,
    suspend() {
      generation++;
      needsCheck = !!game;
      reads.abort();
      reads = new AbortController();
      queuedSeek = undefined;
    },
    resume() {
      // Initial restoration may have been interrupted before the first view arrived.
      if (local && !game && !busy && !pendingOp) return void connect();
      const token = !local && sessionStorage.getItem('tell-seat');
      if (!game && token && !busy && !pendingOp) void request('view', { token });
      else void reconcile();
    },
    offline() {
      if (!local && !pendingOp) report({ message: connectionStatus('offline'), poll: true });
    },
  });
  // A background view must never take an order's retry slot or discard a click.
  let polling = false;
  const timer = setInterval(async () => {
    const partner = game?.mode === 'coop' && (!myTurn() || game.invite);
    const delegated = game?.delegation === 'granted' && view.hour >= 3 && view.hour <= 5;
    if (
      polling ||
      needsCheck ||
      busy ||
      pendingOp ||
      !(partner || delegated) ||
      reviewing() ||
      view.phase === 'Revealed' ||
      document.hidden ||
      $('modal').open
    )
      return;
    const epoch = generation;
    const prior = game;
    polling = true;
    try {
      const data = await read({ op: 'view', token: prior.token, revision: prior.revision });
      if (signal.aborted || busy || pendingOp || generation !== epoch || game !== prior || $('modal').open)
        return;
      report((previous) => (previous?.poll ? null : previous));
      if (
        data.revision !== prior.revision ||
        data.turn !== prior.turn ||
        data.delegation !== prior.delegation
      ) {
        adopt(data, 'view');
      } else if (prior.invite && !data.invite) {
        // The other seat joined. Keep the current tab, focus and order preview.
        game = { ...prior, invite: null };
        publish((previous) => ({ ...previous, game }));
      }
    } catch (e) {
      if (!signal.aborted && !busy && !pendingOp && generation === epoch && game === prior)
        report({ message: e.message, poll: true });
    } finally {
      polling = false;
    }
  }, 2000);

  root.addEventListener(
    'submit',
    (e) => {
      e.preventDefault();
      const values = new FormData(e.target);
      if (e.target.id === 'new') {
        const { mode, pack, seed } = Object.fromEntries(values);
        request('start', {
          mode,
          pack,
          scenario: $('scenario').value,
          ...(seed ? { seed: Number(seed) } : {}),
        });
      } else if (e.target.id === 'join') request('join', { invite: values.get('invite').trim() });
      else if (e.target.id === 'ballot')
        request('order', {
          command: {
            Ballot: {
              present: values.get('present') === 'yes',
              calls: values.getAll('calls').map((c) => c || null),
            },
          },
        });
    },
    { signal },
  );
  root.addEventListener(
    'click',
    (e) => {
      const b = e.target.closest('[data-do]');
      if (!b || b.disabled) return;
      const { do: cmd, id, kind } = b.dataset;
      if (e.detail > 1 && ['commit', 'end', 'advance', 'auto', 'next', 'branch'].includes(cmd)) return;
      switch (cmd) {
        case 'setup':
          return setup();
        case 'retry':
          return request('retry');
        case 'dismiss':
          return $('modal').close();
        case 'resume':
          return request('view', { token: saved()[id].token, ...(local ? { resume: true } : {}) });
        case 'help':
          return guide(b);
        case 'explain':
          return guide(b, 'actions/' + b.dataset.article.toLowerCase());
        case 'incidents':
          return incidentList();
        case 'cell':
          return pickCell(+id, true);
        case 'protect':
          selectCell(+id);
          selectOrder('Prevent');
          render(true);
          $('panel').focus();
          return;
        case 'locate':
          $('modal').close();
          pickCell(+id);
          expand(true);
          $('panel').focus();
          return;
        case 'zoom-in':
          surface.zoom(surface.scale + 0.5);
          return surface.centerOn($('cell-' + focusCell));
        case 'zoom-out':
          return surface.zoom(surface.scale - 0.5);
        case 'zoom-reset':
          return surface.zoom(1);
        case 'tab':
          chooseTab(b.dataset.tab);
          break;
        case 'forecast':
          chooseTab('cases');
          break;
        case 'unit':
          unit = +id;
          order = undefined;
          break;
        case 'pick':
          selectOrder(kind);
          break;
        case 'investigate':
          selectedCase = +id;
          selectOrder('Investigate');
          break;
        case 'commit':
          return request('order', { command: order.command });
        case 'end':
          return request('order', { command: 'EndHour' });
        case 'auto':
          return request('auto', { policy });
        case 'delegate':
          return request('delegate');
        case 'revoke':
          return request('revoke');
        case 'advance':
          return request('advance');
        case 'next':
          return request('next');
        case 'result':
          expand(true);
          return $('panel').focus();
        case 'live':
          return connect();
        case 'replay':
          historyOpen = true;
          $('journal').scrollIntoView({ block: 'nearest' });
          return request('seek', { at: 0 });
        case 'history':
          if (!historyOpen && $('sheet-toggle').getClientRects().length) expand(false);
          if (historyOpen && reviewing()) {
            historyOpen = false;
            return connect();
          }
          historyOpen = !historyOpen;
          render();
          restoreFocus(b);
          if (historyOpen) $('scrub').focus();
          return;
        case 'seek':
          return request('seek', { at: +id });
        case 'branch':
          return request('branch', { at: game.at });
        default:
          return;
      }
      render();
    },
    { signal },
  );
  root.addEventListener(
    'change',
    (e) => {
      const { target: t } = e;
      const n = Number(t.value);
      const findOrder = (test) => choices(order.kind).find((a) => test(a.arg));
      if (t.classList.contains('aids')) {
        aids = t.checked;
        localStorage.setItem('tell-aids', aids ? 'on' : 'off');
        if (!aids && layer === 'risk') layer = 'terrain';
      } else
        switch (t.id) {
          case 'layer':
            layer = t.value;
            break;
          case 'site':
            return pickCell(n);
          case 'role':
            order = findOrder((a) => a[1] === n && a[2] === order.arg[2]);
            break;
          case 'stage':
            order = findOrder((a) => a[1] === order.arg[1] && a[2] === n);
            break;
          case 'mover':
            order = findOrder((a) => a[0] === n);
            break;
          case 'destination':
            order = findOrder((a) => a[1] === n);
            break;
          case 'policy':
            policy = t.value;
            return;
          case 'scrub':
            return request('seek', { at: n });
          default:
            return;
        }
      render();
    },
    { signal },
  );
  root.addEventListener(
    'keydown',
    (e) => {
      if (!e.target.closest('.site')) return;
      const c = cells[focusCell];
      let at;
      if (e.key === 'Home') at = view.post;
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        expand(true);
        $('site')?.focus();
        return;
      } else {
        const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!step) return;
        const [dx, dy] = step;
        const near = c.near.filter((i) => cells[i].r === c.r + dy && (dy || cells[i].q === c.q + dx));
        at = near.sort((i, j) => Math.abs(cells[i].q - c.q) - Math.abs(cells[j].q - c.q))[0];
      }
      e.preventDefault();
      if (at != null) pickCell(at, true);
    },
    { signal },
  );
  connect();
  return () => {
    commands.dispose();
    controller.abort();
    clearInterval(timer);
  };
}
