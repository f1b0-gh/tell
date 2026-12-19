// The server supplies all observations, actions and previews. Only UI preferences,
// the selected seat token and navigation state live here.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const join = (list, fn) => list.map(fn).join('');
const options = (entries, value) => join(entries, ([k, v]) =>
  `<option value="${esc(k)}" ${String(k) === String(value) ? 'selected' : ''}>${esc(v)}</option>`);
const unique = a => [...new Set(a)];
const pct = n => `${n / 100}%`;
const packs = {
  valley: 'Val d’Arven', wildfire: 'Wildfire', network: 'Network',
  frontier: 'Frontier', climate: 'Climate', 'test-basin': 'Test Basin'
};
const modes = {solo:'Solo', campaign:'Campaign', coop:'Local co-op'};
const scenarios = {
  trail:'Trail · Follow the clues', mystery:'Mystery · Hidden opponent',
  rescue:'Rescue · Weather and accidents', quiet:'Quiet · Opening incident only'
};
const tactics = {mixed:'Mixed', always:'Survey at dawn', 'skip-dawn':'Skip first survey', saved:'Save investigation orders', blind:'Clue-blind', response:'Response first', wait:'Wait'};
const roles = ['Head scout', 'Observer', 'Quartermaster', 'Investigator'];
const units = ['Scout 0', 'Scout 1', 'Lookout'];
const clues = {Weather:'Weather signs', Workshop:'Workshop activity', Trace:'Physical trace'};
const origins = ['Natural', 'Accidental', 'Hostile'];
const wind = ([d, s]) => s ? ['E','SE','SW','W','NW','NE'][d] + ' ' + s : 'Calm';
const glyphs = {
  fire:'M12 2c1 6 8 8 8 14a8 8 0 0 1-16 0c0-3 2-6 4-8 0 2 1 4 2 4 0-5 0-7 2-10ZM9 20c-1-3 2-4 3-7 0 3 4 4 3 7',
  book:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  hour:'M3 17h18M6 17a6 6 0 1 1 12 0M12 2v3M4 6l2 2m12 0 2-2M7 21h10',
  wind:'M2 9h10a3 3 0 1 0-3-3M2 13h17a3 3 0 1 0-3-3M5 17h7a2.5 2.5 0 1 1-2.5 2.5',
  arrow:'M4 12h16m-7-7 7 7-7 7', down:'m6 9 6 6 6-6',
  plus:'M4 12h16M12 4v16', minus:'M4 12h16', reset:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 12h6',
  time:'M4 6a9 9 0 1 1-1 9M3 3v5h5m4-1v6l4 2', x:'M5 5l14 14m0-14L5 19',
  ranged:'M12 4a8 8 0 1 0 .1 0M12 1v6m0 10v6M1 12h6m10 0h6M11 12h2',
  close:'M12 2q4 3 9 3c0 10-3 13-9 17C6 19 3 16 3 5q5 0 9-3Zm0 1v18',
  crew:'M10 3a4 4 0 1 0 .1 0M18 21v-2a8 5 0 0 0-16 0v2m15-17a4 4 0 0 1 0 7m2 4q4 1 3 6',
  cases:'M10 3a7 7 0 1 0 .1 0M15 15l7 7M7 10h6m-3-3v6',
  map:'M2 6l7-3 7 3 6-3v15l-6 3-7-3-7 3ZM9 3v15m7-12v15',
  agent:'M5 7h14a2 2 0 0 1 2 2v11H3V9a2 2 0 0 1 2-2ZM12 3v4M10 2h4M8 12v2m8-2v2M1 12v3m22 0v3',
  orders:'m3 21 7-9m-3 4C6 6 15 3 21 3l-3 6-5 1h4Q14 17 7 16Z',
  flag:'M5 22V3q4-2 8 0t8 0v11q-5 1-8-1t-8 0', back:'M20 12H4l7-7M4 12l7 7'
};
function icon(name, size = 19) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`;
}
const apple = `<svg width="40" height="42" viewBox="0 0 40 42" aria-hidden="true">
  <path d="M20 11C12 6 4 9 5 20c1 9 8 17 15 13 7 4 14-4 15-13 1-11-7-14-15-9" fill="#aa3628"/>
  <path d="M20 11Q18 7 22 2" stroke="#483424" fill="none" stroke-width="2"/>
  <path d="M21 9Q23 3 31 5Q28 10 21 9" fill="#506c3b"/><path d="M10 17q1-5 5-4" stroke="#ffc698" stroke-width="2" fill="none"/>
  <path d="M0 22h38m-5-5 5 5-5 5M1 19l4 3-4 3" stroke="currentColor" fill="none" stroke-width="2.2"/></svg>`;

let game, view, cells, actions, busy = false, focusCell = 0, selectedCase = 0;
let tab = 'orders', order, unit = 0, zoom = 1, layer = 'terrain', historyOpen = false;
let completedCoop = false;
let policy = 'mixed', aids = localStorage.getItem('tell-aids') !== 'off';
const reviewing = () => game.at < game.revision;
const myTurn = () => game.mode !== 'coop' || game.turn === game.seat;
const readOnly = () => reviewing() || !myTurn();
const label = i => cells[i].label;
const current = i => view.seen[i]?.hour === view.hour;
const fires = () => cells.map((_, i) => i).filter(i => current(i) && view.seen[i].state.Fire);
const zoneName = z => label(cells.findIndex(c => c.settlement && c.zone === z));
const zoneTitle = z => `${z} (${zoneName(z)})`;
const zones = () => view.visibility.map((_, z) => z);
const position = u => u.position === 'Base' ? 'At post' : u.position === 'Returning' ? 'Returning'
  : u.position.At != null ? label(u.position.At) : 'To ' + label(u.position.Inbound);
function status(i) {
  const obs = view.seen[i];
  const state = !obs ? 'Unseen' : obs.state.Fire ? `Fire · intensity ${obs.state.Fire[1]}` : obs.state;
  return (obs && !current(i) ? `Hour ${obs.hour} · ` : '') + state;
}
const flareChance = handle => handle === 0 && view.briefing ? view.briefing.opening_chance : view.spot_chance;
function alertAt(i) {
  if (view.phase !== 'Playing' || view.barriers[i]) return null;
  let next = null;
  view.cases.forEach(({warning}, handle) => {
    if (warning?.cell === i && warning.due >= view.hour && (!next || warning.due < next.due)) {
      next = {due: warning.due, chance: flareChance(handle)};
    }
  });
  return next;
}
const alertDue = i => alertAt(i)?.due;
function description(i) {
  const c = cells[i];
  return [c.label, c.terrain, i === view.post && 'Post', status(i), view.barriers[i] && 'Barrier',
    alertDue(i) && 'Flare risk at hour ' + alertDue(i), view.watched[c.zone] && 'Patrol', ...units.filter((_, n) => view.units[n].position.At === i)]
    .filter(Boolean).join(' · ');
}

function renderHeader() {
  $('head').dataset.step = game.at;
  $('head').innerHTML = `
    <button class="brand plain" data-do="setup" aria-label="New game and session settings">
      ${apple}<span class="title">Tell</span>
      <span class="subtitle"><strong>${packs[game.pack]}</strong>
        <small>${game.days > 1 ? 'Day ' + game.day + ' / ' + game.days : modes[game.mode] + ' · ' + view.scenario}</small></span>${icon('down',16)}
    </button>
    <button class="plain" data-do="help" title="Field guide" aria-label="Field guide">${icon('book',22)}</button>
    <div class="stats">
      <div>${icon('hour',24)}<span><small>Hour</small><strong>${view.hour} / 12</strong></span></div>
      <div>${icon('wind',24)}<span><small>Wind</small><strong>${wind(view.wind)}</strong></span></div>
      <div><span><small>${view.orders === 1 ? 'Last order' : 'Orders'}</small><strong class="row">
        <span class="pips" aria-hidden="true">${join(Array.from({length:view.order_limit}, (_,i) => i), n => `<i class="${n < view.orders ? 'left' : ''}"></i>`)}</span>
        ${view.orders}</strong></span></div>
    </div>
    <button class="primary end" data-do="${reviewing() ? 'live' : view.phase === 'Playing' ? 'end' : 'result'}"
      ${!myTurn() && !reviewing() && view.phase === 'Playing' ? 'disabled' : ''}>
      ${reviewing() ? 'Back to live' : view.phase === 'Ballot' ? 'Vote' : view.phase === 'Revealed' ? 'Debrief'
        : myTurn() ? 'End hour' : 'Waiting…'} ${icon('arrow')}</button>`;
}

// Public topography. The seven terrain stamps stay visible through the fog.
// Sighting rings, units and incidents are drawn over them in a separate layer.
const hex = 'M0 -24 20.785 -12V12L0 24 -20.785 12V-12Z';
const pos = ({q, r}) => [+(24 * Math.sqrt(3) * (q + r / 2)).toFixed(2), 36 * r];
const stamps = [
  '<use href="#fir" transform="translate(-8 3) scale(.71)"/><use href="#fir" transform="translate(7 -2) scale(.8)"/><use href="#fir" y="2"/>',
  '<path d="M-14 3q5-4 9-1t10-1q4-3 10-1M-8 9q5-3 10-1t9-1m-13-8-3-7m4 6 2-9m0 8 4-4"/>',
  '<path d="m-14-2 12-7 15 7-11 9zM-9 0 2-7M-5 2 6-5M-1 4l11-7M-14 3 2 11l11-8"/>',
  '<path stroke-width="2" d="M-16 7Q-5-3 0-2T16-8M-16 12Q-5 2 0 3T16-3"/><path d="m-8-5-3-4m3 4v-7m12 22 4-2"/>',
  '<use href="#town"/>',
  '<path d="M-16 8 -6-7l4 4 5-9 13 20ZM-9 8-2-3m4-8L5 3l7 5M-5-4l-3 9" fill="currentColor" fill-opacity=".12"/>',
  '<path d="M-16 8-7-8l5 8 6-13L16 8H5L0 12Z" fill="#fffffc" fill-opacity=".42"/><path d="M-7 6-2 0m3-5 2 2 2-4 3 3m-18 1 4 2m10-11L5 4l5 3"/>'
];
const network = [
  '<ellipse cy="-6" rx="11" ry="5"/><path d="M-11-6V6a11 5 0 0 0 22 0V-6M-11 0a11 5 0 0 0 22 0"/>',
  '<path d="M-12-5h8V5h-8zM-1-5h6V5h-6zM9-5h4V5H9z"/>',
  '<rect x="-12" y="-10" width="24" height="20" rx="2"/><path d="M-12-4h24M-5-4v14M-12 3h24M1-4v14"/>',
  '<path d="M-13 9V2h26v7ZM-9 2V-8M9 2V-8M5 6h3M-8 6h9M-4-7q4-5 8 0m-6 3q2-3 4 0"/>',
  '<path d="M-13 11V-9L0-13 13-9v20H6V-3H-6v14ZM-8 2H8m-4-4 4 4-4 4"/>',
  '<path d="M-12 10V-6h24v16ZM-14-6v-5h28v5ZM-4-1h8"/>',
  '<circle r="12"/><path d="m-8 8 16-16"/>'
];
const defs = `<defs>
  <g id="fir" stroke-width="1" stroke="var(--pine)"><path d="M0-12-5-3h2l-5 9H8L3-3h2Z" fill="var(--pine)"/><path d="M0 5v5" stroke-width="2"/><path d="M-2-4l2-4m-3 9 2-2" stroke="var(--forest)"/></g>
  <g id="town" stroke="#573a24" stroke-linejoin="round" stroke-width="1.4">
    <path d="M-13 9V-3h9v12m2-4V-7H9V5" fill="#fff1ce"/><path d="M-16-3l7-7 7 7ZM-5-6l8-8 9 8Z" fill="#9d3923"/>
    <path d="M-4 10V1h16v9Z" fill="#ffe4ba"/><path d="M-6 2l6-7h9l5 7Z" fill="#b44926"/>
    <path d="M-9 8V3M2 9V6m6 1V5M2-4v1" stroke-width="3"/>
  </g>
  <g id="tower" stroke="#3b291e" stroke-width="1.3" stroke-linejoin="round">
    <path d="M0-10v-10l11 3L0-14M-12 8h24l-3-15H-9z" fill="#f3d09a"/>
    <path d="M-12-7v-7h5v3h4v-3h6v3h4v-3h5v7Z" fill="#f3d09a"/>
    <path d="M-3 8V4a3 3 0 0 1 6 0v4m-8-10v-2m10 2v-2" fill="#3b291e"/>
  </g>
  <g id="flame"><path d="M1-13C3-6 10-5 10 2A10 10 0 0 1-10 2Q-10-4-6-7L-4-2Q0-5 1-13" fill="#ffb436" stroke="#852106" stroke-width="1.2"/><path d="M1-4Q10 10 0 10Q-9 10 1-4" fill="#fff5c3"/></g>
  <pattern id="patrolled" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <path d="M1 0v6" stroke="var(--ink)" stroke-width="2" opacity=".55"/></pattern>
  ${join(stamps, (s,n) => `<g id="stamp${n}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4">${s}</g>
    <g id="node${n}" fill="none" stroke="#283c66" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6">${network[n]}</g>`)}
</defs>`;
function terrain(i) {
  const c = cells[i], [x, y] = pos(c);
  const t = c.terrainId;
  const watching = order?.kind === 'Patrol' && order.arg === c.zone;
  const forecast = layer === 'risk' && aids;
  const overlay = forecast ? game.forecast.zone[c.zone] / 1000 : 0;
  return `<g transform="translate(${x} ${y})">
    <path d="${hex}" class="tile t${t}"/>
    <use href="#${game.pack === 'network' ? 'node' : 'stamp'}${t}" opacity="${c.settlement ? 1 : .79}" transform="scale(${(i%3 - 1)*.08 + 1} 1)" />
    ${forecast ? `<path d="${hex}" fill="#b52412" opacity="${Math.min(.84,overlay)}"/>` : ''}
    ${view.watched[c.zone] || watching ? `<path d="${hex}" fill="url(#patrolled)"/>` : ''}
    ${current(i) ? `<path d="${hex}" class="seen"/>` : ''}
  </g>`;
}
function link(c, j) {
  const [x,y] = pos(c), [ex,ey] = pos(cells[j]);
  const path = `M${x} ${y}Q${Math.min(x,ex)} ${Math.min(y,ey)} ${ex} ${ey}`;
  return `<path d="${path}" class="pass"/><path d="${path}" class="pass line"/>
    <circle cx="${x}" cy="${y}" r="3" class="knot"/><circle cx="${ex}" cy="${ey}" r="3" class="knot"/>`;
}
function badge(text, y, width = 24, style = '') {
  return `<g transform="translate(0 ${y})" class="badge ${style}">
    <rect x="${-width / 2}" y="-7" width="${width}" height="14" rx="4"/>
    <text y="3.6">${text}</text></g>`;
}
function marker(i) {
  const c = cells[i], [x,y] = pos(c);
  const seen = view.seen[i], fire = seen?.state.Fire;
  const old = seen && !current(i), lost = seen?.state === 'Lost';
  const occupants = units.flatMap((_, n) => view.units[n].position.At === i ? ['01L'[n]] : []);
  const selected = focusCell === i;
  const staged = order?.kind === 'Close' && order.arg[2] === i;
  const target = ['Deploy','Move'].includes(order?.kind) && order.arg[1] === i;
  const z = layer === 'zones';
  const base = i === view.post;
  const code = layer === 'labels' || selected || c.settlement || base;
  return `<g class="site ${selected ? 'selected' : ''}" transform="translate(${x} ${y})"
    id="cell-${i}" role="button" aria-label="${esc(description(i))}" aria-pressed="${selected}"
    tabindex="${selected ? '0' : '-1'}" data-do="cell" data-id="${i}">
    <title>${esc(description(i))}</title>
    ${base ? '<circle r="19" fill="#fff3db"/><use href="#tower"/>' : ''}
    ${lost ? `<path d="${hex}" fill="#382a23"/><path d="m-7-7 14 14m0-14-14 14" stroke="#f8eaca" stroke-width="3"/>` : ''}
    ${view.barriers[i] ? `<path d="${hex}" transform="scale(.82)" stroke="#213e69" stroke-dasharray="4 2" stroke-width="2.8" fill="none"/>` : ''}
    ${fire ? `<circle r="20" fill="${old ? '#5d5350' : '#be3217'}"/><use href="#flame" x="-4" y="-3"/>
      <text x="10" y="2" font-size="13" fill="white">${fire[1]}</text>` : ''}
    ${code && !z ? badge(c.label, fire || base ? 13 : c.settlement ? 14 : 0, 25, selected ? 'active' : '') : ''}
    ${old ? badge('◷' + seen.hour, -12, 24, 'muted') : ''}
    ${z ? badge(zoneName(c.zone), 0, 24, 'z' + c.zone) : ''}
    ${layer === 'risk' && aids && c.settlement ? badge(pct(game.forecast.zone[c.zone]), 0, 44) : ''}
    ${occupants.length ? badge(occupants.join(' '), -14, 30, 'unit') : ''}
    ${alertDue(i) ? badge('!' + alertDue(i), occupants.length ? 1 : -13, 24, 'active') : ''}
    ${staged || target ? badge(staged ? 'FROM' : 'TO', 0, 38, 'unit') : ''}
    <path d="${hex}" class="target"/>
  </g>`;
}
const compass = () => `<svg class="compass" viewBox="-35 -38 70 72" aria-hidden="true">
  <circle r="24" stroke="currentColor" stroke-opacity=".35" fill="none"/>
  <path d="M-29 0h58M0-26v55m-18-47 36 36m0-36-36 36" stroke="currentColor" opacity=".32"/>
  <text text-anchor="middle" y="-27" fill="currentColor" font-size="12">N</text>
  <path d="M0-23 5 0 0 23-5 0Z" fill="currentColor"/><path d="M0 0V-23L-5 0Z" fill="var(--accent)"/>
  <circle r="3" fill="var(--paper)"/></svg>`;
function renderMap(center = false) {
  const old = $('board');
  const offsets = [old?.scrollLeft || 0, old?.scrollTop || 0];
  const layers = {terrain:'Terrain', labels:'Coordinates', zones:'Zones', ...(aids ? {risk:'Attack risk'} : {})};
  $('map-tools').innerHTML = `
    <h1>${icon('map',22)} Watch map</h1>
    <button class="plain incidents" data-do="incidents">${icon('fire')} ${fires().length} sighted</button>
    <select aria-label="Map overlay" id="layer">${options(Object.entries(layers), layer)}</select>`;
  $('map').innerHTML = `
    <div id="board" class="${zoom > 1 ? 'zoomed' : ''}">
      <svg viewBox="-282 -252 564 504" role="group" aria-label="Tactical map. Arrow keys move selection. Press Enter for orders."
        style="width:${zoom * 100}%;height:${zoom * 100}%">
        ${defs}
        ${join(cells, (_, i) => terrain(i))}
        ${join(cells, (c,i) => join(c.links, j => i < j ? link(c,j) : ''))}
        ${join(cells, (_,i) => i !== focusCell ? marker(i) : '')}
        ${marker(focusCell)}
      </svg>
    </div>
    ${compass()}
    <div class="next"><small>Next wind</small><strong>${wind(view.forecast)}</strong></div>
    <div class="zoom">
      <button data-do="zoom-in" aria-label="Zoom in" ${zoom >= 3 ? 'disabled' : ''}>${icon('plus')}</button>
      <button data-do="zoom-out" aria-label="Zoom out" ${zoom <= 1 ? 'disabled' : ''}>${icon('minus')}</button>
      <button data-do="zoom-reset" aria-label="Fit map">${icon('reset')}</button>
    </div>`;
  const board = $('board');
  board.scrollTo(...offsets);
  if (center && zoom > 1) {
    const site = $('cell-' + focusCell).getBoundingClientRect();
    const box = board.getBoundingClientRect();
    board.scrollBy(site.x - box.x + (site.width - box.width)/2, site.y - box.y + (site.height - box.height)/2);
  }
  $('key').innerHTML = layer === 'risk' && aids
    ? 'Red shading shows estimated hostile starts by zone this hour. Includes possible absence and waiting.'
    : layer === 'zones' ? 'Each label names the settlement at the heart of its zone.'
    : `<span><b class="ring"></b>Observed</span><span>◷ Earlier</span><span><b class="post"></b>Post</span>
      <span><b class="watch"></b>Patrol</span><span><b class="wall"></b>Barrier</span>
      <span>┄ Pass</span><span>× Lost</span>`;
}

// Select only among complete commands supplied for this particular view.
const names = {Ranged:'Ranged', Close:'Close', Investigate:'Investigate', Prevent:'Build barrier',
  Patrol:'Patrol', MovePost:'Move post', Deploy:'Deploy', Move:'Move', Observe:'Observe',
  Recall:'Recall', Resupply:'Resupply'};
const verbs = {...names, Ranged:'Send ranged', Close:'Send crew'};
function choices(kind) {
  const z = cells[focusCell].zone;
  return actions.filter(a => {
    if (kind !== a.kind) return false;
    switch (kind) {
      case 'Ranged': case 'Prevent': case 'MovePost': return a.arg === focusCell;
      case 'Close': return a.arg[0] === focusCell;
      case 'Patrol': return a.arg === z;
      case 'Investigate': return tab === 'cases' || a.arg === selectedCase;
      case 'Deploy': case 'Move': return tab === 'crew' ? a.arg[0] === unit : a.arg[1] === focusCell;
      case 'Recall': case 'Resupply': case 'Observe': return a.arg === unit;
      default: return false;
    }
  });
}
function selectOrder(kind) {
  const fits = choices(kind);
  if (kind === 'Close') {
    // Surface the least exposed staging site first. Both numbers come from the preview.
    fits.sort((a,b) => a.preview.injury - b.preview.injury || (a.preview.shift || 0) - (b.preview.shift || 0));
  }
  order = fits.find(a => ['Deploy','Move'].includes(kind) && a.arg[0] === unit && a.arg[1] === focusCell)
    ?? fits.find(a => kind === 'Investigate' && a.arg === selectedCase) ?? fits[0];
}
function chooseTab(name) {
  tab = name;
  order = undefined;
  if (tab === 'orders') {
    const kinds = ['Ranged','Close','Investigate','Prevent','Deploy','Move','Patrol','MovePost'];
    selectOrder(kinds.find(k => choices(k).length));
  }
}
function selectCell(i, keepTab = false) {
  focusCell = i;
  const fire = view.seen[i]?.state.Fire;
  selectedCase = fire?.[0] ?? view.cases.findLastIndex(c => c.first === i);
  if (!keepTab) chooseTab('orders');
}
function choicesRow(kinds) {
  return `<div class="row wrap choices">${join(kinds, k => choices(k).length ?
    `<button data-do="pick" data-kind="${k}" aria-pressed="${order?.kind === k}">${names[k]}</button>` : '')}</div>`;
}
function responses() {
  const ranged = choices('Ranged')[0], close = choices('Close');
  const risk = unique(close.map(a => a.preview.injury)).sort((a,b) => a-b);
  const levels = risk.length < 2 ? risk[0] + '%' : risk[0] + '–' + risk.at(-1) + '%';
  return `<div class="responses">
    <button data-do="pick" data-kind="Ranged" ${!ranged ? 'disabled' : ''} aria-pressed="${order?.kind === 'Ranged'}">
      <strong>${icon('ranged')} Ranged <small>×${view.ranged}</small></strong>
      ${ranged ? ranged.preview.success + '% to clear' : 'Unavailable'}
    </button>
    <button data-do="pick" data-kind="Close" ${!close.length ? 'disabled' : ''} aria-pressed="${order?.kind === 'Close'}">
      <strong>${icon('close')} Close <small>×${view.close}</small></strong>
      ${close.length ? '−1 level · ' + levels + ' risk' : 'Unavailable'}
    </button>
  </div>`;
}
function sitePicker() {
  const c = cells[focusCell], sighting = view.seen[focusCell];
  const fire = sighting?.state.Fire;
  const alert = alertAt(focusCell);
  return `<div class="row spread">
      <select id="site" aria-label="Select cell">${options(cells.map((cell,i) =>
        [i, cell.label + ' · ' + cell.terrain]), focusCell)}</select>
      <span class="state ${fire && current(focusCell) ? 'hot' : ''}">${fire ? icon('fire',16) : ''} ${status(focusCell)}</span>
    </div>
    <div class="meta">Zone ${zoneTitle(c.zone)} · Visibility ${view.visibility[c.zone]} / 31
      ${view.watched[c.zone] ? ' · Patrolled' : ''}${view.barriers[focusCell] ? ' · Barrier' : ''}
      ${view.barriers_left != null ? ' · Barriers left this hour ' + view.barriers_left : ''}
      ${focusCell === view.post ? ' · Post' : ''}</div>
    ${alert ? `<p class="coop">Flare risk · ${alert.chance}% at the end of hour ${alert.due}. A barrier blocks the flare.</p>` : ''}
    <div class="meta">Value ${c.value} · Access ${c.access} · Sensitivity ${c.sensitivity}
      ${c.links.length ? ' · Pass to ' + c.links.map(label).join(', ') : ''}</div>`;
}
function previewDetail() {
  const {kind, arg, preview: p} = order;
  switch (kind) {
    case 'Ranged': return `Use one ranged supply. <strong>${p.success}% chance</strong> to clear the entire cell. No crew exposure.`;
    case 'Close': {
      const pairs = choices(kind).map(a => a.arg);
      const cover = view.units.some(u => u.position.At === focusCell && u.endurance > 0);
      return `<div class="row"><label>Responder<select id="role">
          ${options(unique(pairs.map(a => a[1])).map(i => [i,roles[i]]),arg[1])}</select></label>
        <label>Approach<select id="stage">${options(choices(kind).filter(a => a.arg[1] === arg[1])
          .map(a => [a.arg[2],label(a.arg[2]) + ' · ' + a.preview.injury + '%']),arg[2])}</select></label></div>
        <p>Reduce intensity by one. ${cover ? 'Scout cover.' : 'No scout cover.'} <strong>${p.injury}% injury risk</strong> at hour’s end.
        ${p.shift == null ? 'No second roll.' : 'Survivors face a separate ' + p.shift + '% risk after the wind shifts.'}</p>`;
    }
    case 'Deploy': case 'Move': {
      const fits = choices(kind);
      const selector = tab === 'crew' ?
        `<label>Destination<select id="destination">${options(fits.map(a => [a.arg[1],description(a.arg[1])]), arg[1])}</select></label>`
        : `<label>Unit<select id="mover">${options(fits.map(a => [a.arg[0], units[a.arg[0]] + ' · ' + view.units[a.arg[0]].endurance + ' endurance']),arg[0])}</select></label>`;
      return `${selector}<p>${units[arg[0]]} reaches ${label(arg[1])} ${arg[0] === 2 ? 'next hour. Range 2.' + (view.briefing && view.hour < 11 ? ' Listens while active.' : '') : 'now. Observe separately to scan nearby cells.'} Costs 1 endurance.</p>`;
    }
    case 'Investigate': return `Examine case ${arg} at ${label(view.cases[arg].first)} for a clue to its origin.` +
      (view.scenario === 'Trail' ? ' The report also names two possible home zones.' : '') +
      (view.spot_chance ? ` Early surveys locate a possible flare (${flareChance(arg)}% if clear). A barrier costs another order.` : '');
    case 'Patrol': {
      const where = `Watch the hatched zone around ${zoneName(arg)} this hour.` + (view.briefing && view.hour < 12 ? ' Listen for a signal at hour’s end.' : '');
      if (!aids || !p.patrol) return where + ' Extra visibility can divert a hostile start to another zone.';
      const {before_bp,after_bp,change_bp} = p.patrol;
      const largest = Math.max(...change_bp);
      const shift = largest > 0
        ? `${zoneName(change_bp.indexOf(largest))} sees the largest rise (+${largest / 100} percentage points).`
        : 'No other zone gains risk.';
      return `${where} Estimated attack chance here · ${pct(before_bp)} → ${pct(after_bp)}. ${shift}`;
    }
    case 'Prevent': return (view.spot_chance ? 'Block spread and flare-ups for the rest of the day.' : 'Stop incoming spread for the rest of the day.') +
      ' Independent incidents can still start here.';
    case 'MovePost': return 'Move your post and all docked units here. Each fit crew member takes 15 fatigue.';
    case 'Observe': return `Check all cells within ${arg === 2 ? 'two steps' : 'one step'} of ${units[arg]}. Costs 1 endurance.`;
    case 'Resupply': return 'Restore endurance to 8 at the post.';
    case 'Recall': return 'Return to the post at the start of the next hour.';
  }
}
function previewBox() {
  if (!order) return !view.orders ? '<p>Orders spent. End the hour to get a new budget.</p>' : '';
  const {kind, preview: p} = order;
  return `<section class="preview">${previewDetail()}
    <div class="row spread line-item">
      <span><strong>${view.orders === 1 ? 'Last order' : '1 order'}</strong>
        <small>${p.signal ? '+' + p.signal + ' visibility · ' + zoneName(p.zone) : 'No visibility'}</small></span>
      <button class="primary" data-do="commit" ${readOnly() ? 'disabled' : ''}>${verbs[kind]} ${icon('arrow',17)}</button>
    </div></section>`;
}
function hint() {
  if (!aids || !view.orders) return '';
  const active = fires();
  if (view.reports.some(Boolean)) return 'Send a scout to the reported zone, then observe.';
  if (game.at === 0 && view.briefing?.intensity === 2) {
    return 'Close needs two orders for this fire. One successful Ranged shot can clear it.';
  }
  if (active.length) return 'Contain the fire before it spreads. Keep the crew safe first, then protect your five settlements.';
  const threat = view.cases.map(c => c.warning).filter(w => w && w.due >= view.hour && !view.barriers[w.cell])
    .sort((a,b) => a.due - b.due)[0];
  if (threat) return `Check Cases for the flare risk at ${label(threat.cell)} before ending hour ${threat.due}.`;
  if (view.briefing && view.hour <= 2 && actions.some(a => a.command.Investigate === 0)) {
    return 'Compare the opening risk with the cost of a survey and barrier. A patrol can listen for activity instead.';
  }
  if (view.spot_chance && actions.some(a => a.kind === 'Investigate')) return 'Investigate early to locate a possible flare. A barrier costs one more order.';
  if (actions.some(a => a.kind === 'Investigate')) return 'Investigation can guide your next patrol. Compare the clues and estimates under Cases.';
  if (view.units.some(u => u.position.At != null)) return 'Observe with deployed units under Crew. Recall them before endurance runs out.';
  return 'No current sightings. Select a clear cell to build a barrier, scout under Crew or advance the clock.';
}
function watchReport(full = false) {
  const b = view.briefing;
  if (!b) return '';
  const open = view.phase === 'Playing' && view.hour < 12;
  const status = !open ? 'Watch closed' : game.listening ? 'Listening this hour' : 'No watch this hour';
  const recent = b.watch.at(-1);
  const reading = r => `Hour ${r.hour} · ${r.heard ? 'Signal' : 'Quiet'}`;
  const dawn = view.hour <= 2 && view.phase === 'Playing' ?
    `<p><strong>Opening flare · ${b.opening_chance}%</strong> at the end of hour 2 if clear and unprotected. Initial intensity ${b.intensity}.</p>` : '';
  if (!full) return `<div class="brief">${dawn}${status}${recent ? ' · ' + reading(recent) : ''}</div>`;
  return `<section class="brief"><strong>${status}</strong>${dawn}
    <p>${b.watch.map(reading).join(' / ') || 'No readings yet.'}</p>
    <p class="meta">A patrol or active lookout gives one reading per hour through hour 11.
      Signals occur on 80% of attempts, including deterred ones, and 5% of hours without attempts.
      Unwatched hours give no evidence.</p></section>`;
}
function ordersPanel() {
  const threat = current(focusCell) && view.seen[focusCell].state.Fire;
  const c = view.cases[selectedCase];
  const extra = ['Investigate','Prevent','Deploy','Move','Patrol','MovePost'];
  const message = hint();
  return `${sitePicker()}
    ${threat ? responses() : ''}
    ${c && !threat ? evidence(c,selectedCase) : ''}
    ${!threat ? choicesRow(extra) : ''}
    ${previewBox()}
    ${threat ? choicesRow(extra) : ''}
    ${watchReport()}
    ${view.reports.some(Boolean) ? `<p class="coop">Disturbance reported near ${zones().filter(z => view.reports[z]).map(zoneName).join(', ')}.</p>` : ''}
    ${message ? `<div class="hint"><strong>${game.at === 0 ? 'Dawn briefing' : 'Field tip'}</strong> ${message}</div>` : ''}
    ${aids && game.at === 0 ? `<div class="brief">
      <div class="row spread"><strong>Opening estimate</strong>
        <button data-do="forecast" class="plain">Cases ${icon('arrow',15)}</button></div>
      ${meter('Opponent',game.forecast.present/100,pct(game.forecast.present),2)}
      <p class="meta">${game.forecast.present ? 'The first fire is natural or accidental. Its cause tells you nothing about an opponent’s presence.' : 'This is a practice day with no opponent. Protect your crew and contain the spread.'}</p>
    </div>` : ''}
    ${game.canAdvance && !readOnly() ? '<button data-do="advance">Skip quiet hours →</button>' : ''}`;
}
function warning(c, i) {
  if (!c.warning) return c.clue && view.spot_chance ? '<p>No remaining flare window for this case.</p>' : '';
  const {cell,due} = c.warning;
  const text = `Flare risk · ${label(cell)} at the end of hour ${due}`;
  if (due < view.hour || view.phase !== 'Playing') return `<p>${text} · window closed</p>`;
  if (view.barriers[cell]) return `<p>${text} · protected by a barrier</p>`;
  const ready = actions.some(a => a.command.Prevent === cell);
  const reason = !view.orders ? 'No orders left this hour.' :
    !view.barriers_left ? 'Both barriers used this hour.' :
    !current(cell) ? 'Observe the site again to build.' : 'Only a clear site can take a barrier.';
  return `<p><strong>${text}</strong> · ${flareChance(i)}% if clear and unprotected.</p>
    ${ready ? `<button data-do="protect" data-id="${cell}">Preview barrier at ${label(cell)}</button>` :
      `<p>${reason}</p><button data-do="locate" data-id="${cell}">Find ${label(cell)}</button>`}`;
}
function evidence(c, i) {
  return `<div class="evidence">
    <strong>Case ${i} · ${label(c.first)}</strong> <span class="meta">sighted in hour ${c.spotted}</span>
    ${c.weak ? '<p>First impression · ' + clues[c.weak] + '</p>' : ''}
    ${c.clue ? '<p>Investigation · ' + clues[c.clue] + '</p>' : ''}
    ${warning(c, i)}
    ${c.lead ? '<p>Lead · ' + c.lead.map(zoneTitle).join(' or ') + '. If hostile, one is the home zone. Innocent incidents also produce leads.</p>' : ''}
    ${!c.clue && !c.weak ? '<p>' + (c.handled ? 'Ready to investigate.' : 'Contain a front to investigate.') + '</p>' : ''}
  </div>`;
}
const meter = (name, value, text, n=0) => `<div class="meter m${n}"><span>${name}</span>
  <div><i style="width:${value}%"></i></div><b>${text}</b></div>`;
function casesPanel() {
  const fc = game.forecast;
  return `<h2>Field reports</h2>${watchReport(true)}
    ${join(view.cases, (c,i) => `<section class="case">
      ${evidence(c,i)}
      <div class="row">
        <button data-do="locate" data-id="${c.first}">Find ${label(c.first)}</button>
        ${actions.some(a => a.command.Investigate === i)
          ? `<button data-do="investigate" data-id="${i}">Investigate</button>` : ''}
      </div>
      ${order?.kind === 'Investigate' && order.arg === i ? previewBox() : ''}
      ${aids ? `<h3>Origin estimate</h3>${join(origins, (o,n) => meter(o, fc.origins[i][n]/100,pct(fc.origins[i][n]),n))}
        ${fc.mismatches.includes(i) ? 'Clues did not fit the model. Prior retained.' : ''}` : ''}
    </section>`)}
    ${aids ? `<h2>Opponent estimate</h2>
      <p>An innocent case can occur on a day with an opponent.</p>
      ${view.briefing ? meter('Signs alone',fc.signs_only / 100,pct(fc.signs_only),1) : ''}
      ${meter('Present',fc.present / 100,pct(fc.present),2)}
      ${fc.present ? `<h3>Home zone if present</h3>
        ${join(zones(),z => meter(zoneTitle(z),fc.home[z]/100,pct(fc.home[z]),0))}` : ''}
      <p>Estimated next decision · absent ${pct(fc.absent)} · waiting ${pct(fc.wait)}</p>
      ${join(zones(), z => meter('Hit ' + zoneName(z), fc.zone[z]/100,pct(fc.zone[z]),1))}
      <p class="meta">Based on public clues and map averages. Hidden activity and unseen occupancy can change the odds.</p>` : ''}`;
}
function crewPanel() {
  return `<h2>Scouting units</h2>
    <div class="row wrap units">${join(view.units, (u,n) =>
      `<button data-do="unit" data-id="${n}" aria-pressed="${unit === n}">
        <strong>${units[n]}</strong>${position(u)}<small>${u.endurance}/8</small></button>`)}</div>
    ${choicesRow(['Deploy','Move','Observe','Recall','Resupply'])}
    ${previewBox()}
    <p class="meta">Each action and hour away costs one endurance. Lookouts travel for one hour.</p>
    <h2>Crew fatigue</h2>
    ${join(view.crew, (c,n) => meter(roles[n],c.fatigue, !c.fit ? 'Out' : c.fatigue + (c.committed ? ' · Busy' : ''), c.fatigue >= 80 || !c.fit ? 2 : 0))}
    <p>Supplies · ${view.ranged} ranged, ${view.close} close</p>
    <h2>Zones</h2>
    ${join(zones(),z => `<div class="row spread"><strong>${zoneTitle(z)}</strong>
      ${view.visibility[z]} / 31 visible ${view.watched[z] ? '· Patrolled' : ''} ${view.reports[z] ? '· Alert' : ''}</div>`)}`;
}
function delegationPanel() {
  if (!game.delegation || reviewing()) return '';
  if (game.delegation === 'revoked') return '<p>Investigator access revoked.</p>';
  if (view.hour > 5) return '<p>The investigator window ended after hour 5.</p>';
  const active = game.delegation === 'granted';
  return `<h2>Local investigator</h2>
    <p>During hours 3–5 an external agent can see your board and spend up to two
      of your orders investigating cases. You keep control of all other orders and the ballot.</p>
    <button data-do="delegate">${active ? 'Show investigator token' : 'Grant investigator access'}</button>
    ${active ? '<button data-do="revoke">Revoke for the rest of this game</button>' : ''}`;
}
function agentPanel() {
  return `<h2>Agent</h2>
    <p>Let an agent take a single step on your seat. It can spend an order or end the hour.</p>
    <label>Policy<select id="policy">${options(Object.entries(tactics),policy)}</select></label>
    <button class="primary" data-do="auto" ${readOnly() ? 'disabled' : ''}>Run one step ${icon('arrow')}</button>
    <p>Mixed weighs the opening risk against other orders. Compare it with Survey at dawn or Skip first survey. Save investigation orders uses only free evidence. Clue-blind ignores case signs, leads and warnings.</p>
    <p>Use Timeline to inspect each decision and try a different approach.</p>
    ${delegationPanel()}
    <h2>Field aids</h2>${aidsToggle()}`;
}
function aidsToggle() {
  return `<label class="row toggle"><input type="checkbox" class="aids" ${aids ? 'checked' : ''}> Show tips, probability estimates and risk map</label>`;
}

function ballotPanel() {
  const values = [['','Unsure'], ...origins.map(o => [o,o])];
  return `<h2>${view.hour < 12 ? 'Watch cut short' : 'At dusk'}</h2>
    <p>Was an opponent present at any point? A quiet opponent still counts. Assign a cause to each incident you saw.</p>
    <form id="ballot">
      <label>Opponent present?
        <select name="present" required>
          <option value="">Choose…</option><option value="yes">Yes</option><option value="no">No</option>
        </select>
      </label>
      ${join(view.cases, (c,i) => `<section class="case">
        ${evidence(c,i)}
        <label>Cause of case ${i}<select name="calls">${options(values,'')}</select></label>
      </section>`)}
      <p class="meta">Locking your answers is final.${game.mode === 'campaign' ? ' The full investigation stays sealed until the campaign ends.' : ''}</p>
      <button class="primary" ${readOnly() ? 'disabled' : ''}>Lock ballot</button>
    </form>`;
}
const flareResults = {
  Cold:'No flare', Occupied:'Site occupied', Blocked:'Barrier stopped a flare', Flared:'New front ignited'
};
const reasons = {
  Absent:'No opponent', Cooldown:'Recovering after a strike',
  Waiting:'Waited for an opportunity', Deterred:'No attractive target remained'
};
function reportPanel() {
  const {score, unresolved, sealed, decisions, observed, roots, home, profile} = game.outcome;
  const ballot = game.events.find(e => e.command?.Ballot)?.command.Ballot;
  return `<h2>${score.survived ? 'Watch complete' : 'Defeat'}</h2>
    ${!score.survived ? `<p>${score.casualties >= 4 ? 'The last crew member fell.' : 'Three settlements fell.'} The watch ended in hour ${view.hour}.</p>` : ''}
    <div class="summary">${join([['Crew lost',score.casualties],['Settlements lost',score.settlements],['Lost value',score.loss],['Unresolved',unresolved]],
      ([k,v]) => `<span>${k}<b>${v}</b></span>`)}</div>
    <p class="meta">Crew safety ranks first. Survival, settlement losses, lost value and correct calls break ties in that order.</p>
    ${sealed ? `<p>The investigation stays sealed until the end of the campaign.</p>
      <button class="primary" data-do="next">Begin day ${game.day + 1} ${icon('arrow')}</button>`
    : `<h2>What happened</h2>
      <p>${home == null ? 'No opponent was present.' : esc(profile || 'Opportunist') + ' was based in zone ' + zoneName(home) + '.'}
       Your presence call was ${score.presence_correct ? 'correct' : 'incorrect'}.</p>
      <p>${score.correct} of ${observed.length} origins correct. ${roots.length - observed.length} unseen.</p>
      ${join(roots,(root,i) => {
        const handle = observed.indexOf(i);
        return `<div class="case"><b>Hour ${root.hour} · ${label(root.cell)} · ${root.origin}</b>
          <p>${handle === -1 ? 'Unseen' : 'Case ' + handle + (ballot ? ' · Voted ' + (ballot.calls[handle] || 'unsure') : '')}</p></div>`;
      })}
      <h2>Decisions</h2>
      ${join(game.insights,s => `<p>${esc(s)}</p>`)}
      ${join(decisions,d => `<div class="meta">Hour ${d.hour} · ${reasons[d.action] ?? 'Struck ' + label(d.action.Strike)}</div>`)}
      ${game.days > 1 ? `<h2>Campaign</h2>${join(game.summary,(s,i) => {
        const day = game.history[i] ?? game.outcome;
        return `<details><summary>Day ${i+1} · ${s.casualties} crew lost · ${s.settlements} settlements lost · ${s.correct} correct</summary>
          <p>Presence call ${s.presence_correct ? 'correct' : 'incorrect'} · Lost value ${s.loss}</p>
          ${join(day.roots,(r,j) => `<p>Hour ${r.hour} · ${label(r.cell)} · ${r.origin}${day.observed.includes(j) ? '' : ' · Unseen'}</p>`)}
          ${join(day.spots ?? [],spot => `<p>Hour ${spot.warning.due} · ${label(spot.warning.cell)} · ${flareResults[spot.result]}</p>`)}
        </details>`;
      })}` : ''}
      <button class="primary" data-do="setup">New game</button>`}
    <button data-do="replay">Review what you saw</button>`;
}
function coopNote() {
  if (game.mode !== 'coop') return '';
  return `<div class="coop">
    Seat ${game.seat + 1} · ${myTurn() ? 'Your turn' : 'Partner’s turn'}
    ${game.invite ? '<label id="invite-code">Send this invite to seat 2<input readonly value="' + esc(game.invite) + '"></label>' : ''}
  </div>`;
}
function renderPanel() {
  const panels = {orders:ordersPanel, cases:casesPanel, crew:crewPanel, agent:agentPanel};
  const playing = view.phase === 'Playing';
  $('panel').innerHTML = `
    ${playing ? `<nav aria-label="Watch">
      ${join(Object.keys(panels),k => `<button data-do="tab" data-tab="${k}" aria-pressed="${tab === k}">
        ${icon(k)} ${k[0].toUpperCase()+k.slice(1)}</button>`)}
    </nav>` : ''}
    <div class="panel-content">
      ${reviewing() ? '<div class="coop">History · Orders are read only</div>' : coopNote()}
      ${playing ? panels[tab]() : view.phase === 'Ballot' ? ballotPanel() : reportPanel()}
    </div>`;
}
function renderJournal() {
  const events = game.events.filter(e => e.revision <= game.at).reverse();
  $('journal').innerHTML = `<div class="row spread latest">
    <span>${events.length ? '<b>Hour ' + events[0].hour + '</b> · ' + esc(events[0].text)
      : 'Dawn · ' + scenarios[view.scenario.toLowerCase()]}</span>
    <button data-do="history" aria-expanded="${historyOpen}">${icon('time',17)} Timeline</button>
  </div>` + (historyOpen ? `
    <div class="replay">
      <div class="row">
        <button data-do="seek" data-id="${game.at-1}" aria-label="Previous decision" ${!game.at?'disabled':''}>${icon('back')}</button>
        <label>Decision ${game.at} of ${game.revision}
          <input type="range" id="scrub" min="0" max="${game.revision}" value="${game.at}">
        </label>
        <button data-do="seek" data-id="${game.at+1}" aria-label="Next decision" ${!reviewing()?'disabled':''}>${icon('arrow')}</button>
      </div>
      <div class="row wrap">
        ${reviewing() ? '<button data-do="live">Back to live</button>' : ''}
        ${(game.mode === 'solo' || completedCoop) && reviewing() && view.phase === 'Playing'
          ? '<button class="primary" data-do="branch">Branch from here</button>' : ''}
      </div>
      <div class="events">${join(events, e => `<button data-do="seek" data-id="${e.revision}">
        <b>#${e.revision} · H${e.hour}</b> ${esc(e.text)}</button>`)}</div>
    </div>` : '');
}
function dialog(title, content) {
  const modal = $('modal');
  modal.innerHTML = `<div class="row spread"><h2 id="dialog-title">${title}</h2>
    <button data-do="dismiss" class="plain" aria-label="Close dialog">${icon('x')}</button></div>
    ${content}<div id="dialog-error" role="alert"></div>`;
  modal.showModal();
}
const saved = () => JSON.parse(sessionStorage.getItem('tell-sessions') || '[]');
function setup() {
  const seats = saved();
  dialog('New game', `<form id="new">
    <label>Map<select name="pack">${options(Object.entries(packs),game?.pack || 'valley')}</select></label>
    <label>Mode<select name="mode" id="mode">${options(Object.entries(modes),game?.mode || 'solo')}</select></label>
    <label>Scenario<select name="scenario" id="scenario">${options(Object.entries(scenarios),view?.scenario.toLowerCase() || 'trail')}</select></label>
    <p class="meta" id="mode-note"></p>
    <details><summary>Practice seed</summary><input type="number" min="0" max="9007199254740991" name="seed" placeholder="Random" aria-label="Practice seed"></details>
    <button class="primary">Start game ${icon('arrow')}</button>
    </form>
    <h3>Join a local partner</h3>
    <form id="join" class="row"><input required name="invite" aria-label="Invite code" placeholder="Invite code">
      <button>Join</button></form>
    ${seats.length ? `<h3>Recent games in this tab</h3><div class="recent">${join(seats, (s,i) =>
      `<button data-do="resume" data-id="${i}">${esc(s.title)}</button>`)}</div>` : ''}`);
  modeNote();
}
function modeNote() {
  const mode = $('mode').value;
  $('scenario').disabled = mode === 'campaign';
  if (mode === 'campaign') $('scenario').value = 'trail';
  $('mode-note').textContent = {
    solo:'One day, twelve hours. Revisit decisions and branch to compare strategies.',
    campaign:'Three days with a persistent threat. Learn the truth at the end of the campaign.',
    coop:'Two seats alternate orders and share a budget. Open this site in another tab to join with an invite.'
  }[mode];
}
function guide() {
  dialog('Field guide', `
    <p>Keep your crew alive and guard five settlements for twelve hours. If all four crew or three settlements fall, the watch ends early.</p>
    <h3>First orders</h3>
    <p>Choose the flame. Ranged can clear the cell outright. Close always lowers intensity by one, but exposes a responder. Compare staging sites before confirming. A scout directly over the incident gives cover.</p>
    ${game.pack === 'climate' ? `<p>Warming raises spread severity in hours 5 and 9. Every four barriers offset one increase. Current severity is ${game.severity} of 3.</p>` : ''}
    <p>End the hour when ready. Each untreated fire can spread and grow. A fire beside your post can remove a crew member. Wind travels toward the named direction.</p>
    ${view.spot_chance ? `<h3>Flare-ups</h3>
      <p>Early investigation checks three sites and marks one with a ! and the hour at risk. The opening flare chance is ${flareChance(0)}%. Later cases have a ${view.spot_chance}% chance. Even a contained incident can flare. Build a barrier for one more order while the site is clear and in sight. You can build two per hour. They last all day.</p>
      <p>You start with four ranged shots and four close kits. Each hour you get one order per fit crew member, minus one if a fire is within two hexes of the post. You may have to end an hour with no orders.</p>
      <p>The opening can flare at the end of hour 2. Later incidents can flare two hours after ignition, through hour 11. The danger exists even if you skip the investigation.</p>` : ''}
    <h3>Search and defend</h3>
    ${view.briefing ? '<h3>Watch</h3><p>Patrol now or deploy the lookout for next hour. Both listen for attempted attacks. Check Cases for readings, including quiet hours. Attacks favor exposed settlements and the area around your post. Barriers reduce that preference.</p>' : ''}
    <p>Use Crew to deploy a scout, then Observe. A ring marks a current report. A clock marks the last hour seen. Dashes connect distant cells for spread. Barriers block incoming spread, while patrols discourage hostile starts in a whole zone.</p>
    <h3>Read the signs</h3>
    <p>After containment, investigate under Cases. Weather signs favour a natural cause, workshop activity suggests an accident, and physical traces can implicate an opponent. Any clue can mislead.</p>
    <p>At dusk, vote on the day and each case separately. An opponent can wait all day. Check the timeline to see what you knew at each step.</p>
    <h3>Controls</h3>
    <p>Use arrow keys on the map, Home for the post, and Enter for orders. Choose any cell by coordinate under Orders. Select Tell to switch games.</p>
    ${aidsToggle()}`);
}
function incidentList() {
  const list = cells.map((_, i) => i).filter(i => view.seen[i]?.state.Fire);
  dialog('Incident reports', `
    ${list.length ? join(list, i => `<button data-do="locate" data-id="${i}">${esc(description(i))}</button>`) : '<p>No sightings.</p>'}
    ${join(zones().filter(z => view.reports[z]), z => `<p>Disturbance reported in zone ${zoneName(z)}.</p>`)}
    <p>Past sightings are unconfirmed. Scout the area for a current report.</p>`);
}

// Keep keyboard focus across DOM replacements. All selectors here use IDs and
// data attributes generated by this module, never strings from an invitation.
function restoreFocus(el) {
  if (!el || el.isConnected) return;
  let next = el.id && $(el.id);
  if (!next && el.dataset.do) {
    const selector = Object.keys(el.dataset)
      .map(k => '[data-' + k + '="' + CSS.escape(el.dataset[k]) + '"]').join('');
    next = document.querySelector(selector);
  }
  (next || $('panel')).focus({preventScroll:true});
}
function render(center = false) {
  const active = document.activeElement;
  document.body.dataset.pack = game.pack;
  renderHeader();
  renderMap(center);
  renderJournal();
  renderPanel();
  restoreFocus(active);
}
function pickCell(i, mapFocus = false) {
  selectCell(i);
  render(true);
  if (mapFocus) $('cell-' + i).focus({preventScroll:true});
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
  actions = game.actions.filter(a => a.preview).map(a => {
    const [kind,arg] = Object.entries(a.command)[0];
    return {...a,kind,arg};
  });
  const title = [packs[game.pack], modes[game.mode], view.scenario, 'Day ' + game.day, 'Hour ' + view.hour];
  if (game.mode === 'coop') title.push('Seat ' + (game.seat + 1));
  if (!reviewing()) {
    completedCoop = game.mode === 'coop' && view.phase === 'Revealed';
    const bookmarks = saved().filter(s => s.token !== game.token && !(op === 'next' && s.token === prior.token));
    bookmarks.unshift({token:game.token, title:title.join(' · ')});
    sessionStorage.setItem('tell-sessions', JSON.stringify(bookmarks.slice(0,8)));
    sessionStorage.setItem('tell-seat',game.token);
  }
  if (fresh) {
    zoom = 1;
    unit = 0;
    layer = 'terrain';
    historyOpen = false;
  }
  const last = game.events.find(e => e.revision === game.at);
  const event = last?.command;
  if (fresh || (newHour && fires().length)) selectCell(fires()[0] ?? view.post);
  else if (op === 'seek' && event) {
    const target = event.Close?.[0] ?? event.Ranged ?? event.Prevent ?? event.Deploy?.[1] ??
      event.Move?.[1] ?? event.MovePost ?? view.cases[event.Investigate]?.first;
    selectCell(target ?? focusCell);
  } else if (event?.Investigate != null && op === 'order') {
    selectCell(view.cases[event.Investigate].first);
  } else if (op === 'order' && (event?.Deploy || event?.Move)) {
    const [mover,to] = event.Deploy ?? event.Move;
    unit = mover;
    selectCell(to);
    chooseTab('crew');
    selectOrder('Observe');
  } else if ((tab === 'agent' && !newHour) || (tab === 'crew' && !newHour)) chooseTab(tab);
  else selectCell(focusCell);
  render(fresh || newHour || op === 'seek');
  $('notice').textContent = 'Hour ' + view.hour + '. ' + (last?.text || description(focusCell));
  if (phaseChanged && !fresh && op !== 'seek') $('panel').focus();
}
// Reuse the exact envelope on a transport failure. A lost response can mean a
// successful order, including one which changed the day or the session token.
let queuedSeek, pending;
async function post(body) {
  const response = await fetch('/api', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body), signal:AbortSignal.timeout(18000)
  });
  const data = await response.json();
  if (body === pending && response.status < 500) pending = null;
  if (!response.ok) throw new Error(data.error || 'Unable to update the watch.');
  return data;
}
async function request(op, fields = {}) {
  if (busy) {
    if (op === 'seek') queuedSeek = fields.at;
    return;
  }
  busy = true;
  const body = op === 'start' || op === 'join' ? {op} :
    {op, token:game?.token, revision:game?.revision ?? 0};
  if (!['view','seek'].includes(op)) body.requestId = crypto.randomUUID();
  Object.assign(body, fields);
  const open = $('modal').open;
  const errors = open ? $('dialog-error') : $('error');
  try {
    pending = body;
    const data = await post(body).catch(error => {
      if (pending) return post(body);
      throw error;
    });
    errors.replaceChildren();
    $('error').replaceChildren();
    if (open) $('modal').close();
    const grant = data.delegateToken;
    delete data.delegateToken;
    adopt(data, op);
    if (grant) {
      dialog('Investigator access', `
        <p>Give this token only to your local agent adapter. Anyone who has it can use the grant.</p>
        <label>Private investigator token<input readonly value="${esc(grant)}"></label>
        <p>Set TELL_INVESTIGATOR_TOKEN for the adapter. Revoke access from the Agent tab.</p>`);
      $('modal').addEventListener('close', () => $('modal').replaceChildren(), {once:true});
    }
  } catch (e) {
    errors.innerHTML = esc(e.message) + (pending ? ' <button data-do="retry">Retry</button>' : '') + (open ? '' :
      ' <button data-do="live">Reconnect</button> <button data-do="setup">New game</button>');
  } finally {
    busy = false;
    if (queuedSeek != null) {
      const at = queuedSeek;
      queuedSeek = undefined;
      request('seek',{at});
    }
  }
}
function connect() {
  const token = sessionStorage.getItem('tell-seat');
  if (token) return request('view',{token});
  return request('start',{pack:'valley',mode:'solo',scenario:'trail'});
}
// A background view must never take an order's retry slot or discard a click.
let polling = false;
setInterval(async () => {
  const partner = game?.mode === 'coop' && (!myTurn() || game.invite);
  const delegated = game?.delegation === 'granted' && view.hour >= 3 && view.hour <= 5;
  if (polling || busy || pending || !(partner || delegated) || reviewing() ||
      view.phase === 'Revealed' || document.hidden || $('modal').open) return;
  const prior = game;
  polling = true;
  try {
    const data = await post({op:'view',token:prior.token,revision:prior.revision});
    if (busy || pending || game !== prior || $('modal').open) return;
    if ($('error').querySelector('[data-poll]')) $('error').replaceChildren();
    if (data.revision !== prior.revision || data.turn !== prior.turn ||
        data.delegation !== prior.delegation) {
      adopt(data,'view');
    } else if (prior.invite && !data.invite) {
      // The other seat joined. Keep the current tab, focus and order preview.
      game.invite = null;
      $('invite-code')?.remove();
    }
  } catch (e) {
    if (!busy && !pending && game === prior)
      $('error').innerHTML = esc(e.message) + ' <button data-do="live" data-poll>Reconnect</button>';
  } finally {
    polling = false;
  }
}, 2000);

document.addEventListener('submit',e => {
  e.preventDefault();
  const values = new FormData(e.target);
  if (e.target.id === 'new') {
    const {mode, pack, seed} = Object.fromEntries(values);
    request('start',{mode,pack,scenario:$('scenario').value,...(seed ? {seed:Number(seed)} : {})});
  } else if (e.target.id === 'join') request('join',{invite:values.get('invite').trim()});
  else if (e.target.id === 'ballot') request('order',{command:{Ballot:{
    present:values.get('present') === 'yes', calls:values.getAll('calls').map(c => c || null)
  }}});
});
document.addEventListener('click',e => {
  const b = e.target.closest('[data-do]');
  if (!b || b.disabled) return;
  const {do:cmd, id, kind} = b.dataset;
  if (e.detail > 1 && ['commit','end','advance','auto','next','branch'].includes(cmd)) return;
  switch (cmd) {
    case 'setup': return setup();
    case 'retry': if (pending) return request(pending.op,pending); return;
    case 'dismiss': return $('modal').close();
    case 'resume': return request('view',{token:saved()[id].token});
    case 'help': return guide();
    case 'incidents': return incidentList();
    case 'cell': return pickCell(+id,true);
    case 'protect':
      selectCell(+id);
      selectOrder('Prevent');
      render(true);
      $('panel').focus();
      return;
    case 'locate':
      $('modal').close();
      pickCell(+id);
      $('panel').focus();
      return;
    case 'zoom-in': zoom += .5; break;
    case 'zoom-out': zoom -= .5; break;
    case 'zoom-reset': zoom = 1; break;
    case 'tab': chooseTab(b.dataset.tab); break;
    case 'forecast': chooseTab('cases'); break;
    case 'unit': unit = +id; order = undefined; break;
    case 'pick': selectOrder(kind); break;
    case 'investigate':
      selectedCase = +id;
      selectOrder('Investigate');
      break;
    case 'commit': return request('order',{command:order.command});
    case 'end': return request('order',{command:'EndHour'});
    case 'auto': return request('auto',{policy});
    case 'delegate': return request('delegate');
    case 'revoke': return request('revoke');
    case 'advance': return request('advance');
    case 'next': return request('next');
    case 'result': return $('panel').focus();
    case 'live': return connect();
    case 'replay':
      historyOpen = true;
      $('journal').scrollIntoView({block:'nearest'});
      return request('seek',{at:0});
    case 'history':
      if (historyOpen && reviewing()) {
        historyOpen = false;
        return connect();
      }
      historyOpen = !historyOpen;
      renderJournal();
      restoreFocus(b);
      if (historyOpen) $('scrub').focus();
      return;
    case 'seek': return request('seek',{at:+id});
    case 'branch': return request('branch',{at:game.at});
    default: return;
  }
  render(cmd.startsWith('zoom'));
});
document.addEventListener('change',e => {
  const {target:t} = e;
  const n = Number(t.value);
  const findOrder = test => choices(order.kind).find(a => test(a.arg));
  if (t.classList.contains('aids')) {
    aids = t.checked;
    localStorage.setItem('tell-aids',aids ? 'on' : 'off');
    if (!aids && layer === 'risk') layer = 'terrain';
  } else switch (t.id) {
    case 'mode': return modeNote();
    case 'layer': layer = t.value; break;
    case 'site': return pickCell(n);
    case 'role': order = findOrder(a => a[1] === n && a[2] === order.arg[2]); break;
    case 'stage': order = findOrder(a => a[1] === order.arg[1] && a[2] === n); break;
    case 'mover': order = findOrder(a => a[0] === n); break;
    case 'destination': order = findOrder(a => a[1] === n); break;
    case 'policy': policy = t.value; return;
    case 'scrub': return request('seek',{at:n});
    default: return;
  }
  render();
});
$('map').addEventListener('keydown',e => {
  if (!e.target.closest('.site')) return;
  const c = cells[focusCell];
  let at;
  if (e.key === 'Home') at = view.post;
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    $('site')?.focus();
    return;
  } else {
    const step = {ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if (!step) return;
    const [dx,dy] = step;
    const near = c.near.filter(i => cells[i].r === c.r + dy && (dy || cells[i].q === c.q + dx));
    at = near.sort((i,j) => Math.abs(cells[i].q - c.q) - Math.abs(cells[j].q - c.q))[0];
  }
  e.preventDefault();
  if (at != null) pickCell(at,true);
});
connect();

